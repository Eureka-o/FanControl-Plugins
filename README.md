# FanControl Official Marketplace (`FanControl-Plugins`)

Official catalog, schemas, C ABI header, and packaging tools for **FanControl** plugins and themes.

## Directory Layout

- `catalog.json` — Official index fetched by FanControl (`schemaVersion: 1`).
- `schemas/` — JSON Schemas for `catalog.json` and per-package `plugin.json`.
- `sdk/inproc-c/fancontrol_plugin_abi.h` — C ABI v1 header for lightweight `inproc-dll` plugins.
- `scripts/pack-package.ps1` — Validates a plugin or theme directory, builds a release `.zip`, and prints SHA256 + byte size.
- `plugins/` — Official plugin sources/packaging metadata.
- `themes/` — Official downloadable theme sources/packaging metadata.
- `examples/catalog.sample.json` — Reference catalog entries for `inproc-dll`, `sidecar`, and `theme`.

## Runtime Categories

1. **`inproc-dll`** (In-process C ABI v1 DLL): Lightweight native Windows DLL loaded into `FanControl Core.exe` on startup. Installing, updating, toggling, or uninstalling requires restarting Core.
2. **`sidecar`** (Out-of-process `.exe`): Independent executable managed over `stdin`/`stdout` JSON Lines v1 with Windows Job Object lifetime binding and suspend/resume hooks. Supports live start/stop without Core restart.
3. **`frontend-only`**: Frontend UI extension loaded lazily via `/plugin-assets/<id>/...`.
4. **Themes** (`themes[]`): Hot-installable `theme.json` + `theme.css` + asset bundles applied without restart.

## Release Workflow

1. Run `pwsh -File scripts/pack-package.ps1 -SourceDir <dir> -OutDir <out>` (or Windows PowerShell 5.1).
2. Upload the generated `.zip` to GitHub Releases.
3. Update `catalog.json` with the exact `downloadUrl`, lowercase `sha256`, and byte `size`.
