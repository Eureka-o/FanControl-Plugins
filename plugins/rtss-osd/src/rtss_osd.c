#include "fancontrol_plugin_abi.h"
#include "rtss_internal.h"
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static bool json_find_key(const char* json, const char* key, const char** out_val) {
    if (!json || !key) return false;
    char needle[128];
    _snprintf(needle, sizeof(needle), "\"%s\"", key);
    needle[sizeof(needle) - 1] = '\0';
    const char* p = json;
    while ((p = strstr(p, needle)) != NULL) {
        const char* after = p + strlen(needle);
        while (*after && (*after == ' ' || *after == '\t' || *after == '\r' || *after == '\n')) after++;
        if (*after == ':') {
            after++;
            while (*after && (*after == ' ' || *after == '\t' || *after == '\r' || *after == '\n')) after++;
            *out_val = after;
            return true;
        }
        p = after;
    }
    return false;
}

static bool json_get_bool(const char* json, const char* key, bool fallback) {
    const char* v = NULL;
    if (!json_find_key(json, key, &v)) return fallback;
    if (strncmp(v, "true", 4) == 0) return true;
    if (strncmp(v, "false", 5) == 0) return false;
    return fallback;
}

static int32_t json_get_int(const char* json, const char* key, int32_t fallback) {
    const char* v = NULL;
    if (!json_find_key(json, key, &v)) return fallback;
    if (*v == '"') v++;
    char* end = NULL;
    long parsed = strtol(v, &end, 10);
    if (end == v) return fallback;
    return (int32_t)parsed;
}

static bool json_get_string(const char* json, const char* key, char* out, size_t cap) {
    if (!out || cap == 0) return false;
    const char* v = NULL;
    if (!json_find_key(json, key, &v) || *v != '"') return false;
    v++;
    size_t idx = 0;
    while (*v && *v != '"' && idx + 1 < cap) {
        if (*v == '\\' && *(v + 1) != '\0') {
            v++;
        }
        out[idx++] = *v++;
    }
    out[idx] = '\0';
    return true;
}

static void json_escape_append(char* dst, size_t cap, size_t* pos, const char* src) {
    if (!dst || !pos || !src) return;
    while (*src && *pos + 6 < cap) {
        unsigned char c = (unsigned char)*src++;
        if (c == '"' || c == '\\') {
            dst[(*pos)++] = '\\';
            dst[(*pos)++] = (char)c;
        } else if (c == '\n') {
            dst[(*pos)++] = '\\';
            dst[(*pos)++] = 'n';
        } else if (c == '\r') {
            dst[(*pos)++] = '\\';
            dst[(*pos)++] = 'r';
        } else if (c == '\t') {
            dst[(*pos)++] = '\\';
            dst[(*pos)++] = 't';
        } else {
            dst[(*pos)++] = (char)c;
        }
    }
    dst[*pos] = '\0';
}

static int32_t append_layout_json(const rtss_layout_status_t* st, char* out_buf, uint32_t out_cap) {
    size_t pos = 0;
    pos += (size_t)_snprintf(out_buf + pos, out_cap - pos,
        "{\"ok\":true,\"supported\":%s,\"installed\":%s,\"installPath\":\"",
        st->supported ? "true" : "false",
        st->installed ? "true" : "false");
    json_escape_append(out_buf, out_cap, &pos, st->install_path);
    pos += (size_t)_snprintf(out_buf + pos, out_cap - pos, "\",\"configPath\":\"");
    json_escape_append(out_buf, out_cap, &pos, st->config_path);
    pos += (size_t)_snprintf(out_buf + pos, out_cap - pos, "\",\"layoutPath\":\"");
    json_escape_append(out_buf, out_cap, &pos, st->layout_path);
    pos += (size_t)_snprintf(out_buf + pos, out_cap - pos, "\",\"layoutName\":\"");
    json_escape_append(out_buf, out_cap, &pos, st->layout_name);
    pos += (size_t)_snprintf(out_buf + pos, out_cap - pos, "\",\"backupPath\":\"");
    json_escape_append(out_buf, out_cap, &pos, st->backup_path);
    pos += (size_t)_snprintf(out_buf + pos, out_cap - pos, "\",\"anchorState\":\"");
    json_escape_append(out_buf, out_cap, &pos, st->anchor_state);
    pos += (size_t)_snprintf(out_buf + pos, out_cap - pos,
        "\",\"anchorIndex\":%d,\"layerCount\":%d}",
        (int)st->anchor_index, (int)st->layer_count);
    return (int32_t)pos;
}

