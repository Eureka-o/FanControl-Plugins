#ifndef FANCONTROL_PLUGIN_ABI_H
#define FANCONTROL_PLUGIN_ABI_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define FC_PLUGIN_ABI_VERSION 1u

#ifdef _WIN32
#define FC_PLUGIN_EXPORT __declspec(dllexport)
#else
#define FC_PLUGIN_EXPORT __attribute__((visibility("default")))
#endif

/*
 * Required: returns FC_PLUGIN_ABI_VERSION (1).
 */
FC_PLUGIN_EXPORT uint32_t fc_plugin_abi_version(void);

/*
 * Required: initializes the plugin with its initial JSON settings string (UTF-8, NUL-terminated).
 * Returns 0 on success, non-zero on initialization failure.
 */
FC_PLUGIN_EXPORT int32_t fc_plugin_init(const char* config_json_utf8);

/*
 * Optional: receives cooler fan speed updates.
 * is_percent: 0 = RPM, 1 = percent (0-100)
 * connected:  0 = disconnected, 1 = connected
 */
FC_PLUGIN_EXPORT void fc_plugin_on_fan_data(uint32_t rpm, uint32_t is_percent, uint32_t connected);

/*
 * Optional: handles synchronous host or frontend JSON RPC calls.
 * Returns number of UTF-8 bytes written to out_buf (>= 0, excluding NUL), or negative error code.
 */
FC_PLUGIN_EXPORT int32_t fc_plugin_invoke(
    const char* method_utf8,
    const char* payload_json_utf8,
    char* out_buf,
    uint32_t out_cap
);

/*
 * Optional (recommended): flushes state and releases handles during Core shutdown.
 */
FC_PLUGIN_EXPORT void fc_plugin_shutdown(void);

#ifdef __cplusplus
}
#endif

#endif /* FANCONTROL_PLUGIN_ABI_H */
