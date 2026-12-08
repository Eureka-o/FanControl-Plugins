# FanControl 插件、设备驱动与主题仓库 (`FanControl-Plugins`)

本仓库统一管理 **FanControl** 的功能插件、外置设备驱动、扩展主题包、制作规范与模板，以及打包和校验工具（对应目录索引 `catalog.json`，`schemaVersion: 1`，顶层按 `plugins` / `drivers` / `themes` 独立分组）。

> **Official Plugins, Device Drivers & Themes Repository** for [FanControlPortable](https://github.com/Eureka-o/FanControlPortable): plugin packages, external Lua/sidecar cooler drivers, UI themes, DIY guides, C ABI SDK, JSON schemas, and packaging/verification tools.

## 目录结构 / Directory Layout

```text
FanControl-Plugins/
├─ catalog.json                  # 官方目录索引 (schemaVersion: 1 · plugins / drivers / themes 独立分组)
├─ plugins/                      # 官方功能插件源码与打包清单 ([说明](plugins/README.md))
│  ├─ rtss-osd/                  # RTSS OSD (inproc-dll · settings-panel)
│  └─ omen-fan/                  # HP OMEN (sidecar · sidebar-page)
├─ drivers/                      # 外置设备驱动源码与打包清单 ([说明](drivers/README.md))
│  └─ driver-hkc-f50pro/         # HKC F50 Pro (lua-driver · HID 0.1% PWM / RPM)
├─ themes/                       # 官方可下载主题源码与资源 ([说明](themes/README.md))
├─ docs/                         # 主题制作说明、模板与插件开发指南 ([文档索引](docs/README.md))
│  ├─ theme-diy-guide.md         # 主题 DIY 完整指南 (Markdown)
│  ├─ 主题DIY指导.pdf            # 主题 DIY 完整指南 (PDF)
│  ├─ theme-diy-guide-latex/     # 指南 LaTeX 源码
│  ├─ theme-template/            # Basic / Advanced 主题起步模板
│  └─ plugin-dev-guide.md        # 插件开发与打包指南
├─ sdk/inproc-c/                 # 进程内插件 C ABI v1 头文件 (fancontrol_plugin_abi.h)
├─ schemas/                      # catalog.json 与 plugin.json 的 JSON Schema
├─ scripts/                      # 构建与打包脚本 (build-all.ps1 / pack-package.ps1)
├─ tools/                        # UI 字体语料提取、覆盖率校验与 WOFF2 子集脚本
├─ tests/                        # 主题契约与字体覆盖率测试
└─ examples/                     # catalog.sample.json 结构示例
```

## 插件一览 / Official Plugins

| ID | 名称 | 运行形态 (`runtime`) | 界面位置 (`uiSlot`) | 当前版本 | 说明 | 目录 |
| --- | --- | --- | --- | --- | --- | --- |
| `rtss-osd` | RTSS OSD | `inproc-dll` | `settings-panel` | `1.0.0` | 在 RivaTuner Statistics Server OSD 中显示散热器风扇转速与位置锚点控制 | [plugins/rtss-osd](plugins/rtss-osd) |
| `omen-fan` | HP OMEN | `sidecar` | `sidebar-page` | `1.1.0` | HP OMEN 笔记本双风扇曲线、性能模式、GPU/CPU 功耗、电池养护、屏幕加速与 OMEN Gaming Hub 兼容控制插件 | [plugins/omen-fan](plugins/omen-fan) |

详细构建方式与运行时分类见 [插件目录说明](plugins/README.md) 与 [插件开发与打包指南](docs/plugin-dev-guide.md)。

## 设备驱动一览 / Official Device Drivers

外置设备驱动独立存放于 `drivers/` 目录并在 `catalog.json` 中归入顶层 `drivers` 分组，与功能插件目录（`plugins/`）完全隔离，不会被插件市场检索或加载。

| ID | 设备名称 | 运行形态 (`runtime`) | 传输方式 (`transport`) | 当前版本 | 说明 | 目录 |
| --- | --- | --- | --- | --- | --- | --- |
| `driver-hkc-f50pro` | HKC F50 Pro | `lua-driver` | `hid` | `1.0.0` | HKC F50 Pro 散热器外置 HID 驱动（支持 0.1% PWM 控速、真实 RPM 转速回读、0% 停转、20% 起转保护、智能启停与关机延时） | [drivers/driver-hkc-f50pro](drivers/driver-hkc-f50pro) |

新设备驱动编写、调试与提交流程见 [设备驱动目录说明](drivers/README.md)。

## 主题一览 / Official Themes

| ID | 名称 | 明暗基底 (`base`) | 当前版本 | 说明 | 目录 |
| --- | --- | --- | --- | --- | --- |
| `cyberpunk2077` | Cyberpunk 2077 | `dark` | `1.2.1` | Dark Night City theme with cyberpunk yellow, cyan HUD lines, magenta glitch accents, and an embedded portable hero image. | [themes/cyberpunk2077](themes/cyberpunk2077) |
| `doro` | Doro | `light` | `1.2.0` | Doro pearl bridal theme with ivory surfaces, champagne accents, and soft lavender details. | [themes/doro](themes/doro) |
| `dune` | 沙丘 | `dark` | `1.0.10` | A dark premium Dune-inspired theme with a continuous desert curtain, transparent glass surfaces, bronze edges, and flowing-sand progress bars. | [themes/dune](themes/dune) |
| `fancontrol-classic` | FanControl Classic | `light` | `2.3.0` | FanControl 的冰川科技高级主题，采用凌波丽轻机甲幕布与统一玻璃组件。 | [themes/fancontrol-classic](themes/fancontrol-classic) |
| `maodie` | 耄耋 | `light` | `1.2.0` | 奶油棕色的耄耋主题，沿用小八主题结构，使用透明猫图与低对比撕裂痕浮动元素。 | [themes/maodie](themes/maodie) |
| `miku-01` | Hatsune Miku / Digital Stage | `light` | `1.3.12` | A digital-stage Miku theme with a local rounded Xiaolai UI font, translucent surfaces, and quiet interaction feedback. | [themes/miku-01](themes/miku-01) |
| `shinchan` | 蜡笔小新 | `light` | `1.0.11` | 蜡笔小新主题。使用暖奶油底色、红黄蓝蜡笔配色、本地插画和幕布资源，保持便携与兼容。 | [themes/shinchan](themes/shinchan) |
| `xiaoba` | 小八 | `light` | `1.2.0` | 蓝白小八主题，使用柔和蓝白配色、圆润纹理与右侧主题插画。 | [themes/xiaoba](themes/xiaoba) |
| `xiaoba-deluxe` | 小八 Plus | `light` | `1.0.15` | 小八升级版主题。保留蓝白角色气质，使用更柔和的纸感层级、贴纸装饰和本地可携带素材。 | [themes/xiaoba-deluxe](themes/xiaoba-deluxe) |

更多本地安装方式与主题列表见 [主题目录说明](themes/README.md)。

## 制作文档与模板 / Guides & Templates

- **主题 DIY 完整指南**：[Markdown 在线阅读](docs/theme-diy-guide.md) · [PDF 下载版](docs/主题DIY指导.pdf) · [LaTeX 源码](docs/theme-diy-guide-latex/theme-diy-guide.tex)
- **主题起步模板**：[Basic / Advanced 模板说明](docs/theme-template/README.md)（包含 [Basic 基础版](docs/theme-template/basic/README.md) 与 [Advanced 高级版](docs/theme-template/advanced/README.md)）
- **插件开发与打包**：[插件开发与打包指南](docs/plugin-dev-guide.md) · [C ABI v1 头文件](sdk/inproc-c/fancontrol_plugin_abi.h) · [Schema 约束](schemas/)
- **文档总目录**：[docs/README.md](docs/README.md)

## 本地校验与打包 / Validation & Release

```powershell
# 1) 构建并打包全部插件与主题至 dist/packages/（生成 dist/catalog.local.json）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-all.ps1

# 2) 单独打包指定插件或主题目录，并输出 SHA256 与字节大小
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\pack-package.ps1 -SourceDir <dir> -OutDir dist\packages

# 3) 运行主题契约与字体覆盖率测试
node --test tests/themes.test.mjs tests/theme-font-coverage.test.mjs
python -X utf8 tools/extract_ui_corpus.py --verify
```

发布新版包时，将生成在 `dist/packages/` 中的 `.zip` 上传至 GitHub Releases，并在 `catalog.json` 中同步更新准确的 `downloadUrl`、小写 `sha256` 与 `size`。
