# DSH UI Enhancement

Version 1.6.0 · targets DSH `^0.4.0-rc.1` (validated on DSH `0.4.0-rc.2`; React 19 client).

DSH UI Enhancement is a DeepSeek Harness plugin for interface customization and a
desktop companion. It is not a VS Code-only theme browser: VS Code is one supported
palette source alongside JetBrains and Zed.

Plugin metadata and detail documents are available in the eight DSH languages
(de, en, es, fr, ja, pt, ru, zh): see `locale/` and `docs/DETAIL*.md`.

## What it does

- **Plugins-page settings** — open **Plugins → DSH UI Enhancement** for the theme
  studio, desktop pet, notification sounds, WSL file links and updates. The bundle
  page's Settings tab and the component row's **Configure** action open the same
  theme and pet panel.
- **Theme studio** — bundled and locally imported VS Code, JetBrains and Zed
  palettes, live preview, one-click apply, and a persistent selection.
- **Local theme import** — VS Code theme JSON, JetBrains `*.theme.json` / `*.icls`,
  and Zed theme JSON.
- **DSH Pet** — a five-state pixel whale that mirrors session activity, with
  draggable placement, 28 bundled open-source sounds, and configurable size,
  sound and bubble preferences.
- **Bubble that stays visible** — the bubble is off when the plugin opens by
  default. The plugin panel has a “Show bubble on open” switch. The bubble
  automatically flips to the other side of the whale when the pet is dragged
  near a screen edge, instead of being clipped.
- **Windows companion window** — an optional transparent, always-on-top native
  WebView2 window for the same pet when DSH is minimized or out of focus.
- **WSL file links** — on Windows Desktop, open Linux file links from WSL
  sessions by turning `/home/...` and `/mnt/c/...` addresses into paths Windows
  can read.
- **Direct updates** — check this repository's GitHub releases from the Plugins
  page and update a fixed-commit Git installation through DSH's own plugin
  manager.

## Settings

Open **Plugins → DSH UI Enhancement**. This plugin has no separate Settings page.

The bundle page's **Settings** tab contains:

- the main plugin panel with the **VS Code themes**, **JetBrains themes** and
  **Zed themes** tabs plus the **Desktop Pet** section;
- the **Plugin updates** panel and, when a newer release exists, an update action;
- the **WSL file links** switch on Windows Desktop.

The `ui-enhancement` component row's **Configure** action opens the same main
plugin panel.

中文：打开左侧 **Plugins → DSH UI Enhancement**。在插件页的设置标签中管理主题、桌面宠物、提示音、WSL 文件链接和更新；组件行的 **Configure** 也会打开同一主题与宠物面板。

### Themes, pet and sounds

The panel has three theme tabs:

- **VS Code themes** — bundled palettes plus locally imported JSON themes and
  previously installed themes under **Imported**.
- **JetBrains themes** — bundled UI themes and local `*.theme.json` or `*.icls`
  imports.
- **Zed themes** — bundled variants and local imports, each variant with its own
  card, preview and selection.

The **Desktop Pet** section exposes:

- show / hide the pet;
- “Show bubble on open” (default: off);
- sound, size, bubble side preference and position reset;
- attention and completion sounds.

The pet’s context menu also toggles the bubble for the current run; the next
activation returns to the configured default.

### WSL file links (Windows Desktop)

DSH Desktop on Windows previews files through Windows paths. A file link from a
WSL session can name a Linux path such as `/home/...` or `/mnt/c/...`, which
Windows cannot open directly. With this switch on, DSH UI Enhancement converts
the link before DSH opens the preview: `/home/...` becomes
`//wsl.localhost/<distribution>/...`, and `/mnt/c/...` becomes `C:/...`.

- **On by default** in Windows Desktop. Turn **Open WSL Linux file paths from
  file links** off to restore DSH's original path handling.
- **Default distribution: Ubuntu.** Use **WSL distribution** to enter another
  distribution name when the session does not reveal one. A UNC workspace,
  the Standard WSL preset or the Relay preset identifies its own distribution
  when available; the configured distribution is the fallback.
- **Only WSL sessions are affected**: a UNC workspace, the Standard WSL preset,
  or the Relay preset. Non-WSL sessions, relative links, existing UNC paths and
  Windows drive paths are left unchanged. Invalid or unsafe paths are also left
  unchanged.
