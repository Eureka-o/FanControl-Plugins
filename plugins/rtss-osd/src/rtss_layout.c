#include "rtss_internal.h"
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define ANCHOR_LAYER_NAME "FanControl Anchor"

typedef struct ovl_line_vec {
    char** lines;
    size_t count;
    size_t cap;
} ovl_line_vec_t;

typedef struct ovl_layer {
    int32_t index;
    char name[256];
    char text[512];
    int32_t size;
    int32_t pos_x;
    int32_t pos_y;
    size_t start_line;
    size_t end_line;
} ovl_layer_t;

static void copy_str(char* dst, size_t cap, const char* src) {
    if (!dst || cap == 0) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t len = strlen(src);
    if (len >= cap) len = cap - 1;
    memcpy(dst, src, len);
    dst[len] = '\0';
}

static char* trim_span(char* s) {
    while (*s && (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n')) s++;
    size_t len = strlen(s);
    while (len > 0 && (s[len - 1] == ' ' || s[len - 1] == '\t' || s[len - 1] == '\r' || s[len - 1] == '\n')) {
        s[--len] = '\0';
    }
    return s;
}

static void unquote_inplace(char* s) {
    size_t len = strlen(s);
    if (len >= 2 && s[0] == '"' && s[len - 1] == '"') {
        memmove(s, s + 1, len - 2);
        s[len - 2] = '\0';
    }
}

static bool starts_with_ci(const char* s, const char* prefix) {
    while (*prefix) {
        if (tolower((unsigned char)*s) != tolower((unsigned char)*prefix)) return false;
        s++;
        prefix++;
    }
    return true;
}

static bool equals_ci(const char* a, const char* b) {
    while (*a && *b) {
        if (tolower((unsigned char)*a) != tolower((unsigned char)*b)) return false;
        a++;
        b++;
    }
    return *a == '\0' && *b == '\0';
}

static void executable_dir_from_cmd(const char* cmd_raw, char* out_dir, size_t out_cap) {
    out_dir[0] = '\0';
    char buf[MAX_PATH];
    copy_str(buf, sizeof(buf), cmd_raw);
    char* p = trim_span(buf);
    if (p[0] == '"') {
        p++;
        char* end_q = strchr(p, '"');
        if (end_q) *end_q = '\0';
    } else {
        char* sp = p;
        while (*sp && *sp != ' ' && *sp != '\t') sp++;
        *sp = '\0';
    }
    size_t len = strlen(p);
    if (len >= 2 && p[len - 2] == ',' && p[len - 1] == '0') {
        p[len - 2] = '\0';
    }
    char* slash = strrchr(p, '\\');
    char* fslash = strrchr(p, '/');
    if (fslash && (!slash || fslash > slash)) slash = fslash;
    if (slash) {
        *slash = '\0';
        copy_str(out_dir, out_cap, p);
    }
}

static bool file_exists_utf8(const char* utf8_path) {
    if (!utf8_path || !utf8_path[0]) return false;
    wchar_t wpath[MAX_PATH];
    if (MultiByteToWideChar(CP_UTF8, 0, utf8_path, -1, wpath, MAX_PATH) == 0) {
        return false;
    }
    DWORD attr = GetFileAttributesW(wpath);
    return attr != INVALID_FILE_ATTRIBUTES && (attr & FILE_ATTRIBUTE_DIRECTORY) == 0;
}

static bool check_install_candidate(const char* candidate, char* out_install, size_t cap) {
    if (!candidate || !candidate[0]) return false;
    char probe[MAX_PATH];
    _snprintf(probe, sizeof(probe), "%s\\Plugins\\Client\\OverlayEditor.cfg", candidate);
    probe[sizeof(probe) - 1] = '\0';
    if (file_exists_utf8(probe)) {
        copy_str(out_install, cap, candidate);
        return true;
    }
    return false;
}

static void find_install_path(char* out_path, size_t out_cap) {
    out_path[0] = '\0';

    char env_buf[MAX_PATH];
    DWORD n = GetEnvironmentVariableA("RTSS_INSTALL_PATH", env_buf, sizeof(env_buf));
    if (n > 0 && n < sizeof(env_buf)) {
        if (check_install_candidate(env_buf, out_path, out_cap)) return;
    }

    const char* env_vars[] = { "ProgramFiles", "ProgramFiles(x86)" };
    for (size_t i = 0; i < 2; i++) {
        n = GetEnvironmentVariableA(env_vars[i], env_buf, sizeof(env_buf));
        if (n > 0 && n < sizeof(env_buf)) {
            char cand[MAX_PATH];
            _snprintf(cand, sizeof(cand), "%s\\RivaTuner Statistics Server", env_buf);
            cand[sizeof(cand) - 1] = '\0';
            if (check_install_candidate(cand, out_path, out_cap)) return;
        }
    }

    struct { HKEY root; const char* subkey; } reg_locs[] = {
        { HKEY_LOCAL_MACHINE, "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\RTSS" },
        { HKEY_LOCAL_MACHINE, "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\RivaTuner Statistics Server" },
        { HKEY_LOCAL_MACHINE, "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\RTSS" },
        { HKEY_LOCAL_MACHINE, "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\RivaTuner Statistics Server" },
        { HKEY_CURRENT_USER, "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\RTSS" },
        { HKEY_CURRENT_USER, "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\RivaTuner Statistics Server" },
    };
    const char* value_names[] = { "InstallLocation", "DisplayIcon", "UninstallString" };

    for (size_t i = 0; i < sizeof(reg_locs) / sizeof(reg_locs[0]); i++) {
        HKEY hk = NULL;
        if (RegOpenKeyExA(reg_locs[i].root, reg_locs[i].subkey, 0, KEY_READ, &hk) != ERROR_SUCCESS) {
            continue;
        }
        for (size_t v = 0; v < 3; v++) {
            char val[MAX_PATH * 2];
            DWORD sz = sizeof(val);
            DWORD type = 0;
            if (RegQueryValueExA(hk, value_names[v], NULL, &type, (LPBYTE)val, &sz) == ERROR_SUCCESS
                && (type == REG_SZ || type == REG_EXPAND_SZ) && val[0]) {
                char cand[MAX_PATH];
                if (v == 0) {
                    copy_str(cand, sizeof(cand), val);
                } else {
                    executable_dir_from_cmd(val, cand, sizeof(cand));
                }
                if (check_install_candidate(cand, out_path, out_cap)) {
                    RegCloseKey(hk);
                    return;
                }
            }
        }
        RegCloseKey(hk);
    }
}

static bool read_file_bytes(const char* utf8_path, char** out_buf, size_t* out_len) {
    wchar_t wpath[MAX_PATH];
    if (MultiByteToWideChar(CP_UTF8, 0, utf8_path, -1, wpath, MAX_PATH) == 0) {
        return false;
    }
    HANDLE fh = CreateFileW(wpath, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (fh == INVALID_HANDLE_VALUE) {
        return false;
    }
    LARGE_INTEGER fsize;
    if (!GetFileSizeEx(fh, &fsize) || fsize.QuadPart < 0 || fsize.QuadPart > (8LL << 20)) {
        CloseHandle(fh);
        return false;
    }
    size_t len = (size_t)fsize.QuadPart;
    char* buf = (char*)malloc(len + 1);
    if (!buf) {
        CloseHandle(fh);
        return false;
    }
    DWORD read_bytes = 0;
    size_t total = 0;
    while (total < len) {
        DWORD chunk = (DWORD)(len - total);
        if (!ReadFile(fh, buf + total, chunk, &read_bytes, NULL) || read_bytes == 0) {
            break;
        }
        total += read_bytes;
    }
    CloseHandle(fh);
    buf[total] = '\0';
    *out_buf = buf;
    if (out_len) *out_len = total;
    return true;
}

static void read_settings_layout_name(const char* cfg_text, char* out_name, size_t cap) {
    out_name[0] = '\0';
    if (!cfg_text) return;
    bool in_settings = false;
    const char* p = cfg_text;
    while (*p) {
        const char* nl = strchr(p, '\n');
        size_t line_len = nl ? (size_t)(nl - p) : strlen(p);
        char line[512];
        if (line_len >= sizeof(line)) line_len = sizeof(line) - 1;
        memcpy(line, p, line_len);
        line[line_len] = '\0';
        char* trimmed = trim_span(line);
        size_t tlen = strlen(trimmed);
        if (tlen >= 2 && trimmed[0] == '[' && trimmed[tlen - 1] == ']') {
            in_settings = equals_ci(trimmed, "[Settings]");
        } else if (in_settings) {
            char* eq = strchr(trimmed, '=');
            if (eq) {
                *eq = '\0';
                char* key = trim_span(trimmed);
                char* val = trim_span(eq + 1);
                if (equals_ci(key, "Layout")) {
                    unquote_inplace(val);
                    copy_str(out_name, cap, val);
                    return;
                }
            }
        }
        if (!nl) break;
        p = nl + 1;
    }
}

static bool safe_layout_path(const char* install_path, const char* layout_name, char* out_path, size_t cap) {
    out_path[0] = '\0';
    if (!install_path[0] || !layout_name[0]) return false;
    if (strstr(layout_name, "..") != NULL || strchr(layout_name, ':') != NULL
        || layout_name[0] == '\\' || layout_name[0] == '/') {
        return false;
    }
    _snprintf(out_path, cap, "%s\\Plugins\\Client\\Overlays\\%s", install_path, layout_name);
    out_path[cap - 1] = '\0';
    return true;
}

static void free_line_vec(ovl_line_vec_t* vec) {
    if (!vec) return;
    for (size_t i = 0; i < vec->count; i++) {
        free(vec->lines[i]);
    }
    free(vec->lines);
    vec->lines = NULL;
    vec->count = 0;
    vec->cap = 0;
}

static bool split_lines(const char* text, ovl_line_vec_t* vec) {
    memset(vec, 0, sizeof(*vec));
    const char* p = text;
    while (true) {
        const char* nl = strchr(p, '\n');
        size_t len = nl ? (size_t)(nl - p) : strlen(p);
        if (vec->count == vec->cap) {
            size_t next_cap = vec->cap == 0 ? 64 : vec->cap * 2;
            char** grown = (char**)realloc(vec->lines, next_cap * sizeof(char*));
            if (!grown) return false;
            vec->lines = grown;
            vec->cap = next_cap;
        }
        char* copy = (char*)malloc(len + 1);
        if (!copy) return false;
        memcpy(copy, p, len);
        copy[len] = '\0';
        vec->lines[vec->count++] = copy;
        if (!nl) break;
        p = nl + 1;
    }
    return true;
}

static void parse_overlay(
    const ovl_line_vec_t* vec,
    ovl_layer_t** out_layers,
    size_t* out_layer_count,
    int32_t* out_declared_layers,
    int* out_layers_line
) {
    size_t cap = 16;
    ovl_layer_t* layers = (ovl_layer_t*)calloc(cap, sizeof(ovl_layer_t));
    size_t count = 0;
    int32_t declared = 0;
    int layers_line = -1;
    int cur = -1;
    char section[128] = "";

    for (size_t i = 0; i < vec->count; i++) {
        char buf[1024];
        copy_str(buf, sizeof(buf), vec->lines[i]);
        char* line = trim_span(buf);
        size_t len = strlen(line);
        if (len >= 2 && line[0] == '[' && line[len - 1] == ']') {
            if (cur >= 0) {
                layers[cur].end_line = i;
            }
            line[len - 1] = '\0';
            copy_str(section, sizeof(section), line + 1);
            if (starts_with_ci(section, "Layer") && isdigit((unsigned char)section[5])) {
                int idx = atoi(section + 5);
                if (count == cap) {
                    cap *= 2;
                    layers = (ovl_layer_t*)realloc(layers, cap * sizeof(ovl_layer_t));
                }
                memset(&layers[count], 0, sizeof(ovl_layer_t));
                layers[count].index = idx;
                layers[count].start_line = i;
                layers[count].end_line = vec->count;
                cur = (int)count;
                count++;
            } else {
                cur = -1;
            }
            continue;
        }

        char* eq = strchr(line, '=');
        if (!eq) continue;
        *eq = '\0';
        char* key = trim_span(line);
        char* val = trim_span(eq + 1);
        unquote_inplace(val);

        if (equals_ci(section, "General") && equals_ci(key, "Layers")) {
            declared = atoi(val);
            layers_line = (int)i;
        } else if (cur >= 0) {
            if (equals_ci(key, "Name")) copy_str(layers[cur].name, sizeof(layers[cur].name), val);
            else if (equals_ci(key, "Text")) copy_str(layers[cur].text, sizeof(layers[cur].text), val);
            else if (equals_ci(key, "Size")) layers[cur].size = atoi(val);
            else if (equals_ci(key, "PositionX")) layers[cur].pos_x = atoi(val);
            else if (equals_ci(key, "PositionY")) layers[cur].pos_y = atoi(val);
        }
    }

    *out_layers = layers;
    *out_layer_count = count;
    if (out_declared_layers) *out_declared_layers = declared;
    if (out_layers_line) *out_layers_line = layers_line;
}

static void inspect_loaded_layout(
    const ovl_layer_t* layers,
    size_t count,
    rtss_layout_status_t* status
) {
    status->layer_count = (int32_t)count;
    status->anchor_index = -1;
    copy_str(status->anchor_state, sizeof(status->anchor_state), "missing");

    int exact_count = 0;
    int32_t exact_index = -1;
    int cand_count = 0;
    int32_t cand_index = -1;
    int32_t max_index = -1;

    for (size_t i = 0; i < count; i++) {
        if (layers[i].index > max_index) max_index = layers[i].index;
        if (layers[i].size == 1 && trim_span((char*)layers[i].text)[0] == '\0') {
            cand_count++;
            cand_index = layers[i].index;
            if (equals_ci(layers[i].name, ANCHOR_LAYER_NAME)) {
                exact_count++;
                exact_index = layers[i].index;
            }
        }
    }

    if (exact_count == 1) {
        status->anchor_index = exact_index;
        copy_str(status->anchor_state, sizeof(status->anchor_state),
            (exact_index == max_index) ? "confirmed" : "needs_last");
    } else if (exact_count == 0 && cand_count == 1) {
        status->anchor_index = cand_index;
        copy_str(status->anchor_state, sizeof(status->anchor_state), "candidate");
    }
}

void rtss_layout_inspect(rtss_layout_status_t* out_status) {
    if (!out_status) return;
    memset(out_status, 0, sizeof(*out_status));
    out_status->supported = true;
    out_status->anchor_index = -1;
    copy_str(out_status->anchor_state, sizeof(out_status->anchor_state), "missing");

    find_install_path(out_status->install_path, sizeof(out_status->install_path));
    if (!out_status->install_path[0]) {
        return;
    }
    out_status->installed = true;
    _snprintf(out_status->config_path, sizeof(out_status->config_path),
        "%s\\Plugins\\Client\\OverlayEditor.cfg", out_status->install_path);
    out_status->config_path[sizeof(out_status->config_path) - 1] = '\0';

    char* cfg_text = NULL;
    if (!read_file_bytes(out_status->config_path, &cfg_text, NULL)) {
        return;
    }
    read_settings_layout_name(cfg_text, out_status->layout_name, sizeof(out_status->layout_name));
    free(cfg_text);
    if (!out_status->layout_name[0]) {
        return;
    }

    if (!safe_layout_path(out_status->install_path, out_status->layout_name,
        out_status->layout_path, sizeof(out_status->layout_path))) {
        return;
    }

    char* ovl_text = NULL;
    if (!read_file_bytes(out_status->layout_path, &ovl_text, NULL)) {
        return;
    }

    ovl_line_vec_t vec;
    if (split_lines(ovl_text, &vec)) {
        ovl_layer_t* layers = NULL;
        size_t count = 0;
        parse_overlay(&vec, &layers, &count, NULL, NULL);
        inspect_loaded_layout(layers, count, out_status);
        free(layers);
        free_line_vec(&vec);
    }
    free(ovl_text);
}

static bool write_backup_file(const char* orig_path, const char* data, size_t len, char* out_bak, size_t bak_cap) {
    SYSTEMTIME st;
    GetLocalTime(&st);
    for (int suffix = 1; suffix < 100; suffix++) {
        if (suffix == 1) {
            _snprintf(out_bak, bak_cap, "%s.bak-%04u%02u%02u-%02u%02u%02u",
                orig_path, st.wYear, st.wMonth, st.wDay, st.wHour, st.wMinute, st.wSecond);
        } else {
            _snprintf(out_bak, bak_cap, "%s.bak-%04u%02u%02u-%02u%02u%02u-%d",
                orig_path, st.wYear, st.wMonth, st.wDay, st.wHour, st.wMinute, st.wSecond, suffix);
        }
        out_bak[bak_cap - 1] = '\0';

        wchar_t wbak[MAX_PATH];
        MultiByteToWideChar(CP_UTF8, 0, out_bak, -1, wbak, MAX_PATH);
        HANDLE fh = CreateFileW(wbak, GENERIC_WRITE, 0, NULL, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
        if (fh == INVALID_HANDLE_VALUE) {
            if (GetLastError() == ERROR_FILE_EXISTS) continue;
            return false;
        }
        DWORD written = 0;
        BOOL ok = WriteFile(fh, data, (DWORD)len, &written, NULL) && written == len;
        CloseHandle(fh);
        if (!ok) {
            DeleteFileW(wbak);
            return false;
        }
        return true;
    }
    return false;
}

static bool write_layout_atomic(const char* target_path, const char* data, size_t len) {
    char dir[MAX_PATH];
    copy_str(dir, sizeof(dir), target_path);
    char* slash = strrchr(dir, '\\');
    if (!slash) return false;
    *slash = '\0';

    wchar_t wdir[MAX_PATH], wtmp[MAX_PATH], wdst[MAX_PATH];
    MultiByteToWideChar(CP_UTF8, 0, dir, -1, wdir, MAX_PATH);
    MultiByteToWideChar(CP_UTF8, 0, target_path, -1, wdst, MAX_PATH);
    if (GetTempFileNameW(wdir, L"FCR", 0, wtmp) == 0) {
        return false;
    }
    HANDLE fh = CreateFileW(wtmp, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (fh == INVALID_HANDLE_VALUE) {
        DeleteFileW(wtmp);
        return false;
    }
    DWORD written = 0;
    BOOL ok = WriteFile(fh, data, (DWORD)len, &written, NULL) && written == len;
    FlushFileBuffers(fh);
    CloseHandle(fh);
    if (!ok) {
        DeleteFileW(wtmp);
        return false;
    }
    if (!MoveFileExW(wtmp, wdst, MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DeleteFileW(wtmp);
        return false;
    }
    return true;
}

static void default_anchor_position(const ovl_layer_t* layers, size_t count, int32_t* out_x, int32_t* out_y) {
    int32_t min_y = 0;
    bool has_text = false;
    int32_t best_x = 0;
    int best_count = 0;
    for (size_t i = 0; i < count; i++) {
        char txt[512];
        copy_str(txt, sizeof(txt), layers[i].text);
        if (trim_span(txt)[0] == '\0') continue;
        if (!has_text || layers[i].pos_y < min_y) {
            min_y = layers[i].pos_y;
        }
        has_text = true;
        int c = 0;
        for (size_t j = 0; j < count; j++) {
            if (layers[j].pos_x == layers[i].pos_x) c++;
        }
        if (c > best_count || (c == best_count && abs(layers[i].pos_x) < abs(best_x))) {
            best_count = c;
            best_x = layers[i].pos_x;
        }
    }
    if (!has_text) {
        *out_x = 0;
        *out_y = 1;
    } else {
        *out_x = best_x;
        *out_y = min_y - 1;
    }
}

bool rtss_layout_create_anchor(rtss_layout_status_t* out_status, char* err_buf, size_t err_cap) {
    if (err_buf && err_cap > 0) err_buf[0] = '\0';
    rtss_layout_inspect(out_status);
    if (!out_status->installed || !out_status->layout_path[0]) {
        copy_str(err_buf, err_cap, "未找到 RTSS 安装目录或激活布局");
        return false;
    }
    if (equals_ci(out_status->anchor_state, "confirmed")) {
        return true;
    }

    char* ovl_text = NULL;
    size_t ovl_len = 0;
    if (!read_file_bytes(out_status->layout_path, &ovl_text, &ovl_len)) {
        copy_str(err_buf, err_cap, "读取 RTSS 布局文件失败");
        return false;
    }

    ovl_line_vec_t vec;
    if (!split_lines(ovl_text, &vec)) {
        free(ovl_text);
        copy_str(err_buf, err_cap, "解析 RTSS 布局失败");
        return false;
    }

    ovl_layer_t* layers = NULL;
    size_t count = 0;
    int32_t declared = 0;
    int layers_line = -1;
    parse_overlay(&vec, &layers, &count, &declared, &layers_line);

    if (layers_line < 0) {
        free(layers);
        free_line_vec(&vec);
        free(ovl_text);
        copy_str(err_buf, err_cap, "RTSS 布局中未找到有效的 [General] Layers 配置");
        return false;
    }

    const char* newline = strstr(ovl_text, "\r\n") ? "\r\n" : "\n";
    int32_t max_idx = -1;
    size_t exact_matches = 0;
    size_t cand_matches = 0;
    size_t target_idx = 0;
    bool has_target = false;

    for (size_t i = 0; i < count; i++) {
        if (layers[i].index > max_idx) max_idx = layers[i].index;
        char txt[512];
        copy_str(txt, sizeof(txt), layers[i].text);
        if (layers[i].size == 1 && trim_span(txt)[0] == '\0') {
            cand_matches++;
            if (equals_ci(layers[i].name, ANCHOR_LAYER_NAME)) {
                exact_matches++;
                target_idx = i;
                has_target = true;
            } else if (!has_target) {
                target_idx = i;
            }
        }
    }

    if (exact_matches > 1 || (exact_matches == 0 && cand_matches > 1)) {
        free(layers);
        free_line_vec(&vec);
        free(ovl_text);
        copy_str(err_buf, err_cap, "发现多个 1% 空文字图层，无法安全判断定位图层");
        return false;
    }

    size_t out_cap = ovl_len + 1024;
    char* updated = (char*)malloc(out_cap);
    if (!updated) {
        free(layers);
        free_line_vec(&vec);
        free(ovl_text);
        copy_str(err_buf, err_cap, "内存不足");
        return false;
    }
    updated[0] = '\0';

    if (exact_matches == 1 || cand_matches == 1) {
        size_t target = has_target ? target_idx : target_idx;
        bool contiguous = true;
        for (size_t i = 1; i < count; i++) {
            if (layers[i - 1].end_line != layers[i].start_line) {
                contiguous = false;
                break;
            }
        }
        if (!contiguous) {
            free(updated);
            free(layers);
            free_line_vec(&vec);
            free(ovl_text);
            copy_str(err_buf, err_cap, "RTSS 布局的图层之间包含其他段落，无法安全重排");
            return false;
        }
        size_t first_line = layers[0].start_line;
        size_t last_line = layers[count - 1].end_line;
        for (size_t i = 0; i < first_line; i++) {
            strcat(updated, vec.lines[i]);
            strcat(updated, "\n");
        }
        size_t new_layer_num = 0;
        for (size_t i = 0; i < count; i++) {
            if (i == target) continue;
            char hdr[64];
            bool has_cr = strchr(vec.lines[layers[i].start_line], '\r') != NULL;
            _snprintf(hdr, sizeof(hdr), "[Layer%u]%s\n", (unsigned)new_layer_num++, has_cr ? "\r" : "");
            strcat(updated, hdr);
            for (size_t l = layers[i].start_line + 1; l < layers[i].end_line; l++) {
                strcat(updated, vec.lines[l]);
                strcat(updated, "\n");
            }
        }
        {
            char hdr[64];
            bool has_cr = strchr(vec.lines[layers[target].start_line], '\r') != NULL;
            _snprintf(hdr, sizeof(hdr), "[Layer%u]%s\n", (unsigned)new_layer_num, has_cr ? "\r" : "");
            strcat(updated, hdr);
            bool name_written = false;
            for (size_t l = layers[target].start_line + 1; l < layers[target].end_line; l++) {
                char copy_l[1024];
                copy_str(copy_l, sizeof(copy_l), vec.lines[l]);
                char* eq = strchr(copy_l, '=');
                if (eq) {
                    *eq = '\0';
                }
                if (eq && equals_ci(trim_span(copy_l), "Name")) {
                    char name_line[128];
                    _snprintf(name_line, sizeof(name_line), "Name=%s%s\n", ANCHOR_LAYER_NAME, has_cr ? "\r" : "");
                    strcat(updated, name_line);
                    name_written = true;
                } else {
                    if (!name_written && !eq) {
                        char name_line[128];
                        _snprintf(name_line, sizeof(name_line), "Name=%s%s\n", ANCHOR_LAYER_NAME, has_cr ? "\r" : "");
                        strcat(updated, name_line);
                        name_written = true;
                    }
                    strcat(updated, vec.lines[l]);
                    strcat(updated, "\n");
                }
            }
            if (!name_written) {
                char name_line[128];
                _snprintf(name_line, sizeof(name_line), "Name=%s%s\n", ANCHOR_LAYER_NAME, has_cr ? "\r" : "");
                strcat(updated, name_line);
            }
        }
        for (size_t i = last_line; i < vec.count; i++) {
            strcat(updated, vec.lines[i]);
            if (i + 1 < vec.count) strcat(updated, "\n");
        }
    } else {
        int32_t new_index = max_idx + 1;
        if (declared > new_index) new_index = declared;
        int32_t px = 0, py = 1;
        default_anchor_position(layers, count, &px, &py);
        for (size_t i = 0; i < vec.count; i++) {
            if ((int)i == layers_line) {
                bool has_cr = strchr(vec.lines[i], '\r') != NULL;
                char line_buf[64];
                _snprintf(line_buf, sizeof(line_buf), "Layers=%d%s", (int)(new_index + 1), has_cr ? "\r" : "");
                strcat(updated, line_buf);
            } else {
                strcat(updated, vec.lines[i]);
            }
            if (i + 1 < vec.count) strcat(updated, "\n");
        }
        size_t cur_len = strlen(updated);
        while (cur_len > 0 && (updated[cur_len - 1] == '\r' || updated[cur_len - 1] == '\n')) {
            updated[--cur_len] = '\0';
        }
        char block[512];
        _snprintf(block, sizeof(block),
            "%s[Layer%d]%sName=%s%sText=%sPositionX=%d%sPositionY=%d%sExtentX=0%sExtentY=0%sExtentOrigin=0%sSize=1%s",
            newline, (int)new_index, newline, ANCHOR_LAYER_NAME, newline,
            newline, (int)px, newline, (int)py, newline,
            newline, newline, newline, newline);
        strcat(updated, block);
    }

    char bak_path[MAX_PATH] = "";
    if (!write_backup_file(out_status->layout_path, ovl_text, ovl_len, bak_path, sizeof(bak_path))) {
        free(updated);
        free(layers);
        free_line_vec(&vec);
        free(ovl_text);
        copy_str(err_buf, err_cap, "备份 RTSS 布局失败");
        return false;
    }

    if (!write_layout_atomic(out_status->layout_path, updated, strlen(updated))) {
        free(updated);
        free(layers);
        free_line_vec(&vec);
        free(ovl_text);
        copy_str(err_buf, err_cap, "写入 RTSS 布局失败");
        return false;
    }

    free(updated);
    free(layers);
    free_line_vec(&vec);
    free(ovl_text);

    rtss_layout_inspect(out_status);
    copy_str(out_status->backup_path, sizeof(out_status->backup_path), bak_path);
    return true;
}
