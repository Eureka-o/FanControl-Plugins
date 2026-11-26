# FanControl 插件开发与打包指南

本文介绍如何为 **FanControl** 开发、清单化、前端接入并打包分发扩展插件（结构约束以 `schemas/plugin-manifest.schema.json`、`schemas/catalog.schema.json` 与 `sdk/inproc-c/fancontrol_plugin_abi.h` 为准）。

## 1. 运行形态与界面插槽

### 运行形态 (`runtime`)

1. **`inproc-dll`**：Windows C ABI v1 动态链接库，由 `FanControl Core.exe` 在启动时加载；安装、更新、启用/停用或卸载均需重启核心生效（如 [rtss-osd](../plugins/rtss-osd)）。
2. **`sidecar`**：独立后台可执行文件（`.exe`），由核心拉起并以独立进程运行，支持免重启热启停与日志查看（如 [omen-fan](../plugins/omen-fan)）。
3. **`frontend-only`**：仅含前端脚本/样式资产的界面扩展，无需后台可执行文件。

### 界面插槽 (`uiSlot`)

- **`settings-panel`**：在「插件管理」卡片下以可展开设置面板呈现（支持通过 `window.FanControlPluginHost.registerSettingsPanel` 注册自定义 UI，或通过 `plugin.json` 的 `settings[]` 自动渲染声明式配置项）。
- **`sidebar-page`**：在应用左侧边栏注册独立扩展页面（需设置 `frontend` 入口并注册页面组件）。
- **`none`**：纯后台插件，不展示独立界面，可使用 `settings[]` 或无界面运行。

## 2. 清单结构 (`plugin.json`)

必需字段：`id`、`name`、`version`、`platform`、`protocolVersion`（详见 [schemas/plugin-manifest.schema.json](../schemas/plugin-manifest.schema.json)）：

- `id`：匹配 `^[a-z0-9][a-z0-9-]{0,63}$`，与插件目录名一致。
- `runtime`：`inproc-dll` | `sidecar` | `frontend-only`。
- `uiSlot`：`sidebar-page` | `settings-panel` | `none`。
- `backend` / `frontend` / `style` / `icon`：均为相对插件根目录的路径（如 `bin/rtss-osd.dll`、`ui/index.js`、`ui/index.css`、`ui/assets/omen.png` 或图标名）。
- `hostApiVersion`：前端扩展接口版本（当前为 `1`）。
- `capabilities`：声明能力标签（如 `status`、`fan-control`、`fan-telemetry`、`osd`、`power-control`）。
- `settings`：可选声明式配置数组，支持 `boolean`、`string`、`number`、`select` 四种类型。

## 3. 进程内插件 C ABI v1

`inproc-dll` 插件包含 [sdk/inproc-c/fancontrol_plugin_abi.h](../sdk/inproc-c/fancontrol_plugin_abi.h)，需导出：

- **必需导出**：
  - `uint32_t fc_plugin_abi_version(void)` — 返回 `FC_PLUGIN_ABI_VERSION`（`1`）。
  - `int32_t fc_plugin_init(const char* config_json_utf8)` — 使用 UTF-8 JSON 配置初始化，返回 `0` 表示成功。
- **可选导出**：
  - `void fc_plugin_on_fan_data(uint32_t rpm, uint32_t is_percent, uint32_t connected)` — 接收实时风扇转速/百分比与连接状态回调。
  - `int32_t fc_plugin_invoke(const char* method_utf8, const char* payload_json_utf8, char* out_buf, uint32_t out_cap)` — 同步处理宿主或前端的 JSON RPC 调用，返回写入 `out_buf` 的 UTF-8 字节数（失败返回负值）。
  - `void fc_plugin_shutdown(void)` — 核心退出前刷新状态并释放句柄。

## 4. 前端 UI 接入要点

当 `plugin.json` 配置了 `frontend` 时，GUI 会按需加载对应脚本，通过全局变量 `window.FanControlPluginHost`（`version === 1`）挂载原生风格 UI：

- 可使用宿主的 `React`、`ui`（`Button`、`Badge`、`Select`、`ToggleSwitch`、`Dialog` 等）及 `icons`。
- 禁止使用 `eval` 或 `new Function`。
- 通过 `host.locale.current()` 与 `host.locale.subscribe(...)` 响应应用语言切换；通过 `host.invoke(method, payload)` 与后端通信。

完整示例可参考：
- Settings 面板插件：[plugins/rtss-osd/ui/index.js](../plugins/rtss-osd/ui/index.js)
- Sidebar 独立页插件：[plugins/omen-fan/ui/index.js](../plugins/omen-fan/ui/index.js)

## 5. 打包与目录索引 (`catalog.json`)

所有插件和主题包目录均由 [scripts/pack-package.ps1](../scripts/pack-package.ps1) 校验清单并打包为 `.zip`（保证文件条目采用 `/` 正斜杠分隔），并输出 `Sha256` 与 `Size`：

```powershell
# 打包指定插件或主题目录
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\pack-package.ps1 -SourceDir <plugin-dir> -OutDir dist\packages

# 构建全部官方插件与主题并生成 dist/catalog.local.json
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1
```

在 `catalog.json` 中登记插件时，需满足 [schemas/catalog.schema.json](../schemas/catalog.schema.json) 的必需字段（含 `downloadUrl`、小写 64 位 `sha256`、`size` 及 `restartRequired`），也可对照 [examples/catalog.sample.json](../examples/catalog.sample.json)。
