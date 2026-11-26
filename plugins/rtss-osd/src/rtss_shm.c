#include "rtss_internal.h"
#include <stdio.h>
#include <string.h>

#define RTSS_SHM_NAME L"RTSSSharedMemoryV2"
#define RTSS_OWNER_NAME "FanControl"
#define RTSS_SIGNATURE 0x52545353u
#define RTSS_MAX_VIEW_SIZE (64u << 20)

#define RTSS_HEADER_SIZE 40u
#define RTSS_OSD_FRAME_OFFSET 32u
#define RTSS_BUSY_OFFSET 36u

#define RTSS_OSD_TEXT_OFFSET 0u
#define RTSS_OSD_TEXT_SIZE 256u
#define RTSS_OSD_OWNER_OFFSET 256u
#define RTSS_OSD_OWNER_SIZE 256u
#define RTSS_OSD_EXT_OFFSET 512u
#define RTSS_OSD_EXT_SIZE 4096u
#define RTSS_OSD_BUF_SIZE 262144u
#define RTSS_OSD_EXT2_OFFSET (RTSS_OSD_EXT_OFFSET + RTSS_OSD_EXT_SIZE + RTSS_OSD_BUF_SIZE)
#define RTSS_OSD_EXT2_SIZE 32768u

#define RTSS_VER_MIN 0x00020000u
#define RTSS_VER_EXTENDED 0x00020007u
#define RTSS_VER_BUSY 0x0002000Eu
#define RTSS_VER_EXTENDED2 0x00020014u

#define RTSS_RETRY_MS 2000ULL
#define RTSS_UNCHANGED_REFRESH_MS 5000ULL
#define RTSS_RELEASE_LOCK_ATTEMPTS 10
#define RTSS_RELEASE_LOCK_SLEEP_MS 1

typedef struct shm_layout {
    uint32_t version;
    size_t entry_size;
    size_t array_offset;
    size_t array_size;
    size_t required_size;
} shm_layout_t;

static CRITICAL_SECTION g_shm_lock;
static INIT_ONCE g_shm_lock_once = INIT_ONCE_STATIC_INIT;

static HANDLE g_map_handle = NULL;
static uint8_t* g_view_base = NULL;
static size_t g_view_size = 0;
static int32_t g_entry_index = -1;
static bool g_rtss_connected = false;

static rtss_config_t g_cfg = { true, 1000u, false, 0, 0 };
static bool g_position_dirty = false;
static ULONGLONG g_next_attempt_ms = 0;
static ULONGLONG g_last_success_ms = 0;
static uint32_t g_last_speed = 0;
static bool g_last_is_percent = false;
static bool g_has_last_speed = false;

static BOOL CALLBACK init_cs_once(PINIT_ONCE once, PVOID param, PVOID* ctx) {
    (void)once;
    (void)param;
    (void)ctx;
    InitializeCriticalSection(&g_shm_lock);
    return TRUE;
}

static void lock_state(void) {
    InitOnceExecuteOnce(&g_shm_lock_once, init_cs_once, NULL, NULL);
    EnterCriticalSection(&g_shm_lock);
}

static void unlock_state(void) {
    LeaveCriticalSection(&g_shm_lock);
}

static uint32_t normalize_interval(uint32_t ms) {
    switch (ms) {
        case 250u:
        case 500u:
        case 1000u:
        case 2000u:
            return ms;
        default:
            return 1000u;
    }
}

static int32_t clamp_coord(int32_t v) {
    if (v < -1000) return -1000;
    if (v > 1000) return 1000;
    return v;
}

static uint32_t read_u32_le(const uint8_t* p) {
    return (uint32_t)p[0]
        | ((uint32_t)p[1] << 8)
        | ((uint32_t)p[2] << 16)
        | ((uint32_t)p[3] << 24);
}

static bool decode_layout(const uint8_t* view, size_t max_size, shm_layout_t* out) {
    if (!view || !out || max_size < RTSS_HEADER_SIZE) {
        return false;
    }
    if (read_u32_le(view) != RTSS_SIGNATURE) {
        return false;
    }
    uint32_t version = read_u32_le(view + 4);
    uint64_t entry_size = (uint64_t)read_u32_le(view + 20);
    uint64_t array_offset = (uint64_t)read_u32_le(view + 24);
    uint64_t array_size = (uint64_t)read_u32_le(view + 28);
    uint64_t view_size = (uint64_t)max_size;

    if (version < RTSS_VER_MIN
        || entry_size < (uint64_t)(RTSS_OSD_OWNER_OFFSET + RTSS_OSD_OWNER_SIZE)
        || array_offset < RTSS_HEADER_SIZE
        || array_size <= 1) {
        return false;
    }
    if (array_offset > view_size || entry_size > (view_size - array_offset) / array_size) {
        return false;
    }
    uint64_t required = array_offset + entry_size * array_size;
    if (required > view_size) {
        return false;
    }

    out->version = version;
    out->entry_size = (size_t)entry_size;
    out->array_offset = (size_t)array_offset;
    out->array_size = (size_t)array_size;
    out->required_size = (size_t)required;
    return true;
}

