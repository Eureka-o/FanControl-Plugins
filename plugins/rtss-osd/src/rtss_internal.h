#ifndef RTSS_INTERNAL_H
#define RTSS_INTERNAL_H

#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0601
#endif

#include <windows.h>
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>

typedef struct rtss_config {
    bool osd_active;
    uint32_t update_interval_ms;
    bool custom_position;
    int32_t position_x;
    int32_t position_y;
} rtss_config_t;

typedef struct rtss_status_snapshot {
    bool osd_active;
    bool rtss_connected;
    uint32_t update_interval_ms;
    bool custom_position;
    int32_t position_x;
    int32_t position_y;
    bool has_last_speed;
    uint32_t last_speed;
    bool last_is_percent;
} rtss_status_snapshot_t;

typedef struct rtss_layout_status {
    bool supported;
    bool installed;
    char install_path[MAX_PATH];
    char config_path[MAX_PATH];
    char layout_path[MAX_PATH];
    char layout_name[256];
    char backup_path[MAX_PATH];
    char anchor_state[32];
    int32_t anchor_index;
    int32_t layer_count;
} rtss_layout_status_t;

void rtss_shm_init(const rtss_config_t* cfg);
void rtss_shm_configure(const rtss_config_t* cfg);
void rtss_shm_set_position(bool custom_position, int32_t x, int32_t y);
void rtss_shm_on_fan_data(uint32_t speed, bool is_percent, bool connected);
void rtss_shm_get_status(rtss_status_snapshot_t* out_status);
void rtss_shm_shutdown(void);

void rtss_layout_inspect(rtss_layout_status_t* out_status);
bool rtss_layout_create_anchor(rtss_layout_status_t* out_status, char* err_buf, size_t err_cap);

#endif /* RTSS_INTERNAL_H */
