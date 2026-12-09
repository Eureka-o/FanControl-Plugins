# FanControl External Device Drivers

Driver source packages live under `drivers/<driver-id>/` in this repository. FanControl installs them in `<installDir>/device-drivers/`, separate from functional plugins in `plugins/` and PawnIO components in `drivers/PawnIO/`.

## Recommended Runtime: `lua-driver` (Host API v1)
For standard USB HID (and future BLE / Serial / WiFi) coolers, submit a pure-text Lua driver package (~3–5 KB, zero extra processes, sandboxed inside Core):

- `plugin.json`: Driver metadata, hardware fingerprint (`driver.hardwareMatch`), control/telemetry units (`percent_1000` / `percent` / `rpm`), capabilities (e.g. `["hid", "read", "setSpeed"]`), and optional declarative `settings`.
- `driver.lua`: Protocol codec returning a module table with `connect`, `disconnect`, `set_target`, `keepalive` (optional), `poll_telemetry`, `apply_settings` (optional), `on_power_event` (optional), and `health_check` (optional).
- `build.ps1`: Copies manifest + script and invokes `scripts/pack-package.ps1`.

See [`driver-hkc-f50pro`](driver-hkc-f50pro/) as the official reference implementation.

## Fallback Runtime: `sidecar`
For hardware requiring OS-level non-stream interfaces (WMI/ACPI, vendor SDKs, or transports not yet exposed by Core's Lua Host API), submit source code for a `sidecar` driver built via CI.
