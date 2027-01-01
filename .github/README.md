# DSH UI Enhancement · 1.6.0

DSH UI Enhancement（Better UI）：预览/导入/应用 VS Code、JetBrains、Zed 主题，配置桌面宠物、提示音和 WSL 文件链接打开方式，并在插件页检查更新。

作者：`shuoli-roy`。本版在 DSH Desktop **0.4.0-rc.2** 上验证。基于 zxbc 的 dsh-vscode-themes2 / DSH UI Enhancement；更新状态机设计参考 DS Harness Remote 0.7.0（MIT, liguobao）。原 LICENSE、README 与 NOTICE 保留。

## 安装（支持一键更新）

在运行 DSH 的 Windows 上安装 Git。打开左侧 **Plugins → Add plugin**，粘贴下面整行，安装并启用：

```text
git+https://github.com/shuoli-roy/dsh-ui-enhancement.git#d6cb207ab5e72b2721a2974f28e8103e4a7bbb22
```

打开 DSH 左侧 **Plugins → DSH UI Enhancement** 即可进入插件设置页；原来的 Settings → 插件设置入口已移除。

这个地址固定到完整 40 位提交；只有这种安装方式会在插件页显示可用的更新按钮。请不要把它换成 `#v1.6.0`、`#main` 或 `.tgz` 链接。

## 手动安装（需要手动更新）

从 [Release v1.6.0](https://github.com/shuoli-roy/dsh-ui-enhancement/releases/tag/v1.6.0) 下载 `dsh-ui-enhancement-1.6.0.tgz` 并核对 SHA-256，再在 **Plugins → Add plugin** 选择本地包安装。不要下载 GitHub 自动生成的 Source code 压缩包。以 `.tgz` 安装的副本不会启用一键更新，请在后续版本中重复手动替换。

安装包 SHA-256：

```text
2db1947d95ed006a859cf33885f011c7757cb84a352012008576b572ecd0a49e  dsh-ui-enhancement-1.6.0.tgz
```

## 本版改动

- 版本 `1.6.0`，作者 `shuoli-roy`；保留原项目作者 zxbc 的署名、原许可证及 README 中的来源说明。
- 移除 Settings → 插件设置的 hub；Better UI 页面和其他三个插件设置页统一从左上角 **Plugins** 进入，不再在 Settings 中注册旧分组。
- 内置 **WSL 文件链接** 开关（默认开启，默认发行版 Ubuntu，可在 UI 插件页关闭或修改）：在 Windows Desktop 的 WSL 会话中，把文件链接的 `/home/...` 等 Linux 绝对路径映射为 `\\wsl.localhost\<distro>\...`、把 `/mnt/c/...` 映射为 `C:/...`，让 DSH 预览可读取。关闭后恢复原行为；相对路径、已有 UNC 路径和普通 Windows 路径不改写；旧失败预览标签需重新点击。仅 Windows Desktop 生效，仅处理文件预览/打开，不涉及写入或图片 API。
- 插件页提供更新检查与一键更新：基于公开 GitHub 标签解析最新版本，调用 DSH 原生 Git 更新流程，失败时由 DSH 保留或恢复旧版。更新状态机与版本比较参考 DS Harness Remote 0.7.0（MIT, liguobao），详见 NOTICE。
- 保留主题预览/导入/应用、桌面宠物与独立置顶窗口、提示音、首页鲸鱼墨色与现有 localStorage 键。
- 新增 DSH 支持的 8 种语言说明（de/en/es/fr/ja/pt/ru/zh）及本地化详情文档。

## 从旧版本迁移

- 旧版使用同一个包名 `dsh-ui-enhancement`，可直接从旧版本迁移；旧版主题、宠物、提示音和会话历史数据不会因升级被删除。安装前请结束相关任务并保留旧包备份。
- 以后发布新版本时，确认当前副本是从完整 commit 的 Git 地址安装的，即可在插件页直接点更新。DSH 会暂停该插件、移除旧副本并安装目标 commit；安装失败时会恢复旧版，必要时重启 DSH。
- 如果当前副本来自 `.tgz` 下载，页面会提示手动更新：从 Releases 下载对应的新 `.tgz`，在 Plugins 中卸载/替换后重新安装。请勿用分支名、标签名或 Source code 压缩包代替固定提交地址。

## 多语言说明

[English](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/docs/DETAIL.md) · [中文](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/docs/DETAIL.zh.md) · [日本語](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/docs/DETAIL.ja.md) · [Deutsch](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/docs/DETAIL.de.md) · [Español](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/docs/DETAIL.es.md) · [Français](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/docs/DETAIL.fr.md) · [Português](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/docs/DETAIL.pt.md) · [Русский](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/docs/DETAIL.ru.md)

完整说明见 [README](https://github.com/shuoli-roy/dsh-ui-enhancement/blob/v1.6.0/README.md)。问题与来源请以仓库内 `NOTICE`、`LICENSE`、`README` 和各语言详情文档为准。