- **Only Windows Desktop** uses this mapping. On other hosts the panel explains
  that the switch does not apply and previews keep DSH's original behavior.
- Changes apply immediately to new link clicks. An already open preview tab
  keeps its old address, so **click an old failed link again** after enabling
  the switch or changing the distribution.
- The preference is stored under the `dsh.uiEnhancement.wslFileLinks`
  localStorage key.

### Updates

The **Plugin updates** panel checks the public GitHub tags of
`github.com/shuoli-roy/dsh-ui-enhancement` and selects the newest stable
semantic version that is newer than the installed version. It uses DSH's native
plugin manager for the update; it never publishes releases or changes Git
state itself.

**Direct update (fixed-commit Git installation).** One-click updates are
available when this copy was installed from a full GitHub commit of this
repository, for example:

```text
git+https://github.com/shuoli-roy/dsh-ui-enhancement.git#<full-40-character-commit>
```

Install that spec through **Plugins → Add plugin**. When a newer stable tag is
available, the panel and the bundle page's action button offer **Update to
vX.Y.Z**. The updater resolves the tag to its full commit and asks DSH's plugin
manager to install that pinned commit. DSH briefly disables or removes this
plugin, installs the selected release, and keeps or restores the previous
version if installation fails. Restart DSH if the panel says a restart is
required. A branch or tag name alone is not a full commit and does not qualify
for one-click updates.

**Manual update (release `.tgz` or another source).** The release package for
this version is `dsh-ui-enhancement-1.6.0.tgz`. Copies installed from a `.tgz`,
a tag, or another repository cannot use the one-click update; the panel says
that a manual update is required and links to the release downloads
(`https://github.com/shuoli-roy/dsh-ui-enhancement/releases`). Download the new
`.tgz` and install it through the Plugins page, or reinstall from the new
fixed-commit URL.

Update checks read GitHub's public tags API without an account token. Network
errors, rate limits, missing tags and invalid responses are reported in the
panel; a cached or failed check is not presented as proof that the plugin is up
to date.

## Compatibility

- DSH `^0.4.0-rc.1` (validated against DSH `0.4.0-rc.2`; React 19 client runtime);
- Windows host with WSL2 for the native companion window and the WSL file-links
  switch;
- web profile.

Existing selections and preferences are preserved: the selected theme, imported
and legacy-installed themes, diagnostics, and pet settings keep their
`dsh.vscodeThemes.*` and `dsh.uiEnhancement.*` storage keys. Themes previously
installed into `dsh.vscodeThemes.installed` still appear under Imported.
The WSL file-links switch keeps its setting under
`dsh.uiEnhancement.wslFileLinks`, and the updater keeps its own cache and
pending-update state under `dsh.githubUpdater.*`.

The legacy VS Code Marketplace bridge (search, install, update check) and its
unused Host module were removed; the theme studio is local-only (bundled,
imported, and previously installed palettes). Legacy favorites/removed lists are
left untouched in localStorage but are no longer read because those controls no
longer exist.

The internal package name is `dsh-ui-enhancement`. The old
`dsh-vscode-themes2` name is retired; existing theme storage keys remain for
backward compatibility. The user-facing name is **DSH UI Enhancement**.

## Maintainer notes

`github-updater.js` and `wsl-file-links.js` are the authoritative shared helper
copies. `client.js` embeds their function source between the `INLINED HELPERS`
markers at factory scope, without the trailing ESM export. In the source
repository, run `node tools/inline-helpers.cjs` after editing either helper and
`node tools/inline-helpers.cjs --check` (or `npm run check:helpers`) to verify
the generated copy is in sync. The plugin neither requires nor runs this script
at install or runtime.

## Credits and license

DSH UI Enhancement is based on [zxbc's dsh-vscode-themes2](https://github.com/zxbc/dsh-vscode-themes2).
The original MIT license and copyright notice are retained in
[LICENSE](LICENSE), and the derivation is recorded in [NOTICE](NOTICE).

The GitHub update-state classification and semantic version comparison design
in the built-in updater are adapted from DS Harness Remote 0.7.0 (MIT,
Copyright (c) liguobao). See [NOTICE](NOTICE) for the attribution and license
text.

Author: shuoli-roy. Contributors: zxbc (original dsh-vscode-themes2 author),
shuoli-roy.
