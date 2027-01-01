# DSH UI Enhancement — 1.6.0

作者：shuoli-roy · 仓库：https://github.com/shuoli-roy/dsh-ui-enhancement · 许可证：MIT

DSH UI Enhancement 是 DeepSeek Harness 的界面定制与桌面伴侣插件：提供 VS Code、JetBrains 和 Zed 主题工作室、带提示音的 DSH 桌面宠物、内置首页鲸鱼墨色与装饰、WSL 文件链接开关，以及原生 GitHub 更新。它基于 zxbc 的 dsh-vscode-themes2。

## 安装

1. 打开左侧 **Plugins → Add plugin**。
2. 推荐安装固定到完整 40 位提交的 Git 地址：
   `git+https://github.com/shuoli-roy/dsh-ui-enhancement.git#<完整40位提交>`
   仓库各 Release 页面会提供带实际完整提交 SHA 的地址。
3. 也可以从 **Releases** 下载 `.tgz`，通过同一入口安装。Git 安装的副本可在插件页一键更新；`.tgz` 和 Release 副本需要手动更新。

上一版 1.5.1 使用旧的“设置 → 插件设置”枢纽，包名相同。用 1.6.0 替换前，请结束活动工作并备份 DSH profile。不要同时启用两个副本。已有主题、宠物、提示音和诊断偏好会保留其 `dsh.vscodeThemes.*` 与 `dsh.uiEnhancement.*` 存储键；以前安装的主题仍显示在“已导入”中。引用旧设置 section 或旧模块名的 profile 覆盖项，可能需要按新的 Plugins 页注册方式核对。这不是经过保证的一键配置迁移。

## 设置与功能

在左侧打开 **Plugins → DSH UI Enhancement**。它没有单独的 Settings 对话框页：插件页的 **Settings** 标签包含主面板，`ui-enhancement` 组件行的 **Configure** 也会打开同一主题与宠物面板。插件页包含更新面板、主题工作室、宠物与提示音设置，以及 WSL 文件链接面板。不再使用原来的“设置 → 插件设置”枢纽。

- **主题工作室**：内置和本地导入的 VS Code、JetBrains、Zed 配色，可实时预览、一键应用并持久保存选择。可导入 VS Code 主题 JSON、JetBrains `*.theme.json` / `*.icls` 和 Zed 主题 JSON。主题工作室仅使用本地来源：旧的 VS Code Marketplace 桥接和更新检查已移除；原先安装的配色仍显示在“已导入”中，旧收藏/移除列表会原样保留但不再读取。
- **DSH 宠物与提示音**：五状态像素鲸鱼，反映会话活动，可拖动位置，可配置大小、气泡方向和注意/完成提示音（28 个内置开源音效）。可选的透明、置顶 Windows 伴侣窗口（WebView2）会在 DSH 最小化或失去焦点时显示同一宠物；它需要 Windows 宿主。内置首页鲸鱼墨色与装饰保留。
- **WSL 文件链接**：在 Windows Desktop 上默认开启；当会话未提供发行版时，默认使用 Ubuntu；开关和发行版均可在此修改。它只对 WSL 会话（UNC 工作区、`standard-wsl` preset 或 `relay-codex` preset）生效，会把 Markdown 和工具文件链接中的 Linux 绝对路径（`/home/...`、`/root/...` 等）映射为 `//wsl.localhost/<distro>/...`，并把 `/mnt/c/...` 映射为 `C:/...`，让 Windows 上的 DSH 预览可以读取。相对路径、已有 UNC 路径和 Windows 盘符路径不改写，不安全路径也保持原样。关闭开关后恢复 DSH 原始行为。旧的失败预览标签需要重新点击链接。它只修复文件预览/打开，不涉及写文件、图片 API 读取或“在应用中打开”等旁路。它不是安全沙箱，请只打开可信链接。仅 Windows Desktop 生效。

## 更新

插件页会读取本仓库公开的 GitHub 标签，显示当前版本和最新发布；点击 **重新检查** 刷新。存在较新的稳定发布且 DSH 确认当前副本来自预期 Git 仓库时，会出现 **更新到 vX** 按钮。DSH 原生插件管理器会短暂停用插件、移除旧副本、安装固定到该提交的 Git 源，并在安装失败时恢复旧版本。若面板提示需要重启 DSH，请重启并等待活动任务结束。

检查结果会缓存约一小时。网络错误、速率限制、标签缺失和无效响应会在面板中报告；缓存或失败的检查不能证明插件已是最新。`.tgz`、标签或其他来源的副本请从 **Releases** 下载新包，并通过 DSH 插件管理器替换。不要手改 profile 或删除已安装模块。

## 兼容性与安全说明

- 面向 DSH `^0.4.0-rc.1` 与 React 19 客户端；可选的原生伴侣窗口和 WSL 文件链接开关需要 Windows 宿主与 WSL2。本插件包含 web profile 客户端部分和用于宠物窗口的宿主部分。
- 停用插件会移除其 Plugins 页、主题/宠物功能和 WSL 链接映射，但不会更改已保存的主题、宠物或导入主题数据。主题仅来自本地；不会执行市场安装、搜索或远程主题更新。
- WSL 文件链接不是安全边界。它只在 WSL 会话中改变 DSH 在 Windows 上打开文件链接预览时使用的地址；写入、图片 API 读取和其他旁路不在范围内。请只打开可信的链接和文件。
- 宠物的 Windows 伴侣窗口是尽力而为的：编译或启动失败不会影响 DeepSeek Harness 本身。

## 署名

基于 zxbc 的 dsh-vscode-themes2（MIT）；原 MIT 版权与许可声明保留。内置主题与音效的署名保留在包内。更新状态分类与版本比较思路改编自 DS Harness Remote 0.7.0（MIT，Copyright (c) liguobao）。作者：shuoli-roy。
