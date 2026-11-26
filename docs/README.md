# FanControl 插件与主题文档索引 (`docs/`)

本目录汇集 **FanControl** 扩展主题制作文档、模板套件与插件开发规范。

## 主题制作

- [**主题 DIY 完整指南（Markdown）**](theme-diy-guide.md) — 主题包文件结构、`theme.json` 字段、CSS 作用域、`glacier-*` / `data-theme-*` 页面与组件钩子、字体子集工具与发布验收规则。
- [**主题 DIY 指导（PDF 版）**](主题DIY指导.pdf) — 便于离线阅读与打印的 PDF 版本（源码位于 [theme-diy-guide-latex/](theme-diy-guide-latex/)）。
- [**主题起步模板 (`theme-template/`)**](theme-template/README.md)
  - [Basic 基础模板](theme-template/basic/README.md)：仅修改配色、背景与基础组件外观，轻量易维护。
  - [Advanced 高级模板](theme-template/advanced/README.md)：包含本地 WebP 幕布与插画、SVG 装饰、WOFF2 字体子集及全页钩子示例。

## 插件开发

- [**插件开发与打包指南**](plugin-dev-guide.md) — 介绍 `inproc-dll`、`sidecar`、`frontend-only` 三类运行时、`plugin.json` 清单、`FanControlPluginHost` 前端接入及 `.zip` 打包流程。
- **配套接口与约束**：
  - [C ABI v1 头文件](../sdk/inproc-c/fancontrol_plugin_abi.h)
  - [plugin.json Schema](../schemas/plugin-manifest.schema.json)
  - [catalog.json Schema](../schemas/catalog.schema.json) · [示例索引](../examples/catalog.sample.json)
