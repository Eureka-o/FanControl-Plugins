# FanControl 官方插件目录 (`plugins/`)

本目录存放 **FanControl** 官方插件的源码、清单（`plugin.json`）与构建脚本。

## 插件列表

| ID | 名称 | 运行形态 (`runtime`) | 界面插槽 (`uiSlot`) | 当前版本 | 说明 | 构建脚本 |
| --- | --- | --- | --- | --- | --- | --- |
| `rtss-osd` | RTSS OSD | `inproc-dll` | `settings-panel` | `1.0.0` | 在 RivaTuner Statistics Server OSD 中显示散热器风扇转速与位置锚点控制 | [rtss-osd/build.ps1](rtss-osd/build.ps1) |
| `omen-fan` | HP OMEN | `sidecar` | `sidebar-page` | `1.1.0` | HP OMEN 笔记本双风扇曲线、性能模式、GPU/CPU 功耗、电池养护、屏幕加速与 OMEN Gaming Hub 兼容控制插件 | [omen-fan/build.ps1](omen-fan/build.ps1) |

## 运行形态说明

- **`inproc-dll`**：实现 [fancontrol_plugin_abi.h](../sdk/inproc-c/fancontrol_plugin_abi.h) C ABI v1 导出的 Windows DLL，随 `FanControl Core.exe` 启动加载；安装、更新、启停或卸载需重启核心生效。
- **`sidecar`**：独立 `.exe` 进程，通过 `stdin`/`stdout` JSON Lines v1 协议与宿主通信，支持热启停、日志查看与进程级隔离。
- **`frontend-only`**：仅含前端脚本/样式的轻量扩展，由 GUI 通过 `/plugin-assets/<id>/...` 懒加载。

## 单独构建与调试

```powershell
# 打包单个插件至 dist/packages/
powershell -NoProfile -ExecutionPolicy Bypass -File plugins\rtss-osd\build.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File plugins\omen-fan\build.ps1
```

插件清单元数据约束、C ABI 接口与打包流程详见 [插件开发与打包指南](../docs/plugin-dev-guide.md)。
