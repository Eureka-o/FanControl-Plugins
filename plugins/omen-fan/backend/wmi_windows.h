#ifndef OMEN_WMI_WINDOWS_H
#define OMEN_WMI_WINDOWS_H

#include <stdint.h>

typedef struct omen_wmi_probe_result {
    int32_t ok;
    uint32_t bios_return_code;
    char category[64];
    char message[256];
    uint8_t design_data[128];
    uint8_t fan_state[128];
    uint8_t fan_types[128];
    uint8_t current_levels[128];
    uint8_t fan_table[128];
} omen_wmi_probe_result_t;

typedef struct omen_wmi_cmd_result {
    int32_t ok;
    uint32_t bios_return_code;
    char category[64];
    char message[256];
    uint8_t out_data[128];
} omen_wmi_cmd_result_t;

typedef struct omen_ogh_scan_result {
    int32_t installed;
    int32_t running;
    char services[512];
    char processes[512];
    char tuning_tools[256];
} omen_ogh_scan_result_t;

int32_t omen_wmi_probe(omen_wmi_probe_result_t* out);
int32_t omen_wmi_invoke(uint32_t command_type, const uint8_t* payload, uint32_t payload_len, omen_wmi_cmd_result_t* out);
int32_t omen_wmi_invoke_ex(uint32_t command, uint32_t command_type, const uint8_t* payload, uint32_t payload_len, omen_wmi_cmd_result_t* out);
int32_t omen_detect_ogh(omen_ogh_scan_result_t* out);

#endif /* OMEN_WMI_WINDOWS_H */