static bool try_busy_lock(volatile LONG* busy, int attempts, DWORD sleep_ms) {
    for (int i = 0; i < attempts; i++) {
        LONG old = *busy;
        if ((old & 1L) == 0) {
            if (InterlockedCompareExchange(busy, old | 1L, old) == old) {
                return true;
            }
        }
        if (i + 1 < attempts && sleep_ms > 0) {
            Sleep(sleep_ms);
        }
    }
    return false;
}

static void busy_unlock(volatile LONG* busy) {
    if (busy) {
        InterlockedAnd(busy, ~1L);
    }
}

static void unmap_shm(void) {
    if (g_view_base != NULL) {
        UnmapViewOfFile(g_view_base);
        g_view_base = NULL;
    }
    g_view_size = 0;
    if (g_map_handle != NULL) {
        CloseHandle(g_map_handle);
        g_map_handle = NULL;
    }
    g_entry_index = -1;
}

static bool ensure_mapped(void) {
    if (g_view_base != NULL && g_view_size >= RTSS_HEADER_SIZE) {
        return true;
    }
    HANDLE h = OpenFileMappingW(FILE_MAP_READ | FILE_MAP_WRITE, FALSE, RTSS_SHM_NAME);
    if (h == NULL) {
        return false;
    }
    void* raw_view = MapViewOfFile(h, FILE_MAP_READ | FILE_MAP_WRITE, 0, 0, 0);
    if (raw_view == NULL) {
        CloseHandle(h);
        return false;
    }

    MEMORY_BASIC_INFORMATION mbi;
    memset(&mbi, 0, sizeof(mbi));
    if (VirtualQuery(raw_view, &mbi, sizeof(mbi)) == 0
        || mbi.BaseAddress != raw_view
        || mbi.AllocationBase != raw_view
        || mbi.State != MEM_COMMIT
        || (mbi.Protect & (PAGE_NOACCESS | PAGE_GUARD)) != 0
        || mbi.RegionSize < RTSS_HEADER_SIZE) {
        UnmapViewOfFile(raw_view);
        CloseHandle(h);
        return false;
    }

    size_t region_size = (mbi.RegionSize > (SIZE_T)RTSS_MAX_VIEW_SIZE)
        ? (size_t)RTSS_MAX_VIEW_SIZE
        : (size_t)mbi.RegionSize;

    shm_layout_t layout;
    if (!decode_layout((const uint8_t*)raw_view, region_size, &layout)) {
        UnmapViewOfFile(raw_view);
        CloseHandle(h);
        return false;
    }

    g_map_handle = h;
    g_view_base = (uint8_t*)raw_view;
    g_view_size = layout.required_size;
    return true;
}

static bool entry_owned_by_us(const shm_layout_t* layout, size_t idx) {
    const char* owner = (const char*)(g_view_base + layout->array_offset + idx * layout->entry_size + RTSS_OSD_OWNER_OFFSET);
    size_t name_len = strlen(RTSS_OWNER_NAME);
    return strncmp(owner, RTSS_OWNER_NAME, name_len) == 0 && owner[name_len] == '\0';
}

static bool entry_is_empty_owner(const shm_layout_t* layout, size_t idx) {
    const char* owner = (const char*)(g_view_base + layout->array_offset + idx * layout->entry_size + RTSS_OSD_OWNER_OFFSET);
    return owner[0] == '\0';
}

static void write_c_string(uint8_t* dst, size_t cap, const char* src) {
    if (!dst || cap == 0) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t len = strlen(src);
    if (len >= cap) {
        len = cap - 1;
    }
    memcpy(dst, src, len);
    dst[len] = '\0';
}

static int32_t find_or_claim_entry(const shm_layout_t* layout) {
    int32_t target = -1;
    for (size_t idx = layout->array_size; idx-- > 1;) {
        if (entry_is_empty_owner(layout, idx) || entry_owned_by_us(layout, idx)) {
            target = (int32_t)idx;
            break;
        }
    }
    if (target < 1) {
        return -1;
    }

    uint8_t* entry = g_view_base + layout->array_offset + (size_t)target * layout->entry_size;
    memset(entry, 0, layout->entry_size);
    write_c_string(entry + RTSS_OSD_OWNER_OFFSET, RTSS_OSD_OWNER_SIZE, RTSS_OWNER_NAME);
    if (!entry_owned_by_us(layout, (size_t)target)) {
        return -1;
    }

    for (size_t i = 1; i < layout->array_size; i++) {
        if ((int32_t)i != target && entry_owned_by_us(layout, i)) {
            uint8_t* dup = g_view_base + layout->array_offset + i * layout->entry_size;
            memset(dup, 0, layout->entry_size);
        }
    }
    return target;
}

