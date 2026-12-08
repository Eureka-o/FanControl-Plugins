# HKC F50 Pro Device Driver (`driver-hkc-f50pro`)

Official external Lua HID driver for the **HKC F50 Pro** cooler.

## Hardware Profile
- **Transport**: USB HID (`VID=0x4348`, `PID=0xF500`, `UsagePage=0xFF00`, `Usage=0x0001`; bootloader `PID=0xF501` excluded)
- **Control Domain**: `percent_1000` (`0` = stop, `200..1000` = `20.0%..100.0%` linear PWM)
- **Telemetry Domain**: Real physical `RPM` + `BL / APP` firmware version via `GetInputReport(0x02)`
- **Features**: Smart Start/Stop (`bit0`), independent Shutdown Delay Off (`bit1`: Off / 10s / 30s / 60s), sleep/resume handling, stall detection under Core arbitration.

## Packaging
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1
```
