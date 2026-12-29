# DSH UI Enhancement

Version 1.5.1 · targets DSH `^0.4.0-rc.1` (0.4.0-rc.1 APIs, React 19 client).

DSH UI Enhancement is a DeepSeek Harness plugin for interface customization and a
desktop companion. It is not a VS Code-only theme browser: VS Code is one supported
palette source alongside JetBrains and Zed.

## What it does

- **Plugin settings** — one Settings entry for the active DSH-Codex Relay,
  DSH-Codex Connect and DSH UI Enhancement pages. Each plugin still owns its
  controls, validation and storage.
- **Theme studio** — bundled and locally imported VS Code, JetBrains and Zed
  palettes, live preview, one-click apply, and a persistent selection.
- **Local theme import** — VS Code theme JSON, JetBrains `*.theme.json` / `*.icls`,
  and Zed theme JSON.
- **DSH Pet** — a five-state pixel whale that mirrors session activity, with
  draggable placement, 28 bundled open-source sounds, and configurable size,
  sound and bubble preferences.
- **Bubble that stays visible** — the bubble is off when the plugin opens by
  default. The plugin page has a “Show bubble on open” switch. The bubble
  automatically flips to the other side of the whale when the pet is dragged
  near a screen edge, instead of being clipped.
- **Windows companion window** — an optional transparent, always-on-top native
  WebView2 window for the same pet when DSH is minimized or out of focus.

## Settings

Open **Settings → Plugin settings → DSH UI Enhancement**. To switch pages,
choose **Back to plugin settings**. The list accepts Tab, ↑/↓, Home and End;
Enter or Space opens a page. Escape remains the dialog's close shortcut.
You can also open **Plugins → DSH UI Enhancement** and choose **Configure**
on the component row to go straight to the studio.

Open **DSH-Codex Relay → Advanced debugging** to see Relay's runtime status
and debugging switch. **Back to DSH-Codex Relay** returns to the editor without
discarding the edits you had open. If only the debugging page is available,
it stays in the original Settings navigation.

中文：打开 **设置 → 插件设置**，选择 **DSH-Codex Relay**、**DSH-Codex Connect**
或 **DSH UI Enhancement**。在 **DSH-Codex Relay → 高级调试** 查看运行状态和调试开关，
点击 **返回 DSH-Codex Relay** 回到编辑页。点击 **返回插件设置** 切换插件。
只显示当前可用的设置页，不需要同时安装三个插件。停用界面增强后，Relay 和 Connect
会恢复各自的入口。

Relay and Connect are optional. **Models** and unrelated **Advanced** pages
do not move. The group checks exact section IDs and owners, including the
parent of Relay's **Advanced** section. Existing links and the Plugins page
keep their original IDs. DSH 0.4.0-rc.1 prohibits nesting the same factory:
the group uses the sibling `settings.action` slot and a React portal into
its own container to show the original `settings.section.view` pages.
Since DSH has no section visibility flag, a single `:has()` rule collapses
only buttons marked by this plugin while its outlet is ready. Without the
required slots, portal or selector support, the individual entries remain.
Disabling UI Enhancement restores native navigation without changing data.

The page contains the theme studio and the **Desktop Pet** section, which
exposes:

- show / hide the pet;
- “Show bubble on open” (default: off);
- sound, size, bubble side preference and position reset;
- attention and completion sounds.

The pet’s context menu also toggles the bubble for the current run; the next
activation returns to the configured default.

## Compatibility

- DSH `^0.4.0-rc.1` (built and checked against the `0.4.0-rc.1` APIs; React 19 client runtime);
- Windows host with WSL2 for the native companion window;
- web profile.

Existing selections and preferences are preserved: the selected theme, imported
and legacy-installed themes, diagnostics, and pet settings keep their
`dsh.vscodeThemes.*` and `dsh.uiEnhancement.*` storage keys. Themes previously
installed into `dsh.vscodeThemes.installed` still appear under Imported.

The legacy VS Code Marketplace bridge (search, install, update check) and its
unused Host module were removed; the theme studio is local-only (bundled,
imported, and previously installed palettes). Legacy favorites/removed lists are
left untouched in localStorage but are no longer read because those controls no
longer exist.

The internal package name is now `dsh-ui-enhancement`. The old
`dsh-vscode-themes2` name is retired; existing theme storage keys remain for
backward compatibility. The user-facing name is **DSH UI Enhancement**.

## Credits and license

Based on [zxbc's dsh-vscode-themes2](https://github.com/zxbc/dsh-vscode-themes2).
The plugin code retains the original MIT license and copyright notice.