static void write_osd_entry_text(uint8_t* entry, const shm_layout_t* layout, const char* text) {
    if (layout->version >= RTSS_VER_EXTENDED2
        && layout->entry_size >= RTSS_OSD_EXT2_OFFSET + RTSS_OSD_EXT2_SIZE) {
        write_c_string(entry + RTSS_OSD_EXT2_OFFSET, RTSS_OSD_EXT2_SIZE, text);
    } else if (layout->version >= RTSS_VER_EXTENDED
        && layout->entry_size >= RTSS_OSD_EXT_OFFSET + RTSS_OSD_EXT_SIZE) {
        write_c_string(entry + RTSS_OSD_EXT_OFFSET, RTSS_OSD_EXT_SIZE, text);
    } else {
        write_c_string(entry + RTSS_OSD_TEXT_OFFSET, RTSS_OSD_TEXT_SIZE, text);
    }
}

static bool shm_update_locked(uint32_t speed, bool is_percent) {
    if (!ensure_mapped()) {
        g_rtss_connected = false;
        return false;
    }
    shm_layout_t layout;
    if (!decode_layout(g_view_base, g_view_size, &layout)) {
        unmap_shm();
        g_rtss_connected = false;
        return false;
    }

    volatile LONG* busy = (layout.version >= RTSS_VER_BUSY)
        ? (volatile LONG*)(g_view_base + RTSS_BUSY_OFFSET)
        : NULL;
    if (busy && !try_busy_lock(busy, 1, 0)) {
        return false;
    }

    if (g_entry_index < 1
        || (size_t)g_entry_index >= layout.array_size
        || !entry_owned_by_us(&layout, (size_t)g_entry_index)) {
        g_entry_index = find_or_claim_entry(&layout);
    }
    if (g_entry_index < 1) {
        if (busy) busy_unlock(busy);
        g_rtss_connected = false;
        return false;
    }

    char pos_prefix[64] = "";
    if (g_cfg.custom_position) {
        _snprintf(pos_prefix, sizeof(pos_prefix), "<P=%d,%d>",
            (int)clamp_coord(g_cfg.position_x), (int)clamp_coord(g_cfg.position_y));
        pos_prefix[sizeof(pos_prefix) - 1] = '\0';
    }

    char osd_text[256];
    if (is_percent) {
        _snprintf(osd_text, sizeof(osd_text), "%s<C><S>Cooler Fan: %u%%", pos_prefix, (unsigned)speed);
    } else {
        _snprintf(osd_text, sizeof(osd_text), "%s<C><S>Cooler Fan: %u RPM", pos_prefix, (unsigned)speed);
    }
    osd_text[sizeof(osd_text) - 1] = '\0';

    uint8_t* entry = g_view_base + layout.array_offset + (size_t)g_entry_index * layout.entry_size;
    write_osd_entry_text(entry, &layout, osd_text);
    InterlockedIncrement((volatile LONG*)(g_view_base + RTSS_OSD_FRAME_OFFSET));

    if (busy) busy_unlock(busy);
    g_rtss_connected = true;
    return true;
}

static void shm_close_locked(void) {
    if (g_view_base != NULL && g_view_size >= RTSS_HEADER_SIZE) {
        shm_layout_t layout;
        if (decode_layout(g_view_base, g_view_size, &layout)) {
            volatile LONG* busy = (layout.version >= RTSS_VER_BUSY)
                ? (volatile LONG*)(g_view_base + RTSS_BUSY_OFFSET)
                : NULL;
            if (!busy || try_busy_lock(busy, RTSS_RELEASE_LOCK_ATTEMPTS, RTSS_RELEASE_LOCK_SLEEP_MS)) {
                if (g_entry_index > 0
                    && (size_t)g_entry_index < layout.array_size
                    && entry_owned_by_us(&layout, (size_t)g_entry_index)) {
                    uint8_t* entry = g_view_base + layout.array_offset + (size_t)g_entry_index * layout.entry_size;
                    memset(entry, 0, layout.entry_size);
                    InterlockedIncrement((volatile LONG*)(g_view_base + RTSS_OSD_FRAME_OFFSET));
                }
                if (busy) busy_unlock(busy);
            }
        }
    }
    unmap_shm();
    g_rtss_connected = false;
    g_next_attempt_ms = 0;
    g_last_success_ms = 0;
    g_has_last_speed = false;
}