static rtss_config_t parse_rtss_config_json(const char* json, const rtss_config_t* base) {
    rtss_config_t cfg = *base;
    cfg.osd_active = json_get_bool(json, "osdActive", base->osd_active);
    cfg.update_interval_ms = (uint32_t)json_get_int(json, "updateIntervalMs", (int32_t)base->update_interval_ms);
    char mode[32] = "";
    if (json_get_string(json, "positionMode", mode, sizeof(mode))) {
        cfg.custom_position = (_stricmp(mode, "custom") == 0);
    }
    cfg.position_x = json_get_int(json, "positionX", base->position_x);
    cfg.position_y = json_get_int(json, "positionY", base->position_y);
    return cfg;
}

FC_PLUGIN_EXPORT uint32_t fc_plugin_abi_version(void) {
    return FC_PLUGIN_ABI_VERSION;
}

FC_PLUGIN_EXPORT int32_t fc_plugin_init(const char* config_json_utf8) {
    rtss_config_t defaults = { true, 1000u, false, 0, 0 };
    rtss_config_t cfg = parse_rtss_config_json(config_json_utf8, &defaults);
    rtss_shm_init(&cfg);
    return 0;
}

FC_PLUGIN_EXPORT void fc_plugin_on_fan_data(uint32_t rpm, uint32_t is_percent, uint32_t connected) {
    rtss_shm_on_fan_data(rpm, is_percent != 0, connected != 0);
}

FC_PLUGIN_EXPORT int32_t fc_plugin_invoke(
    const char* method_utf8,
    const char* payload_json_utf8,
    char* out_buf,
    uint32_t out_cap
) {
    if (!method_utf8 || !out_buf || out_cap < 64) {
        return -1;
    }

    if (strcmp(method_utf8, "get-status") == 0 || strcmp(method_utf8, "ping") == 0) {
        rtss_status_snapshot_t st;
        rtss_shm_get_status(&st);
        int written = _snprintf(out_buf, out_cap,
            "{\"ok\":true,\"osdActive\":%s,\"rtssConnected\":%s,\"updateIntervalMs\":%u,\"positionMode\":\"%s\",\"positionX\":%d,\"positionY\":%d,\"hasLastSpeed\":%s,\"lastSpeed\":%u,\"lastIsPercent\":%s}",
            st.osd_active ? "true" : "false",
            st.rtss_connected ? "true" : "false",
            (unsigned)st.update_interval_ms,
            st.custom_position ? "custom" : "anchor",
            (int)st.position_x,
            (int)st.position_y,
            st.has_last_speed ? "true" : "false",
            (unsigned)st.last_speed,
            st.last_is_percent ? "true" : "false");
        return written > 0 ? (int32_t)written : -2;
    }

    if (strcmp(method_utf8, "settings-changed") == 0 || strcmp(method_utf8, "configure") == 0) {
        rtss_status_snapshot_t cur_snap;
        rtss_shm_get_status(&cur_snap);
        rtss_config_t cur = {
            cur_snap.osd_active,
            cur_snap.update_interval_ms,
            cur_snap.custom_position,
            cur_snap.position_x,
            cur_snap.position_y
        };
        rtss_config_t next = parse_rtss_config_json(payload_json_utf8, &cur);
        rtss_shm_configure(&next);
        int written = _snprintf(out_buf, out_cap, "{\"ok\":true}");
        return written > 0 ? (int32_t)written : -2;
    }

    if (strcmp(method_utf8, "preview-position") == 0) {
        char mode[32] = "anchor";
        (void)json_get_string(payload_json_utf8, "mode", mode, sizeof(mode));
        int32_t x = json_get_int(payload_json_utf8, "x", 0);
        int32_t y = json_get_int(payload_json_utf8, "y", 0);
        rtss_shm_set_position(_stricmp(mode, "custom") == 0, x, y);
        int written = _snprintf(out_buf, out_cap, "{\"ok\":true}");
        return written > 0 ? (int32_t)written : -2;
    }

    if (strcmp(method_utf8, "get-layout-status") == 0) {
        rtss_layout_status_t st;
        rtss_layout_inspect(&st);
        return append_layout_json(&st, out_buf, out_cap);
    }

    if (strcmp(method_utf8, "create-anchor") == 0) {
        rtss_layout_status_t st;
        char err_buf[256] = "";
        if (!rtss_layout_create_anchor(&st, err_buf, sizeof(err_buf))) {
            size_t pos = 0;
            pos += (size_t)_snprintf(out_buf + pos, out_cap - pos, "{\"ok\":false,\"error\":\"");
            json_escape_append(out_buf, out_cap, &pos, err_buf);
            pos += (size_t)_snprintf(out_buf + pos, out_cap - pos, "\"}");
            return (int32_t)pos;
        }
        return append_layout_json(&st, out_buf, out_cap);
    }

    int written = _snprintf(out_buf, out_cap, "{\"ok\":false,\"error\":\"unsupported method\"}");
    return written > 0 ? (int32_t)written : -3;
}

FC_PLUGIN_EXPORT void fc_plugin_shutdown(void) {
    rtss_shm_shutdown();
}
