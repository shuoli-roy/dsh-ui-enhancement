# DSH UI Enhancement — 1.6.0

Author: shuoli-roy · Repository: https://github.com/shuoli-roy/dsh-ui-enhancement · License: MIT

DSH UI Enhancement is a DeepSeek Harness plugin for interface customization and a desktop companion: a theme studio for VS Code, JetBrains and Zed palettes, the DSH Pet with notification sounds, the built-in home whale ink and decoration, the WSL file links switch and native GitHub updates. It is based on zxbc's dsh-vscode-themes2.

## Installation

1. Open the left sidebar **Plugins → Add plugin**.
2. Recommended: add the Git address pinned to a full 40-character commit:
   `git+https://github.com/shuoli-roy/dsh-ui-enhancement.git#<完整40位提交>`
   The repository's Releases pages provide the address with the actual full commit SHA.
3. Or download the `.tgz` from **Releases** and add it through the same entry. Git copies support one-click updates from the plugin page; `.tgz` and Release copies must be updated manually.

The previous 1.5.1 release uses the old Settings → plugin settings hub and the same package name. Before replacing it with 1.6.0, finish active work and back up your DSH profile. Do not keep two copies of the bundle enabled together. Existing theme, pet, sound and diagnostic preferences keep their `dsh.vscodeThemes.*` and `dsh.uiEnhancement.*` storage keys; previously installed themes still appear under Imported. Profile overrides that cite the old settings section or module name may need to be reviewed against the new Plugins-page registration. This is not a guaranteed one-click configuration migration.

## Settings and features

Open **Plugins → DSH UI Enhancement** in the left sidebar. There is no separate Settings dialog page: the bundle page's **Settings** tab contains the main panel, and the `ui-enhancement` component row's **Configure** action opens the same theme and pet panel. The plugin page contains the update panel, theme studio, pet and sound settings, and the WSL file links panel. The old Settings → plugin settings hub is no longer used.

- **Theme studio:** bundled and locally imported VS Code, JetBrains and Zed palettes with live preview, one-click apply and persistent selection. Import VS Code theme JSON, JetBrains `*.theme.json` / `*.icls` and Zed theme JSON. The studio is local-only: the legacy VS Code Marketplace bridge and its update checks were removed; legacy installed palettes still appear under Imported, and legacy favorites/removed lists are left untouched but no longer read.
- **DSH Pet and sounds:** a five-state pixel whale that mirrors session activity, with draggable placement, configurable size, bubble side and attention/completion sounds from 28 bundled open-source sounds. The optional transparent, always-on-top Windows companion window (WebView2) shows the same pet when DSH is minimized or out of focus; it requires a Windows host. The built-in home whale ink and decoration are retained.
- **WSL file links:** on Windows Desktop this switch is on by default, and Ubuntu is the default distribution when the session does not reveal one; both the switch and the distribution can be changed here. Only for WSL sessions (a UNC workspace, the `standard-wsl` preset or the `relay-codex` preset), it maps absolute Linux paths in Markdown and tool file links from `/home/...`, `/root/...` and similar to `//wsl.localhost/<distro>/...`, and `/mnt/c/...` to `C:/...`, so the Windows DSH preview can read them. Relative paths, existing UNC paths and Windows drive paths are not rewritten, and unsafe paths are left unchanged. Turning the switch off restores DSH's original behavior. Old failed preview tabs must be reopened by clicking the link again. It fixes only file preview/open; it does not change writes, image API reads or "open in app" paths. It is not a security sandbox, so open only trusted links. It applies only on Windows Desktop.

## Updates

The plugin page reads this repository's public GitHub tags and shows the current version and latest release. **Check again** refreshes the check. When a newer stable release exists and DSH reports that this copy came from the expected Git repository, **Update to vX** appears. DSH's native plugin manager briefly disables the plugin, removes the old copy, installs the commit-pinned Git spec and restores the previous version if installation fails. Restart DSH if the panel says a restart is required, and wait for active work to finish.

Check results are cached for about an hour. Network errors, rate limits, missing tags and invalid responses are reported in the panel; a cached or failed check is not proof that the plugin is up to date. For `.tgz`, tag or other copies, download the new archive from **Releases** and replace the bundle through DSH's plugin manager. Do not hand-edit the profile or delete installed modules.

## Compatibility and safety notes

- Targets DSH `^0.4.0-rc.1` with a React 19 client; the optional native companion window and the WSL file links switch require a Windows host with WSL2. The plugin has a web-profile client half and a host half for the pet window.
- Disabling the plugin removes its Plugins page, theme/pet features and WSL link mapping without changing saved theme, pet or imported-theme data. Themes are local-only; no marketplace install, search or remote theme update is performed.
- WSL file links are not a security boundary. They change the address DSH uses to open a file link for preview on Windows only in WSL sessions; writes, image API reads and other bypasses are out of scope. Open only links and files you trust.
- The pet's Windows companion window is best-effort: a compile or launch failure never affects DeepSeek Harness itself.

## Attribution

Based on zxbc's dsh-vscode-themes2 (MIT); the original MIT copyright and license notice is retained. Bundled theme and sound attributions are retained in the package. Update-state classification and version comparison are adapted from DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Author: shuoli-roy.