void rtss_shm_init(const rtss_config_t* cfg) {
    lock_state();
    if (cfg) {
        g_cfg.osd_active = cfg->osd_active;
        g_cfg.update_interval_ms = normalize_interval(cfg->update_interval_ms);
        g_cfg.custom_position = cfg->custom_position;
        g_cfg.position_x = clamp_coord(cfg->position_x);
        g_cfg.position_y = clamp_coord(cfg->position_y);
    }
    g_position_dirty = false;
    g_next_attempt_ms = 0;
    g_last_success_ms = 0;
    g_has_last_speed = false;
    g_rtss_connected = ensure_mapped();
    unlock_state();
}

void rtss_shm_configure(const rtss_config_t* cfg) {
    if (!cfg) return;
    lock_state();
    uint32_t next_interval = normalize_interval(cfg->update_interval_ms);
    int32_t nx = clamp_coord(cfg->position_x);
    int32_t ny = clamp_coord(cfg->position_y);
    bool pos_changed = (g_cfg.custom_position != cfg->custom_position)
        || (g_cfg.position_x != nx)
        || (g_cfg.position_y != ny);
    bool state_changed = (g_cfg.osd_active != cfg->osd_active)
        || (g_cfg.update_interval_ms != next_interval);

    g_cfg.osd_active = cfg->osd_active;
    g_cfg.update_interval_ms = next_interval;
    g_cfg.custom_position = cfg->custom_position;
    g_cfg.position_x = nx;
    g_cfg.position_y = ny;

    if (state_changed || pos_changed) {
        g_next_attempt_ms = 0;
    }
    if (!g_cfg.osd_active) {
        shm_close_locked();
    } else if (pos_changed && g_has_last_speed) {
        g_position_dirty = true;
        ULONGLONG now = GetTickCount64();
        if (shm_update_locked(g_last_speed, g_last_is_percent)) {
            g_position_dirty = false;
            g_last_success_ms = now;
            g_next_attempt_ms = now + g_cfg.update_interval_ms;
        }
    }
    unlock_state();
}

void rtss_shm_set_position(bool custom_position, int32_t x, int32_t y) {
    lock_state();
    int32_t nx = clamp_coord(x);
    int32_t ny = clamp_coord(y);
    if (g_cfg.custom_position == custom_position && g_cfg.position_x == nx && g_cfg.position_y == ny) {
        unlock_state();
        return;
    }
    g_cfg.custom_position = custom_position;
    g_cfg.position_x = nx;
    g_cfg.position_y = ny;
    g_position_dirty = true;
    g_next_attempt_ms = 0;

    if (g_cfg.osd_active && g_has_last_speed) {
        ULONGLONG now = GetTickCount64();
        if (shm_update_locked(g_last_speed, g_last_is_percent)) {
            g_position_dirty = false;
            g_last_success_ms = now;
            g_next_attempt_ms = now + g_cfg.update_interval_ms;
        }
    }
    unlock_state();
}

void rtss_shm_on_fan_data(uint32_t speed, bool is_percent, bool connected) {
    lock_state();
    if (!connected) {
        shm_close_locked();
        unlock_state();
        return;
    }
    if (!g_cfg.osd_active) {
        unlock_state();
        return;
    }

    ULONGLONG now = GetTickCount64();
    if (g_next_attempt_ms != 0 && now < g_next_attempt_ms) {
        unlock_state();
        return;
    }
    if (!g_position_dirty
        && g_has_last_speed
        && speed == g_last_speed
        && is_percent == g_last_is_percent
        && (now - g_last_success_ms) < RTSS_UNCHANGED_REFRESH_MS) {
        g_next_attempt_ms = now + g_cfg.update_interval_ms;
        unlock_state();
        return;
    }

    if (!shm_update_locked(speed, is_percent)) {
        g_has_last_speed = false;
        g_next_attempt_ms = now + RTSS_RETRY_MS;
        unlock_state();
        return;
    }

    g_last_speed = speed;
    g_last_is_percent = is_percent;
    g_has_last_speed = true;
    g_position_dirty = false;
    g_last_success_ms = now;
    g_next_attempt_ms = now + g_cfg.update_interval_ms;
    unlock_state();
}

void rtss_shm_get_status(rtss_status_snapshot_t* out_status) {
    if (!out_status) return;
    lock_state();
    if (!g_rtss_connected && g_cfg.osd_active) {
        if (ensure_mapped()) {
            g_rtss_connected = true;
        }
    }
    out_status->osd_active = g_cfg.osd_active;
    out_status->rtss_connected = g_rtss_connected;
    out_status->update_interval_ms = g_cfg.update_interval_ms;
    out_status->custom_position = g_cfg.custom_position;
    out_status->position_x = g_cfg.position_x;
    out_status->position_y = g_cfg.position_y;
    out_status->has_last_speed = g_has_last_speed;
    out_status->last_speed = g_last_speed;
    out_status->last_is_percent = g_last_is_percent;
    unlock_state();
}

void rtss_shm_shutdown(void) {
    lock_state();
    shm_close_locked();
    unlock_state();
}
