# FanControl 官方主题目录 (`themes/`)

本目录存放 **FanControl** 官方扩展主题的源码、样式表与本地静态资源（对应在线主题库中的 `themes[]`）。

## 主题列表

| ID | 名称 | 明暗基底 (`base`) | 当前版本 | 说明 |
| --- | --- | --- | --- | --- |
| [`cyberpunk2077`](cyberpunk2077) | Cyberpunk 2077 | `dark` | `1.2.1` | Dark Night City theme with cyberpunk yellow, cyan HUD lines, magenta glitch accents, and an embedded portable hero image. |
| [`doro`](doro) | Doro | `light` | `1.2.0` | Doro pearl bridal theme with ivory surfaces, champagne accents, and soft lavender details. |
| [`dune`](dune) | 沙丘 | `dark` | `1.0.10` | A dark premium Dune-inspired theme with a continuous desert curtain, transparent glass surfaces, bronze edges, and flowing-sand progress bars. |
| [`fancontrol-classic`](fancontrol-classic) | FanControl Classic | `light` | `2.3.0` | FanControl 的冰川科技高级主题，采用凌波丽轻机甲幕布与统一玻璃组件。 |
| [`maodie`](maodie) | 耄耋 | `light` | `1.2.0` | 奶油棕色的耄耋主题，沿用小八主题结构，使用透明猫图与低对比撕裂痕浮动元素。 |
| [`miku-01`](miku-01) | Hatsune Miku / Digital Stage | `light` | `1.3.12` | A digital-stage Miku theme with a local rounded Xiaolai UI font, translucent surfaces, and quiet interaction feedback. |
| [`shinchan`](shinchan) | 蜡笔小新 | `light` | `1.0.11` | 蜡笔小新主题。使用暖奶油底色、红黄蓝蜡笔配色、本地插画和幕布资源，保持便携与兼容。 |
| [`xiaoba`](xiaoba) | 小八 | `light` | `1.2.0` | 蓝白小八主题，使用柔和蓝白配色、圆润纹理与右侧主题插画。 |
| [`xiaoba-deluxe`](xiaoba-deluxe) | 小八 Plus | `light` | `1.0.15` | 小八升级版主题。保留蓝白角色气质，使用更柔和的纸感层级、贴纸装饰和本地可携带素材。 |

## 使用与本地测试

- **软件内获取**：在 FanControl「系统设置 -> 界面主题 -> 主题管理」中直接浏览安装或拉取更新。
- **本地打包测试**：使用根目录打包工具生成标准 `.zip` 主题包，并在「导入本地包 (.zip)」或主题目录中直接测试热加载效果：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\pack-package.ps1 -SourceDir themes\<theme-id> -OutDir dist\packages
```

- **制作自定义主题**：请先阅读 [主题 DIY 完整指南](../docs/theme-diy-guide.md)，并从 [主题模板 (`Basic` / `Advanced`)](../docs/theme-template/README.md) 复制起步目录。
- **质量与字体校验**：

```powershell
node --test tests/themes.test.mjs tests/theme-font-coverage.test.mjs
python -X utf8 tools/extract_ui_corpus.py --verify
```
