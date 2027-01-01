window.__ModuleLoader__.load({
  id: 'dsh-ui-enhancement',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // ---- color helpers for the rendered theme sample (pure, no React) -------
    // Parse a CSS color into [r, g, b] (0–255) or null. Handles #rgb, #rrggbb,
    // #rrggbbaa, rgb() and rgba(). Used to derive legible contrast text + tints.
    function parseRGB(color) {
      if (!color) return null;
      const s = String(color).trim();
      if (s[0] === '#') {
        let hex = s.slice(1);
        if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
        if (hex.length < 6) return null;
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        if ([r, g, b].some((v) => Number.isNaN(v))) return null;
        return [r, g, b];
      }
      const m = s.match(/rgba?\(\s*(\d+)\s*[\s,]+\s*(\d+)\s*[\s,]+\s*(\d+)/);
      if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
      return null;
    }
    // Pick legible text color (near-black or white) for a given background.
    function contrastOn(color) {
      const rgb = parseRGB(color);
      if (!rgb) return '#ffffff';
      const [r, g, b] = rgb;
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return luminance > 0.62 ? '#111318' : '#ffffff';
    }
    // Legible text colour for the applied theme's brand colour, read live from
    // the CSS custom property so the Update button stays readable on any theme.
    function onBrandColor() {
      try {
        // The DSW tokens are scoped to <body>, not <html> — check both.
        for (const root of [document.body, document.documentElement]) {
          const brand = getComputedStyle(root)
            .getPropertyValue('--dsw-alias-brand-primary').trim();
          if (brand) return contrastOn(brand);
        }
        return contrastOn('#4d78cc');
      } catch (_) {
        return '#ffffff';
      }
    }
    // Return `color` with an explicit alpha (hex → 8-digit, rgb → rgba).
    function withAlpha(color, alpha) {
      if (!color) return 'transparent';
      const s = String(color).trim();
      const a = Math.max(0, Math.min(1, alpha));
      const aa = Math.round(a * 255).toString(16).padStart(2, '0');
      if (s[0] === '#') {
        let hex = s.slice(1);
        if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
        if (hex.length < 6) return s;
        return '#' + hex.slice(0, 6) + aa;
      }
      if (s.startsWith('rgba(')) {
        const parts = s.slice(5, -1).split(',');
        parts[3] = String(a);
        return 'rgba(' + parts.join(',') + ')';
      }
      if (s.startsWith('rgb(')) {
        const parts = s.slice(4, -1).split(',');
        parts.push(String(a));
        return 'rgba(' + parts.join(',') + ')';
      }
      return s;
    }

    // ==================================================================
    // DSH UI Enhancement: shared theme-source model, local import parsers,
    // and persistence. The same preview/apply/save path serves every
    // source; only the importer that turns a file into a theme definition
    // differs (VS Code catalog, JetBrains theme/scheme, Zed theme JSON).
    // ==================================================================
    const UI_SOURCES = ['vscode', 'jetbrains', 'zed'];
    const UI_SOURCE_LABEL = { vscode: 'VS Code', jetbrains: 'JetBrains', zed: 'Zed' };
    const UI_SOURCE_STORAGE = {
      vscode: 'dsh.uiEnhancement.vscode',
      jetbrains: 'dsh.uiEnhancement.jetbrains',
      zed: 'dsh.uiEnhancement.zed',
    };

    // ---- color utilities (pure; reused by preview, mapping, and tests) ----
    function clampByte(value) {
      const n = Math.round(Number(value));
      if (!Number.isFinite(n)) return 0;
      return Math.max(0, Math.min(255, n));
    }
    function rgbToHex(rgb) {
      return '#' + rgb.map((value) => clampByte(value).toString(16).padStart(2, '0')).join('');
    }
    function rgbaString(rgb, alpha) {
      return 'rgba(' + clampByte(rgb[0]) + ', ' + clampByte(rgb[1]) + ', ' + clampByte(rgb[2]) + ', '
        + Math.round(Math.max(0, Math.min(1, alpha)) * 1000) / 1000 + ')';
    }
    // Normalize any imported color to a CSS string. Accepts #rgb/#rrggbb/
    // #rrggbbaa, 1–8 bare hex digits (IntelliJ .icls stores RGB hex without
    // '#'; short values are the same number zero-padded to six digits), and
    // rgb()/rgba(). Returns null when the value is not a color.
    function normalizeColor(value) {
      if (typeof value !== 'string') return null;
      let text = value.trim();
      if (!text) return null;
      if (text[0] === '#') {
        const hex = text.slice(1);
        if (!/^[0-9a-f]+$/i.test(hex)) return null;
        if (hex.length === 3) return '#' + hex.split('').map((c) => c + c).join('').toLowerCase();
        if (hex.length === 6) return '#' + hex.toLowerCase();
        if (hex.length === 8) {
          const rgb = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
          const alpha = parseInt(hex.slice(6, 8), 16) / 255;
          return alpha >= 0.999 ? '#' + hex.slice(0, 6).toLowerCase() : rgbaString(rgb, alpha);
        }
        return null;
      }
      if (/^[0-9a-f]{1,8}$/i.test(text)) {
        text = text.padStart(6, '0');
        return normalizeColor('#' + text);
      }
      if (/^rgba?\(/i.test(text)) return text;
      return null;
    }
    function mixColor(base, target, ratio) {
      const a = parseRGB(base);
      const b = parseRGB(target);
      if (!a || !b) return base || target;
      const t = Math.max(0, Math.min(1, ratio));
      return rgbToHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
    function relativeLuminance(color) {
      const rgb = parseRGB(color);
      if (!rgb) return 0;
      const channel = (value) => {
        const c = Math.max(0, Math.min(255, value)) / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
    }
    function contrastRatio(a, b) {
      const la = relativeLuminance(a);
      const lb = relativeLuminance(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }
    /**
     * Pick a theme ink that stays visibly distinct from the conversation
     * background. A brand colour is preserved when it already has enough
     * contrast; otherwise it is blended toward white or black while keeping
     * its hue, so the decorative whale still belongs to the theme.
     */
    function ensureWhaleInk(brand, background, minimum = 4.0) {
      const bg = parseRGB(background) ? background : '#10141f';
      const source = parseRGB(brand) ? brand : '#4d78cc';
      if (contrastRatio(source, bg) >= minimum) return source;
      const target = relativeLuminance(bg) < 0.45 ? '#ffffff' : '#000000';
      for (let step = 0.08; step < 1; step += 0.08) {
        const candidate = mixColor(source, target, step);
        if (contrastRatio(candidate, bg) >= minimum) return candidate;
      }
      return target;
    }
    function isDarkColor(color) {
      const rgb = parseRGB(color);
      if (!rgb) return true;
      return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 < 0.55;
    }
    function slugify(text) {
      return String(text || 'theme').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'theme';
    }
    function shortHash(text) {
      let hash = 0x811c9dc5;
      const source = String(text);
      for (let index = 0; index < source.length; index += 1) {
        hash ^= source.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      return hash.toString(36).padStart(7, '0').slice(-7);
    }

    // ---- shared DSW token builder ---------------------------------------
    // Every source maps its palette into the same alias-token contract used
    // by the existing VS Code themes, so preview, apply, and persistence
    // stay source-agnostic. Missing surfaces are derived from base + text.
    function buildThemeTokens(spec) {
      const bg = spec.bg;
      const fg = spec.fg;
      const dark = isDarkColor(bg);
      const layer1 = spec.layer1 || mixColor(bg, fg, dark ? 0.08 : 0.05);
      const layer2 = spec.layer2 || mixColor(bg, fg, dark ? 0.14 : 0.09);
      const overlay = spec.overlay || layer2;
      const border1 = spec.border1 || mixColor(bg, fg, 0.18);
      const border2 = spec.border2 || mixColor(bg, fg, 0.28);
      const brand = spec.brand || fg;
      return {
        '--dsw-alias-bg-base': bg,
        '--dsw-alias-bg-layer-1': layer1,
        '--dsw-alias-bg-layer-2': layer2,
        '--dsw-alias-bg-overlay': overlay,
        '--dsw-alias-border-l1': border1,
        '--dsw-alias-border-l2': border2,
        '--dsw-alias-brand-primary': brand,
        '--dsw-alias-label-primary': fg,
        '--dsw-alias-label-secondary': spec.secondary || withAlpha(fg, 0.72),
        '--dsw-alias-state-error-primary': spec.error || '#e05a5a',
        '--dsw-alias-state-idle-primary': withAlpha(fg, 0.55),
        '--dsw-alias-state-success-primary': spec.success || '#4caf7d',
        '--dsw-alias-state-warn-primary': spec.warn || '#d9a441',
        '--dsw-specific-sidebar-fill': spec.sidebar || layer1,
      };
    }

    // ---- VS Code: workbench color theme (*.json / *.code-theme.json) ----
    // VS Code themes are plain JSON. Only the workbench `colors` object is
    // mapped (tokenColors are editor syntax, not the DSH interface); an
    // `include`-only theme cannot be resolved offline and is rejected with a
    // clear message instead of importing a blank palette.
    function pickVsCodeColor(colors, keys) {
      for (const key of keys) {
        const color = normalizeColor(colors[key]);
        if (color) return color;
      }
      return null;
    }
    function parseVsCodeTheme(text, fileName) {
      let data;
      try { data = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (_) { throw new Error('not valid JSON'); }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a VS Code theme object');
      const colors = data.colors && typeof data.colors === 'object' && !Array.isArray(data.colors) ? data.colors : null;
      if (!colors || Object.keys(colors).length === 0) {
        throw new Error(data.include
          ? 'this theme only includes "' + data.include + '"; export a flattened theme with a "colors" object first'
          : 'no workbench "colors" object found');
      }
      const type = String(data.type || '').toLowerCase();
      const bg = pickVsCodeColor(colors, ['editor.background', 'terminal.background', 'panel.background', 'editorPane.background'])
        || (/light/.test(type) ? '#ffffff' : '#1e1e1e');
      const fg = pickVsCodeColor(colors, ['editor.foreground', 'terminal.foreground', 'foreground'])
        || (isDarkColor(bg) ? '#e6e6e6' : '#1f1f1f');
      const dark = type === 'dark' || type === 'hc' ? true
        : type === 'light' || type === 'hclight' ? false
          : isDarkColor(bg);
      const name = String(data.name || String(fileName || 'VS Code theme').replace(/\.(code-theme\.)?json$/i, '')).trim() || 'VS Code theme';
      const tokens = buildThemeTokens({
        bg,
        fg,
        layer1: pickVsCodeColor(colors, ['sideBar.background', 'activityBar.background', 'editorGroup.background', 'editorGroupHeader.tabsBackground', 'panel.background']),
        layer2: pickVsCodeColor(colors, ['editorWidget.background', 'menu.background', 'input.background', 'dropdown.background', 'list.activeSelectionBackground']),
        overlay: pickVsCodeColor(colors, ['quickInput.background', 'dropdown.background', 'menu.background', 'editorSuggestWidget.background']),
        border1: pickVsCodeColor(colors, ['panel.border', 'editorGroup.border', 'sideBar.border', 'activityBar.border', 'widget.border']),
        border2: pickVsCodeColor(colors, ['input.border', 'menu.border', 'dropdown.border', 'contrastBorder']),
        brand: pickVsCodeColor(colors, ['button.background', 'activityBarBadge.background', 'badge.background', 'textLink.foreground', 'focusBorder', 'progressBar.background']),
        secondary: pickVsCodeColor(colors, ['descriptionForeground', 'editorLineNumber.foreground', 'disabledForeground', 'list.deemphasizedForeground']),
        error: pickVsCodeColor(colors, ['errorForeground', 'editorError.foreground', 'terminal.ansiRed']),
        success: pickVsCodeColor(colors, ['testing.iconPassed', 'gitDecoration.addedResourceForeground', 'terminal.ansiGreen']),
        warn: pickVsCodeColor(colors, ['editorWarning.foreground', 'gitDecoration.modifiedResourceForeground', 'terminal.ansiYellow']),
        sidebar: pickVsCodeColor(colors, ['sideBar.background', 'activityBar.background', 'panel.background']),
      });
      const author = typeof data.author === 'string' ? data.author.trim() : '';
      return {
        id: 'vscode-import-' + slugify(name) + '-' + shortHash(text),
        name,
        displayName: name,
        description: [author ? 'by ' + author : '', data.include ? 'include: ' + data.include + ' (colors flattened from this file)' : ''].filter(Boolean).join(' · '),
        colorScheme: dark ? 'dark' : 'light',
        tokens,
        sourceKind: 'vscode',
        sourceLabel: 'VS Code',
        kind: 'ui',
        file: fileName || '',
        importedAt: Date.now(),
      };
    }

    // ---- JetBrains: UI theme (*.theme.json) -----------------------------
    function flattenThemeColors(node, path, out, named) {
      if (node === null || node === undefined) return;
      if (typeof node === 'string') {
        const text = node.trim();
        const resolved = text[0] === '$' ? named[text.slice(1)] : text;
        const color = normalizeColor(resolved);
        if (color && path) out.set(path, color);
        return;
      }
      if (typeof node !== 'object' || Array.isArray(node)) return;
      for (const [key, value] of Object.entries(node)) {
        const segment = String(key).replace(/\./g, '/').replace(/^\/+|\/+$/g, '');
        if (!segment) continue;
        flattenThemeColors(value, path ? path + '/' + segment : segment, out, named);
      }
    }
    function pickThemeColor(flat, candidates) {
      for (const candidate of candidates) {
        if (flat.has(candidate)) return flat.get(candidate);
      }
      for (const candidate of candidates) {
        const prefix = candidate + '/';
        for (const [key, value] of flat) {
          if (key.startsWith(prefix)) return value;
        }
      }
      return null;
    }
    function parseJetBrainsTheme(text, fileName) {
      let data;
      try { data = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (_) { throw new Error('not valid JSON'); }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a JetBrains theme object');
      const named = {};
      if (data.colors && typeof data.colors === 'object' && !Array.isArray(data.colors)) {
        for (const [key, value] of Object.entries(data.colors)) {
          const color = normalizeColor(value);
          if (color) named[key] = color;
        }
      }
      const flat = new Map();
      if (data.ui && typeof data.ui === 'object') flattenThemeColors(data.ui, '', flat, named);
      if (flat.size === 0) throw new Error('no UI colors found (expected a "ui" object with color values)');
      const base = pickThemeColor(flat, ['*/background', 'background', 'Panel/background', 'Window/background', 'Editor/background'])
        || (data.dark === false ? '#ffffff' : '#1e1f22');
      const foreground = pickThemeColor(flat, ['*/foreground', '*/textForeground', 'Label/foreground', 'Editor/foreground', 'Label/disabledForeground'])
        || (isDarkColor(base) ? '#e6e6e6' : '#1f1f1f');
      const dark = typeof data.dark === 'boolean' ? data.dark : isDarkColor(base);
      const name = String(data.name || String(fileName || 'JetBrains theme').replace(/\.theme\.json$/i, '')).trim();
      const tokens = buildThemeTokens({
        bg: base,
        fg: foreground,
        layer1: pickThemeColor(flat, ['Panel/background', 'SidePanel/background', 'EditorTabs/background', '*/textBackground']),
        layer2: pickThemeColor(flat, ['TextArea/background', 'TextField/background', 'Table/background', 'List/background', 'Tree/background', 'ComboBox/background']),
        overlay: pickThemeColor(flat, ['Popup/background', 'PopupMenu/background', 'Tooltip/background', 'ToolTip/background', 'CompletionPopup/background']),
        border1: pickThemeColor(flat, ['Component/borderColor', '*/borderColor', 'Borders/ContrastBorderColor', 'Separator/separatorColor']),
        border2: pickThemeColor(flat, ['*/separatorColor', '*/lineSeparatorColor', 'MainWindow/Tab/borderColor', 'Menu/borderColor', 'Popup/borderColor']),
        brand: pickThemeColor(flat, ['*/selectionBackground', 'Component/focusColor', 'Link/activeForeground', 'Link/foreground', 'Hyperlink/linkColor', 'Button/default/startBackground']),
        secondary: pickThemeColor(flat, ['*/inactiveForeground', 'Label/disabledForeground', 'Component/infoForeground', 'MenuItem/disabledForeground']),
        error: pickThemeColor(flat, ['*/errorForeground', 'Component/errorFocusColor', 'Notification/errorForeground']),
        success: pickThemeColor(flat, ['*/successForeground', 'Notification/successForeground']),
        warn: pickThemeColor(flat, ['*/warningForeground', 'Notification/warningForeground', '*/infoForeground']),
        sidebar: pickThemeColor(flat, ['ToolWindow/background', 'SidePanel/background', 'Panel/background', 'MainToolbar/background', 'EditorTabs/background']),
      });
      const author = typeof data.author === 'string' ? data.author.trim() : '';
      const parent = typeof data.parentTheme === 'string' ? data.parentTheme.trim() : '';
      return {
        id: 'jetbrains-' + slugify(name) + '-' + shortHash(text),
        name,
        displayName: name,
        description: [author ? 'by ' + author : '', parent ? 'parent: ' + parent : ''].filter(Boolean).join(' · '),
        colorScheme: dark ? 'dark' : 'light',
        tokens,
        sourceKind: 'jetbrains',
        sourceLabel: 'JetBrains',
        kind: 'ui',
        file: fileName || '',
        importedAt: Date.now(),
      };
    }

    // ---- JetBrains: editor color scheme (*.icls) ------------------------
    function parseIclsTheme(text, fileName) {
      const xml = String(text).replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '');
      if (!/<scheme\b/i.test(xml)) throw new Error('not an IntelliJ editor color scheme (missing <scheme>)');
      const schemeMatch = xml.match(/<scheme\b([^>]*)>/i);
      const attributes = schemeMatch ? schemeMatch[1] : '';
      const schemeAttr = (source, key) => {
        const match = source && source.match(new RegExp('\\b' + key + '\\s*=\\s*"([^"]*)"', 'i'));
        return match ? match[1].trim() : '';
      };
      const optionColor = (source, key) => {
        const match = source && source.match(new RegExp('<option\\s+name="' + key + '"\\s+value="([^"]*)"', 'i'));
        return match ? normalizeColor(match[1]) : null;
      };
      const name = schemeAttr(attributes, 'name') || String(fileName || 'Editor scheme').replace(/\.icls$/i, '');
      const parent = schemeAttr(attributes, 'parent_scheme');
      const colors = {};
      const colorsBlock = xml.match(/<colors>([\s\S]*?)<\/colors>/i);
      if (colorsBlock) {
        const optionPattern = /<option\s+name="([^"]+)"\s+value="([^"]*)"\s*\/?>/gi;
        let match;
        while ((match = optionPattern.exec(colorsBlock[1]))) {
          const color = normalizeColor(match[2]);
          if (color) colors[match[1]] = color;
        }
      }
      const textBlock = xml.match(/<option\s+name="TEXT">([\s\S]*?)<\/option>/i);
      const textOptions = textBlock ? textBlock[1] : '';
      const foreground = optionColor(textOptions, 'FOREGROUND')
        || normalizeColor(colors.CONSOLE_FOREGROUND_KEY) || '#d4d4d4';
      const background = optionColor(textOptions, 'BACKGROUND')
        || normalizeColor(colors.CONSOLE_BACKGROUND_KEY) || normalizeColor(colors.GUTTER_BACKGROUND) || '#1e1f22';
      const dark = /dark|darcula/i.test(parent) || isDarkColor(background);
      const tokens = buildThemeTokens({
        bg: background,
        fg: foreground,
        brand: normalizeColor(colors.SELECTION_BACKGROUND) || normalizeColor(colors.CARET_COLOR) || undefined,
        border1: normalizeColor(colors.TEARLINE_COLOR) || normalizeColor(colors.INDENT_GUIDE) || undefined,
        secondary: normalizeColor(colors.LINE_NUMBER_ON_CARET_ROW_COLOR) && withAlpha(foreground, 0.72),
      });
      return {
        id: 'jetbrains-editor-' + slugify(name) + '-' + shortHash(text),
        name,
        displayName: name,
        description: 'Editor color scheme' + (parent ? ' · parent: ' + parent : ''),
        colorScheme: dark ? 'dark' : 'light',
        tokens,
        sourceKind: 'jetbrains',
        sourceLabel: 'JetBrains',
        kind: 'editor',
        file: fileName || '',
        importedAt: Date.now(),
      };
    }

    // ---- Zed: theme JSON (one file may hold several variants) -----------
    function zedStyleColor(style, keys) {
      for (const key of keys) {
        const color = normalizeColor(style[key]);
        if (color) return color;
      }
      return null;
    }
    function parseZedThemes(text, fileName) {
      let data;
      try { data = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (_) { throw new Error('not valid JSON'); }
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a Zed theme object');
      const variants = Array.isArray(data.themes) ? data.themes : [data];
      const sourceName = typeof data.name === 'string' && data.name.trim()
        ? data.name.trim()
        : String(fileName || 'Zed theme').replace(/\.json$/i, '');
      const out = [];
      variants.forEach((variant, index) => {
        if (!variant || typeof variant !== 'object' || Array.isArray(variant)) return;
        const style = variant.style && typeof variant.style === 'object' && !Array.isArray(variant.style)
          ? variant.style
          : variant;
        const variantName = typeof variant.name === 'string' && variant.name.trim()
          ? variant.name.trim()
          : sourceName + (variants.length > 1 ? ' ' + String(index + 1) : '');
        const appearance = typeof variant.appearance === 'string' ? variant.appearance.toLowerCase() : '';
        const bg = zedStyleColor(style, ['background', 'editor.background', 'panel.background']) || '#1e1f22';
        const fg = zedStyleColor(style, ['text', 'editor.foreground', 'terminal.foreground']) || '#dcdcdc';
        const dark = appearance === 'light' ? false : appearance === 'dark' ? true : isDarkColor(bg);
        const tokens = buildThemeTokens({
          bg,
          fg,
          layer1: zedStyleColor(style, ['element.background', 'panel.background', 'editor.background']),
          layer2: zedStyleColor(style, ['editor.background', 'surface.background', 'element.background']),
          overlay: zedStyleColor(style, ['elevated_surface.background', 'surface.background', 'panel.background']),
          border1: zedStyleColor(style, ['border', 'border.variant', 'border.disabled']),
          border2: zedStyleColor(style, ['border.variant', 'border.focused', 'border']),
          brand: zedStyleColor(style, ['text.accent', 'icon.accent', 'border.focused']),
          secondary: zedStyleColor(style, ['text.muted', 'text.placeholder', 'icon.muted']),
          error: zedStyleColor(style, ['error', 'deleted']),
          success: zedStyleColor(style, ['success', 'created']),
          warn: zedStyleColor(style, ['warning', 'modified', 'conflict']),
          sidebar: zedStyleColor(style, ['panel.background', 'status_bar.background', 'title_bar.background']),
        });
        const author = typeof variant.author === 'string' && variant.author.trim()
          ? variant.author.trim()
          : typeof data.author === 'string' ? data.author.trim() : '';
        out.push({
          id: 'zed-' + slugify(sourceName) + '-' + slugify(variantName) + '-' + shortHash(text + '#' + variantName + ':' + String(index)),
          name: variantName,
          displayName: variantName,
          description: 'from ' + sourceName + (author ? ' · by ' + author : ''),
          colorScheme: dark ? 'dark' : 'light',
          tokens,
          sourceKind: 'zed',
          sourceLabel: 'Zed',
          kind: 'ui',
          variant: variantName,
          file: fileName || '',
          importedAt: Date.now(),
        });
      });
      if (out.length === 0) throw new Error('no theme variants found in this Zed theme file');
      return out;
    }

    // ---- imported-theme storage (localStorage, per source) --------------
    function loadSourceThemes(source) {
      const key = UI_SOURCE_STORAGE[source];
      if (!key) return [];
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const list = JSON.parse(raw);
        if (!Array.isArray(list)) return [];
        return list.filter((theme) => theme && typeof theme.id === 'string'
          && theme.tokens && typeof theme.tokens === 'object' && !Array.isArray(theme.tokens));
      } catch (err) {
        console.error('ui-enhancement load failed', source, err);
        return [];
      }
    }
    function saveSourceThemes(source, list) {
      const key = UI_SOURCE_STORAGE[source];
      if (!key) return;
      try { localStorage.setItem(key, JSON.stringify(list)); }
      catch (err) { console.error('ui-enhancement save failed', source, err); }
    }

    // Curated VS Code themes pre-mapped to DSW tokens (built at authoring time).
    const BUNDLED_THEMES = [
  {
    "id": "vscode-zhuangtongfa-material-theme",
    "name": "One Dark Pro",
    "source": "zhuangtongfa.Material-theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#282c34",
      "--dsw-alias-bg-layer-1": "#21252b",
      "--dsw-alias-bg-layer-2": "#21252b",
      "--dsw-alias-bg-overlay": "#21252b",
      "--dsw-alias-border-l1": "#3e4452",
      "--dsw-alias-border-l2": "#3e4452",
      "--dsw-alias-brand-primary": "#4d78cc",
      "--dsw-alias-label-primary": "#abb2bf",
      "--dsw-alias-label-secondary": "#abb2bf",
      "--dsw-alias-state-error-primary": "#c24038",
      "--dsw-alias-state-idle-primary": "#abb2bf8c",
      "--dsw-alias-state-success-primary": "#109868",
      "--dsw-alias-state-warn-primary": "#d19a66",
      "--dsw-specific-sidebar-fill": "#21252b"
    }
  },
  {
    "id": "vscode-dracula-theme-theme-dracula",
    "name": "Dracula",
    "source": "dracula-theme.theme-dracula",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#282A36",
      "--dsw-alias-bg-layer-1": "#21222C",
      "--dsw-alias-bg-layer-2": "#21222C",
      "--dsw-alias-bg-overlay": "#282A36",
      "--dsw-alias-border-l1": "#6272A4",
      "--dsw-alias-border-l2": "#BD93F9",
      "--dsw-alias-brand-primary": "#FF79C6",
      "--dsw-alias-label-primary": "#F8F8F2",
      "--dsw-alias-label-secondary": "#F8F8F2",
      "--dsw-alias-state-error-primary": "#FF5555",
      "--dsw-alias-state-idle-primary": "#F8F8F28c",
      "--dsw-alias-state-success-primary": "#50FA7B80",
      "--dsw-alias-state-warn-primary": "#8BE9FD",
      "--dsw-specific-sidebar-fill": "#21222C"
    }
  },
  {
    "id": "vscode-github-github-vscode-theme",
    "name": "GitHub Light",
    "source": "GitHub.github-vscode-theme",
    "colorScheme": "light",
    "tokens": {
      "--dsw-alias-bg-base": "#fff",
      "--dsw-alias-bg-layer-1": "#f6f8fa",
      "--dsw-alias-bg-layer-2": "#f6f8fa",
      "--dsw-alias-bg-overlay": "#f6f8fa",
      "--dsw-alias-border-l1": "#2188ff",
      "--dsw-alias-border-l2": "#e1e4e8",
      "--dsw-alias-brand-primary": "#2188ff",
      "--dsw-alias-label-primary": "#24292e",
      "--dsw-alias-label-secondary": "#6a737d",
      "--dsw-alias-state-error-primary": "#cb2431",
      "--dsw-alias-state-idle-primary": "#6a737d8c",
      "--dsw-alias-state-success-primary": "#28a745",
      "--dsw-alias-state-warn-primary": "#f9c513",
      "--dsw-specific-sidebar-fill": "#f6f8fa"
    }
  },
  {
    "id": "vscode-arcticicestudio-nord-visual-studio-code",
    "name": "Nord",
    "source": "arcticicestudio.nord-visual-studio-code",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#2e3440",
      "--dsw-alias-bg-layer-1": "#2e3440",
      "--dsw-alias-bg-layer-2": "#2e3440",
      "--dsw-alias-bg-overlay": "#3b4252",
      "--dsw-alias-border-l1": "#3b4252",
      "--dsw-alias-border-l2": "#3b4252",
      "--dsw-alias-brand-primary": "#88c0d0",
      "--dsw-alias-label-primary": "#d8dee9",
      "--dsw-alias-label-secondary": "#d8dee9e6",
      "--dsw-alias-state-error-primary": "#bf616a",
      "--dsw-alias-state-idle-primary": "#d8dee98c",
      "--dsw-alias-state-success-primary": "#a3be8c",
      "--dsw-alias-state-warn-primary": "#ebcb8b",
      "--dsw-specific-sidebar-fill": "#2e3440"
    }
  },
  {
    "id": "vscode-catppuccin-catppuccin-vsc",
    "name": "Catppuccin Mocha",
    "source": "Catppuccin.catppuccin-vsc",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#1e1e2e",
      "--dsw-alias-bg-layer-1": "#181825",
      "--dsw-alias-bg-layer-2": "#181825",
      "--dsw-alias-bg-overlay": "#181825",
      "--dsw-alias-border-l1": "#cba6f7",
      "--dsw-alias-border-l2": "#585b70",
      "--dsw-alias-brand-primary": "#cba6f7",
      "--dsw-alias-label-primary": "#cdd6f4",
      "--dsw-alias-label-secondary": "#cdd6f4",
      "--dsw-alias-state-error-primary": "#f38ba8",
      "--dsw-alias-state-idle-primary": "#cdd6f48c",
      "--dsw-alias-state-success-primary": "#a6e3a1",
      "--dsw-alias-state-warn-primary": "#fab387",
      "--dsw-specific-sidebar-fill": "#181825"
    }
  },
  {
    "id": "vscode-avetis-tokyo-night",
    "name": "Tokyo Gogh Alt",
    "source": "Avetis.tokyo-night",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#1a1b26",
      "--dsw-alias-bg-layer-1": "#1d1f2d",
      "--dsw-alias-bg-layer-2": "#1d1f2d",
      "--dsw-alias-bg-overlay": "#141520",
      "--dsw-alias-border-l1": "#414868",
      "--dsw-alias-border-l2": "#8d92ab10",
      "--dsw-alias-brand-primary": "#b8364f",
      "--dsw-alias-label-primary": "#c0caf5",
      "--dsw-alias-label-secondary": "#c0caf5",
      "--dsw-alias-state-error-primary": "#f77676",
      "--dsw-alias-state-idle-primary": "#c0caf58c",
      "--dsw-alias-state-success-primary": "#5b8430",
      "--dsw-alias-state-warn-primary": "#d79a42",
      "--dsw-specific-sidebar-fill": "#1d1f2d"
    }
  },
  {
    "id": "vscode-monokai-theme-monokai-pro-vscode",
    "name": "Monokai Classic",
    "source": "monokai.theme-monokai-pro-vscode",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#272822",
      "--dsw-alias-bg-layer-1": "#1d1e19",
      "--dsw-alias-bg-layer-2": "#3b3c35",
      "--dsw-alias-bg-overlay": "#3b3c35",
      "--dsw-alias-border-l1": "#6e7066",
      "--dsw-alias-border-l2": "#161613",
      "--dsw-alias-brand-primary": "#e6db74",
      "--dsw-alias-label-primary": "#fdfff1",
      "--dsw-alias-label-secondary": "#919288",
      "--dsw-alias-state-error-primary": "#f92672",
      "--dsw-alias-state-idle-primary": "#9192888c",
      "--dsw-alias-state-success-primary": "#a6e22e",
      "--dsw-alias-state-warn-primary": "#fd971f",
      "--dsw-specific-sidebar-fill": "#1d1e19"
    }
  },
  {
    "id": "vscode-solarizedone-solarized-one",
    "name": "Solarized One",
    "source": "SolarizedOne.solarized-one",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#1f2126",
      "--dsw-alias-bg-layer-1": "#1f2126",
      "--dsw-alias-bg-layer-2": "#1f2126",
      "--dsw-alias-bg-overlay": "#21252B",
      "--dsw-alias-border-l1": "#21252B",
      "--dsw-alias-border-l2": "#21252B",
      "--dsw-alias-brand-primary": "#21252B",
      "--dsw-alias-label-primary": "#839496",
      "--dsw-alias-label-secondary": "#93a1a1",
      "--dsw-alias-state-error-primary": "#ffeaea",
      "--dsw-alias-state-idle-primary": "#93a1a18c",
      "--dsw-alias-state-success-primary": "#4ed17e",
      "--dsw-alias-state-warn-primary": "#d19a66",
      "--dsw-specific-sidebar-fill": "#1f2126"
    }
  },
  {
    "id": "vscode-cweijan-onedark-modern",
    "name": "One Dark Modern",
    "source": "cweijan.onedark-modern",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#282c34",
      "--dsw-alias-bg-layer-1": "#21252b",
      "--dsw-alias-bg-layer-2": "#21252b",
      "--dsw-alias-bg-overlay": "#21252b",
      "--dsw-alias-border-l1": "#3e4452",
      "--dsw-alias-border-l2": "#3e4452",
      "--dsw-alias-brand-primary": "#4d78cc",
      "--dsw-alias-label-primary": "#abb2bf",
      "--dsw-alias-label-secondary": "#6f7784",
      "--dsw-alias-state-error-primary": "#c45f56",
      "--dsw-alias-state-idle-primary": "#6f77848c",
      "--dsw-alias-state-success-primary": "#109868",
      "--dsw-alias-state-warn-primary": "#d19a66",
      "--dsw-specific-sidebar-fill": "#21252b"
    }
  },
  {
    "id": "vscode-qufiwefefwoyn-kanagawa",
    "name": "Kanagawa",
    "source": "qufiwefefwoyn.kanagawa",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#1F1F28",
      "--dsw-alias-bg-layer-1": "#1F1F28",
      "--dsw-alias-bg-layer-2": "#1f1f28",
      "--dsw-alias-bg-overlay": "#1F1F28",
      "--dsw-alias-border-l1": "#223249",
      "--dsw-alias-border-l2": "#16161D",
      "--dsw-alias-brand-primary": "#658594",
      "--dsw-alias-label-primary": "#DCD7BA",
      "--dsw-alias-label-secondary": "#DCD7BA",
      "--dsw-alias-state-error-primary": "#E82424",
      "--dsw-alias-state-idle-primary": "#DCD7BA8c",
      "--dsw-alias-state-success-primary": "#76946A",
      "--dsw-alias-state-warn-primary": "#FF9E3B",
      "--dsw-specific-sidebar-fill": "#1F1F28"
    }
  },
  {
    "id": "vscode-ryanolsonx-solarized",
    "name": "Solarized Light+",
    "source": "ryanolsonx.solarized",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#fdf6e3",
      "--dsw-alias-bg-layer-1": "#00212b",
      "--dsw-alias-bg-layer-2": "#00212b",
      "--dsw-alias-bg-overlay": "#004052",
      "--dsw-alias-border-l1": "#2aa19899",
      "--dsw-alias-border-l2": "#2b2b4a",
      "--dsw-alias-brand-primary": "#2aa19899",
      "--dsw-alias-label-primary": "#657b83",
      "--dsw-alias-label-secondary": "#93a1a1",
      "--dsw-alias-state-error-primary": "#ffeaea",
      "--dsw-alias-state-idle-primary": "#93a1a18c",
      "--dsw-alias-state-success-primary": "#4ed17e",
      "--dsw-alias-state-warn-primary": "#d19a66",
      "--dsw-specific-sidebar-fill": "#00212b"
    }
  },
  {
    "id": "vscode-whizkydee-material-palenight-theme",
    "name": "Palenight Italic",
    "source": "whizkydee.material-palenight-theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#292D3E",
      "--dsw-alias-bg-layer-1": "#292D3E",
      "--dsw-alias-bg-layer-2": "#31364a",
      "--dsw-alias-bg-overlay": "#292D3E",
      "--dsw-alias-border-l1": "#282B3C",
      "--dsw-alias-border-l2": "#282B3C",
      "--dsw-alias-brand-primary": "#7e57c2",
      "--dsw-alias-label-primary": "#BFC7D5",
      "--dsw-alias-label-secondary": "#6C739A",
      "--dsw-alias-state-error-primary": "#EF5350",
      "--dsw-alias-state-idle-primary": "#6C739A8c",
      "--dsw-alias-state-success-primary": "#9CCC65",
      "--dsw-alias-state-warn-primary": "#FFCA28",
      "--dsw-specific-sidebar-fill": "#292D3E"
    }
  },
  {
    "id": "vscode-vscode-theme-solarized-dark",
    "name": "Solarized (dark)",
    "source": "vscode.theme-solarized-dark",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#002B36",
      "--dsw-alias-bg-layer-1": "#00212B",
      "--dsw-alias-bg-layer-2": "#00212B",
      "--dsw-alias-bg-overlay": "#004052",
      "--dsw-alias-border-l1": "#2AA19899",
      "--dsw-alias-border-l2": "#2b2b4a",
      "--dsw-alias-brand-primary": "#2AA19899",
      "--dsw-alias-label-primary": "#839496",
      "--dsw-alias-label-secondary": "#93A1A1",
      "--dsw-alias-state-error-primary": "#ffeaea",
      "--dsw-alias-state-idle-primary": "#93A1A18c",
      "--dsw-alias-state-success-primary": "#4ed17e",
      "--dsw-alias-state-warn-primary": "#d19a66",
      "--dsw-specific-sidebar-fill": "#00212B"
    }
  },
  {
    "id": "vscode-vscode-theme-kimbie-dark",
    "name": "Kimbie Dark",
    "source": "vscode.theme-kimbie-dark",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#221a0f",
      "--dsw-alias-bg-layer-1": "#362712",
      "--dsw-alias-bg-layer-2": "#131510",
      "--dsw-alias-bg-overlay": "#221a14",
      "--dsw-alias-border-l1": "#a57a4c",
      "--dsw-alias-border-l2": "#a57a4c",
      "--dsw-alias-brand-primary": "#6e583b",
      "--dsw-alias-label-primary": "#d3af86",
      "--dsw-alias-label-secondary": "#CCCCCC",
      "--dsw-alias-state-error-primary": "#f48771",
      "--dsw-alias-state-idle-primary": "#d3af868c",
      "--dsw-alias-state-success-primary": "#4ed17e",
      "--dsw-alias-state-warn-primary": "#d19a66",
      "--dsw-specific-sidebar-fill": "#362712"
    }
  }
];

const EXTRA_VSCODE_THEMES = [
  {
    "id": "vscode-github-github-dark",
    "name": "GitHub Dark",
    "displayName": "GitHub Dark",
    "description": "Bundled VS Code theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#0d1117",
      "--dsw-alias-bg-layer-1": "#161b22",
      "--dsw-alias-bg-layer-2": "#21262d",
      "--dsw-alias-bg-overlay": "#21262d",
      "--dsw-alias-border-l1": "#30363d",
      "--dsw-alias-border-l2": "#3d444d",
      "--dsw-alias-brand-primary": "#58a6ff",
      "--dsw-alias-label-primary": "#c9d1d9",
      "--dsw-alias-label-secondary": "#8b949e",
      "--dsw-alias-state-error-primary": "#f85149",
      "--dsw-alias-state-idle-primary": "#c9d1d98c",
      "--dsw-alias-state-success-primary": "#3fb950",
      "--dsw-alias-state-warn-primary": "#d29922",
      "--dsw-specific-sidebar-fill": "#010409"
    },
    "sourceKind": "vscode",
    "sourceLabel": "VS Code",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "vscode-rose-pine-rose-pine",
    "name": "Rosé Pine",
    "displayName": "Rosé Pine",
    "description": "Bundled VS Code theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#191724",
      "--dsw-alias-bg-layer-1": "#1f1d2e",
      "--dsw-alias-bg-layer-2": "#26233a",
      "--dsw-alias-bg-overlay": "#26233a",
      "--dsw-alias-border-l1": "#403d52",
      "--dsw-alias-border-l2": "#524f67",
      "--dsw-alias-brand-primary": "#c4a7e7",
      "--dsw-alias-label-primary": "#e0def4",
      "--dsw-alias-label-secondary": "#908caa",
      "--dsw-alias-state-error-primary": "#eb6f92",
      "--dsw-alias-state-idle-primary": "#e0def48c",
      "--dsw-alias-state-success-primary": "#9ccfd8",
      "--dsw-alias-state-warn-primary": "#f6c177",
      "--dsw-specific-sidebar-fill": "#1f1d2e"
    },
    "sourceKind": "vscode",
    "sourceLabel": "VS Code",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "vscode-night-owl-night-owl",
    "name": "Night Owl",
    "displayName": "Night Owl",
    "description": "Bundled VS Code theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#011627",
      "--dsw-alias-bg-layer-1": "#0b2942",
      "--dsw-alias-bg-layer-2": "#1d3b53",
      "--dsw-alias-bg-overlay": "#1d3b53",
      "--dsw-alias-border-l1": "#1d3b53",
      "--dsw-alias-border-l2": "#2b5278",
      "--dsw-alias-brand-primary": "#82aaff",
      "--dsw-alias-label-primary": "#d6deeb",
      "--dsw-alias-label-secondary": "#637777",
      "--dsw-alias-state-error-primary": "#ef5350",
      "--dsw-alias-state-idle-primary": "#d6deeb8c",
      "--dsw-alias-state-success-primary": "#addb67",
      "--dsw-alias-state-warn-primary": "#ecc48d",
      "--dsw-specific-sidebar-fill": "#01111d"
    },
    "sourceKind": "vscode",
    "sourceLabel": "VS Code",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "vscode-material-ocean",
    "name": "Material Ocean",
    "displayName": "Material Ocean",
    "description": "Bundled VS Code theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#0f111a",
      "--dsw-alias-bg-layer-1": "#1a1c25",
      "--dsw-alias-bg-layer-2": "#24263a",
      "--dsw-alias-bg-overlay": "#24263a",
      "--dsw-alias-border-l1": "#2f334d",
      "--dsw-alias-border-l2": "#3b3f5c",
      "--dsw-alias-brand-primary": "#82aaff",
      "--dsw-alias-label-primary": "#8f93a2",
      "--dsw-alias-label-secondary": "#4b526d",
      "--dsw-alias-state-error-primary": "#f07178",
      "--dsw-alias-state-idle-primary": "#8f93a28c",
      "--dsw-alias-state-success-primary": "#c3e88d",
      "--dsw-alias-state-warn-primary": "#ffcb6b",
      "--dsw-specific-sidebar-fill": "#0f111a"
    },
    "sourceKind": "vscode",
    "sourceLabel": "VS Code",
    "kind": "ui",
    "bundled": true
  }
];

const BUNDLED_JETBRAINS_THEMES = [
  {
    "id": "jetbrains-bundled-high-contrast",
    "name": "High Contrast",
    "displayName": "High Contrast",
    "description": "by JetBrains · parent: Darcula",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#000000",
      "--dsw-alias-bg-layer-1": "#141414",
      "--dsw-alias-bg-layer-2": "#242424",
      "--dsw-alias-bg-overlay": "#450073",
      "--dsw-alias-border-l1": "#e6e6e6",
      "--dsw-alias-border-l2": "#b3b3b3",
      "--dsw-alias-brand-primary": "#3333ff",
      "--dsw-alias-label-primary": "#ffffff",
      "--dsw-alias-label-secondary": "#e0861f",
      "--dsw-alias-state-error-primary": "#fa3232",
      "--dsw-alias-state-idle-primary": "#ffffff8c",
      "--dsw-alias-state-success-primary": "#50a661",
      "--dsw-alias-state-warn-primary": "#e0861f",
      "--dsw-specific-sidebar-fill": "#141414"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-darcula",
    "name": "IntelliJ Darcula",
    "displayName": "IntelliJ Darcula",
    "description": "by JetBrains",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#3c3f41",
      "--dsw-alias-bg-layer-1": "#3e434c",
      "--dsw-alias-bg-layer-2": "#45494a",
      "--dsw-alias-bg-overlay": "#3c3f41",
      "--dsw-alias-border-l1": "#646464",
      "--dsw-alias-border-l2": "#1e1f22",
      "--dsw-alias-brand-primary": "#3d6185",
      "--dsw-alias-label-primary": "#bbbbbb",
      "--dsw-alias-label-secondary": "#787878",
      "--dsw-alias-state-error-primary": "#8b3c3c",
      "--dsw-alias-state-idle-primary": "#bbbbbb8c",
      "--dsw-alias-state-success-primary": "#4caf7d",
      "--dsw-alias-state-warn-primary": "#d9a441",
      "--dsw-specific-sidebar-fill": "#3e434c"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-light",
    "name": "IntelliJ Light",
    "displayName": "IntelliJ Light",
    "description": "by JetBrains · parent: IntelliJ",
    "colorScheme": "light",
    "tokens": {
      "--dsw-alias-bg-base": "#ffffff",
      "--dsw-alias-bg-layer-1": "#f4f4f4",
      "--dsw-alias-bg-layer-2": "#ebebeb",
      "--dsw-alias-bg-overlay": "#ebebeb",
      "--dsw-alias-border-l1": "#d7d7d7",
      "--dsw-alias-border-l2": "#c0c0c0",
      "--dsw-alias-brand-primary": "#1f1f1f",
      "--dsw-alias-label-primary": "#1f1f1f",
      "--dsw-alias-label-secondary": "#1f1f1fb8",
      "--dsw-alias-state-error-primary": "#e05a5a",
      "--dsw-alias-state-idle-primary": "#1f1f1f8c",
      "--dsw-alias-state-success-primary": "#4caf7d",
      "--dsw-alias-state-warn-primary": "#d9a441",
      "--dsw-specific-sidebar-fill": "#ffffff"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-one-dark",
    "name": "One Dark",
    "displayName": "One Dark",
    "description": "Bundled JetBrains theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#282c34",
      "--dsw-alias-bg-layer-1": "#21252b",
      "--dsw-alias-bg-layer-2": "#2c313a",
      "--dsw-alias-bg-overlay": "#2c313a",
      "--dsw-alias-border-l1": "#3e4452",
      "--dsw-alias-border-l2": "#4b5263",
      "--dsw-alias-brand-primary": "#61afef",
      "--dsw-alias-label-primary": "#abb2bf",
      "--dsw-alias-label-secondary": "#7f848e",
      "--dsw-alias-state-error-primary": "#e06c75",
      "--dsw-alias-state-idle-primary": "#abb2bf8c",
      "--dsw-alias-state-success-primary": "#98c379",
      "--dsw-alias-state-warn-primary": "#e5c07b",
      "--dsw-specific-sidebar-fill": "#21252b"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-tokyo-night",
    "name": "Tokyo Night",
    "displayName": "Tokyo Night",
    "description": "Bundled JetBrains theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#1a1b26",
      "--dsw-alias-bg-layer-1": "#16161e",
      "--dsw-alias-bg-layer-2": "#1f2335",
      "--dsw-alias-bg-overlay": "#1f2335",
      "--dsw-alias-border-l1": "#414868",
      "--dsw-alias-border-l2": "#565f89",
      "--dsw-alias-brand-primary": "#7aa2f7",
      "--dsw-alias-label-primary": "#c0caf5",
      "--dsw-alias-label-secondary": "#565f89",
      "--dsw-alias-state-error-primary": "#f7768e",
      "--dsw-alias-state-idle-primary": "#c0caf58c",
      "--dsw-alias-state-success-primary": "#9ece6a",
      "--dsw-alias-state-warn-primary": "#e0af68",
      "--dsw-specific-sidebar-fill": "#16161e"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-monokai-pro",
    "name": "Monokai Pro",
    "displayName": "Monokai Pro",
    "description": "Bundled JetBrains theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#2d2a2e",
      "--dsw-alias-bg-layer-1": "#221f22",
      "--dsw-alias-bg-layer-2": "#403e41",
      "--dsw-alias-bg-overlay": "#403e41",
      "--dsw-alias-border-l1": "#5b595c",
      "--dsw-alias-border-l2": "#727072",
      "--dsw-alias-brand-primary": "#ffd866",
      "--dsw-alias-label-primary": "#fcfcfa",
      "--dsw-alias-label-secondary": "#939293",
      "--dsw-alias-state-error-primary": "#ff6188",
      "--dsw-alias-state-idle-primary": "#fcfcfa8c",
      "--dsw-alias-state-success-primary": "#a9dc76",
      "--dsw-alias-state-warn-primary": "#fc9867",
      "--dsw-specific-sidebar-fill": "#221f22"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-solarized-dark",
    "name": "Solarized Dark",
    "displayName": "Solarized Dark",
    "description": "Bundled JetBrains theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#002b36",
      "--dsw-alias-bg-layer-1": "#073642",
      "--dsw-alias-bg-layer-2": "#0a4050",
      "--dsw-alias-bg-overlay": "#0a4050",
      "--dsw-alias-border-l1": "#586e75",
      "--dsw-alias-border-l2": "#657b83",
      "--dsw-alias-brand-primary": "#268bd2",
      "--dsw-alias-label-primary": "#93a1a1",
      "--dsw-alias-label-secondary": "#657b83",
      "--dsw-alias-state-error-primary": "#dc322f",
      "--dsw-alias-state-idle-primary": "#93a1a18c",
      "--dsw-alias-state-success-primary": "#859900",
      "--dsw-alias-state-warn-primary": "#b58900",
      "--dsw-specific-sidebar-fill": "#073642"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-nord",
    "name": "Nord",
    "displayName": "Nord",
    "description": "Bundled JetBrains theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#2e3440",
      "--dsw-alias-bg-layer-1": "#3b4252",
      "--dsw-alias-bg-layer-2": "#434c5e",
      "--dsw-alias-bg-overlay": "#434c5e",
      "--dsw-alias-border-l1": "#4c566a",
      "--dsw-alias-border-l2": "#616e88",
      "--dsw-alias-brand-primary": "#88c0d0",
      "--dsw-alias-label-primary": "#d8dee9",
      "--dsw-alias-label-secondary": "#81a1c1",
      "--dsw-alias-state-error-primary": "#bf616a",
      "--dsw-alias-state-idle-primary": "#d8dee98c",
      "--dsw-alias-state-success-primary": "#a3be8c",
      "--dsw-alias-state-warn-primary": "#ebcb8b",
      "--dsw-specific-sidebar-fill": "#2e3440"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-material-palenight",
    "name": "Material Palenight",
    "displayName": "Material Palenight",
    "description": "Bundled JetBrains theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#292d3e",
      "--dsw-alias-bg-layer-1": "#1f2233",
      "--dsw-alias-bg-layer-2": "#32374d",
      "--dsw-alias-bg-overlay": "#32374d",
      "--dsw-alias-border-l1": "#3a3f58",
      "--dsw-alias-border-l2": "#4a506b",
      "--dsw-alias-brand-primary": "#82aaff",
      "--dsw-alias-label-primary": "#a6accd",
      "--dsw-alias-label-secondary": "#676e95",
      "--dsw-alias-state-error-primary": "#f07178",
      "--dsw-alias-state-idle-primary": "#a6accd8c",
      "--dsw-alias-state-success-primary": "#c3e88d",
      "--dsw-alias-state-warn-primary": "#ffcb6b",
      "--dsw-specific-sidebar-fill": "#1f2233"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "jetbrains-bundled-high-contrast-editor",
    "name": "High Contrast Editor",
    "displayName": "High Contrast Editor",
    "description": "Editor color scheme · parent: Darcula",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#131314",
      "--dsw-alias-bg-layer-1": "#242425",
      "--dsw-alias-bg-layer-2": "#313132",
      "--dsw-alias-bg-overlay": "#313132",
      "--dsw-alias-border-l1": "#999999",
      "--dsw-alias-border-l2": "#4f4f50",
      "--dsw-alias-brand-primary": "#006280",
      "--dsw-alias-label-primary": "#ebebeb",
      "--dsw-alias-label-secondary": "#ebebebb8",
      "--dsw-alias-state-error-primary": "#e05a5a",
      "--dsw-alias-state-idle-primary": "#ebebeb8c",
      "--dsw-alias-state-success-primary": "#4caf7d",
      "--dsw-alias-state-warn-primary": "#d9a441",
      "--dsw-specific-sidebar-fill": "#242425"
    },
    "sourceKind": "jetbrains",
    "sourceLabel": "JetBrains",
    "kind": "editor",
    "bundled": true
  }
];

const BUNDLED_ZED_THEMES = [
  {
    "id": "zed-bundled-one-dark",
    "name": "One Dark",
    "displayName": "One Dark",
    "description": "from One · by Zed Industries",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#3b414d",
      "--dsw-alias-bg-layer-1": "#2e343e",
      "--dsw-alias-bg-layer-2": "#282c33",
      "--dsw-alias-bg-overlay": "#2f343e",
      "--dsw-alias-border-l1": "#464b57",
      "--dsw-alias-border-l2": "#363c46",
      "--dsw-alias-brand-primary": "#74ade8",
      "--dsw-alias-label-primary": "#dce0e5",
      "--dsw-alias-label-secondary": "#a9afbc",
      "--dsw-alias-state-error-primary": "#d07277",
      "--dsw-alias-state-idle-primary": "#dce0e58c",
      "--dsw-alias-state-success-primary": "#a1c181",
      "--dsw-alias-state-warn-primary": "#dec184",
      "--dsw-specific-sidebar-fill": "#2f343e"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "zed-bundled-one-light",
    "name": "One Light",
    "displayName": "One Light",
    "description": "from One · by Zed Industries",
    "colorScheme": "light",
    "tokens": {
      "--dsw-alias-bg-base": "#dcdcdd",
      "--dsw-alias-bg-layer-1": "#ebebec",
      "--dsw-alias-bg-layer-2": "#fafafa",
      "--dsw-alias-bg-overlay": "#ebebec",
      "--dsw-alias-border-l1": "#c9c9ca",
      "--dsw-alias-border-l2": "#dfdfe0",
      "--dsw-alias-brand-primary": "#5c78e2",
      "--dsw-alias-label-primary": "#242529",
      "--dsw-alias-label-secondary": "#58585a",
      "--dsw-alias-state-error-primary": "#d36151",
      "--dsw-alias-state-idle-primary": "#2425298c",
      "--dsw-alias-state-success-primary": "#669f59",
      "--dsw-alias-state-warn-primary": "#a48819",
      "--dsw-specific-sidebar-fill": "#ebebec"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "zed-bundled-ayu-dark",
    "name": "Ayu Dark",
    "displayName": "Ayu Dark",
    "description": "Bundled Zed theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#0f1419",
      "--dsw-alias-bg-layer-1": "#14191f",
      "--dsw-alias-bg-layer-2": "#1a1f26",
      "--dsw-alias-bg-overlay": "#1a1f26",
      "--dsw-alias-border-l1": "#253340",
      "--dsw-alias-border-l2": "#33415c",
      "--dsw-alias-brand-primary": "#ff7733",
      "--dsw-alias-label-primary": "#e6e1cf",
      "--dsw-alias-label-secondary": "#5c6773",
      "--dsw-alias-state-error-primary": "#ff3333",
      "--dsw-alias-state-idle-primary": "#e6e1cf8c",
      "--dsw-alias-state-success-primary": "#b8cc52",
      "--dsw-alias-state-warn-primary": "#ffb454",
      "--dsw-specific-sidebar-fill": "#14191f"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "zed-bundled-ayu-light",
    "name": "Ayu Light",
    "displayName": "Ayu Light",
    "description": "Bundled Zed theme",
    "colorScheme": "light",
    "tokens": {
      "--dsw-alias-bg-base": "#fafafa",
      "--dsw-alias-bg-layer-1": "#f3f4f5",
      "--dsw-alias-bg-layer-2": "#ffffff",
      "--dsw-alias-bg-overlay": "#ffffff",
      "--dsw-alias-border-l1": "#d9d9d9",
      "--dsw-alias-border-l2": "#c7c7c7",
      "--dsw-alias-brand-primary": "#ff9940",
      "--dsw-alias-label-primary": "#5c6773",
      "--dsw-alias-label-secondary": "#828c99",
      "--dsw-alias-state-error-primary": "#f51818",
      "--dsw-alias-state-idle-primary": "#5c67738c",
      "--dsw-alias-state-success-primary": "#86b300",
      "--dsw-alias-state-warn-primary": "#f29718",
      "--dsw-specific-sidebar-fill": "#f3f4f5"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "zed-bundled-gruvbox-dark",
    "name": "Gruvbox Dark",
    "displayName": "Gruvbox Dark",
    "description": "Bundled Zed theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#282828",
      "--dsw-alias-bg-layer-1": "#3c3836",
      "--dsw-alias-bg-layer-2": "#504945",
      "--dsw-alias-bg-overlay": "#504945",
      "--dsw-alias-border-l1": "#504945",
      "--dsw-alias-border-l2": "#665c54",
      "--dsw-alias-brand-primary": "#fabd2f",
      "--dsw-alias-label-primary": "#ebdbb2",
      "--dsw-alias-label-secondary": "#a89984",
      "--dsw-alias-state-error-primary": "#fb4934",
      "--dsw-alias-state-idle-primary": "#ebdbb28c",
      "--dsw-alias-state-success-primary": "#b8bb26",
      "--dsw-alias-state-warn-primary": "#fe8019",
      "--dsw-specific-sidebar-fill": "#3c3836"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "zed-bundled-gruvbox-light",
    "name": "Gruvbox Light",
    "displayName": "Gruvbox Light",
    "description": "Bundled Zed theme",
    "colorScheme": "light",
    "tokens": {
      "--dsw-alias-bg-base": "#fbf1c7",
      "--dsw-alias-bg-layer-1": "#ebdbb2",
      "--dsw-alias-bg-layer-2": "#f2e5bc",
      "--dsw-alias-bg-overlay": "#f2e5bc",
      "--dsw-alias-border-l1": "#d5c4a1",
      "--dsw-alias-border-l2": "#bdae93",
      "--dsw-alias-brand-primary": "#b57614",
      "--dsw-alias-label-primary": "#3c3836",
      "--dsw-alias-label-secondary": "#7c6f64",
      "--dsw-alias-state-error-primary": "#cc241d",
      "--dsw-alias-state-idle-primary": "#3c38368c",
      "--dsw-alias-state-success-primary": "#79740e",
      "--dsw-alias-state-warn-primary": "#d65d0e",
      "--dsw-specific-sidebar-fill": "#ebdbb2"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "zed-bundled-tokyo-night",
    "name": "Tokyo Night",
    "displayName": "Tokyo Night",
    "description": "Bundled Zed theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#1a1b26",
      "--dsw-alias-bg-layer-1": "#16161e",
      "--dsw-alias-bg-layer-2": "#1f2335",
      "--dsw-alias-bg-overlay": "#1f2335",
      "--dsw-alias-border-l1": "#414868",
      "--dsw-alias-border-l2": "#565f89",
      "--dsw-alias-brand-primary": "#7aa2f7",
      "--dsw-alias-label-primary": "#c0caf5",
      "--dsw-alias-label-secondary": "#565f89",
      "--dsw-alias-state-error-primary": "#f7768e",
      "--dsw-alias-state-idle-primary": "#c0caf58c",
      "--dsw-alias-state-success-primary": "#9ece6a",
      "--dsw-alias-state-warn-primary": "#e0af68",
      "--dsw-specific-sidebar-fill": "#16161e"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "zed-bundled-catppuccin-mocha",
    "name": "Catppuccin Mocha",
    "displayName": "Catppuccin Mocha",
    "description": "Bundled Zed theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#1e1e2e",
      "--dsw-alias-bg-layer-1": "#181825",
      "--dsw-alias-bg-layer-2": "#313244",
      "--dsw-alias-bg-overlay": "#313244",
      "--dsw-alias-border-l1": "#45475a",
      "--dsw-alias-border-l2": "#585b70",
      "--dsw-alias-brand-primary": "#cba6f7",
      "--dsw-alias-label-primary": "#cdd6f4",
      "--dsw-alias-label-secondary": "#a6adc8",
      "--dsw-alias-state-error-primary": "#f38ba8",
      "--dsw-alias-state-idle-primary": "#cdd6f48c",
      "--dsw-alias-state-success-primary": "#a6e3a1",
      "--dsw-alias-state-warn-primary": "#fab387",
      "--dsw-specific-sidebar-fill": "#181825"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  },
  {
    "id": "zed-bundled-solarized-dark",
    "name": "Solarized Dark",
    "displayName": "Solarized Dark",
    "description": "Bundled Zed theme",
    "colorScheme": "dark",
    "tokens": {
      "--dsw-alias-bg-base": "#002b36",
      "--dsw-alias-bg-layer-1": "#073642",
      "--dsw-alias-bg-layer-2": "#0a4050",
      "--dsw-alias-bg-overlay": "#0a4050",
      "--dsw-alias-border-l1": "#586e75",
      "--dsw-alias-border-l2": "#657b83",
      "--dsw-alias-brand-primary": "#268bd2",
      "--dsw-alias-label-primary": "#93a1a1",
      "--dsw-alias-label-secondary": "#657b83",
      "--dsw-alias-state-error-primary": "#dc322f",
      "--dsw-alias-state-idle-primary": "#93a1a18c",
      "--dsw-alias-state-success-primary": "#859900",
      "--dsw-alias-state-warn-primary": "#b58900",
      "--dsw-specific-sidebar-fill": "#073642"
    },
    "sourceKind": "zed",
    "sourceLabel": "Zed",
    "kind": "ui",
    "bundled": true
  }
];

for (const theme of EXTRA_VSCODE_THEMES) BUNDLED_THEMES.push(theme);
// The original curated catalog predates the `bundled` marker; every entry in
// this array is plugin-owned, so normalize it before the component reads it.
for (const theme of BUNDLED_THEMES) {
  if (theme.bundled === undefined) theme.bundled = true;
}


/* Generated from the dsh-pet repository (MIT) — embedded so the pet works offline. */
const PET_PIXEL_SPRITES = {
  palette: {".": "#00000000", "b": "#546AF5", "B": "#2E46D0", "w": "#FFFFFF", "K": "#0F1B4D", "P": "#FF9EBB", "R": "#8FB0FF", "g": "#9AA3B8", "G": "#6E7690", "q": "#F0F2F7", "k": "#3A4154"},
  sprites: {
    default: [
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "...................................................b............................",
      "...................................................bb...........................",
      "...................................bbbbbbbb.......bbb...........................",
      "........................bbbbbbbbbbbbbbbbbb........bbbb..........................",
      ".....................bbbbbbbbbbbbbbbbbbbb.........bbbbbb...........bb...........",
      "...................bbbbbbbbbbbbbbbbbbbbbb.........bbbbbbb.........bbbb..........",
      "..................bbbbbbbbbbbbbbbbbbbbbbb.........bbbbbbbb...bbbbbbbbb..........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbb........bbbbbbbbbbbbbbbbbbb...........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbbbb......bbbbbbbbbbbbbbbbbbb...........",
      "...............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbbbb...........",
      "..............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbbbb.............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbb..............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbb................",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbwwwwbbbb...bbbbbbb...................",
      "............bbbbwwwwwwbbbbbbbbbbbbbbbbbbbwwwwwwwwbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwbbbbbbbbbbbbbbbbwwwwwwwwbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwbbbbbbbbbbbbbwwwwwwwKKwbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwwwbbbbbbbbbbbwwwwwwKKKKbbbbPPPbbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwbbbbbbbbbwwwwwwKKKKbbbPPPPPbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwwbbbbbbbbwwwwwwKKKKbbbPPPPPbb....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwbbbbbbbbwwwwwwKKbbbbbPPPbb.....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwwbbbbbbbwwwwwwwwbbbbbbbbbb.....................",
      "............bbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbwwwwbbbbbbbbbbbb.....................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbb......................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbb......................",
      "............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbKKKKKKbb......................",
      ".............bbbbbbwwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbb.......................",
      ".............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbb........................",
      "..............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbb........................",
      "..............bbbbbbbbwwwwwwwwbbbwwwwwwwbbbbbbbbbbbbbbb.........................",
      "...............bbbbbbbbwwwwwwwbbbbbwwwwwwbbbbbbbbbbbbb..........................",
      "................bbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbbb...........................",
      "................bbbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbb...........................",
      ".................bbbbbbbbbbwwwwbbbbbbbbwwwwbbbbbbbbbbbb.........................",
      "..................bbbbbbbbbbbbbbbbbbbbbbwwwwbbbbbbbbbbbbb.......................",
      "...................bbbbbbbbbbbbbbbbbbbbbbbbwwbbbbbbbbbbbbb......................",
      ".....................bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.......................",
      "......................bbbbbbbbbbbbbbbbbbbbbbbbb...bbbbb.........................",
      "........................bbbbbbbbbbbbbbbbbbbbb...................................",
      "..........................bbbbbbbbbbbbbbbbb.....................................",
      "............................bbbbbbbbbbbbb.......................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
    ],
    working: [
      "................................................................................",
      "............................RRRR.........RRRR...................................",
      "...........................RRRRRRR.....RRRRRRR..................................",
      "...........................RRRRRRRR..RRRRRRRRR..................................",
      "............................RRRRRRRRRRRRRRRRR...................................",
      "................................RRRRRRRRR.......................................",
      ".................................RRRRRR.........................................",
      "..................................RRRR..........................................",
      "...................................RR...........................................",
      "...................................RR..............b............................",
      "...................................RR..............bb...........................",
      "...................................RRbbbbbb.......bbb...........................",
      "........................bbbbbbbbbbbbbbbbbb........bbbb..........................",
      ".....................bbbbbbbbbbbbbbbbbbbb.........bbbbbb...........bb...........",
      "...................bbbbbbbbbbbbbbbbbbbbbb.........bbbbbbb.........bbbb..........",
      "..................bbbbbbbbbbbbbbbbbbbbbbb.........bbbbbbbb...bbbbbbbbb..........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbb........bbbbbbbbbbbbbbbbbbb...........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbbbb......bbbbbbbbbbbbbbbbbbb...........",
      "...............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbbbb...........",
      "..............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbbbb.............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbb..............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbBBBBbbbb....bbbbbbbbbb................",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbBBBbbbbBBBbb...bbbbbbb...................",
      "............bbbbwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbbbbBBbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwwwbbbbbbbbbbbbbwwwwwwbbbbbbPPPbbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwbbbbbbbbbbwwwwwwKKbbbbPPPPPbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwwbbbbbbbbwwwwwwKKKKbbbPPPPPbb....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwbbbbbbbwwwwwwKKKKbbbbPPPbb.....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwwbbbbbbbwwwwwKKKKbbbbbbbbb.....................",
      "............bbbbbwwwwwwwwwwwwwwwwwwbbbbbbbwwwwwKKbbbbbbbbbb.....................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbb......................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbb......................",
      "............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbKKKKKKbb......................",
      ".............bbbbbbwwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbb.......................",
      ".............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbb........................",
      "..............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbb........................",
      "..............bbbbbbbbwwwwwwwwbbbwwwwwwwbbbbbbbbbbbbbbb.........................",
      "...............bbbbbbbbwwwwwwwbbbbbwwwwwwbbbbbbbbbbbbb..........................",
      "................bbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbbb...........................",
      "................bbbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbb...........................",
      ".................bbbbbbbbbbwwwwbbbbbbbbwwwwbbbbbbbbbbbb.........................",
      "..................bbbbbbbbbbbbbbbbbbbbbbwwwwbbbbbbbbbbbbb.......................",
      "...................bbbbbbbbbbbbbbbbbbbbbbbbwwbbbbbbbbbbbbb......................",
      ".....................bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.......................",
      "......................bbbbbbbbbbbbbbbbbbbbbbbbb...bbbbb.........................",
      "........................bbbbbbbbbbbbbbbbbbbbb...................................",
      "..........................bbbbbbbbbbbbbbbbb.....................................",
      "............................bbbbbbbbbbbbb.......................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
    ],
    attention: [
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "...................................................b............................",
      "...................................................bb...........................",
      "...................................bbbbbbbb.......bbb...........................",
      "........................bbbbbbbbbbbbbbbbbb........bbbb..........................",
      ".....................bbbbbbbbbbbbbbbbbbbb.........bbbbbb...........bb...........",
      "...................bbbbbbbbbbbbbbbbbbbbbb.........bbbbbbb.........bbbb..........",
      "..................bbbbbbbbbbbbbbbbbbbbbbb.........bbbbbbbb...bbbbbbbbb..........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbb........bbbbbbbbbbbbbbbbbbb...........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbbbb......bbbbbbbbbbbbbbbbbbb...........",
      "...............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbbbb...........",
      "..............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbBbb....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbBBbBBb....bbbbbbbbbbbbbbb.............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbBBbbbbbBB....bbbbbbbbbbbbb..............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbBbbbwwwwbbBB...bbbbbbbbbb................",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbwwwwwwwwbb...bbbbbbb...................",
      "............bbbbwwwwwwbbbbbbbbbbbbbbbbbbwwwwwwwwwwbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwbbbbbbbbbbbbbbbwwwwwwwwwwbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwbbbbbbbbbbbbwwwwwwwwKKKwbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwwwbbbbbbbbbbwwwwwwwKKKKKbbbPPPbbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwbbbbbbbbwwwwwwwKKKKKbbPPPPPbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwwbbbbbbbwwwwwwwKKKKKbbPPPPPbb....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwbbbbbbwwwwwwwKKKKKbbbPPPbb.....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwwbbbbbbwwwwwwwKKKbbbbbbbbb.....................",
      "............bbbbbwwwwwwwwwwwwwwwwwwbbbbbwwwwwwwwwwbbbbKbbbb.....................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbwwwwwwwwbbbbKbKKb......................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbwwwwbbbbbKbbbbK......................",
      "............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbKbbbbK......................",
      ".............bbbbbbwwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbKbbbbK......................",
      ".............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbKbbb.K......................",
      "..............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbKbKK.......................",
      "..............bbbbbbbbwwwwwwwwbbbwwwwwwwbbbbbbbbbbbbbbK.........................",
      "...............bbbbbbbbwwwwwwwbbbbbwwwwwwbbbbbbbbbbbbb..........................",
      "................bbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbbb...........................",
      "................bbbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbb...........................",
      ".................bbbbbbbbbbwwwwbbbbbbbbwwwwbbbbbbbbbbbb.........................",
      "..................bbbbbbbbbbbbbbbbbbbbbbwwwwbbbbbbbbbbbbb.......................",
      "...................bbbbbbbbbbbbbbbbbbbbbbbbwwbbbbbbbbbbbbb......................",
      ".....................bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.......................",
      "......................bbbbbbbbbbbbbbbbbbbbbbbbb...bbbbb.........................",
      "........................bbbbbbbbbbbbbbbbbbbbb...................................",
      "..........................bbbbbbbbbbbbbbbbb.....................................",
      "............................bbbbbbbbbbbbb.......................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
    ],
    done: [
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "...................................................b............................",
      "...................................................bb...........................",
      "...................................bbbbbbbb.......bbb...........................",
      "........................bbbbbbbbbbbbbbbbbb........bbbb..........................",
      ".....................bbbbbbbbbbbbbbbbbbbb.........bbbbbb...........bb...........",
      "...................bbbbbbbbbbbbbbbbbbbbbb.........bbbbbbb.........bbbb..........",
      "..................bbbbbbbbbbbbbbbbbbbbbbb.........bbbbbbbb...bbbbbbbbb..........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbb........bbbbbbbbbbbbbbbbbbb...........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbbbb......bbbbbbbbbbbbbbbbbbb...........",
      "...............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbbbb...........",
      "..............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbbbb.............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbb..............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbb................",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbKbbbbb...bbbbbbb...................",
      "............bbbbwwwwwwbbbbbbbbbbbbbbbbbbbbbbKbKbbbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwbbbbbbbbbbbbbbbbbbKbbbKbbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwbbbbbbbbbbbbbbbKbbbbbKbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwwwbbbbbbbbbbbbbKbbbbbKbbbbbPPPbbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwbbbbbbbbbbKbbbbbbbKbbbPPPPPbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwwbbbbbbbbKbbbbbbbbbKbbPPPPPbb....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwbbbbbbKbbbbbbbbbbbKbbPPPbb.....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbb.....................",
      "............bbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbb.....................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbb......................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbKbbbbbbbbbbbK......................",
      "............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbKbbbbbbbbbbK......................",
      ".............bbbbbbwwwwwwwwwwwwwwwwwwwbbbbbbbbKbbbbbbbbbK.......................",
      ".............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbKbbbbbbbbK.......................",
      "..............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbKKbbbbKK........................",
      "..............bbbbbbbbwwwwwwwwbbbwwwwwwwbbbbbbbbbbKKKKb.........................",
      "...............bbbbbbbbwwwwwwwbbbbbwwwwwwbbbbbbbbbbbbb..........................",
      "................bbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbbb...........................",
      "................bbbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbb...........................",
      ".................bbbbbbbbbbwwwwbbbbbbbbwwwwbbbbbbbbbbbb.........................",
      "..................bbbbbbbbbbbbbbbbbbbbbbwwwwbbbbbbbbbbbbb.......................",
      "...................bbbbbbbbbbbbbbbbbbbbbbbbwwbbbbbbbbbbbbb......................",
      ".....................bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.......................",
      "......................bbbbbbbbbbbbbbbbbbbbbbbbb...bbbbb.........................",
      "........................bbbbbbbbbbbbbbbbbbbbb...................................",
      "..........................bbbbbbbbbbbbbbbbb.....................................",
      "............................bbbbbbbbbbbbb.......................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
    ],
    idle: [
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "...................................................b............................",
      "...................................................bb...........................",
      "...................................bbbbbbbb.......bbb...........................",
      "........................bbbbbbbbbbbbbbbbbb........bbbb..........................",
      ".....................bbbbbbbbbbbbbbbbbbbb.........bbbbbb...........bb...........",
      "...................bbbbbbbbbbbbbbbbbbbbbb.........bbbbbbb.........bbbb..........",
      "..................bbbbbbbbbbbbbbbbbbbbbbb.........bbbbbbbb...bbbbbbbbb..........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbb........bbbbbbbbbbbbbbbbbbb...........",
      "................bbbbbbbbbbbbbbbbbbbbbbbbbbbb......bbbbbbbbbbbbbbbbbbb...........",
      "...............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbbbb...........",
      "..............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbbbbbb............",
      ".............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbbbb.............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbbbbb..............",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....bbbbbbbbbb................",
      "............bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb...bbbbbbb...................",
      "............bbbbwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb....................",
      "...........bbbbbwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbbPPPbbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbPPPPPbb....................",
      "...........bbbbbwwwwwwwwwwwwwwwwbbbbbbbKKKKKKKKKKKKbbPPPPPbb....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbPPPbb.....................",
      "...........bbbbbbwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbbb.....................",
      "............bbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbbbb.....................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbb......................",
      "............bbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbbbbb......................",
      "............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbKKKKKb......................",
      ".............bbbbbbwwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbbb.......................",
      ".............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbbb........................",
      "..............bbbbbbbwwwwwwwwwwwwwwwwwwbbbbbbbbbbbbbbbbb........................",
      "..............bbbbbbbbwwwwwwwwbbbwwwwwwwbbbbbbbbbbbbbbb.........................",
      "...............bbbbbbbbwwwwwwwbbbbbwwwwwwbbbbbbbbbbbbb..........................",
      "................bbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbbb...........................",
      "................bbbbbbbbbwwwwwwbbbbbbwwwwwbbbbbbbbbbb...........................",
      ".................bbbbbbbbbbwwwwbbbbbbbbwwwwbbbbbbbbbbbb.........................",
      "..................bbbbbbbbbbbbbbbbbbbbbbwwwwbbbbbbbbbbbbb.......................",
      "...................bbbbbbbbbbbbbbbbbbbbbbbbwwbbbbbbbbbbbbb......................",
      ".....................bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.......................",
      "......................bbbbbbbbbbbbbbbbbbbbbbbbb...bbbbb.........................",
      "........................bbbbbbbbbbbbbbbbbbbbb...................................",
      "..........................bbbbbbbbbbbbbbbbb.....................................",
      "............................bbbbbbbbbbbbb.......................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
    ],
    offline: [
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "...................................................g............................",
      "...................................................gg...........................",
      "...................................gggggggg.......ggg...........................",
      "........................gggggggggggggggggg........gggg..........................",
      ".....................gggggggggggggggggggg.........gggggg...........gg...........",
      "...................gggggggggggggggggggggg.........ggggggg.........gggg..........",
      "..................ggggggggggggggggggggggg.........gggggggg...ggggggggg..........",
      "................gggggggggggggggggggggggggg........ggggggggggggggggggg...........",
      "................gggggggggggggggggggggggggggg......ggggggggggggggggggg...........",
      "...............gggggggggggggggggggggggggggggg.....ggggggggggggggggggg...........",
      "..............gggggggggggggggggggggggggggggggg.....ggggggggggggggggg............",
      ".............gggggggggggggggggggggggggggggggggg....ggggggggggggggggg............",
      ".............ggggggggggggggggggggggggggggggggggg....ggggggggggggggg.............",
      "............ggggggggggggggggggggggggggggggggggggg....ggggggggggggg..............",
      "............gggggggggggggggggggggggggggggggggggggg....gggggggggg................",
      "............gggggggggggggggggggggggggggkgggggggggkg...ggggggg...................",
      "............ggggqqqqqqggggggggggggggggggkgggggggkggggggggggg....................",
      "...........gggggqqqqqqqqqggggggggggggggggkgggggkgggggggggggg....................",
      "...........gggggqqqqqqqqqqqgggggggggggggggkgggkggggggggggggg....................",
      "...........gggggqqqqqqqqqqqqqggggggggggggggkgkgggggggggggggg....................",
      "...........gggggqqqqqqqqqqqqqqqgggggggggggggkggggggggggggggg....................",
      "...........gggggqqqqqqqqqqqqqqqqgggggggggggkgkgggggggggggggg....................",
      "...........ggggggqqqqqqqqqqqqqqqqgggggggggkgggkgggggggggggg.....................",
      "...........ggggggqqqqqqqqqqqqqqqqqgggggggkgggggkggggggggggg.....................",
      "............gggggqqqqqqqqqqqqqqqqqqgggggkgggggggkgggggggggg.....................",
      "............ggggggqqqqqqqqqqqqqqqqqqgggkgggggggggkgggggggg......................",
      "............ggggggqqqqqqqqqqqqqqqqqqgggggggggggggggggggggg......................",
      "............gggggggqqqqqqqqqqqqqqqqqqggggggggggggggggggggg......................",
      ".............ggggggqqqqqqqqqqqqqqqqqqqgggggggggggggkkkkkk.......................",
      ".............gggggggqqqqqqqqqqqqqqqqqqgggggggggggggggggg........................",
      "..............gggggggqqqqqqqqqqqqqqqqqqggggggggggggggggg........................",
      "..............ggggggggqqqqqqqqgggqqqqqqqggggggggggggggg.........................",
      "...............ggggggggqqqqqqqgggggqqqqqqggggggggggggg..........................",
      "................ggggggggqqqqqqggggggqqqqqgggggggggggg...........................",
      "................gggggggggqqqqqqggggggqqqqqggggggggggg...........................",
      ".................ggggggggggqqqqggggggggqqqqgggggggggggg.........................",
      "..................ggggggggggggggggggggggqqqqggggggggggggg.......................",
      "...................ggggggggggggggggggggggggqqggggggggggggg......................",
      ".....................gggggggggggggggggggggggggggggggggggg.......................",
      "......................ggggggggggggggggggggggggg...ggggg.........................",
      "........................ggggggggggggggggggggg...................................",
      "..........................ggggggggggggggggg.....................................",
      "............................ggggggggggggg.......................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
      "................................................................................",
    ],
  },
};




/* Open-source notification sounds: Zulip (Apache-2.0). */

/* Open-source notification sounds: Zulip (Apache-2.0). */
const PET_SOUND_ZULIP_ASCEND = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_BEEP = 'data:audio/mpeg;base64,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WXABQNm4jrAxMZT5pDYnUE9GtIlMQU1FMy4xMDBVVVVV//sQxP8AxYg/N+0wyKClBWZ5jLwdVVVVVVVVVVVVVVVVVVVVVVVVDO01ABQCy0sUYVjqAxfJ658WgqlB1hBgFdVWMhShGJYVoEyKt+5P///////////////6lUxBTUUzLjEwMFVVVVX/+xDE/IDFZDE17L0k6IWHpzmDDU1VVVVVVVVVVVVVVVVVVVVqhAAAJwEGl9S7QYcAK42q1Br/////////////+3Q7+1BqdEDwgJNIKAAYIp8DgLGopTFnnq0qTEFNRTMuMTAwqqqqqv/7EMT2gMR8KzfsYSDgc4RlEYekhaqqqqqqqqqqqqoDRuAABXVzoiQuxYU4QkOMhT///////////////+6npC8QK5YVwMc8tUzD5E2f////////////////p0VMQU1FMy4xMDBVVVVV//sQxPKAxCwnMclkwKheBCc5hKDFVVVVVVVVVVVVVVVVVVUKpAAAFesaQwEGnoWEIv////////////////uUKVEQNk4tbpKoSjcUw9/////////////////LrUxBTUUzLjEwMFVVVVX/+xDE7YDCwBswh+GAaGIDZvkXpE1VVVVVVVVVVVVVVVVVVQoWAAAU1r2ASMCYlMAP///////////////+ram20SNAr1ZtDDgPh5Tgn/////////////////UqTEFNRTMuMTAwqqqqqv/7EMTqgMJoFzCH4eBoVgLlkQwkFaqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqi4AAAAGdQAjiJM9Mc4V6wRYTYlIQEOf///////////////d/ppMQU1FMy4xMDCqqqqq//sQxPAAwoAdLIwwZGh9AqTRnAwUqqqqqqqqqqqqqqqqqqqqqqqqFqAAAAM5TwsDGoQ6z/////////////////5gWAAr1hJR2hXCp////////////////6XdFUxBTUUzLjEwMFVVVVX/+xDE8YDEtBUfDT0iAEMCJZEH4ARVVVVVVVVVVVVVVVVVVRWgAAAVxbiYO8Rcpy3//////////////9P9D370LOsBmqlAPSlwLGP///////////////V/Ik6lTBW45HI5EQAAgJaYTf/7EMT0AcP4EyaJYMBgb4JkkYYEhGLehMNJII4tBqIi4kHgyIjpA5pCsuwaQrJNuRKpLuaRKqNsolUkb2USajbKJVMMgsJDQSJAUVDAVFTIS//////////+R5ZMQU1FMy4xMDBVVVVV//sQxPIBw7QPIoxgIGBogeSRnAAMVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE8gHDsA0ijGGAAGaB5FGMPARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTogcF0DScJRwAoY4HkYYeACFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxPABw1gPJolgAGBigaRRjGAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE8gHDuA0gjOMAAGcBpGE3vABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMT/A8pAbyGsMSKgAAA/wAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
const PET_SOUND_ZULIP_BINK = 'data:audio/mpeg;base64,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ikPP1HgQ5ff5Sf1FYGUNqjTplv5i/5v+kIv//Ot36nfi38T/+zDE+4BJ+Ok14b2lQRwbZnwXtKisDWVhqxKMABzMBYm6afMxMk/iKBVI+iJvDSTZtR0fS+gVRERcDfJlvw9Fr86Sf5z9avzoj/V/b/cqYFkzhOhUhAD/OANSu7ZQSE4b1C4Ef6w6jjQTVoBcepzw0hSt8q/cbymvysdf7fl39ATB/1vyPX/NkBxVwyWwgAB/gDQwQVWwQAV5ZqT/+0DE84AKKTcvoL5EYR4c5nwcSIjMAiAIEvskG6DM3WRAEklWxeSC2hPTBfRGUUvkUAwBIrR502//3/OJ9nIflv6n/////o9NnFpMQU1FMy4xMDCqQDYUScdgAADqD0j8eB0f6AKCZfQFwFvqb+PCV9Rq/qYIxKe//Ue//////////8jVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7MMT3gAi82yuoPlRA+pultSaduFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7MMT4gAhM2zHgvaUg4xcldBBECFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7IMT+AAckvSummaaBJpdkdBW0iFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE7gPF5IEloIDgQAAAP8AAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==';
const PET_SOUND_ZULIP_BRIGHT = 'data:audio/mpeg;base64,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2QcykASUANwAEvhQNbRUTLCiYLEiLFM0h7PuZ20GGRtEDr9YG5BeMEkjV6dVfdkVHRdAYBtABz7M0E+t/+o+GMD83b01J+/+pes4aNc6a5ZFEIIMs//+ozAWDgAugGio6S4gbv/+RohMITCFzX/////8jyfIiXDT//UOUalQcQ0iXb+ZyQcAcANmAMisW5UqBkSGQmsxmDivyIgg5CPKgc02FpOYfgz84qGIHnLfO4a///9Z6zwp3AAtOMygpk8sp00E0X/8WsGmQUc+tFL//60bZPm1ZYHAGMw+d//9EpBqANgQAkBzZR1J//oD8MiPZf//////SMSHnyr//rGfFaicBdlokm/lQkrrBACAApwI3AARSLoqXA5VeRSG4zF5ESCGsLLFM4YtB5V0idAa+JLFtnp1V6k0E6ZFAMCvYMBEXNE00Hv/1iWiPWUbfoP2//zA01lhWsMREPEAv//RAfQy0F6BJjdbIf/kYKWJ8cJ//////8olArmpv//ydHEK0H0LhLbfw3TggAQACAA76JiX5hBwVRgPkYEGgORyMCsMqwdQiYLD0OjoQRaMuyKggdkhan1La2Ped3////jjWjrMjBifjIwKmx0FdM86D/1qKYN6hIMO//twxOuAUIGjTezWjeIVtCl9jkU8I0M029f/9a0tEvDwXUTImxcqReHJBYKFBQnsupf/2PgZY+BknoG0hiExPmZocf/1BrBlAbMhdUNpH7f////HpQlEWcO5//1lgJgAbsFEEeghAkKbf/1lwwQVxgIAYAIwAJwAEZSAgz8YDELMBImBpmN6KnzrnmnpgP/ECAjetzSfpvUIjTabHW9c////7jjWjqUwWk40QBBya2bs5g/+s4MaBoxYt6ywes9T///y6p0mNyJUSOCECCycP0f/+pZGA2PACgASRidDVSK//qESDqigQvgl/////+MyMqQMZ8qf/6IyY5wp4ugtmeOfiQf8A4A4AzMAYwBTHSaSIxCBUSYU4JiXVFCT4AdVDZlr/BMANmYHORa48nimgm1+pakmPkQAw//7cMT4gE+to03s1i3ipDhnua7RPbLgNWAUb5UTTVU//URgPQMNZVaz3X//+yaOYmiGmHJCFQva3//OhOYGgoBLA4A8qj/+Uh/G0N4qf/////lsqE+UDX//WLSNwXOKTLJp/WCi2gQAcAVkALwAC7IsiFgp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//89i6Gv8grubVLkBpIB/Qgh52WlF9SFQtcLkSJlqqpEiyHCZqquzzVXeR1hWidPo1Vf0UjEdQFEsA1IidS9f/qPBbQ1UaNR////9n1DVHPb//5NhagUuf//+YiAhHFV//////qc2//+tP/7UMT8gA0RoUXtVlDhtLPofarKHM4mMvUtBwwWECOAEMuQ08rxFY7jFYciT8Yjpo9ifbHjl8yD3ZCSTOi6/3RRUYj6BAwACnMTKS3Z0f/WPoAzSld7t/////pifDf//5FQxcSZL//+smAyKd//////1r//+qkfQ/11zl6T1QeUGOCGc7kvUoeMiUDSpfMGBtCJdpK1d0AiIKbChHPlpSnR7fRUdH4Jq4BotHVLdnRf/qI8AvG6y41v////9ZcELpf//cjjJX//rSEHMl//////+1DE7wANJaFF7IayYV0zqf1AK4j/Wl//9JEuG5pnz8t4hF0UAW5buQ2noS5DLFnyfDajtQUqnVUiadxZ6AEnDETQd06v2XWUAK3hZRuhTQdn/9ACwlCZ//////UTw7J///GsWocZZ//8ii0Rb//////R//+uZJK8fnPiBKwQ4AI3lVbsSFo0LsSRfkUDSYsqXNAXnBWt86eIN8Y/WT+9SsmTACUcBIaE+gmmgtX/3BYjltMsav////+mOaaf//QD+C3o///Wef//////mn////tQxOwADJmdSexmrGmGs+j9msIc8oldIMXGPjCZoY4aR/mdmCFiIwE3GIAMWhpmikjBz9YngZZn5N28mnvqWpJky4AviBTgV0E00Kn/6jEAZoeUXdH/////WQAaBr//9IO8QY3//+ZEVSf/////+cKP//1JCzCSVd1+deII3BDgkDK3SV7BEDDKbMuUWGg7TLX+YDAWv/I5Ub4QnLGYtT8TDXPARXA7gW2r1f+sjgMODSk892/////3GTf//5iMePSX//1Fb//////yt//+gP/7UMTmAAvln0nsVi1hZjOpfYo1uM9mXtPyA+0IcNg2iyAgs22xWTIfhjrcORtqjo7y/E9QslZB2Utm9akrogVAA6yfb1f+osgOBLlXb/////nRBRH//1OF0QUJqT1//qTT//////6zT//+bHkMvafUB8oY4oB//lJYgwd+mavyMHFiWZdcjrSssfrH39oSGpqlj/1mpGIm8FrJs3q/9ZgDQKaKLe//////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NBzmj//q1hFOCy9X1//MAP/7IMT1gAb5m0XpgPxg6DOofTAfjEBzRRb+oj///rOBPg4F///jmP//////0///5gwQEhwwAgB/7eKkm1QRGsboP/7pawilBaOr6//uDYOPrNPrEJn//+gBWgzCbav/5wdJP//+z/nqAAAJCAkOGAGAP/T8bDcIRUF//q1hKoP2r6//+zDE8wCHqZ0/6gG8YNSfJ3lAN4z/oh6rX+dEtb//6JDBlfq//rEq/////MwDgEcNB/f38ZN2qBIDTV/+rWEA8HT0Pr/+ZCAT1fKA2f//qDoHf//1Dn//////t///Co1gAAAICQ4OASAf//EEDyVYC46YLQ/6qtMEioLp0H9f+pZwRMP6UXY97gr7///TC4Cct//6yYJn////////+yDE/QCHmXU76gFcYOaup3lAN4z//+J8Rqv6nAAAAcJDgwAgB//8WW7VAIEzNBP/qtphxIPLnn9f/rKAEgiCC386JJ//+oNBQ///pf/////+3//6yKWKcIAHBwkOEQEQH9vbxWjPWAaCmC//UtHcTYDILfX/+I/el8wFlv//wHg+//sgxPgAh82dO+mCPGC/nyf9MEOM///Um/////MQAAAAwUBwP//jlvqBvszQX/1Io6QJBgpqb6//rFAbfHhGf//6nhn//9Rb///t/4cqgIAABgsOGgIwH9/+OQ2sLIpcTQX/qRR0gaEAdKb6//qFJ7+oigm0///xPG///U///////f/7IMT3Agd9nTnqAnxg2qQnPUBLjGf/9EgAAAOFhxEAmC//+Me+oLgZfQT/9aOoIKA9zfX/9Y1NvoApDf//UGBv//1I//////9Zp/5CkAAABwsOKwCwH//xjG1hZVLiaH/sjqCWgdpf1//jOtf6AA3///A0Of//yb///XAAAABhYcb/+yDE9AFGNSE96YG8YM0zp71AK4ygBAP//lPqAYGsRM0Tb/sjWcCKwFiy92db/+ZChnt86Hz/rBn/iX///Pf8hXAAAAQKDjUAIB//8fHWA0eckDdB/+y6zgQsg0JPTZ1v/50UG1XzAFZb//8Yhb///Of//6f+l0CQ47D//1D76gUQ//swxPgACGmfN+oBvGDss6c9QDeMsVzzt/69AGqomk9NB2f/1Cwa/pBvP//9QQCX//6i7////+UVcAAHdQkAOgCgH/79YulcKJ3Kh9n//oA1QCSPpoJqf/4yf+VCFv//wlN//+hN/////////+IzdDjjIBIB//6iV7AXgxbZ/+u+gCeAoB9NVX/1iyNvlBf//+oRhv//9Rv///////sQxPwAhk0hO+oBXGC/pCe5QB+M////+Niy4AA9HHGgAQD//1ihlbgKzc1dv+u+wNUAwj61Vf/OCA+l+n//+mOQU2//+sdn/////////5092OH//qHz0QA2MbM//0tg1IGEf6v/rFr/+yDE9AAG5XU/6gG8YNKuqD0wN4we31mX//6geCF//+olf////zHAAD0ccWgEAP//WJ6SRpAe0nyqk3/0tEmgol/q/+wu2pfjx///UAtEp///IX////5p1CAA3D//1CbUUpiB2ciTxql//rGfCgX+r/5SEoPR+o2///YK4RD///Wa//sgxPSABc0jQemBXGDJGie9QDeMf////oWQAAAICgBHAbAf//CbGyNQAI7l1JH//izFH//9Ycer9P//9ZJii//K0AAABAWAcAf//EtRSrAbEvIq//4ujb///C+a/zP//1DETUygAAAICwBHATAcYZ0agMuYpL//4jyj///C5z3////7IMT6gkaxIzvqAbxguyRnfUA3jLf+Gv+mAAAAICQAHAKAf//FKnkqwQU4tX//FZR///WIKaP5v//4JkxBTUUzLjEwMFVVVZAAAAcMAAcBEByE7VALcd5gtX/+Kpv//+oSe///93/QwAAACBIAA5INnQK2TJgzQT//rC8RU///0xP/+xDE/oIGxZ076gFcYMozpzUwH4zQ93////kv//////IKcAAABgkABwCAHHGm1QCNYn0E0P/8MlED///okVd///P////////6GAAAGUIADcAAB//6xlENMDLQ+Thug//9YbkKD/X/8//7IMTzgoa9nTmpgbxgpCQnETA3jITr0/0///gnf/////9dTEFNRTMuMTAwVVVVVVVVVVVVVVVVwAA1HAF4AAD//1DLp6AHHniuz+KFCrb6//nQ+zTn//53/kIAAAIcKAD4P//WMYrhYc5UPs/YI/6//qEgykxBTUUzLjEwMKqqqqr/+xDE+oJGGSE3qYG8YLskJv0wN4yqqqqqqqqqqqqqqqqqqqqAAAAGCAA/AIAcY6+AULH2//8fAj/r//BZur//9IMFA40K4D05RPs//+IQM3//6wkDFf//yn/VTEFNRTMuMTAwVVVVVf/7EMT0AIUE+UHmgbxgh58ovNArjFVVVVVVVVVVVVVVVVVVVYAAAAgJAAcAABxDopYIyxsz//8MApf//qCf0///rCAoBAcRySNQPzmqTf/8IgW3//6xBKP//yxMQU1FMy4xMDCqqqqq//sQxPgABDh9ReCBoWCJHyf9AAuMqqqqqqqqqqqqqqqqqqqqgAAACAoABwCAHGlF8Vpsj//4aCl//+oTWn//9DgAAAOEAADjU7VBT0f//hEK///hdnR//+n/qkxBTUUzLjEwMKqqqqr/+xDE+YCD/H1B4IGhYJoPpvgQTCyqqqqqqqqqqqqqqqqqqqqqqqqqcAAACAgABwAAHE1ZKsJSl//8GIof//w5rn////+QCQAH//wnO1AL/D8Rv//48v////0VTEFNRTMuMTAwVVVVVf/7EMT/gATofTnggkFgsZ7mvTALjFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVXAAAAkAAAcAAB//8KFnqCB4PBz//9Rr////+SgAAABGD//4jPwd+FYOf9JMQU1FMy4xMDCqqqqq//sQxPSARFh9NakCMmBmj+e9ADZMqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpwAAAJAAEAAH//wFbgB4yBLAAAcAP//j3gD+4JVUxBTUUzLjEwMFVVVVX/+xDE8YLDpH894IGhYGcP57gQNCxVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVoAAFAD//5vgI8qCUAAAgAf//O8JfjOKKTEFNRTMuMTAwqqqqqv/7EMTxgoO4fz3ggaFgZI/nuBA0LKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqgAAFAD//5vgQ8PQ1fEH///BkLNVMQU1FMy4xMDBVVVVV//sQxPGAg4R/P+CBoWBqj+d4EDQsVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVgABAAHwMP//+DIo//////////////3U4AAAh8Z///wRjVUxBTUUzLjEwMFVVVVX/+xDE74LDwH054IGhYFGPp3igNhRVVVVVVVVVVVVVVVVVVVVVVVVVQB8TT//+ECUf////////////SzUSTYtJU0bQ+O///+H3////////////+Wro2Cy0DoYVTEFNRTMuMTAwVVVVVf/7EMTrgUNwfTnlAVCgPYqnvHAqFFVVVVVVVVVVVVVVVVVVAIAD4Ej///gyX////////////R/W5I4kXDJsJxq0Phd///wdFP////////////vUrRpa4eROQipMQU1FMy4xMDCqqqqq//sQxOSAQhBVO8KBUKAuiqaQcCoUqqqqqqqqqqqqqqqqqgAAgMAAHwuP//4Oh3////////////H9ek3BpqL2jFkQ+C///+BoN////////////7e9rKmpeJrDFUxBTUUzLjEwMFVVVVX/+xDE4gDBdFUyg4FQoDAKpZCgNhRVVVVVVVVVVVVVVVVVVVVVVQCEAAD40///icG////////////9vQhCHrS5T3hoIEPgP///UN////////////99n0xbcGnqTEFNRTMuMTAwqqqqqv/7EMTgA8GAVS6DgVCgHIqlgBAoNKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqAIYAAPjn//9Ab/////////////ZgshfUBVMfB///0H////////////p5b6ac1VVMQU1FMy4xMDBVVVVV//sQxOcAQuxVJwCBQYAoiqVgECg0VVVVVVVVVVVVVVVVVVVVVVVVVVVVVQCIA+C///gh/////////////2hTC+yiMe8gHxv//8KH//////////////UOS/HoSkxBTUUzLjEwMKqqqqr/+xDE74PDXFUeIIGhgF2Ko8AQNDCqqqqqqqqqqqqqqqqqqqqqqqqqqqoAAIEAfDf//wT/////////////zM6hTwOWWSW+X//+Cf///////////+/Tkf3vPmSVTEFNRTMuMTAwVVVVVf/7EMTyA0OwVxyggUGQZ4rjxBAoMlVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVWAgAP/lv+qAB/8r/1f//////////////PsC6pMQU1FMy4xMDCqqqqq//sQxPKCQ9RXHyCBQYBnCqOUEBwyqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqf/Lf9X////////////1SybTyEUFDA9D/5X/qd/////////////6UXWrj6kxBTUUzLjEwMKqqqqr/+xDE8IJDmFUewIDhgF6Ko+AQFDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqoAiAP/lv/d////////////+ldNy0hEXaNS/+V//////////////+mhaB1T1zY6TEFNRTMuMTAwqqqqqv/7EMTtg0NIVR7AgOGAUIqjwBAIMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqAIAD/+e//////////////+qbSzcw5NP/53//////////////a6ZWn0zQYC1MQU1FMy4xMDBVVVVV//sQxO4DQyBVHqCAQYBaiuPIEBQwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVX/+xDE7oLDZFUfAIBBgFYKo8AQCDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTjgcDYAySggAAQTYBkYBAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxOuDQsgDHgCAAABQAGPEEAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE7QPDHAMeoIAAAFOAY8AQAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTsA8LUAR6gAAAAVQAjwAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxNYDwAAB/gAAACAAAD/AAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=';
const PET_SOUND_ZULIP_BRLIP = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_CHIME = 'data:audio/mpeg;base64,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LUJTM2KrCvA8zWY5Cn9mJPGqGipr//tUxP0AB2lLTeoAXOISqae9zAm8t6mOni6p0VOip0lsku////UIgVv0Q6wV3mXMADQCOAAw5rLvNBauXRTqAQMmKI4noKigoWmHGA0AqYV5jRs5hAnyKdUahQf5kchcum8T6iMzbPooqTZ2///rrEcm8WkGAHb//9aRsXSeIKKCBsBAwTiEA1UkJAYDsCEAYGB8AADAAhmSe//////////Mm/yXzbYAAAAAOAACLMjbRWNeha9hgVAkEAaYmFQX//ukxPKAqllPH+/2FaHdKaa931lURZsmYYWhGcmgQPA+vx+5XUrzP//+jlWwv////6hdAhk3LHf/////J9+wCgZiAFQACFt3FBy1iAMFBDBwwIApmYMshQALzsAMDmz/xYDDamjlxuWU9Xn//qy+0mC/////zADxNCP////9ftr9pQcERQA8AAogBTNYQv+sIXDZQFQMEBplpYNGZACtgGZ0z0SEYC0iG5fOT8tvf/+vLrxmEj////zILN7//////////9b/zt7KgIAQABwAABVji0y+jS0dGNkgKhs4wPxYEMbGQEYGzZvYlF4X2u34rLrHP//bKsXB1////1C6BCLcsd/////8lf/aAgJiADsABiPPGvBG9NAKgKPBhIiyg0kHQOa65QAbQHIDQDA16ORGGqnP//VmbRcI/////MA3XP/////s68/oBgJCADwY5Sl9nBQRPCKgCjB2OBArXJGXxH4VFiFyyUV7hT////9cleCIv////zgPuu6lBAAxADgAACNqkLTmhCK5gEsOAFGBwsYbN5bZPhc5gxOHRAykg/csfyN0hOf////6syxm////6iKEwXPO/////+jO2QIDMgA6AAIwlbDEVy7gBBUqACOhYMNjXlM2EKLhTwOa//tExPMACFy5Re6BsqEKlqm9sDZUKQQCLndiMRecpu//+lk/Ece////5MAeTQj/////+Qv6oBARVADwABibcBlaXjtrCLDmADKnNILHgLKoBGeBoQqPUA3L09Zt3///XJHh4Of///84D7//////1d1OBgSkAHYICE08bIEb3AT3WQMiZIPj2MlHATsgV+O7BUDoFv0MqlNfv//pj7DwPv///9BHAMaY///tExPmACOVLUe2BsqEGFyh9wDZU////+qqrlwAAEAA5AAA5bijrwIutUgBAsCBOZlDEJACyZUJhOLBGE5WBrUIvK5i7Q///75K4+hif///6ZDAGU0QN3//////I7v2CgSmAHgyxypXaRBX0MAY6CgkpQDMzhgEmoHUku34l8Nxinq8//9eXHmQvf///9IU378gHBEQAPAgAKRy0VCyaQhgQaQhiRZZw//skxP6AR+CzT+2BsqDKlqo9nalUVYI5oNvAIf56xhbNrD/y+ct0vP//Vl5qYkP///9RFCaLnmqnMBABEAOQAAJt9FzomLnQwZGIAYYHJxtZKl4FZSEDBbdmUCsiC9U3P0U9OXv//TyNyPFV////pjoAPJogbv////tExPcACGC5R+xxpyEDFqj9sDZU///+Ts3KAwNjADwAAjVeIOm0hTNQAwMDGAw2UAGgpdrhASROoCAwJcazNQzGqTn//ryQeLMSH////SCHf/////+vfyAQCZAgi7MMDRsYGIgBYMQBhCDGWACFvJ4EEI+oKEyexEJLNUH//+mXaHoo////0F4ARpj/////66zXAgAxADoAADth+2WIDzGAl1hAQwJM//skxP6AB2SzUe0BUqD0lml9sCpU9MtJJzGvmDCcdEBKQEDyyGJXSE7////9eTcXSN////rJgFFCD//////rrLYCATIAORhTtcVOmIW3awFQsECYBbk0VOlDzANo/InQAOXGIci8slXf//RzDF09////0gF8+3////s0xPOASGS5P+6CEqDLlqm9sDZU///9Fd3aBQVGADwIADOkjbsLvQCJhmIACMWZ4+ogzJ8Sr2EAkhANjiFi/eo7///pk7QZ////6C8AIapuSwGBKgAdiYdtrCmbWE51oBULCgSZ6KJnwU6IVhjfwlOqM5Yy6W0/f//XmOLp/////WPgF6go+6ru/AcGlwAH//s0xPYAB1C7S+0BsqERFyd9wEZUCAAx1duQa9EGlUBBBE0GhrBrIqMHyY8Oc2ficemZvv/i7BGKf///+4de73QUCQgA8AAA1vKrEl8joRUBW0dbIOWbLGAKGhr8kHAkvldJXK/////pjdoGg3////lQCKKpywcEUwA8BAA/vOyBv1mBgsIhYwQmCAFIt9Au//s0xPQAh7izR+2BsqDpFml5sCpUtnCggOB2uP/G5ZT1ef/+uSvEkP////+MAGTE9/SEBEOAA4YAGcoctYRQMtQysKCNaFB0QE/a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hMwBQBZqVdwligcXPaRDcvnLctvf//skxPyAhly1QeyBsuCyFqg5kCpc+QYef///+aEDBEUMA8OGAf+eGdIysLDKrFRMKgITZogxDFC4LpUN+dnrF7/y7QRDn////KAt0gB5CAOWAAcQAD//8M4oy9RQxIQeDq5phRGJgGaz3KCIxqpz/yReIYjf///8//sUxP4AxmS1O+0BUuCtFqf5kCpcnhIk0BNYdA1OH/vCniCVYASYcAqSZSTddkrkVokdiGJuguf/5TFw5////2BJqgB6CAaYAAcQAD///3QKOvWTLlAzTMxwQbVS4fuW//skxPQAhcS1O+yBUuC3F2d8DLSsQxG6SVd/89omBn////KAPpAAopCqoMAByvBIOAXRZlsqGQhLOMrfyWT9gfF/////83Qc////5GA0eioACSkImAAHDAA/NiChbcCKxHwvDoTwGqwvkOkoGhbKpu/lNQ+////8//skxPeAhhC1O+yBsuCzlqd5kCpcOMEzZWE3IUAD//PCncAufDo6BENObEhEPXDjOraqyqlr9/8/KjH////KAPpqAJoqBqkABxQAPTQJsTYOoAbIIgCpMJ6CuxAxLG5Nlgsln7YnGP///+VAc6ACZKQioCAAf//r//skxPoAhdyzO+oBUui4Fqc9kDZcOYfduhFYaNBuC+yNwsN1I3G5RT1f/8ixeOf///+GrQB6CAeoAAcQAD//96j6qDVEREoXLqELxbyg7+Rt/4pL6Xn/j+IS3////KAF0gE2VhdQFAA90CLiEhWCw8GwUGQVBGkY//sUxP0AhYS1P+wBUuC3Fqb5kCpcCBi6Iebnj7N7YW3////GgFQqAAkpCIgABxAAP0CLmgWXDpJlQQYKgcqTyKkUkG87E/////wRYArEwJugwAH/96J8lBIwDUQBDedo//skxPWAxfy1Ne0BsuCllqe5kCpcJQULTEgSySf/XKv////0B3UAihkJmAAHDAA///DOGE926ojJRvJ10Cco0xt4cpK9St//kwsf////1DwAEFQRUB+tRRBcBZkWpYbgFiIIEXLhcL5ok/mxo/////wVAAlMC4gA//sUxPoAhbC1OeyA8uCnFqf8DCisBxQAP1HSVBsHgXIQosMMRUNwM+TCDs7+uo/////oBwAJWwqpCAAfoF8L0AGUI5FJLDvCNwxMRVJkkU39NR////+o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qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqggA//sUxOIDwUghIQAxpiAXA+QAB7TEBDz4IyjAIUJ3pB1QeNVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVAgAA//sUxOMAwQgfHqAtpiAmhCPgBbTEQA2M3w3Q8AGAG2ZwECVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sUxOKBwSghIoA9piAcA+PgBjTEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sUxOYAwdgfFqAyBgAiBCLUB7TEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sUxOGBwSgfHwA9pjAWBCMUBDTEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sUxOGDwRwhFqAmBiAYA+LABLTEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sUxOIAwPAfFqA15mAfhCLUBMDGVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sUxOKAwTAfGqAJ5ngcA6NgAAxNVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
const PET_SOUND_ZULIP_DEEP_TOM = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_DOUBLE_TAP = 'data:audio/mpeg;base64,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pwtfhw4Zs0WFGyEUm95wLDVnnZ16UWNqhDBpqqmf/9YAAwqz0aU5VyH/+1DE9wAM3K9J56RuYWCRZ32GDSQwGP5N3V8mc/Kq7EpAIlF0i6DzZKOVUd+CrFVySE7BtKIHaRCOpTpmUDCgRaoJKLo93/qMN/lP+Ia3LF3LCJm3+1sbQACmEuql1kGiZy8mStyTGFUsCMMsFVoWyw2BU0ORFt1NkmHyh6LRNjfbeCknc2bmjWN3G17MP1Yg2m0Z36sjAjZ4d1e7aMAAB0GqKYYIsQb4CKOlUBDFVDTBIkOaEOLCO+zifgZddBdZ4FqRgwBQakQhPb0NgZ9o//tQxPUADADPNawwaOmPDed9h5kdJteOWXHAgti9lw5EKV1xR1tAABYaeIqN1XQUwUDSGVMTAaeozY7Y+Ao80ywWYLtkMM8KyITerTt9fHpzlWZ29djozEx7RdowiECvcEHLvV/9P//sR///13foXDXaxuSHMvi2hynwLE2wCocTM+VyuQ5RM1QVBUJnREDXLA0DQNLBUFQVg0HVPEoB//6lTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7UMTwgAtA3zfsJGzhN5KnfYSNnVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+zDE+gAIkGstrDzI6RIPJjz0jZxVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+zDE+QBJ9IElrCTKQMeE46T2PMBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE1gPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==';
const PET_SOUND_ZULIP_DOWN = 'data:audio/mpeg;base64,SUQzAwAAAAAAekNPTU0AAAAmAAAAAAAAAFJlY29yZGVkIG9uIDE4LjExLjIwMjAgaW4gRWRpc29uLkNPTU0AAAAmAAAAWFhYAFJlY29yZGVkIG9uIDE4LjExLjIwMjAgaW4gRWRpc29uLlRYWFgAAAAQAAAAU29mdHdhcmUARWRpc29u//uQxAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAAPAAAMngBCQkJCQkJaWlpaWlpaaGhoaGhoaHR0dHR0dJqampqampqqqqqqqqqqtLS0tLS0vb29vb29vcfHx8fHx8fQ0NDQ0NDa2tra2tra4+Pj4+Pj4+3t7e3t7fb29vb29vb///////8AAAA8TEFNRTMuMTAwBK8AAAAAAAAAABUgJAaUQQABzAAADJ6iv3mmAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//vAxAAABQADL7QQACs1p+o3OVSACKTlmt2wAAAPjh48AAAAAAx+YeHgBgAAAYeHh4eAAAAAAYeHh48AAMBULTQVRgbQIwYBgMAiJUMHOcZI+1iBGHjHgFL0A4OHUhgfYoQVAIUFrdkFDvhyMoluBhkDhvhwDgzQA0AHAAQGPgnBkC+BpFBgbwDgGPwWRYMnD3iSImRozYXCAZuOgGbiwBjYFB/wDgWINMhbyCF83YAaHgZALQGWBEBicFhc3EcCiG6/x3kaJTJMLmyJ1HifIAe/psYGg5hIF98i5PEVP/80Qk4dTN1IazIQASVV/90G9M3L6ZgYkTKialHSeJw3/pE5s4ND12P///0KZGYAhhcG1hZf3oCoAAhBAHAxVdKpRUHJBkWJg3+U2SuaS7LLZwZhKjZy8Xi6XdEvgJ0JZzEunhJQdqS0WsrmQnwihGTVGk7fpJJcyMkW//0UUhwl5J//+kXjpq3//qLxLJI//1omJqZGwd/qAv+stBqAAiCIAPgIgA9AAmo0YRCR0rHfAAUkQomIygnAomInluGVvpE5a14dQ7kcpJnkikN0SgAHBYsQ05sZH29HWYF8PkEbE8jLqzFn+l1lgc5n//9R9Fv//RLpdR/yxqp2UAA1uQXnzAAJ8S2H0OjrJctnM2TIwXAEnOkmQGAEEgJL1hzDXCuvMrDA05ajkat9MYceqC+z+6Pc4A7g3k2ui3/rRGYLi7/8PLLAAEcOHHBIABOCyrUgJcoui4wcEyACzCVfM/EoBBUuMsV3n9psZVGZdjv6gMD921/+5pg+f/s/6NuABfjxwAAATJF24tFHQvq2JHQBJJkH6B3YLBVm0VlzTYGsFCE7u3FwGQKBGYpjf/wHi07AAf5Jgbn1x2UKqImDICLaBUug9cmIAgjhAkNuPF6hJiZnzAuIOnpm4KoW5ib6f/1EgE1H1ZEigEDACADBdC8MUQMow+W0jQyLJMH/+2DE6AAN9Tdb/aaAIXacp72OwKRsEYwtACDCHAtMBMRUwaBdjJpGgMLYYswrAJzAHAxMGsDcwzxsTBuI+MAQD8wrATzN0mw4ejKUujI80i1JkOBRgsAQ4DoGEIxwAUxDHs0GgImBlbphEIJhoDBg8DBWAiP4gP8yPFcwSD0sA8YAAcYVBI6+zBEA1gmSNcskoKGIIIgkCQwMxIFLSaZIASMVnP+Z9+LvAoAlZI7VmPBgDS/DLvf//93DA8BS+citQGwdVAsg836j6HL//fcOf8HWockMAMrfWCJYrVZuQVArz4fKu/3v//9/2buHLpVVyjEzci0ppKb/08Vv/+l/P//XMP//+zDE+QAJPJM57HGnYOSNJr2OKOT///hdbtjlqhlNTmv/On7//3X/+X//4///////////////////b5CH/3yXGCOiDBTdv4TlAg6trTS6KizcTP4AoCzEYYFiUNLmbGy2Q1kyKFBGn16jIvCkiDF5JJMhxmRFv/RKJgXUn/6zEZlD/0nKRsYt/6JiakyXkv+pJFBL/1mRePnfgUH/+yDE+wDGZGkzrfFIoNQM5lK40AVg74iPB1W6gDK6AG0n/4AFylqi+QhCkyZSigYcguhBIOBxb+Lr0gNYKF2X9oVHgih8s87JCbQfAwA+Nf/yEWSyF2/6jElb/3Ih8PvyTP1IwgAI5DP+0QAA8AjKSyReFiRZEwjLA8jTQW+S6MaQ//uQxP0AJhXVQHnukgGGoGs3swAEMGLosSf0ynR5e1TeEDRuNvHr1MM+MPzpZjqFJLm4Q6bt///CYidLNrf///6taE4/JTpYACdj2cAAAJ43C7ooBHjQ4A0jn+muIgSycZEqhIlk0tLLm6+cN4rsf8jKz9MPj//1AUFQ6QECJcgF4DHNqYGAgLSEGxgEOpfjRJAIhMkaeD3yajsV96xiQODb/+L3/k5ZUDBXcAHAAAAI2x4hCDCJLiKQ6DzTkJAIZQfAAjF4UiCWlh9CyY7BjGn/8QpSWUAQZ2MB4ATgqqPId3qTdIQAA6AQFRFJmLMli07as95o/BJ//wqjz+h4kACHgwHoAAAJsM9FXWEgJkwzDTf7ShC3BMalVM7Maq5f+Orr4wn/VCGfpa4ADqYUCtC8sOXgWOWYf87iQKZ/guWAfZ+N8C9OoOh9//Qe1XmgZqgGAcAAAApZdjjd0ZBDN6DDyKhy6EFGrsdhU67fA0Gf/5KM0EjKCgK1dlr/MRLLVUEZMmAC2z8geMVyP40is36FTEFNRTMuMTAwVVVVVVVV//tAxPmACQypT+xtRSFCEWa93LzUVVVVVVVVVVVVVVVZoEeABwFAAAAK1fTxhd5dynMAwy7KwsOHKfDNox/vJpA4gAkCO/yujNkAmgPTWNo8ottAgFVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVA3/wGAraXZAYQGJEDihnPEQrKkxBTUUzLjEwMKqqqqr/+xDE/YBGeG8zrjyq4LAJp328KOSqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqoGV/////////////////6C0WBlf////////////////67hKgjVGarktttAAAAiMAWA6P/7EMT3AEXATzPscaRgpAomvY2oNCruBgDgfB94nB8+oEw/BAMRACDigIOg+c/////////////+uRohJN34ECF8CIEQMhlCMBUFToNAydLA0HVA0DUFgaeJQVPFQVOrBUNRECv///////sQxPUAxXhRNe0BMmCNiec5l6jc///////9akxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqr/+xDE9oDEoE877GTk4HoGaHmGNUSqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/7EMTxAMPgMTfsAWxgWQYm+PAJjKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//sQxN+DwhwZMIaB4CAFAGYA0AAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/+xDE6IPCMAMiCQAAIEqApEEgAASqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/7EMT/gEYQFSmnvGAg14HkMPYkBKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//sQxNYDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=';
const PET_SOUND_ZULIP_DRY_BONGOS = 'data:audio/mpeg;base64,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I0yMimCHiGJeVQUBYnj0ShujHhccF110IUEpBRVRj2MteoZjSKL6LPqRRDerm62qmav5uXp70oa/fW4ZEGsGS+wABG45c0hmUo/POuktkkOgHYVCyeKxuJJVCeFKrrV8qraH//tAxPgACxTPP6w8xeE5mKf1lI3c+urE23/Xmi3xymD45KU/WOX/POw/P4ru9s5lgoI6X55Ro1wu31MsQ5J5tBRphyGxYgSZCxzqmItlOnlI2o7DxhOTb1yB5PSeMW8GMGTNtWKhxY+nc9t8Hfk9jMkYwyoaFP0g270AAVDhlNVDQGDUUXMke3BYqfT7vGzFd8BtOh4InBOdkoph1rP9iCv+BQPutriCMOVSr3G7+3zEpmxYDHD/+0DE9QAJnMU/rKBv4S6U5zWmDWWTP/X6PJEE7PE2S78iRbZfRJRw5DSyHeeERc+RMjZmHcDI+vmft+4uVJRTsRRm1loRuPf+8rskJBweGRFIakFt9AAA3MFigRRrMgOAGiFYDYDOLVlTI5CePj2kYLxkyRjVCUEN6LQSRbuhZWct6FI5hvRNjW0q8dNMF0D8AU3Ad4funYs8zjCNJPKosFWk5TlsimGhBwDaytOXHsT8ARPkZ//7MMT5AAhMnUGspEzhGhRm6aYhHHzgFBaoEUGRNghhahkTpkpdwAABFwghUBKoyWtdZQpSS8FvN/KWqcQgQRml5HVoleHjL5dqeoODq7oCG7FCuE2pS3AHkCnCNCMqEJYA5n+IAfgRoCgAz3AtQlKq4R4ro0akOeMzgZWoGpMxNYU9ZZgAAvcYIDRrMhZd9NFoOd8XhlbQtB0rIf/7MMT4AEj0nzVMsMrg9hRmqZeM7LHrJlh/50kzPpV//////////////7FCtNuJtOIKBFBthUKABirYEsEbEZZ1K+UMFFWMILMGj4R5Lf/////////////f7SpjY2pA1T76qAAHQWyUzMboPgdYmQTJKysojKqZzRWgS9ICdn//////////////sSlRoN3h0JuEhEER2an45RzRY//7MMT4gEfYYzesJG6o+JBm9YSZjBqvhbVsZP2MgzRv/////////////nXNZ2i5ABDEPFjaYcoAYBOaL16VwQjQI8q1n///////////////mlcXhEKZ5DRyTv//////////////YvvC+sKspUpZAQgkQkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/7IMT9gEfAbTOsvMHgzY1l9YSNlaqqqvhWoAAYQxgFHCZNA2FQESDoTARJh3//////////////zv+ofUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE+wBGLGExrCRM6LYHZbT1pQxVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7IMT1AMZMOSmMPSTg0IdkEYeYaFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE+ADF8DEfCDzBALCF45GHjBhVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTzgcPAFyKMJADgewCjoYAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxOgDxHQPHQekIEAAAD/AAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=';
const PET_SOUND_ZULIP_DUTDUT = 'data:audio/mpeg;base64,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fLXMktaEUbVcgbW0PAaCUz6c8vL2eFkQMxGmVzBGY0kkXAADxsDbCUhPkQISI7okw30WLxGAsUSa+fHTJJSGS86wrGOg3O/9ltZTuCTZqXVSEfhv1fkZ0eeFp68dJmKP99LFo55brhw4JgRiNCZMCIAKGYDJmfEGWCKCzTsL0fNgzhv/+0DE+gAJwN037CBsqSeI5nWGGVVs77IYlSvVbMjDKBR604pZpJCo+zNTkHzSu03uPJ7MlUgeLnPd61diu3uz1L4+E8/8AgNcnjQefqdce3SRyJkAFYtvYOiR2gZYNPS+rStJwgkQxEAM1A7tjW1Dlbps1aUNfDvfSQNjsHBYIGqNG61JyyiZ+SIE4aBlaB47JKm7HnfueBcIVoNdLXGACv1R5wsRsfW7JCSlqLVmkt1euXtCef/7QMT+gAqAsy3sMMxJOxbmeYMN7GXjMGHJuamGFnSYiIU2XSlH0rCfvBOw1bnK+kUuu6OchKb0IK6HLoe/Q8q/LRoq1YhFg0tZsaGo8ygAMlr5KgHcb4oTrJmTMKoIgry8EzSkB2i2tZbEDLGDrmGPEUzZrd60rBlCT9b1f3O5if/xrdpSt9tkSypF1AMeRO10DGFiVr3/////////RXVx5ITFEWQAUNv4tkACqiBinbSU8mpu//tAxP2ACijdLawkbSEyjSW09hlZBEHhZ/KWwzo+kuTdd+pPc3ESGFItTiZHLucFzRg0aKCyQu/3Hr+znU6busrRAdWiCKs7O/6/TdEzTXWNpyBxxCafAC9XiUhnA+w8GOFEgx6hhloljOKcsJzQypwbMas9IVk1BOhoM21lJiZya6yORkYDLZSNeqZNY66+FIU+dFVUsqSvedEiq+VMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVX/+zDE/wAKaKkt7CTOaSYT5nWGDW1VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+1DE9AAKYLE17CRvYVaUJXEHmDxVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tAxP0ACmStLawlDukzlWTw9I3JVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE1gPAAAH+AAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==';
const PET_SOUND_ZULIP_FAST_ASCEND = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_FLUTE = 'data:audio/mpeg;base64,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9E97ofVQR/6Skzwy//q54i3bTcVAYQfPJUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVoxAAAECrojMEAMjeYWGv////////////////+xDE+gFGmKEz7ACrIIoO5f2AFWTVqvaRRKNGDAQGZCw5TEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMT3gUZAdTXngOzgqo4mfYCY/FVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sgxPKARNxxNewArOC8DiZ9gBWcVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMT8gUVMczPsAKzgionmfYAVnFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxPoBRQBvMayATSB+DiY9gBWdVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE6YHEJBEfAb3gABaBo6ABpAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTWA8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
const PET_SOUND_ZULIP_FRIENDLY = 'data:audio/mpeg;base64,SUQzAwAAAAAAekNPTU0AAAAmAAAAAAAAAFJlY29yZGVkIG9uIDE4LjExLjIwMjAgaW4gRWRpc29uLkNPTU0AAAAmAAAAWFhYAFJlY29yZGVkIG9uIDE4LjExLjIwMjAgaW4gRWRpc29uLlRYWFgAAAAQAAAAU29mdHdhcmUARWRpc29u//uQxAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAAQAAASHgAsLCwsLCw/Pz8/Pz9LS0tLS0tYWFhYWFhxcXFxcXFxkZGRkZGRqqqqqqqqvb29vb29ysrKysrKytbW1tbW1uDg4ODg4Obm5ubm5u3t7e3t7e3z8/Pz8/P5+fn5+fn///////8AAAA8TEFNRTMuMTAwBK8AAAAAAAAAABUgJALXQQABzAAAEh6ZSs1sAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//vAxAAABDABL7QAACtgLOn/O1CICLKscrmwAABmY8PwEO8AH/0PfgZ/h//+AAAAAAHh/9DACQQgBRBGpQAwDAe/qUMAgBpRhEHhgeGBhKESvTAUIW0DgIMPC7N4aZDB7MYZdBIEoRgJujJENjScOy9garHGBjMvAZ7PBRAwMEHGXELgKAIc4AAdyiEgEVxS5w0AGiYGAigIWETAz0DQQhsemJ8wNBpjKB0QgESYFQIBiUMrW4fuA0Xx2EUIoaFwigGKAOHpC1gYABYWJBbMHBaSjFwR2Tg4GoIQEhcFCwMyTsmSAgYCCQXRL1ehf8fQcYraiTB0EQHT+P3/yY/IYex4/SPf//8+dynd3f/+tbswAAFGAAAcAAtalMmy6ChqFpgAAZgACZMAoiCUxkJU4mvQwXE4w/AxiTK1+zZExyiuoO8KKamNaJiYEGAiAAMCgkDi4VAGCosQZIOgcSTtoP6KKJiQ0BYFgYCHwgsMkktH6m/pGQz4BQuACAQXWGaLxstFs8W1OtFHWYkBAYBBPP///JUU81b//+cIL///5//4ju5AwFnUgCByAGgQmB16smFkgLTFi+IMiOhkaY5GVAGfGPLAvVK5+dv8eps29f+WOVV9hEB5n4HiXNADdUiKTecfprVpjmAZpaOw3b/b/UPkCyUGw4YxIMXUm84f/1kYF/1f//6IuZ///9RJP/85/5bcgDAWZRAYHKIKzStkjJ3UQ3IouYtYVIQhSYMVkCQFbhH18OnDBOFc9MhvP6lnCVCIgD83xljwWyJJn856lLUkxNAZkQS7P//9ZYDfxPAtxVdH5x/+mJ6T///zIXC3//+s0/+vNgDAGdyAonbIY7EG3Zw5ZcASAN529SlEQOGXEYg4AH/pFzuA/8PzlvhmKr61JlAMfAx1AgZfD3Tz/ONzqKSKKiiBOmr/62/0CPAQCZLTt+r/0RBVv//9ZJP/6+xgUAZ4QDC/QAb/+3DE5gASWV1B/dqAIcElqD2O0TSArW5YrfKFpl4IcbcvoFwacd1QcD34p2IO+/gAJxY3RiW6k0ExyAMIxHAXBhJ/pN0nZ0pwQOl/1/9ZgF+TZP//+ZBjI////qNN5AAAFJMDLfsBQUYAAQFGxszR/L3iEAhwDAgWMbDY6FOzD4pDBPx0HU4YEAPRdjeQX7JlMXGBvoYJkgYN+3WzrZR0TpQ///WXwxEmk3//1GIoq//WuoAAGAQADaGZdQuDIAcIHBGmDQDQYIAJANAOMC8FYWFFMKRboKgImDWHULAVmCqIqYZIUA4AuYUgAoCA7MJ4BkCAKgYgMjMjos2O1xQbndJS7i4FMzV5HGAyRDc06I6EvaY+G4UAconAoEgwPAIEPqYyCIMBKlhgEDOJZzIAAXxCBIFQKgeg//tQxPaADHkvQ+x2iKFtICi92kYUDT2gKBnBmaWRI5sgaYnRIQMEAYDDBwCdkIAis7pOEQk4SK0BP01WEV+28MAcE0y1jF8GBMUWPHbtLc5W7hn3v/3/YKut2FGQIDAEIEa6Tkqib+tJKgSGRO2tfXf///////+fzPmf59///////f//////////8z////////mb3///Of/3RKgAAYAB3QAJCJUNLuSGjaAlBCDAChCDAuY4L4urRYFMhXTTF5kch8AEgAAwBgWAwXgYAwuJyP/7UMT0gApQ/0fuGo4hUZppPrkwBAzvgaAwRguACB0IWGZEBRYSibE0ITAiAMkxHDnEGNumGSEk9KmzaykklWyJqOoLpACgEABE8DAIjlCghzTy3fv/6v//6RkRYIAJAiAMOcTpdWl//////rHIEHEyi3//////0DVqiXAAEgAHvwAACYXkEpaY96JKApTl1VDRhEPfWzCwxkMqTYjT+vqz5F0sFQjToMisGQqgDr4feXyajhlv8ILJgAaXrs0WGfP1fIQBqnfy/Het7qrtpM//+5DE/oAhZX9Hue4QAm20aD+5YAQbm8IfZYXjFyAYXXgAwoFLkULhfLht//1f//1JmAERAI+L6bJf/////9Qlw2l9//////+WDz+QAAAHABqVLmi0CePxZ43GnJ5CcrmZkc2mSSaYxE5kAkGMhUaEnBmg4G5JoaiqJlomymXOOuYe4U5h4BYGDACkYNwQRhUBoGCzRYYZokBgVAQGC4C4Y8FhlEhmMxqY7G5i8ZmTSKZDIJj0dmOxyY1FJjYVHhrsdWnRyqMG7l8ayUxixPmuR8GVgxysThsLNfnEymUTJI5MYi8xWJTD4fMNhMwwEDBwKMEAYwEAizBeBIhUi6GXyOUPAgYYjXxrQBIdAEDDA4HMHhMwqHzHY5MLggxsODEQKAQAQ0YO/9+pKIw/j+P477luW5bluW5bls7YgxBdi7FAEVAQAjCQeBwsAgET4YYyx2GuCEVCQEqP/fkcvr555/zede3TyuX08sgAuYBgIrhyHcfyHH/ht/3/jcbjcbjcYjEYpKSklCT01nf7hSQxHWdv3SVLGH///zDDDDDDDDP/+6DE8QBRZaE57fqxZZUz5bXPcZXPOvXt286eMSz//D8I9XVYYgAUAAHwABTMLFjKTQ6WwO3vjaWw3N6MdHjISIw0UMIEzGh0yo7MEwE8wSAbTDaFROeRrIxlxZjE9DyMCQDMwJAEzAyADEgKTArJgMNAAwZABL8pUrqa0/VuvKX9clrLWjA5BCME0FIwWwZDBpBsMHcIQwhwejCHC6MFUWwwjlZzFnEyMM0G4wMQIDAbAGgdeJZUAADmACAI/zlOU5TlOUzprTkuS5LkrtgESgtZZy1pymdOEZWsTBe1qarZxxxxxxx/f//7xxyypqamjT/IhGEFy5+qampsolCMseY4444445ZZZZf38a0qQ5KavzLaWlxrZZZZf//rLLLLLKVVMcccaWlUNv/rLLLLLLLLHHHmOOOP6////39Z9eamzJdAAACgcMGhT/0lbNubLFEWSoTU/iYFr4EYLMDMA31VTBgQQlsTVgKA9TGF3AHVRi8gFulCEl/1oD7DTQFuoLDy07f7UR5ZklmSxWQ3nrMiGgVMiSmzf/X//lILSjRL1nv//+NZf//+znvpDGEK7/+WKaVQAAAOBwgAGr/Vh9rKsjR1ZkqQcAS2dCEiALHgSAMJ0bGoTwCF/MCQAQGAodDLkpwmS4MJ8kmBzmS+vcuwFJL/Pyy//1uYSfGhSYKcZMq3Nnr3ef//+5DE8wAjsZM/7ftL4coqqP3B0kT575rkccvPG5Nxw6ECQWSpd0CTBfoLDKiaCH/X//UN0CREzV+SpI///8Xxbf///W35Dlf////NYm4QYBxEgCOUZj0NMjZay4BJWMXCWiIwCgDg0MjCJpTm6aDDQNRkAGrBwBEQqGBQBmIIymoAWoAoZOGpsjN0Ukf1nBFQUCgCdwXFDybM/001PIM66ZomGOii9SyMAwJghy1U2f+v/+mQwG9T7+RpV///41iFf/28Pf/6VXiHYQAADgQAgAmAWludFIouuQuexBQNdhd8wAAAjAbApMIAUo00ieTCSA2MCEBMwUHMECAEtAUPMi0TvhtW6Cali/yaHcjrS9ZwRELSQCLoIzw7TZF/R9Z78Z0qt0iiCY8UVL////pBc0h9bf//8sFv////5jMQwgAAB8CgAAA4EplMHxqAW4MBC4AjkqlVMg6YAoAhgQAXmEqN8bE44ZhdgSFYDRACBBciblAYy304gV2KeHJZT2JON43Uic/SD+hhUBEMC54iJsil6PqT/MfsbhgkaaD/////+3DE8QERqZE573JvoewjJ32O0Vz50UVNv///+cLf//IqmJRgAAA+BAAAAcBziRCKKUIoZMEUCAoAMzUMCoHmAQbGL8FnEOOGCIcmCQKFtAhcD+okCJtJGx1CmsmSLprWp/qFpE4gQNgWxE6bI//S//nAsuL3////qJ/////8///ql4hRAANuBUJABY1O3Y+toUAFTJOplrnIakQDGNCenyB5g49QgB05yUAkfndAmUS4SuMk+E9HrWtbfkNIKMqCqNXb/7f/0Rfks//+e//01Zq7pwAbsJjgAADxWXvnJ4Vw/QWI0gO8cYWFFxlIa8onL4OYNJzBAUY3toyQxZX/9TSgHjf////ESsZeZQAu2PxUWOSh1uYR14mkp0smT57SiMg/RHPsPo3d1aZnrJqXRv//hCkDR3/+//tQxP6ADq1TN+9ujqHAIyZ97VHUpUxBTUUzLjEwMFVVVVVVVVVVVwCHACcBuAAAArDJp/aiUGtEuwQMlIGOzUsTzu0Q2f//+poyA8a0AE0gQAAYAKlLi0zvUYP0NGJtjUiOO//STEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqgAA0YACXGcSkYKeN7PX0+lAAYN4hpAqo9KXi////////////////9lMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVf/7UMTpAEwBFzPu5o5hOJPmvdfGFFVVVVVVVVVVVVVVVVVVVVVVVVVVVQAAJQACJyoOXf////////////////oBl//////////////////VSkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqBkv////////////////R/jwYSVy/////////////////eWkHo3mKTEFNErSZibcgAAAAyXs+BcDBH+UEi7C7ajC5oQAoGwRCwQCIWBMCAQBgQuX/+zDE7wBHJJ1B5+lK4L2L6H2QrlTEAnEAnJkA+GA8fOf/////////9v+tS/RWgCqKcBqQCpIoVYSossZMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/+xDE9YBExGEz6WFHIGMFZ70APEyqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/7EMTqAsHkLTKFAeDwYwVlENA8JKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//sQxOmDwsghKoaA4SBBgKTBAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/+xDE6YPCVAUgCYAAAE+AZAGAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/7EMT+AMgALSGnpGTAPwGjoPYMBaqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
const PET_SOUND_ZULIP_KICK_ROLL = 'data:audio/mpeg;base64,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VVVVVVVMQU1FMy4xMDBVVVVVVVVVVVX/+yDE9IBGzG037DBn4MOM5n2EjO1VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxPcARhBbM+egyOiki2Z9gyEMVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE84BFDFsx55Rm4I0H5fWCmR1VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7MMT3AATgPy21gwApYI2lMzSwAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTWA8AAAf4cAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
const PET_SOUND_ZULIP_LOUD_TINTONG = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_METALLIC_SNARE = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_PAN = 'data:audio/mpeg;base64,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WdITf1/+dXj6HApv/+cq8nQcc2E97cSN9UcLEciCEi25AExDognxD99sRKbjKRa+OpdY+AMVBApP62BKg1t/SFkA//tQxPEADN1VT+xFU2lNJen9iAps0Szf9f6yo9GMApIpf//yst0Q4f+z/1IAmrBSeYN7TYA3NBWbAWHIpVTolUMaQIh3F0D48sUn+6Fj4BSiumNBXnTUGgweJF6tSUvBa2f//+PnTHEi3//8sm0R/6v/sAJqggagB9+EANVRhjEnJWFrArQs6GXyVh58biEDZnP/MQ5rR1mquYloRMNCbtrOBDQN4vof5l+mGfFtRiLb///zuc///qoAeKBylwXz4AA/SssOv0wKZEmp830ngf/7UMTxAArlLUPg5kPhN5/pfYY1zPz83OmySv+syAR6ojRsi+YlgOEGdatto0gynv//YPp5MaASP/1uu///qAAiAZWBg/Wm9A0ZfWaJnL2h2VKZQrJTo/9WVhUFyi30RNgSI2SXXqWOwBuoL///pil/8l/66gAHgIcAAseAAAwYrkqqg/ALKFPak//+YAnKEtf//0RBgHEbN///GsYIAfDAACiL8QIpImJwAQypatIHM8uJf//MA8N///kUoQBYYwAIKQABDNFbp2RgIiG8/1D/+zDE/AAJyP1F4WGjoSmbaLxntLRf//k8RCcxb//4dAr0v//9Zr/9/////////+6XAPki2YsMSUxBNluL//9Q6QPMb//7CQGf///////////6bFKa65iVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+0DE8wAI2NE74GJjIRcZ53wMRHRVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7IMT9AEgYozngYaMg1hSmfAw0pFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE+ABFGKMz4D2k4HyUZfTQNZxVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMT9gUXgoyegYaTAmg7kJAeUmFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxNYDwAAB/gAAACAAAD/AAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=';
const PET_SOUND_ZULIP_SHAKER = 'data:audio/mpeg;base64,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55yXO6fRchLa6gupmKqoj/5tJIo5sABTLEIhKOJCsakwk8PrrqmUlp7iYShDLeKWR6sdUlcQHOilrDpK0YzPaHker099plw/DvD8ylJUZP8v/KQwEDrLoFJWfvixEALsscLBkLss0io4PvP121BwXCZiYeJl///7UMT6gAzFKTvsDQ/hfqMnvYSM5NpbKSlmUnBonnrClkTTVbv9joHBVjHFqA6Gg4tHjn2XzkjxDNn6VCkshdJsu/5ZkpY35eTnAoyUyjDs1TX/P/wQ8xQNvtraAQ49bQfPGMOgMwwqf//VS9O/7UUKqqiZmI/2bKRKQejMsChu5bW4bi74HnLJEAoUDBUjHpvRtx7Ekvm47dnPbnZecmuXkTV0d1dVITll2B7FIGxevfPOKoVn/jJBRff//bgyr5X6Vb4eGQPEQrDIiLROkRL/+1DE9QALqPc77Bhr4ZQjJ32DDNyOffS3Wq8h7toS7s4Azvt9GQAZCtMMOUEBBeiElatsuXeGgVBUs8RIWDTwaBrWEwVBoOiIGoKwVAINBUsDXlTxYGsFQ0t353T///Lf//2OJAAAAAqFgAtP////////////////v9XiokbcibkkAKlNiaJ0PxwWn5w8sbePG3lkKCwDIBYCEwRBwAEwiBCYWAZALAAmcHJJjf///////////f61TEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVV//tQxPEADLj3O+wkY6GDnyb9hIyoVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV4UgAAALEsdRGi1fu1UxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7UMTrAA0dGTnsJGnhGIMmPYywBFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+yDE8QBDDAslCIggEOyE5HT2BGhVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxNyDwYgLHwYkICgAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=';
const PET_SOUND_ZULIP_SIMPLE = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_STAIRS = 'data:audio/mpeg;base64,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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxO6AwxgbM8xgwOheg6X5jCQdVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE7QDDPB01x+HgoFCDpdEE4ARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTsgML4HTHMPSDgUoNlUYw8TVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxPYAwuwbL8w94mCfAyTRh4wcVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE3QPBpBcdBIWAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==';
const PET_SOUND_ZULIP_SWISH = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_TINTONG = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_UP = 'data:audio/mpeg;base64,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BgjAViOw/D1q0UfLbtkIHP/JSIOcQ7hAGAIiMJT/nWz9wuNg3cZGucma5nKFTSkw9kVegMf90XrBtx3OEAABFBfY4tY4URM0lBTsWTMA7kcz7wJy9VUERVtWwoV68DNltcUBn3BW8hDe/P/7IMT7gMbwazHsvQVovw1meYYVlMOi02w5xB3sKuQzrRrHs+uwgJ///////////////6JhNIxhBAACLL7ChhJwHfFqWYEZIVuUEhW/otyxH12SD/8EP/5H////////////2nLkWspwtmnwYTqSDWcwANHpDBlwNH+JCKu+14hzTcz/+xDE/gBGXG0z7CzuoLgJ5j2HiVVjpqEnFWAEAAFEXQHUMUJyyDui5EZsmFAD3xteFDtYB//9/////////////tu2T62g41YAQCjFhQIO4u/W6gQpttx9VBV07hNKvLuQK/r////////7EMT3AEYAazPsLK5grQ1ldYeUrP//////9P/XgKTTYBMSIoc0uQ4VvVcUHRYvEgQb63CosJXEP//////////////9vo2iyIEk0kATQeksNa6Hknb9QYNN9dlVLVZoAnwh//////////sQxPKARRg9New9aGCejWU1hhUc/////9lOxcfUR9KBhqNAFZJWQBbYcDcAT1dWEfzQs6sz6+of/////////////9P3XCXsW0lCSACslGsUjOJmkdinAXWSwGmL6BOKf///////////+xDE84BFJD8t7D1KoJWH5r2ALgT///Trb4FeSngy16h9gQaqYBQmsthoZeiz+hGST2sBQI0KoBQor//////////////+zapRThtiFmFABRLCLz7Gg8Y/YymtzaHkDSHO+F/////////7EMT1gMSoPyeMPKVgrgglUYedHP/////+pFnRv1AOKQoqTEFNRbA9KGAVgqDpGaNn7zpaB/e1kCEsn+G////////////////3VORNMMFNjFlwY0tRZ3QWJyzUTo1MZs6FfR////////sQxPaAxmg/IYwkTgByBeWQ9IHE////////Vtjk3PEw6kxBTUVlmCFgJsYs/bwOLY+QGV18EyCwi6bhb///////////////sGbXbeh8gBkTCAkwCNn6igzZ6iwtnfPhfs//////////+xDE+ABFuC0jjDzIgKyF5HGEAcD////6radVL3DVGQLVTEFNRTMuMTBuBiBAAwWJCQcF1DwtZewN4Lphu+c9/////////////9Vi/FELqnR7I0IYAADJWjIN2b8lrj6hrpU7r//////7EMT1AMVgLyCMLOwAq4Xj0YKBiP//////////66KGLJpMQU1FMy4xMDCq+EkAAAqVGAOIOe2MZ6QfVnilX/////////////t9VkNpJC82FEicg8IEaWSHi5XwvmgaTd////////////sQxPOAxRQtIIwB5ACwBKORgQ0A////vt9hUqvW88KoJ0xBTUUzLjEwMFVVVVVVVVVVVVVVVVVKBmAACLSkiFQ9gC7BUP3///////////////+1PKJmFGGQQAEa0PAd5gTxr7v/////+yDE8oDFIC8gjDBIQKiF49EMCCj//////////+t6+rUqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqzAAAAAYZAO+2n///////////////8pBpLFZ8PwAApUOQean///////////////7lr+oPFi1MQU1FMy4xMDBVVVVV//sQxP0AxHwtJowATCCmheQRh5yYVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVX/+xDE/YDEwC0gjDzkwKCF46EXlNBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMT7gMUILR6IPaBAiYOkERY8BFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxPqBxPQdHQi9oECFA6Og15wIVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE9IDD6B8giAzmQHOCZBDWCAhVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMTwgcN8DR8IBYAAZADjoPCAAlVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxNYDwAAB/gAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=';
const PET_SOUND_ZULIP_WOOD_BLOCK = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_ZAPING = 'data:audio/mpeg;base64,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';
const PET_SOUND_ZULIP_ZING = 'data:audio/mpeg;base64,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CAjFcaKg5ciRBoY9DIrGt1ANX///////////////7aZMQU1FMy4xMDCqqqqq//sQxPqAxDm9HQkAV8iaBmX5h+BNqqqqqqqqqqqqqqqqqqqqqoAXVAAEAAAAI4vFdJSrVFDgs7+B3AfyVAbhWqkriKbQy5hGKiewL////////////////6n5mkxBTUUzLjEwMKqqqqr/+xDE/4DHkb8ajQBXyJEGZjmMPE2qqqqqqqqqqrBGwAAUUpY0UITyFRACJsS7////////////////0QJghVDpwJQRGC5weT9X///////////////o3Wwq9LV1TEFNRTMuMTAwVVXKAP/7EMT4gESYMS3MJegouQkmPYCiRAAABkTwGRQgLRB4///////////////T33lI1M/iJAeSjARAAMiLpBoiqIFKuvVgQNs//////////////6bHyAlK0TEWWYXCxKsIA+KrYkKhRWCo//sQxPiARaBHNewyJyB9hmVxkDzEqRy04MxOQ2VMGsn////////////////aLmokGAKKw/HC2KddVEa7xf0IIDXP/////////////+JhMF2vKFZsaEwYCA0GRAeVTEFNRTMuMTAwVVX/+xDE+IDFVDErjBmm4GYGJjmEtMxVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVWkAAAAHyqFcJMLnYUVK//////////////8RcVS3iwF6wVVTEFNRTMuMTAwVVVVVf/7EMTyAMKkMSyMASqgioYk0ZAZVFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxPEBwuwVLcxgYKB4g2SRgYDMVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE9QHDvBMkjGFgYH4CJBEsREBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMT6AMQoER8I4MBAmQIjkQTgAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxP+AxNghIowN5mC2BGMhgzCQVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDE5wPEKA0ZB72AAAAAP8AAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==';
const PET_SOUND_ZULIP_ZULIP = 'data:audio/mpeg;base64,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08+kaIR2u1o4exawxHLUlWjbK5JN21Axi1co8iQ3ZO3/+5Jk4AH0mFlKwwwz0gAADSAAAAEVcbEcLSTTCAAANIAAAATWpiqdUAd500i48IVKvImD9mXSw6pUxxrTio5vkvdLTH3OPsZ9LRpkaPN/nFGiNYg1I2fjHpy02la1lSYVD219sVpPMXHxXqDGi5ikOKZRASGAhChmIXMPJDnoqykEwJAzhYzOkA0F6jimM5DKc0fjURYasWWBKjBFFYqngNlZCLJKsCSGtZUHZslz+yUBkZVhEiIkT4EQBVFYoVBkwijUpET6RIoBqJVi9zY2zJMlwqS4q6bMpRSUPkskUpSktLcbZxFSFmSG4Ls+t8lYSVzxpVyJY0oS3Aq7iFgqRNLb464mlSrrjm8s0sm6XlquRWWRNUtGr8c3rEgwNFN1TEFNRTMuOTkuNVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//uSZOMD9LloyANMM9IAAA0gAAABFamfGQwxMogAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVRQCIyYjJDCJTDCQ9VIp9xZVOw1H4S5T0vw05lMBtq4UTHRUuSiIoaQpTc0nCKTQpOGxKKhk9DWeKlmdrypZ9krUStRObc///0049BI2Np/r5snNuen/9GlJo0+V6NKPUkicUmiSNMWjTU+V+9N8a8o04o9BKWtE4q83Nk40DIJqSmjSij0EiTyYkkOCYize0JXf0kxBTUUzLjk5LjWqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/7kmSKD/SXXD8TKTQyAAANIAAAAQAAAaQAAAAgAAA0gAAABKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=';

const PET_SOUND_LIBRARY = [
  { id: 'zulip-ascend', labelKey: 'pet.sound.ascend', src: PET_SOUND_ZULIP_ASCEND },
  { id: 'zulip-beep', labelKey: 'pet.sound.beep', src: PET_SOUND_ZULIP_BEEP },
  { id: 'zulip-bink', labelKey: 'pet.sound.bink', src: PET_SOUND_ZULIP_BINK },
  { id: 'zulip-bright', labelKey: 'pet.sound.bright', src: PET_SOUND_ZULIP_BRIGHT },
  { id: 'zulip-brlip', labelKey: 'pet.sound.brlip', src: PET_SOUND_ZULIP_BRLIP },
  { id: 'zulip-chime', labelKey: 'pet.sound.chime', src: PET_SOUND_ZULIP_CHIME },
  { id: 'zulip-deep-tom', labelKey: 'pet.sound.deepTom', src: PET_SOUND_ZULIP_DEEP_TOM },
  { id: 'zulip-double-tap', labelKey: 'pet.sound.doubleTap', src: PET_SOUND_ZULIP_DOUBLE_TAP },
  { id: 'zulip-down', labelKey: 'pet.sound.down', src: PET_SOUND_ZULIP_DOWN },
  { id: 'zulip-dry-bongos', labelKey: 'pet.sound.dryBongos', src: PET_SOUND_ZULIP_DRY_BONGOS },
  { id: 'zulip-dutdut', labelKey: 'pet.sound.dutdut', src: PET_SOUND_ZULIP_DUTDUT },
  { id: 'zulip-fast-ascend', labelKey: 'pet.sound.fastAscend', src: PET_SOUND_ZULIP_FAST_ASCEND },
  { id: 'zulip-flute', labelKey: 'pet.sound.flute', src: PET_SOUND_ZULIP_FLUTE },
  { id: 'zulip-friendly', labelKey: 'pet.sound.friendly', src: PET_SOUND_ZULIP_FRIENDLY },
  { id: 'zulip-kick-roll', labelKey: 'pet.sound.kickRoll', src: PET_SOUND_ZULIP_KICK_ROLL },
  { id: 'zulip-loud-tintong', labelKey: 'pet.sound.loudTintong', src: PET_SOUND_ZULIP_LOUD_TINTONG },
  { id: 'zulip-metallic-snare', labelKey: 'pet.sound.metallicSnare', src: PET_SOUND_ZULIP_METALLIC_SNARE },
  { id: 'zulip-pan', labelKey: 'pet.sound.pan', src: PET_SOUND_ZULIP_PAN },
  { id: 'zulip-shaker', labelKey: 'pet.sound.shaker', src: PET_SOUND_ZULIP_SHAKER },
  { id: 'zulip-simple', labelKey: 'pet.sound.simple', src: PET_SOUND_ZULIP_SIMPLE },
  { id: 'zulip-stairs', labelKey: 'pet.sound.stairs', src: PET_SOUND_ZULIP_STAIRS },
  { id: 'zulip-swish', labelKey: 'pet.sound.swish', src: PET_SOUND_ZULIP_SWISH },
  { id: 'zulip-tintong', labelKey: 'pet.sound.tintong', src: PET_SOUND_ZULIP_TINTONG },
  { id: 'zulip-up', labelKey: 'pet.sound.up', src: PET_SOUND_ZULIP_UP },
  { id: 'zulip-wood-block', labelKey: 'pet.sound.woodBlock', src: PET_SOUND_ZULIP_WOOD_BLOCK },
  { id: 'zulip-zaping', labelKey: 'pet.sound.zaping', src: PET_SOUND_ZULIP_ZAPING },
  { id: 'zulip-zing', labelKey: 'pet.sound.zing', src: PET_SOUND_ZULIP_ZING },
  { id: 'zulip-zulip', labelKey: 'pet.sound.zulip', src: PET_SOUND_ZULIP_ZULIP },
];


    // =====================================================================
    // DSH Pet — status derivation, pixel renderer, persisted preferences.
    // Ported from FlytoMAYDAY80/dsh-pet (MIT). The standalone Electron window,
    // tray, click-through and always-on-top behaviour are intentionally not
    // ported: a DSH client plugin lives inside the DSH renderer, so this is an
    // in-window floating pet driven by the live Session hooks.
    // =====================================================================
    const PET_KIND_LABEL = {
      approval: '等待审批',
      question: '等待回答',
      'plan-review': '等待确认计划',
    };
    const PET_STATUS_FALLBACK = '等待处理';

    function petStatusMap(statuses) {
      if (!statuses) return new Map();
      if (typeof statuses.get === 'function') return statuses;
      try { return new Map(Object.entries(statuses)); } catch (_) { return new Map(); }
    }

    /**
     * Pure five-state reducer: attention > working > done > idle, with
     * starting/offline supplied by the caller's connection detection.
     * @returns {{mode:string,title:string,body:string,attention:Array,working:Array,done:Array,ready:boolean}}
     */
    const PET_DEFAULT_COPY = {
      'pet.starting.title': '启动中…',
      'pet.starting.body': '正在连接 DSH',
      'pet.offline.title': '连不上 DSH 😢',
      'pet.offline.body': '无法读取会话状态，我会自动重试',
      'pet.attention.title': '需要你确认 · {count} 项',
      'pet.attention.item': '{index}. 「{title}」· {kind}',
      'pet.kind.approval': '等待审批',
      'pet.kind.question': '等待回答',
      'pet.kind.plan': '等待确认计划',
      'pet.kind.other': '等待处理',
      'pet.working.title': '正在干活…（{count} 个会话）',
      'pet.working.item': '{index}. 「{title}」',
      'pet.working.more': '…还有 {count} 个',
      'pet.working.alsoDone': '另有 {count} 个已完成待查看',
      'pet.done.title': '任务完成啦 🎉',
      'pet.done.item': '{index}. 「{title}」',
      'pet.done.more': '…还有 {count} 个',
      'pet.idle.title': '休息中 💤',
      'pet.idle.body': '没有运行中的任务',
    };
    function petDefaultText(key, params = {}) {
      return String(PET_DEFAULT_COPY[key] || key).replace(/\{(\w+)\}/g, (_, name) => (
        params[name] === undefined ? '{' + name + '}' : String(params[name])
      ));
    }

    function derivePetState(sessions, statuses, options = {}) {
      const offline = !!options.offline;
      const tr = typeof options.t === 'function' ? options.t : petDefaultText;
      const statusMap = petStatusMap(statuses);
      const rows = [];
      const seen = new Set();
      if (sessions && Array.isArray(sessions.ids)) {
        for (const id of sessions.ids) {
          const row = sessions.byId && sessions.byId[id];
          if (row) { rows.push(row); seen.add(row.id); }
        }
      }
      for (const [id, status] of statusMap) {
        if (seen.has(id)) continue;
        if (status && status.pendingInteraction) {
          rows.push({ id, displayTitle: '某会话', running: !!status.running, updatedAt: 0 });
        }
      }
      const attention = [];
      const working = [];
      const done = [];
      for (const row of rows) {
        const status = statusMap.get(row.id) || {};
        const running = status.running === undefined ? !!row.running : !!status.running;
        const mainView = Number(row.retainedBy?.mainView ?? row.mainView ?? 0) || 0;
        if (status.pendingInteraction) {
          attention.push({ row, kind: status.pendingInteraction.kind });
        }
        if (running) working.push(row);
        // DSH's ui-session clears completionUnread when the Session is
        // retained by the main view. Treat that as acknowledgement here too,
        // so opening the task restores idle/working even if a status snapshot
        // briefly still carries completionUnread.
        else if (status.completionUnread && mainView <= 0) done.push(row);
      }
      attention.sort((a, b) => (b.row.updatedAt || 0) - (a.row.updatedAt || 0));
      working.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      done.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

      const ready = !offline && !!sessions && sessions.phase === 'ready';
      let mode = 'idle';
      let title = '';
      let body = '';
      if (offline || !sessions) {
        mode = 'offline';
        title = tr('pet.offline.title');
        body = tr('pet.offline.body');
      } else if (!ready) {
        mode = 'starting';
        title = tr('pet.starting.title');
        body = tr('pet.starting.body');
      } else if (attention.length > 0) {
        mode = 'attention';
        title = tr('pet.attention.title', { count: attention.length });
        body = attention.slice(0, 6).map((item, index) => tr('pet.attention.item', {
          index: index + 1,
          title: item.row.displayTitle,
          kind: tr('pet.kind.' + (item.kind === 'approval' ? 'approval' : item.kind === 'question' ? 'question' : item.kind === 'plan-review' ? 'plan' : 'other')),
        })).join('\n');
        if (attention.length > 6) body += '\n' + tr('pet.working.more', { count: attention.length - 6 });
      } else if (working.length > 0) {
        mode = 'working';
        title = tr('pet.working.title', { count: working.length });
        body = working.slice(0, 6).map((row, index) => tr('pet.working.item', { index: index + 1, title: row.displayTitle })).join('\n');
        if (working.length > 6) body += '\n' + tr('pet.working.more', { count: working.length - 6 });
        if (done.length > 0) body += '\n—\n' + tr('pet.working.alsoDone', { count: done.length });
      } else if (done.length > 0) {
        mode = 'done';
        title = tr('pet.done.title');
        body = done.slice(0, 6).map((row, index) => tr('pet.done.item', { index: index + 1, title: row.displayTitle })).join('\n');
        if (done.length > 6) body += '\n' + tr('pet.done.more', { count: done.length - 6 });
      } else {
        mode = 'idle';
        title = tr('pet.idle.title');
        body = tr('pet.idle.body');
      }
      return { mode, title, body, attention, working, done, ready };
    }

    const PET_PIXEL_W = 80;
    const PET_PIXEL_H = 58;

    function drawPetPixel(context, mode, time, cell) {
      const sprites = PET_PIXEL_SPRITES.sprites;
      const sprite = sprites[mode] || sprites.default;
      const size = cell || 6;
      const palette = PET_PIXEL_SPRITES.palette;
      context.clearRect(0, 0, PET_PIXEL_W * size, PET_PIXEL_H * size);
      if (!sprite) return;
      for (let y = 0; y < PET_PIXEL_H; y += 1) {
        const row = sprite[y];
        if (!row) continue;
        for (let x = 0; x < PET_PIXEL_W; x += 1) {
          const key = row[x];
          if (key === '.' || !palette[key]) continue;
          context.fillStyle = palette[key];
          context.fillRect(x * size, y * size, size, size);
        }
      }
      if (mode === 'working' || mode === 'done') {
        let x0 = PET_PIXEL_W;
        let x1 = -1;
        let y0 = PET_PIXEL_H;
        for (let y = 0; y < PET_PIXEL_H; y += 1) {
          const row = sprite[y] || '';
          for (let x = 0; x < PET_PIXEL_W; x += 1) {
            if (row[x] !== 'R') continue;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
          }
        }
        if (x1 >= 0) {
          const cx = Math.round((x0 + x1) / 2);
          context.fillStyle = palette.R;
          for (let i = 0; i < 3; i += 1) {
            const phase = (((time / 450 + i / 3) % 1) + 1) % 1;
            const y = Math.max(0, y0 - 1 + Math.floor(phase * 7));
            context.fillRect((cx - 1 + i) * size, y * size, size, size);
          }
        }
      }
    }

    const PET_CONFIG_KEY = 'dsh.uiEnhancement.pet';
    const PET_CONFIG_DEFAULTS = {
      enabled: true,
      // The bubble is intentionally transient: every plugin activation starts
      // from bubbleDefault instead of restoring the last manual bubble toggle.
      bubble: false,
      bubbleDefault: false,
      sound: true,
      attentionSound: 'zulip-chime',
      doneSound: 'zulip-friendly',
      scale: 0.335,
      opacity: 1,
      bubbleSide: 'left',
      scaleVersion: 2,
      left: null,
      top: null,
    };
    const petConfigListeners = new Set();
    let petConfigCache = null;

    function normalizePetConfig(raw) {
      const source = raw && typeof raw === 'object' ? raw : {};
      const scaleVersion = source.scaleVersion === 2;
      const rawScale = Number(source.scale);
      const scale = scaleVersion && Number.isFinite(rawScale)
        ? Math.min(1.1, Math.max(0.125, rawScale))
        : PET_CONFIG_DEFAULTS.scale;
      const rawOpacity = Number(source.opacity);
      const opacity = Number.isFinite(rawOpacity)
        ? Math.min(1, Math.max(0.15, rawOpacity))
        : PET_CONFIG_DEFAULTS.opacity;
      const bubbleSide = ['left', 'right', 'up', 'down'].includes(source.bubbleSide)
        ? source.bubbleSide
        : PET_CONFIG_DEFAULTS.bubbleSide;
      return {
        enabled: source.enabled !== false,
        bubble: source.bubble === true,
        bubbleDefault: source.bubbleDefault === true,
        sound: source.sound !== false,
        attentionSound: PET_SOUND_LIBRARY.some((sound) => sound.id === source.attentionSound) ? source.attentionSound : PET_CONFIG_DEFAULTS.attentionSound,
        doneSound: PET_SOUND_LIBRARY.some((sound) => sound.id === source.doneSound) ? source.doneSound : PET_CONFIG_DEFAULTS.doneSound,
        scale,
        opacity,
        bubbleSide,
        scaleVersion: 2,
        left: Number.isFinite(source.left) ? source.left : null,
        top: Number.isFinite(source.top) ? source.top : null,
      };
    }
    function readPetConfig() {
      try {
        const raw = localStorage.getItem(PET_CONFIG_KEY);
        const config = normalizePetConfig(raw ? JSON.parse(raw) : PET_CONFIG_DEFAULTS);
        // Opening the plugin must use the configured default, not the last
        // transient bubble state. The menu can still toggle the bubble for the
        // current run; the next activation returns to this default.
        return { ...config, bubble: config.bubbleDefault };
      } catch (_) {
        return normalizePetConfig(PET_CONFIG_DEFAULTS);
      }
    }
    function getPetConfig() {
      if (!petConfigCache) petConfigCache = readPetConfig();
      return petConfigCache;
    }
    function setPetConfig(patch) {
      const next = { ...getPetConfig(), ...(patch || {}) };
      if (Object.prototype.hasOwnProperty.call(patch || {}, 'bubbleDefault')
        && !Object.prototype.hasOwnProperty.call(patch || {}, 'bubble')) {
        next.bubble = next.bubbleDefault === true;
      }
      petConfigCache = normalizePetConfig(next);
      try { localStorage.setItem(PET_CONFIG_KEY, JSON.stringify(petConfigCache)); } catch (_) { /* ignore */ }
      for (const listener of [...petConfigListeners]) {
        try { listener(petConfigCache); } catch (_) { /* ignore */ }
      }
    }
    function subscribePetConfig(listener) {
      petConfigListeners.add(listener);
      return () => petConfigListeners.delete(listener);
    }
    // Keep the bubble inside the viewport: prefer the configured side, but
    // flip horizontally when the pet is close enough to an edge that the
    // bubble would otherwise be clipped. This mirrors the native window's
    // screen-edge flip.
    function choosePetBubbleSide(preferred, left, scale) {
      if (preferred !== 'left' && preferred !== 'right') return preferred;
      const viewport = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const rootWidth = (262 * scale) + 252 + 6;
      const actualLeft = Number.isFinite(left) ? left : Math.max(4, viewport - rootWidth - 24);
      const margin = 8;
      if (preferred === 'left' && actualLeft < margin) return 'right';
      if (preferred === 'right' && actualLeft + rootWidth > viewport - margin) return 'left';
      return preferred;
    }
    function usePetConfig() {
      const [config, setConfig] = React.useState(getPetConfig);
      React.useEffect(() => subscribePetConfig(setConfig), []);
      return config;
    }
    function petSoundEntry(id) {
      return PET_SOUND_LIBRARY.find((sound) => sound.id === id) || null;
    }
    function playPetSoundById(id, force) {
      if (!force && !getPetConfig().sound) return;
      if (typeof Audio === 'undefined') return;
      const entry = petSoundEntry(id);
      if (!entry || !entry.src) return;
      try {
        const audio = new Audio(entry.src);
        audio.volume = 0.8;
        const playing = audio.play();
        if (playing && typeof playing.catch === 'function') playing.catch(() => {});
      } catch (_) { /* autoplay may be blocked before the first gesture */ }
    }
    function playPetSound(kind, force) {
      const config = getPetConfig();
      const id = kind === 'attention' ? config.attentionSound : config.doneSound;
      playPetSoundById(id, force);
    }



    // ------------------------------------------------------------------
    // Persistence of user-installed marketplace themes
    // ------------------------------------------------------------------
    const INSTALLED_KEY = 'dsh.vscodeThemes.installed';

    function loadInstalled() {
      try {
        const raw = localStorage.getItem(INSTALLED_KEY);
        if (!raw) return [];
        const list = JSON.parse(raw);
        if (!Array.isArray(list)) return [];
        return list
          .filter((x) => x && x.id && x.tokens)
          .sort((a, b) => (b.installedAt || 0) - (a.installedAt || 0));
      } catch (_) {
        return [];
      }
    }

    function saveInstalled(list) {
      try {
        localStorage.setItem(INSTALLED_KEY, JSON.stringify(list));
      } catch (err) {
        console.error('vscode-themes saveInstalled failed', err);
      }
    }

    const NS = 'vscode-themes';

    function movePluginFocus(event, buttons, index, horizontal = false) {
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.defaultPrevented) return;
      const last = buttons.length - 1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
        : event.key === (horizontal ? 'ArrowRight' : 'ArrowDown') ? (index === last ? 0 : index + 1)
        : event.key === (horizontal ? 'ArrowLeft' : 'ArrowUp') ? (index === 0 ? last : index - 1) : -1;
      if (next < 0 || !buttons[next]) return;
      event.preventDefault();
      buttons[next].focus();
      return next;
    }

    // Inlined shared helpers for the GitHub updater and the WSL file-link
    // fix. Generated by tools/inline-helpers.cjs from github-updater.js and
    // wsl-file-links.js; edit those files and rerun the script instead of
    // editing the generated region between the markers.
    // <<< BEGIN INLINED HELPERS (generated; do not edit) >>>
/*
 * Shared GitHub-release updater for the four shuoli-roy DSH plugins.
 *
 * The browser checks the repository's published Git tags, chooses a newer
 * semantic version, and hands DSH's own plugin manager a Git spec pinned to
 * the tag's full commit. The manager performs its native remove -> install ->
 * restore-on-failure flow; this module never deletes or copies package files.
 *
 * Adapted from the update-state classification and version comparison ideas
 * in DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao), see NOTICE.
 * This file has no imports: pass React into createGithubUpdaterToolkit().
 */
function createGithubUpdaterToolkit(React) {
  'use strict';

  const OWNER = 'shuoli-roy';
  const CACHE_TTL = 60 * 60 * 1000;
  const CHECK_TIMEOUT_MS = 12000;
  const VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
  const COMMIT_RE = /^[0-9a-f]{40}$/i;
  const REPO_RE = /^[A-Za-z0-9_.-]+$/;
  const STEP_ORDER = ['checking', 'removing', 'installing', 'restoring'];

  const STRINGS = {
    en: {
      panelTitle: 'Plugin updates',
      subtitle: 'Update through DSH’s plugin manager from this repository’s newest GitHub tag.',
      checking: 'Checking for updates…',
      checkAgain: 'Check again',
      upToDate: 'Up to date · v{version}',
      available: 'Update available · v{version}',
      current: 'Current version',
      latest: 'Latest release',
      updateTo: 'Update to v{version}',
      updating: 'Updating to v{version}…',
      note: 'DSH briefly disables this plugin, installs the selected release, and restores the previous version if installation fails.',
      updated: 'Updated to v{version}.',
      restart: 'Installed v{version}. Restart DSH to finish.',
      releases: 'Release downloads',
      manual: 'One-click updates require a copy installed from a full GitHub commit. This copy was installed another way; use the release downloads or the repository instructions.',
      notInstalled: 'DSH does not list this plugin as an installed profile bundle.',
      notUpdatable: 'This Git installation is not from the expected repository, so one-click updates are unavailable.',
      network: 'Could not reach GitHub to check for updates.',
      rateLimit: 'GitHub’s public API rate limit was reached. Try again later or use the release downloads.',
      forbidden: 'GitHub refused the update check.',
      repoNotFound: 'The GitHub repository could not be found.',
      noTags: 'No suitable release tag was found for this repository.',
      invalid: 'GitHub returned an unreadable or invalid response.',
      stale: 'Showing the last saved check because GitHub could not be reached.',
      checkFailed: 'Could not check for updates.',
      updateFailed: 'The update did not complete.',
      restored: 'The previous version was kept or restored.',
      broken: 'The update failed and the previous version could not be restored. Reinstall from a release.',
      unknown: 'The update result could not be read. Reopen this plugin page to check the installed version.',
      refused: 'DSH refused the update before changing anything.',
      removeFailed: 'DSH could not remove the installed version.',
      restoreFailed: 'Restoring the previous version failed.',
      detail: 'Details: {detail}',
      step_checking: 'Checking the target…',
      step_removing: 'Removing the installed version…',
      step_installing: 'Installing v{version}…',
      step_restoring: 'Restoring the previous version…',
      loadFailed: 'Could not read the installed plugin list.',
      availableManual: 'A newer release exists, but this installation must be updated manually.',
    },
    zh: {
      panelTitle: '插件更新',
      subtitle: '通过 DSH 插件管理器，从本仓库最新的 GitHub 标签更新。',
      checking: '正在检查更新…',
      checkAgain: '重新检查',
      upToDate: '已是最新 · v{version}',
      available: '有可用更新 · v{version}',
      current: '当前版本',
      latest: '最新发布',
      updateTo: '更新到 v{version}',
      updating: '正在更新到 v{version}…',
      note: 'DSH 会短暂停用此插件、安装所选发布，并在安装失败时恢复旧版本。',
      updated: '已更新到 v{version}。',
      restart: '已安装 v{version}。请重启 DSH 完成更新。',
      releases: '发布下载',
      manual: '一键更新要求插件通过完整的 GitHub 提交安装。当前副本使用了其他安装方式，请使用发布下载或仓库安装说明。',
      notInstalled: 'DSH 未将此插件列为已安装的配置包。',
      notUpdatable: '这个 Git 安装并非来自预期的仓库，无法一键更新。',
      network: '无法连接 GitHub 检查更新。',
      rateLimit: '已达到 GitHub 公共 API 速率限制，请稍后再试或使用发布下载。',
      forbidden: 'GitHub 拒绝了更新检查。',
      repoNotFound: '找不到 GitHub 仓库。',
      noTags: '此仓库中没有找到合适的发布标签。',
      invalid: 'GitHub 返回了无法读取或无效的响应。',
      stale: '无法连接 GitHub，正在显示上次保存的检查结果。',
      checkFailed: '无法检查更新。',
      updateFailed: '更新未完成。',
      restored: '已保留或恢复之前的版本。',
      broken: '更新失败，且无法恢复之前的版本。请从发布包重新安装。',
      unknown: '无法读取更新结果。请重新打开此插件页检查已安装版本。',
      refused: 'DSH 在做出任何修改前拒绝了更新。',
      removeFailed: 'DSH 无法移除已安装的版本。',
      restoreFailed: '恢复之前的版本失败。',
      detail: '详情：{detail}',
      step_checking: '正在检查目标…',
      step_removing: '正在移除已安装版本…',
      step_installing: '正在安装 v{version}…',
      step_restoring: '正在恢复之前的版本…',
      loadFailed: '无法读取已安装插件列表。',
      availableManual: '存在较新的发布，但此安装需要手动更新。',
    },
    ja: {
      panelTitle: 'プラグインの更新',
      subtitle: 'DSH のプラグインマネージャーを使い、このリポジトリの最新 GitHub タグから更新します。',
      checking: '更新を確認しています…',
      checkAgain: '再確認',
      upToDate: '最新です · v{version}',
      available: '更新があります · v{version}',
      current: '現在のバージョン',
      latest: '最新リリース',
      updateTo: 'v{version} に更新',
      updating: 'v{version} に更新しています…',
      note: 'DSH はこのプラグインを一時的に無効にし、選択したリリースをインストールします。失敗した場合は以前のバージョンを復元します。',
      updated: 'v{version} に更新しました。',
      restart: 'v{version} をインストールしました。完了するには DSH を再起動してください。',
      releases: 'リリースをダウンロード',
      manual: 'ワンクリック更新には、完全な GitHub コミットからインストールされたコピーが必要です。このコピーは別の方法でインストールされています。リリースまたはリポジトリの手順を使用してください。',
      notInstalled: 'DSH はこのプラグインをインストール済みプロファイルバンドルとして一覧に表示していません。',
      notUpdatable: 'この Git インストールは想定されたリポジトリ由来ではないため、ワンクリック更新は利用できません。',
      network: 'GitHub に接続して更新を確認できませんでした。',
      rateLimit: 'GitHub のパブリック API のレート制限に達しました。後でもう一度試すか、リリースをダウンロードしてください。',
      forbidden: 'GitHub が更新確認を拒否しました。',
      repoNotFound: 'GitHub リポジトリが見つかりません。',
      noTags: 'このリポジトリに適切なリリースタグが見つかりません。',
      invalid: 'GitHub から読み取れない、または無効な応答が返りました。',
      stale: 'GitHub に接続できないため、最後に保存した確認結果を表示しています。',
      checkFailed: '更新を確認できませんでした。',
      updateFailed: '更新が完了しませんでした。',
      restored: '以前のバージョンが保持または復元されました。',
      broken: '更新に失敗し、以前のバージョンも復元できませんでした。リリースから再インストールしてください。',
      unknown: '更新結果を読み取れませんでした。このプラグインページを開き直してインストール済みバージョンを確認してください。',
      refused: 'DSH は変更前に更新を拒否しました。',
      removeFailed: 'DSH はインストール済みバージョンを削除できませんでした。',
      restoreFailed: '以前のバージョンの復元に失敗しました。',
      detail: '詳細: {detail}',
      step_checking: '対象を確認しています…',
      step_removing: 'インストール済みバージョンを削除しています…',
      step_installing: 'v{version} をインストールしています…',
      step_restoring: '以前のバージョンを復元しています…',
      loadFailed: 'インストール済みプラグイン一覧を読み取れませんでした。',
      availableManual: '新しいリリースがありますが、このインストールは手動で更新する必要があります。',
    },
    de: {
      panelTitle: 'Plugin-Updates',
      subtitle: 'Über den DSH-Plugin-Manager aus dem neuesten GitHub-Tag dieses Repositorys aktualisieren.',
      checking: 'Suche nach Updates…',
      checkAgain: 'Erneut prüfen',
      upToDate: 'Aktuell · v{version}',
      available: 'Update verfügbar · v{version}',
      current: 'Aktuelle Version',
      latest: 'Neueste Veröffentlichung',
      updateTo: 'Auf v{version} aktualisieren',
      updating: 'Aktualisiere auf v{version}…',
      note: 'DSH deaktiviert dieses Plugin kurz, installiert die gewählte Veröffentlichung und stellt bei einem Fehler die vorherige Version wieder her.',
      updated: 'Auf v{version} aktualisiert.',
      restart: 'v{version} installiert. DSH neu starten, um abzuschließen.',
      releases: 'Releases herunterladen',
      manual: 'Ein-Klick-Updates erfordern eine Installation aus einem vollständigen GitHub-Commit. Diese Kopie wurde anders installiert; nutze die Release-Downloads oder die Repository-Anleitung.',
      notInstalled: 'DSH führt dieses Plugin nicht als installiertes Profil-Bundle auf.',
      notUpdatable: 'Diese Git-Installation stammt nicht aus dem erwarteten Repository; Ein-Klick-Updates sind daher nicht verfügbar.',
      network: 'GitHub konnte zur Update-Prüfung nicht erreicht werden.',
      rateLimit: 'Das öffentliche GitHub-API-Limit wurde erreicht. Versuche es später erneut oder nutze die Release-Downloads.',
      forbidden: 'GitHub hat die Update-Prüfung abgelehnt.',
      repoNotFound: 'Das GitHub-Repository wurde nicht gefunden.',
      noTags: 'Für dieses Repository wurde kein geeigneter Release-Tag gefunden.',
      invalid: 'GitHub lieferte eine unlesbare oder ungültige Antwort.',
      stale: 'Letzte gespeicherte Prüfung wird angezeigt, weil GitHub nicht erreichbar war.',
      checkFailed: 'Updates konnten nicht geprüft werden.',
      updateFailed: 'Das Update wurde nicht abgeschlossen.',
      restored: 'Die vorherige Version wurde beibehalten oder wiederhergestellt.',
      broken: 'Das Update ist fehlgeschlagen und die vorherige Version konnte nicht wiederhergestellt werden. Neu aus einem Release installieren.',
      unknown: 'Das Update-Ergebnis konnte nicht gelesen werden. Öffne diese Plugin-Seite erneut, um die installierte Version zu prüfen.',
      refused: 'DSH hat das Update vor jeder Änderung abgelehnt.',
      removeFailed: 'DSH konnte die installierte Version nicht entfernen.',
      restoreFailed: 'Die Wiederherstellung der vorherigen Version ist fehlgeschlagen.',
      detail: 'Details: {detail}',
      step_checking: 'Ziel wird geprüft…',
      step_removing: 'Installierte Version wird entfernt…',
      step_installing: 'v{version} wird installiert…',
      step_restoring: 'Vorherige Version wird wiederhergestellt…',
      loadFailed: 'Die installierte Plugin-Liste konnte nicht gelesen werden.',
      availableManual: 'Eine neuere Veröffentlichung existiert, aber diese Installation muss manuell aktualisiert werden.',
    },
    es: {
      panelTitle: 'Actualizaciones del complemento',
      subtitle: 'Actualiza mediante el gestor de complementos de DSH desde la etiqueta de GitHub más reciente de este repositorio.',
      checking: 'Buscando actualizaciones…',
      checkAgain: 'Volver a comprobar',
      upToDate: 'Actualizado · v{version}',
      available: 'Actualización disponible · v{version}',
      current: 'Versión actual',
      latest: 'Última versión',
      updateTo: 'Actualizar a v{version}',
      updating: 'Actualizando a v{version}…',
      note: 'DSH desactiva brevemente este complemento, instala la versión seleccionada y restaura la versión anterior si falla la instalación.',
      updated: 'Actualizado a v{version}.',
      restart: 'v{version} instalada. Reinicia DSH para terminar.',
      releases: 'Descargar versiones',
      manual: 'La actualización en un clic requiere una copia instalada desde un commit completo de GitHub. Esta copia se instaló de otra forma; usa las descargas de versiones o las instrucciones del repositorio.',
      notInstalled: 'DSH no muestra este complemento como un paquete de perfil instalado.',
      notUpdatable: 'Esta instalación de Git no procede del repositorio esperado, por lo que no está disponible la actualización en un clic.',
      network: 'No se pudo conectar con GitHub para comprobar actualizaciones.',
      rateLimit: 'Se alcanzó el límite de la API pública de GitHub. Inténtalo más tarde o usa las descargas de versiones.',
      forbidden: 'GitHub rechazó la comprobación de actualizaciones.',
      repoNotFound: 'No se encontró el repositorio de GitHub.',
      noTags: 'No se encontró una etiqueta de versión adecuada en este repositorio.',
      invalid: 'GitHub devolvió una respuesta ilegible o no válida.',
      stale: 'Se muestra la última comprobación guardada porque no se pudo conectar con GitHub.',
      checkFailed: 'No se pudieron comprobar las actualizaciones.',
      updateFailed: 'La actualización no se completó.',
      restored: 'Se conservó o restauró la versión anterior.',
      broken: 'La actualización falló y no se pudo restaurar la versión anterior. Vuelve a instalar desde una versión publicada.',
      unknown: 'No se pudo leer el resultado de la actualización. Vuelve a abrir esta página del complemento para comprobar la versión instalada.',
      refused: 'DSH rechazó la actualización antes de realizar cambios.',
      removeFailed: 'DSH no pudo eliminar la versión instalada.',
      restoreFailed: 'No se pudo restaurar la versión anterior.',
      detail: 'Detalles: {detail}',
      step_checking: 'Comprobando el destino…',
      step_removing: 'Eliminando la versión instalada…',
      step_installing: 'Instalando v{version}…',
      step_restoring: 'Restaurando la versión anterior…',
      loadFailed: 'No se pudo leer la lista de complementos instalados.',
      availableManual: 'Hay una versión más reciente, pero esta instalación debe actualizarse manualmente.',
    },
    fr: {
      panelTitle: 'Mises à jour du plugin',
      subtitle: 'Mettez à jour via le gestionnaire de plugins DSH depuis le dernier tag GitHub de ce dépôt.',
      checking: 'Recherche de mises à jour…',
      checkAgain: 'Vérifier à nouveau',
      upToDate: 'À jour · v{version}',
      available: 'Mise à jour disponible · v{version}',
      current: 'Version actuelle',
      latest: 'Dernière version',
      updateTo: 'Mettre à jour vers v{version}',
      updating: 'Mise à jour vers v{version}…',
      note: 'DSH désactive brièvement ce plugin, installe la version choisie et restaure la version précédente en cas d’échec.',
      updated: 'Mis à jour vers v{version}.',
      restart: 'v{version} installée. Redémarrez DSH pour terminer.',
      releases: 'Téléchargements des versions',
      manual: 'La mise à jour en un clic exige une copie installée depuis un commit GitHub complet. Cette copie a été installée autrement ; utilisez les téléchargements ou les instructions du dépôt.',
      notInstalled: 'DSH ne répertorie pas ce plugin comme un bundle de profil installé.',
      notUpdatable: 'Cette installation Git ne provient pas du dépôt attendu ; la mise à jour en un clic est indisponible.',
      network: 'Impossible de joindre GitHub pour vérifier les mises à jour.',
      rateLimit: 'La limite de l’API publique GitHub est atteinte. Réessayez plus tard ou utilisez les téléchargements.',
      forbidden: 'GitHub a refusé la vérification des mises à jour.',
      repoNotFound: 'Le dépôt GitHub est introuvable.',
      noTags: 'Aucun tag de version approprié n’a été trouvé dans ce dépôt.',
      invalid: 'GitHub a renvoyé une réponse illisible ou invalide.',
      stale: 'Affichage de la dernière vérification enregistrée, GitHub étant injoignable.',
      checkFailed: 'Impossible de vérifier les mises à jour.',
      updateFailed: 'La mise à jour ne s’est pas terminée.',
      restored: 'La version précédente a été conservée ou restaurée.',
      broken: 'La mise à jour a échoué et la version précédente n’a pas pu être restaurée. Réinstallez depuis une version publiée.',
      unknown: 'Le résultat de la mise à jour est illisible. Rouvrez cette page du plugin pour vérifier la version installée.',
      refused: 'DSH a refusé la mise à jour avant toute modification.',
      removeFailed: 'DSH n’a pas pu supprimer la version installée.',
      restoreFailed: 'La restauration de la version précédente a échoué.',
      detail: 'Détails : {detail}',
      step_checking: 'Vérification de la cible…',
      step_removing: 'Suppression de la version installée…',
      step_installing: 'Installation de v{version}…',
      step_restoring: 'Restauration de la version précédente…',
      loadFailed: 'Impossible de lire la liste des plugins installés.',
      availableManual: 'Une version plus récente existe, mais cette installation doit être mise à jour manuellement.',
    },
    pt: {
      panelTitle: 'Atualizações do plug-in',
      subtitle: 'Atualize pelo gerenciador de plugins do DSH a partir da tag GitHub mais recente deste repositório.',
      checking: 'Verificando atualizações…',
      checkAgain: 'Verificar novamente',
      upToDate: 'Atualizado · v{version}',
      available: 'Atualização disponível · v{version}',
      current: 'Versão atual',
      latest: 'Última versão',
      updateTo: 'Atualizar para v{version}',
      updating: 'Atualizando para v{version}…',
      note: 'O DSH desativa brevemente este plug-in, instala a versão selecionada e restaura a versão anterior se a instalação falhar.',
      updated: 'Atualizado para v{version}.',
      restart: 'v{version} instalada. Reinicie o DSH para concluir.',
      releases: 'Baixar versões',
      manual: 'A atualização com um clique exige uma cópia instalada a partir de um commit completo do GitHub. Esta cópia foi instalada de outra forma; use os downloads ou as instruções do repositório.',
      notInstalled: 'O DSH não lista este plug-in como um pacote de perfil instalado.',
      notUpdatable: 'Esta instalação Git não é do repositório esperado, portanto a atualização com um clique não está disponível.',
      network: 'Não foi possível acessar o GitHub para verificar atualizações.',
      rateLimit: 'O limite da API pública do GitHub foi atingido. Tente novamente mais tarde ou use os downloads das versões.',
      forbidden: 'O GitHub recusou a verificação de atualizações.',
      repoNotFound: 'O repositório GitHub não foi encontrado.',
      noTags: 'Não foi encontrada uma tag de versão adequada neste repositório.',
      invalid: 'O GitHub retornou uma resposta ilegível ou inválida.',
      stale: 'Mostrando a última verificação salva porque o GitHub não pôde ser acessado.',
      checkFailed: 'Não foi possível verificar atualizações.',
      updateFailed: 'A atualização não foi concluída.',
      restored: 'A versão anterior foi mantida ou restaurada.',
      broken: 'A atualização falhou e a versão anterior não pôde ser restaurada. Reinstale a partir de uma versão publicada.',
      unknown: 'Não foi possível ler o resultado da atualização. Reabra esta página do plug-in para verificar a versão instalada.',
      refused: 'O DSH recusou a atualização antes de fazer qualquer alteração.',
      removeFailed: 'O DSH não conseguiu remover a versão instalada.',
      restoreFailed: 'Não foi possível restaurar a versão anterior.',
      detail: 'Detalhes: {detail}',
      step_checking: 'Verificando o destino…',
      step_removing: 'Removendo a versão instalada…',
      step_installing: 'Instalando v{version}…',
      step_restoring: 'Restaurando a versão anterior…',
      loadFailed: 'Não foi possível ler a lista de plugins instalados.',
      availableManual: 'Existe uma versão mais recente, mas esta instalação precisa ser atualizada manualmente.',
    },
    ru: {
      panelTitle: 'Обновления плагина',
      subtitle: 'Обновление через менеджер плагинов DSH из последнего тега GitHub этого репозитория.',
      checking: 'Проверка обновлений…',
      checkAgain: 'Проверить снова',
      upToDate: 'Актуальная версия · v{version}',
      available: 'Доступно обновление · v{version}',
      current: 'Текущая версия',
      latest: 'Последний выпуск',
      updateTo: 'Обновить до v{version}',
      updating: 'Обновление до v{version}…',
      note: 'DSH ненадолго отключает плагин, устанавливает выбранный выпуск и восстанавливает предыдущую версию, если установка не удалась.',
      updated: 'Обновлено до v{version}.',
      restart: 'Установлена версия v{version}. Перезапустите DSH, чтобы завершить обновление.',
      releases: 'Скачать выпуски',
      manual: 'Для обновления в один клик требуется копия, установленная из полного коммита GitHub. Эта копия установлена иначе; используйте загрузки выпусков или инструкции репозитория.',
      notInstalled: 'DSH не показывает этот плагин как установленный пакет профиля.',
      notUpdatable: 'Эта Git-установка не относится к ожидаемому репозиторию, поэтому обновление в один клик недоступно.',
      network: 'Не удалось связаться с GitHub для проверки обновлений.',
      rateLimit: 'Достигнут лимит публичного API GitHub. Повторите позже или скачайте выпуск вручную.',
      forbidden: 'GitHub отклонил проверку обновлений.',
      repoNotFound: 'Репозиторий GitHub не найден.',
      noTags: 'В репозитории не найден подходящий тег выпуска.',
      invalid: 'GitHub вернул нечитаемый или недопустимый ответ.',
      stale: 'Показан последний сохранённый результат проверки, так как GitHub недоступен.',
      checkFailed: 'Не удалось проверить обновления.',
      updateFailed: 'Обновление не завершено.',
      restored: 'Предыдущая версия сохранена или восстановлена.',
      broken: 'Обновление не удалось, а предыдущую версию восстановить не удалось. Переустановите плагин из выпуска.',
      unknown: 'Не удалось прочитать результат обновления. Откройте эту страницу плагина снова, чтобы проверить установленную версию.',
      refused: 'DSH отклонил обновление до внесения изменений.',
      removeFailed: 'DSH не смог удалить установленную версию.',
      restoreFailed: 'Не удалось восстановить предыдущую версию.',
      detail: 'Подробности: {detail}',
      step_checking: 'Проверка цели…',
      step_removing: 'Удаление установленной версии…',
      step_installing: 'Установка v{version}…',
      step_restoring: 'Восстановление предыдущей версии…',
      loadFailed: 'Не удалось прочитать список установленных плагинов.',
      availableManual: 'Есть более новый выпуск, но эту установку нужно обновить вручную.',
    },
  };

  function languageFor(localeId) {
    const raw = String(localeId || 'en').toLowerCase().split(/[-_]/u)[0];
    return Object.prototype.hasOwnProperty.call(STRINGS, raw) ? raw : 'en';
  }

  function translator(localeId) {
    const language = languageFor(localeId);
    const dictionary = STRINGS[language];
    const fallback = STRINGS.en;
    return (key, params) => {
      let template = dictionary[key] ?? fallback[key] ?? key;
      if (params) template = template.replace(/\{(\w+)\}/gu, (match, name) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
      return template;
    };
  }

  function parseVersion(value) {
    if (typeof value !== 'string') return undefined;
    const match = VERSION_RE.exec(value.trim());
    if (!match) return undefined;
    return {
      core: [Number(match[1]), Number(match[2]), Number(match[3])],
      prerelease: match[4] === undefined ? [] : match[4].split('.'),
    };
  }

  function comparePrerelease(left, right) {
    if (left.length === 0 && right.length === 0) return 0;
    if (left.length === 0) return 1;
    if (right.length === 0) return -1;
    for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
      const a = left[i];
      const b = right[i];
      if (a === undefined) return -1;
      if (b === undefined) return 1;
      if (a === b) continue;
      const an = /^\d+$/u.test(a);
      const bn = /^\d+$/u.test(b);
      if (an && bn) return Math.sign(Number(a) - Number(b));
      if (an) return -1;
      if (bn) return 1;
      return a < b ? -1 : 1;
    }
    return 0;
  }

  function compareVersions(left, right) {
    const a = parseVersion(left);
    const b = parseVersion(right);
    if (a === undefined || b === undefined) return 0;
    for (let i = 0; i < 3; i += 1) {
      if (a.core[i] !== b.core[i]) return Math.sign(a.core[i] - b.core[i]);
    }
    return comparePrerelease(a.prerelease, b.prerelease);
  }

  function tagEntry(entry) {
    if (!entry || typeof entry !== 'object') return undefined;
    const name = entry.name;
    const sha = entry.sha ?? entry.commit?.sha;
    if (typeof name !== 'string' || typeof sha !== 'string' || !COMMIT_RE.test(sha)) return undefined;
    if (!VERSION_RE.test(name)) return undefined;
    const parsed = parseVersion(name);
    if (parsed === undefined || parsed.prerelease.length > 0) return undefined;
    const version = name.replace(/^v/iu, '');
    return { name, version, commit: sha.toLowerCase() };
  }

  function highestStable(tags) {
    let best;
    for (const entry of Array.isArray(tags) ? tags : []) {
      const candidate = tagEntry(entry);
      if (candidate === undefined) continue;
      if (best === undefined || compareVersions(candidate.version, best.version) > 0) best = candidate;
    }
    return best;
  }

  function selectLatestRelease(tags, installedVersion) {
    const best = highestStable(tags);
    if (best === undefined || parseVersion(installedVersion) === undefined) return undefined;
    return compareVersions(best.version, installedVersion) > 0 ? best : undefined;
  }

  function buildGitSpec(owner, repo, commit) {
    if (!REPO_RE.test(owner) || !REPO_RE.test(repo)) throw new Error('Invalid GitHub repository');
    if (!COMMIT_RE.test(commit)) throw new Error('Invalid Git commit');
    return `git+https://github.com/${owner}/${repo}.git#${commit.toLowerCase()}`;
  }

  /**
   * Build the update spec from the installed Git source so it keeps the same
   * repository origin as required by the Host. Only the configured repository
   * names under OWNER are accepted.
   */
  function specFromInstalledSource(source, owner, repos, commit) {
    if (typeof source !== 'string' || !COMMIT_RE.test(commit)) return undefined;
    const hashAt = source.indexOf('#');
    if (hashAt <= 0) return undefined;
    const fragment = source.slice(hashAt + 1);
    // A path: directory parameter names a subdirectory; these bundles live at
    // the repository root and cannot be safely promoted to a root update.
    if (!COMMIT_RE.test(fragment)) return undefined;
    let base = source.slice(0, hashAt).replace(/^git\+/iu, '');
    const candidates = [];
    let match;
    // DSH's profile manifest saves `github:owner/repo#<commit>` after pnpm
    // resolves a Git dependency, so recognize that shorthand before the
    // scp-like `host:path` form (which would otherwise see host `github`).
    if ((match = /^github:([^/]+)\/(.+?)(?:\.git)?\/?$/iu.exec(base)) !== null) {
      candidates.push({ host: 'github.com', path: match[1] + '/' + match[2] });
    } else if ((match = /^https?:\/\/(?:[^/@]+@)?([^/]+)\/(.+?)(?:\.git)?\/?$/iu.exec(base)) !== null) {
      candidates.push({ host: match[1], path: match[2] });
    } else if ((match = /^ssh:\/\/(?:[^/@]+@)?([^/]+)\/(.+?)(?:\.git)?\/?$/iu.exec(base)) !== null) {
      candidates.push({ host: match[1], path: match[2] });
    } else if ((match = /^(?:[^@/]+@)?([^:]+):(.+?)(?:\.git)?\/?$/u.exec(base)) !== null) {
      candidates.push({ host: match[1], path: match[2] });
    }
    for (const candidate of candidates) {
      if (candidate.host.toLowerCase() !== 'github.com') continue;
      const parts = candidate.path.replace(/^\/+/u, '').split('/');
      if (parts.length !== 2) continue;
      if (parts[0].toLowerCase() !== owner.toLowerCase()) continue;
      const expected = repos.find(repo => repo.toLowerCase() === parts[1].toLowerCase());
      if (expected === undefined) continue;
      return `git+https://github.com/${owner}/${expected}.git#${commit.toLowerCase()}`;
    }
    return undefined;
  }

  function failedChange(change) {
    return !change || change.application === 'failed' || change.application === 'cancelled';
  }

  function changeDetail(change) {
    if (!change || typeof change !== 'object') return '';
    const error = change.error && typeof change.error === 'object' ? change.error : undefined;
    const code = error && typeof error.code === 'string' ? error.code : '';
    const diagnostic = error && typeof error.diagnostic === 'string' ? error.diagnostic.replace(/\s+/gu, ' ').trim() : '';
    let text = [code, diagnostic].filter(Boolean).join(': ');
    if (!text && typeof change.packageResult?.output === 'string') text = change.packageResult.output.replace(/\s+/gu, ' ').trim();
    if (!text && typeof error?.message === 'string') text = error.message;
    return text.length > 420 ? text.slice(0, 417) + '…' : text;
  }

  function classifyUpdateResult(result) {
    if (!result || typeof result !== 'object' || !result.result || typeof result.result !== 'object') {
      return { status: 'unknown', detail: '' };
    }
    const change = result.result;
    if (result.step === 'install' && !failedChange(change)) {
      return { status: change.application === 'restart-required' ? 'restart' : 'success', detail: '' };
    }
    if (result.step === 'check') return { status: 'refused', stage: 'check', detail: changeDetail(change) };
    if (result.step === 'remove') return { status: 'removeFailed', stage: 'remove', detail: changeDetail(change) };
    if (result.step === 'install') {
      if (result.restore !== undefined) {
        return failedChange(result.restore)
          ? { status: 'broken', detail: changeDetail(change), restoreDetail: changeDetail(result.restore) }
          : { status: 'restored', detail: changeDetail(change) };
      }
      return { status: 'failed', detail: changeDetail(change) };
    }
    return { status: 'failed', detail: changeDetail(change) };
  }

  function codeError(code, message) {
    const error = new Error(message || code);
    error.code = code;
    return error;
  }

  function readJson(storage, key) {
    if (!storage || typeof storage.getItem !== 'function') return undefined;
    try {
      const raw = storage.getItem(key);
      if (typeof raw !== 'string' || raw === '') return undefined;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : undefined;
    } catch (_error) {
      return undefined;
    }
  }

  function writeJson(storage, key, value) {
    if (!storage || typeof storage.setItem !== 'function') return;
    try {
      if (value === undefined) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(value));
    } catch (_error) { /* storage may be unavailable or full */ }
  }

  function createController(options) {
    const packageName = options.packageName;
    const repo = options.repo;
    const owner = options.owner || OWNER;
    const repos = Array.from(new Set([repo, ...(options.repos || [])])).filter(Boolean);
    const remote = options.remote;
    if (typeof packageName !== 'string' || !packageName) throw new Error('packageName is required');
    if (typeof repo !== 'string' || !REPO_RE.test(repo)) throw new Error('repo is required');
    const storage = options.storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined);
    const now = options.now || (() => Date.now());
    const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch : undefined);
    const cacheKey = `dsh.githubUpdater.cache.${owner}.${repo}`;
    const pendingKey = `dsh.githubUpdater.pending.${packageName}`;
    const listeners = new Set();
    let disposed = false;
    let generation = 0;
    let checkFlight;
    let activeRequestId;
    let removeStateListener;
    let autoAttempted = false;
    let state = {
      phase: 'idle',
      installed: null,
      latest: null,
      canUpdate: false,
      checkedAt: null,
      error: null,
      warning: null,
      steps: [],
      targetVersion: null,
      justUpdated: null,
      restartRequired: false,
    };

    function emit(patch) {
      state = { ...state, ...patch };
      for (const listener of [...listeners]) {
        try { listener(); } catch (_error) { /* a consumer must not break the controller */ }
      }
    }

    function bestRelease(tags) {
      return highestStable(tags);
    }

    async function fetchTags() {
      if (typeof fetchImpl !== 'function') throw codeError('network', 'fetch is unavailable');
      const url = `https://api.github.com/repos/${owner}/${encodeURIComponent(repo)}/tags?per_page=100`;
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), CHECK_TIMEOUT_MS);
      let response;
      try {
        response = await fetchImpl(url, {
          signal: abort.signal,
          headers: { accept: 'application/json' },
          cache: 'no-store',
        });
      } catch (error) {
        if (error?.name === 'AbortError' || abort.signal.aborted) throw codeError('network', 'Request timed out');
        throw codeError('network', error?.message || 'Network request failed');
      } finally {
        clearTimeout(timer);
      }
      let remaining;
      try { remaining = response.headers?.get?.('x-ratelimit-remaining'); } catch (_error) { remaining = undefined; }
      if (!response.ok) {
        if (response.status === 403 || response.status === 429) {
          throw codeError(remaining === '0' ? 'rateLimit' : 'forbidden', `GitHub responded ${response.status}`);
        }
        if (response.status === 404) throw codeError('repoNotFound', 'GitHub responded 404');
        throw codeError('network', `GitHub responded ${response.status}`);
      }
      let tags;
      try { tags = await response.json(); } catch (_error) { throw codeError('invalid', 'GitHub returned invalid JSON'); }
      if (!Array.isArray(tags)) throw codeError('invalid', 'GitHub returned no tag list');
      return tags
        .map(entry => ({ name: entry?.name, sha: entry?.sha ?? entry?.commit?.sha }))
        .filter(entry => typeof entry.name === 'string' && COMMIT_RE.test(entry.sha));
    }

    async function readBundle() {
      if (!remote?.pluginManager || typeof remote.pluginManager.listBundles !== 'function') {
        throw codeError('loadFailed', 'plugin manager is unavailable');
      }
      let answer;
      try {
        answer = await remote.pluginManager.listBundles({ names: [packageName] });
      } catch (error) {
        throw codeError('loadFailed', error?.message || 'listBundles failed');
      }
      if (answer && answer.ok === false) throw codeError('loadFailed', answer.error?.message || 'listBundles failed');
      const list = Array.isArray(answer?.value) ? answer.value : Array.isArray(answer) ? answer : [];
      const bundle = list.find(item => item && item.name === packageName);
      if (!bundle) return undefined;
      const version = typeof bundle.version === 'string' && VERSION_RE.test(bundle.version) ? bundle.version : undefined;
      return {
        version,
        installed: bundle.installed === true,
        availability: bundle.availability,
        enabled: bundle.enabled !== false,
        update: bundle.update === 'git' ? 'git' : undefined,
        source: typeof bundle.source === 'string' ? bundle.source : undefined,
        readOnlyReason: bundle.readOnlyReason,
        official: bundle.official === true,
      };
    }

    function errorInfo(error, fallback) {
      return {
        code: typeof error?.code === 'string' && error.code ? error.code : 'checkFailed',
        detail: String(error?.message || fallback || '').replace(/\s+/gu, ' ').trim().slice(0, 420),
      };
    }

    async function runCheck(force) {
      if (disposed) return;
      const my = ++generation;
      emit({ phase: 'checking', error: null, warning: null, steps: [], targetVersion: null, restartRequired: false, justUpdated: null });
      let bundle;
      try {
        bundle = await readBundle();
      } catch (error) {
        if (my !== generation || disposed) return;
        emit({ phase: 'error', error: { code: 'loadFailed', detail: errorInfo(error).detail }, checkedAt: now(), latest: null, canUpdate: false });
        return;
      }
      if (my !== generation || disposed) return;
      if (bundle === undefined || !bundle.installed || bundle.availability === 'missing' || bundle.version === undefined) {
        emit({ phase: 'error', error: { code: 'notInstalled', detail: '' }, checkedAt: now(), latest: null, canUpdate: false });
        return;
      }
      const installed = {
        version: bundle.version,
        update: bundle.update,
        source: bundle.source,
        enabled: bundle.enabled,
        official: bundle.official,
      };
      const pending = readJson(storage, pendingKey);
      let justUpdated = null;
      let restartRequired = false;
      if (pending && typeof pending === 'object') {
        if (pending.version === installed.version) {
          justUpdated = pending.version;
          restartRequired = pending.restartRequired === true;
        }
        writeJson(storage, pendingKey, undefined);
      }
      let tags = null;
      let warning = null;
      let failure = null;
      const cached = readJson(storage, cacheKey);
      const cachedTags = cached && Array.isArray(cached.tags) ? cached.tags : undefined;
      if (!force && cachedTags !== undefined && typeof cached.fetchedAt === 'number' && now() - cached.fetchedAt < CACHE_TTL && now() - cached.fetchedAt >= 0) {
        tags = cachedTags;
      }
      if (tags === null) {
        try {
          tags = await fetchTags();
          writeJson(storage, cacheKey, { fetchedAt: now(), tags });
        } catch (error) {
          failure = errorInfo(error);
          if (cachedTags !== undefined) {
            tags = cachedTags;
            warning = { code: failure.code, detail: failure.detail };
          } else {
            if (my !== generation || disposed) return;
            emit({
              phase: 'error', installed, latest: null, canUpdate: false, checkedAt: now(),
              error: failure, warning: null, justUpdated: null, restartRequired: false,
            });
            return;
          }
        }
      }
      if (my !== generation || disposed) return;
      const highest = bestRelease(tags);
      const latest = selectLatestRelease(tags, installed.version);
      let spec;
      let sourceProblem = null;
      if (latest !== undefined && installed.update === 'git') {
        spec = specFromInstalledSource(installed.source, owner, repos, latest.commit);
        if (spec === undefined) sourceProblem = 'notUpdatable';
      }
      const canUpdate = latest !== undefined && installed.update === 'git' && spec !== undefined;
      if (highest === undefined && failure === null) {
        const noTags = { code: 'noTags', detail: '' };
        emit({ phase: 'error', installed, latest: null, canUpdate: false, checkedAt: now(), error: noTags, warning: null, justUpdated, restartRequired });
        return;
      }
      if (latest === undefined && failure !== null && warning === null) {
        emit({ phase: 'error', installed, latest: null, canUpdate: false, checkedAt: now(), error: failure, warning: null, justUpdated, restartRequired });
        return;
      }
      emit({
        phase: 'ready',
        installed,
        latest: latest ?? null,
        newest: highest ?? null,
        targetSpec: spec ?? null,
        sourceProblem,
        canUpdate,
        checkedAt: now(),
        error: failure !== null && warning === null ? failure : null,
        warning,
        justUpdated,
        restartRequired,
        steps: [],
      });
    }

    function check(force = false) {
      if (disposed || state.phase === 'updating') return Promise.resolve();
      if (checkFlight !== undefined) return checkFlight;
      checkFlight = runCheck(force === true).catch(error => {
        if (!disposed) {
          emit({ phase: 'error', error: { code: 'checkFailed', detail: errorInfo(error).detail }, checkedAt: now(), latest: null, canUpdate: false });
        }
      }).finally(() => { checkFlight = undefined; });
      return checkFlight;
    }

    function ensureChecked() {
      if (disposed || state.phase === 'updating' || state.phase === 'checking') return Promise.resolve();
      if (autoAttempted) return Promise.resolve();
      autoAttempted = true;
      return check(false);
    }

    function makeRequestId() {
      if (options.randomUUID) return options.randomUUID();
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
      return 'update-' + now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    }

    async function listenForSteps(requestId) {
      activeRequestId = requestId;
      if (removeStateListener !== undefined) return;
      if (!remote || typeof remote.$on !== 'function') return;
      try {
        const dispose = remote.$on('plugin-manager/update-state', progress => {
          if (disposed || activeRequestId === undefined || progress?.requestId !== activeRequestId || state.phase !== 'updating') return;
          if (!STEP_ORDER.includes(progress.step) || state.steps.includes(progress.step)) return;
          emit({ steps: [...state.steps, progress.step] });
        });
        if (typeof dispose === 'function') removeStateListener = dispose;
      } catch (_error) { /* progress events are optional */ }
    }

    async function install() {
      if (disposed || state.phase === 'updating') return;
      const { latest, installed, targetSpec } = state;
      if (!installed || !latest || !state.canUpdate || typeof targetSpec !== 'string') return;
      const requestId = makeRequestId();
      const pending = { version: latest.version, commit: latest.commit, requestId, startedAt: now() };
      writeJson(storage, pendingKey, pending);
      const my = ++generation;
      emit({ phase: 'updating', steps: [], targetVersion: latest.version, error: null, warning: null, restartRequired: false, justUpdated: null });
      await listenForSteps(requestId);
      let answer;
      let thrown;
      try {
        answer = await remote.pluginManager.updateBundle(packageName, latest.version, { spec: targetSpec, requestId });
      } catch (error) {
        thrown = error;
      }
      activeRequestId = undefined;
      if (disposed || my !== generation) return;
      if (thrown !== undefined) {
        writeJson(storage, pendingKey, undefined);
        // The reply can be lost when the updated plugin is temporarily removed.
        // Reconcile only to report a result; never retry an install automatically.
        let after;
        try { after = await readBundle(); } catch (_error) { after = undefined; }
        if (after?.version === latest.version) {
          emit({
            phase: 'done', installed: { ...installed, version: latest.version, update: 'git' },
            latest: null, canUpdate: false, justUpdated: latest.version, targetVersion: latest.version,
            restartRequired: false, error: null,
          });
          return;
        }
        emit({
          phase: 'error', error: { code: 'unknown', detail: errorInfo(thrown).detail },
          targetVersion: latest.version, canUpdate: state.canUpdate, installed, latest,
        });
        return;
      }
      writeJson(storage, pendingKey, undefined);
      if (answer && answer.ok === false) {
        let after;
        try { after = await readBundle(); } catch (_error) { after = undefined; }
        if (after?.version === latest.version) {
          emit({
            phase: 'done', installed: { ...installed, version: latest.version, update: 'git' },
            latest: null, canUpdate: false, justUpdated: latest.version, targetVersion: latest.version,
            restartRequired: false, error: null,
          });
          return;
        }
        emit({
          phase: 'error', error: { code: 'updateFailed', detail: errorInfo(answer.error, 'update failed').detail },
          targetVersion: latest.version, canUpdate: state.canUpdate, installed, latest,
        });
        return;
      }
      const value = answer && answer.ok === true ? answer.value : answer;
      const outcome = classifyUpdateResult(value);
      if (outcome.status === 'success' || outcome.status === 'restart') {
        emit({
          phase: 'done',
          installed: { ...installed, version: latest.version, update: 'git' },
          latest: null, canUpdate: false, targetVersion: latest.version,
          justUpdated: latest.version, restartRequired: outcome.status === 'restart', error: null,
        });
        return;
      }
      emit({
        phase: 'error',
        error: { code: 'updateFailed', outcome: outcome.status, detail: outcome.detail || outcome.restoreDetail || '' },
        targetVersion: latest.version, canUpdate: state.canUpdate, installed, latest,
      });
    }

    function dispose() {
      disposed = true;
      generation += 1;
      if (typeof removeStateListener === 'function') {
        try { removeStateListener(); } catch (_error) { /* already disposed */ }
      }
      removeStateListener = undefined;
      listeners.clear();
    }

    return {
      packageName, repo, owner, repos,
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      getSnapshot() { return state; },
      ensureChecked,
      check,
      install,
      refreshAfterExternalChange: () => check(false),
      dispose,
    };
  }

  function createUi() {
    if (typeof React?.createElement !== 'function' || typeof React?.useSyncExternalStore !== 'function') {
      throw new Error('React 19 is required for the GitHub updater UI');
    }
    const h = React.createElement;

    function useLocale(scope) {
      const locale = scope?.locale;
      const subscribe = React.useCallback(callback => {
        try {
          if (locale && typeof locale.subscribe === 'function') return locale.subscribe(callback) ?? (() => {});
        } catch (_error) { /* fall through */ }
        return () => {};
      }, [locale]);
      const read = React.useCallback(() => {
        try { return locale?.getSnapshot?.().active ?? locale?.getLocale?.().active ?? 'en'; } catch (_error) { return 'en'; }
      }, [locale]);
      return React.useSyncExternalStore(subscribe, read, read);
    }

    function useController(controller) {
      const subscribe = React.useCallback(callback => controller.subscribe(callback), [controller]);
      const read = React.useCallback(() => controller.getSnapshot(), [controller]);
      return React.useSyncExternalStore(subscribe, read, read);
    }

    const STYLE = `
.dsh-github-update-panel{display:flex;flex-direction:column;gap:10px;margin:0 0 18px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;}
.dsh-github-update-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.dsh-github-update-title{margin:0;font-size:14px;font-weight:600;line-height:22px;}
.dsh-github-update-sub{margin:2px 0 0;color:var(--dsw-alias-label-secondary);}
.dsh-github-update-meta{display:flex;flex-wrap:wrap;gap:4px 16px;color:var(--dsw-alias-label-secondary);}
.dsh-github-update-meta strong{color:var(--dsw-alias-label-primary);font-weight:500;}
.dsh-github-update-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.dsh-github-update-btn{appearance:none;cursor:pointer;font:inherit;font-weight:500;border-radius:8px;padding:5px 12px;min-height:30px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);}
.dsh-github-update-btn:disabled{opacity:.55;cursor:default;}
.dsh-github-update-btn.is-primary{border-color:transparent;background:var(--dsw-alias-brand-primary);color:#fff;}
.dsh-github-update-btn.is-link{min-height:24px;padding:2px 4px;border:none;background:transparent;color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:2px;}
.dsh-github-update-status{display:flex;align-items:flex-start;gap:7px;min-width:0;}
.dsh-github-update-dot{flex:0 0 auto;width:7px;height:7px;border-radius:50%;margin-top:6px;background:var(--dsw-alias-label-secondary);}
.dsh-github-update-status.is-good .dsh-github-update-dot{background:#1f9d55;}
.dsh-github-update-status.is-busy .dsh-github-update-dot{background:var(--dsw-alias-brand-primary);}
.dsh-github-update-status.is-error{color:var(--dsw-alias-label-primary);}
.dsh-github-update-status.is-error .dsh-github-update-dot{background:#d64545;}
.dsh-github-update-status.is-warn .dsh-github-update-dot{background:#d99320;}
.dsh-github-update-steps{margin:0;padding:0 0 0 16px;color:var(--dsw-alias-label-secondary);}
.dsh-github-update-detail{overflow-wrap:anywhere;word-break:break-word;color:var(--dsw-alias-label-secondary);}
.dsh-github-update-action{display:inline-flex;}
.dsh-github-update-action button{appearance:none;cursor:pointer;font:inherit;font-weight:500;border-radius:8px;padding:5px 12px;min-height:30px;border:1px solid transparent;background:var(--dsw-alias-brand-primary);color:#fff;}
.dsh-github-update-action button:disabled{opacity:.6;cursor:default;}
@media(hover:hover){.dsh-github-update-btn:not(:disabled):not(.is-link):hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}.dsh-github-update-btn.is-primary:not(:disabled):hover{filter:brightness(1.08);}}
.dsh-github-update-btn:focus-visible,.dsh-github-update-action button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
`;
    const style = () => h('style', { key: 'dsh-github-update-style' }, STYLE);

    function statusMessage(t, state) {
      if (state.phase === 'error') {
        const code = state.error?.code;
        let main = t('checkFailed');
        if (code === 'notInstalled') main = t('notInstalled');
        else if (code === 'notUpdatable') main = t('notUpdatable');
        else if (code === 'network') main = t('network');
        else if (code === 'rateLimit') main = t('rateLimit');
        else if (code === 'forbidden') main = t('forbidden');
        else if (code === 'repoNotFound') main = t('repoNotFound');
        else if (code === 'noTags') main = t('noTags');
        else if (code === 'invalid') main = t('invalid');
        else if (code === 'loadFailed') main = t('loadFailed');
        else if (code === 'updateFailed') {
          const outcome = state.error.outcome;
          main = outcome === 'restored' ? `${t('updateFailed')} ${t('restored')}`
            : outcome === 'broken' ? t('broken')
            : outcome === 'refused' ? t('refused')
            : outcome === 'removeFailed' ? t('removeFailed')
            : outcome === 'restoreFailed' ? t('restoreFailed')
            : outcome === 'unknown' ? t('unknown')
            : t('updateFailed');
        } else if (code === 'unknown') main = t('unknown');
        return { tone: 'error', text: main };
      }
      if (state.phase === 'done') {
        return { tone: 'good', text: state.restartRequired ? t('restart', { version: state.justUpdated }) : t('updated', { version: state.justUpdated }) };
      }
      if (state.phase === 'checking') return { tone: 'busy', text: t('checking') };
      if (state.warning) return { tone: 'warn', text: t('stale') };
      if (state.installed && state.installed.update !== 'git') return { tone: 'warn', text: t('manual') };
      if (state.canUpdate && state.latest) return { tone: 'warn', text: t('available', { version: state.latest.version }) };
      if (state.sourceProblem === 'notUpdatable') return { tone: 'warn', text: t('notUpdatable') };
      if (state.installed?.version) return { tone: 'good', text: t('upToDate', { version: state.installed.version }) };
      return { tone: '', text: '' };
    }

    function detailText(t, state) {
      if (state.error?.detail) return t('detail', { detail: state.error.detail });
      if (state.warning?.detail) return t('detail', { detail: state.warning.detail });
      return '';
    }

    function GithubUpdatePanel(props) {
      const { controller, scope, subject } = props;
      const match = subject?.kind === 'bundle' && subject?.pkg?.name === controller.packageName;
      const state = useController(controller);
      const localeId = useLocale(scope);
      const t = translator(localeId);
      React.useEffect(() => {
        if (match) void controller.ensureChecked();
      }, [match, controller]);
      if (!match) return null;
      const message = statusMessage(t, state);
      const detail = detailText(t, state);
      const releases = `https://github.com/${controller.owner}/${controller.repo}/releases`;
      const showProgress = state.phase === 'updating';
      const steps = showProgress ? (state.steps.length ? state.steps : ['checking']) : [];
      return h('section', { className: 'dsh-github-update-panel', 'data-dsh-github-update': controller.packageName, 'aria-label': t('panelTitle') },
        style(),
        h('div', { className: 'dsh-github-update-head' },
          h('div', null,
            h('h3', { className: 'dsh-github-update-title' }, t('panelTitle')),
            h('p', { className: 'dsh-github-update-sub' }, t('subtitle')),
          ),
          state.phase === 'ready' || state.phase === 'error' || state.phase === 'done' ? h('div', { className: 'dsh-github-update-actions' },
            h('button', { type: 'button', className: 'dsh-github-update-btn', disabled: state.phase === 'checking' || state.phase === 'updating', onClick: () => { void controller.check(true); } }, t('checkAgain')),
          ) : null,
        ),
        state.installed || state.latest ? h('div', { className: 'dsh-github-update-meta' },
          state.installed?.version ? h('span', null, t('current') + ': ', h('strong', null, 'v' + state.installed.version)) : null,
          state.latest?.version ? h('span', null, t('latest') + ': ', h('strong', null, 'v' + state.latest.version)) : null,
        ) : null,
        message.text ? h('div', { className: `dsh-github-update-status ${message.tone ? 'is-' + message.tone : ''}` },
          h('span', { className: 'dsh-github-update-dot', 'aria-hidden': 'true' }),
          h('span', null, message.text),
        ) : null,
        detail ? h('div', { className: 'dsh-github-update-detail' }, detail) : null,
        showProgress ? h('div', { role: 'status' },
          h('ol', { className: 'dsh-github-update-steps' },
            steps.map((step, index) => h('li', { key: step + index }, t('step_' + step, { version: state.targetVersion || state.latest?.version || '' }))),
          ),
        ) : null,
        state.canUpdate && state.latest ? h('div', { className: 'dsh-github-update-actions' },
          h('button', {
            type: 'button', className: 'dsh-github-update-btn is-primary', disabled: state.phase === 'updating' || state.phase === 'checking',
            onClick: () => { void controller.install(); },
          }, t('updateTo', { version: state.latest.version })),
          h('a', { className: 'dsh-github-update-btn is-link', href: releases, target: '_blank', rel: 'noopener noreferrer' }, t('releases')),
        ) : h('div', { className: 'dsh-github-update-actions' },
          h('a', { className: 'dsh-github-update-btn is-link', href: releases, target: '_blank', rel: 'noopener noreferrer' }, t('releases')),
        ),
        state.phase === 'updating' ? h('div', { role: 'status', className: 'dsh-github-update-sub' }, t('note')) : null,
        state.phase === 'ready' && state.canUpdate ? h('div', { className: 'dsh-github-update-sub' }, t('note')) : null,
      );
    }

    function GithubUpdateAction(props) {
      const { controller, scope, subject } = props;
      const match = (subject?.kind === 'bundle' || subject?.kind === 'row')
        && subject?.pkg?.name === controller.packageName;
      const state = useController(controller);
      const localeId = useLocale(scope);
      const t = translator(localeId);
      React.useEffect(() => {
        if (match) void controller.ensureChecked();
      }, [match, controller]);
      if (!match) return null;
      if (state.phase === 'updating') {
        return h('span', { className: 'dsh-github-update-action', 'data-dsh-github-update-action': controller.packageName },
          style(),
          h('button', { type: 'button', disabled: true }, t('updating', { version: state.targetVersion || state.latest?.version || '' })),
        );
      }
      if (state.canUpdate && state.latest) {
        return h('span', { className: 'dsh-github-update-action', 'data-dsh-github-update-action': controller.packageName },
          style(),
          h('button', {
            type: 'button',
            title: state.latest.version ? t('available', { version: state.latest.version }) : undefined,
            onClick: () => { void controller.install(); },
          }, t('updateTo', { version: state.latest.version })),
        );
      }
      return null;
    }

    return { GithubUpdatePanel, GithubUpdateAction, useLocale };
  }

  function installGithubUpdater(ctx, React, options) {
    if (!ctx || typeof ctx.inject !== 'function') return undefined;
    const ui = createUi.call(null, React);
    return ctx.inject(['slots', 'locale', 'remote', 'remote:pluginManager'], scope => {
      const controller = createController({
        ...options,
        remote: scope.remote,
        locale: scope.locale,
      });
      scope.effect(() => () => controller.dispose(), `github-updater: ${options.packageName}`);
      scope.slots.inject('plugins.detail.actions', () => scope.slots.register({
        name: 'plugins.detail.actions',
        id: `${options.packageName}-github-update-action`,
        order: 35,
      }, props => h(ui.GithubUpdateAction, { ...props, controller, scope })));
      scope.slots.inject('plugins.bundle.settings', () => scope.slots.register({
        name: 'plugins.bundle.settings',
        id: `${options.packageName}-github-update-panel`,
        order: 5,
      }, props => h(ui.GithubUpdatePanel, { ...props, controller, scope })));
    });
  }

  // `h` used by installGithubUpdater is declared here so the factory body is
  // self-contained when copied into a non-module client bundle.
  const h = React?.createElement ? React.createElement.bind(React) : undefined;

  return {
    OWNER,
    STRINGS,
    languageFor,
    translator,
    parseVersion,
    compareVersions,
    highestStable,
    selectLatestRelease,
    buildGitSpec,
    specFromInstalledSource,
    classifyUpdateResult,
    createController,
    createUi,
    installGithubUpdater,
  };
}

/*
 * Better UI: open WSL Linux file links from the Windows DSH Desktop UI.
 *
 * DSH runs on Windows while Standard WSL and Relay sessions execute code in
 * WSL. Preview reads still go through the Windows local filesystem, which
 * cannot resolve POSIX paths such as /home/...; Windows can read the same files
 * through //wsl.localhost/<distro>/... and C:/... . This module maps those
 * addresses at the sidebarRight.openResource boundary, only for WSL sessions
 * and only on Windows, and contributes a switch to Better UI's plugin page.
 *
 * It has no imports and takes React as an argument. The pure helpers are
 * exported through the returned toolkit for verification without a browser.
 */
function createWslFileLinksToolkit(React) {
  'use strict';

  const STORAGE_KEY = 'dsh.uiEnhancement.wslFileLinks';
  const DEFAULT_DISTRO = 'Ubuntu';
  const FILE_PREFIX = 'dsh-resource://file/session/';
  const WINDOWS_DRIVE = /^[A-Za-z]:\//u;
  const DISTRO_NAME_RE = /^[^\s\\/:*?"<>|\x00-\x1f\x7f][^\\/:*?"<>|\x00-\x1f\x7f]{0,63}$/u;
  const RESERVED_WINDOWS = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu;
  const STEP_PRESETS = new Set(['standard-wsl', 'relay-codex']);

  const STRINGS = {
    en: {
      title: 'WSL file links',
      toggle: 'Open WSL Linux file paths from file links',
      description: 'On Windows Desktop, absolute paths from WSL sessions, such as /home/... or /mnt/c/..., are converted to a path Windows can read before DSH opens the preview. Relative links and existing UNC paths already work. Reopen an old failed preview after turning this on.',
      distro: 'WSL distribution',
      distroHint: 'Used when the session does not reveal its distribution. Default: Ubuntu.',
      invalid: 'Enter a valid WSL distribution name.',
      nonWindows: 'This switch applies only in Windows Desktop.',
      immediate: 'Changes apply to new link clicks immediately. Already open preview tabs keep their old address.',
      defaultOn: 'On by default. Turn it off to restore DSH’s original path handling.',
      scopeNote: 'Only WSL sessions are affected: a UNC workspace, the Standard WSL preset, or the Relay preset.',
    },
    zh: {
      title: 'WSL 文件链接',
      toggle: '打开文件链接中的 WSL Linux 路径',
      description: '在 Windows Desktop 中，WSL 会话里的绝对路径（如 /home/... 或 /mnt/c/...）会在 DSH 打开预览前转换为 Windows 可读取的路径。相对链接以及已有的 UNC 路径原本就能打开。启用后请重新点击旧的失败预览。',
      distro: 'WSL 发行版',
      distroHint: '当会话没有提供发行版时使用。默认：Ubuntu。',
      invalid: '请输入有效的 WSL 发行版名称。',
      nonWindows: '此开关仅适用于 Windows Desktop。',
      immediate: '修改会立即作用于新的文件链接点击；已经打开的预览标签会保留旧地址。',
      defaultOn: '默认开启。关闭后恢复 DSH 原本的路径处理。',
      scopeNote: '只影响 WSL 会话：UNC 工作区、Standard WSL 预设或 Relay 预设。',
    },
    ja: {
      title: 'WSL ファイルリンク',
      toggle: 'ファイルリンクの WSL Linux パスを開く',
      description: 'Windows デスクトップでは、WSL セッションの /home/... や /mnt/c/... などの絶対パスを、DSH がプレビューを開く前に Windows で読み取れるパスへ変換します。相対リンクと既存の UNC パスはもともと開けます。有効にした後は、以前失敗したプレビューを開き直してください。',
      distro: 'WSL ディストリビューション',
      distroHint: 'セッションからディストリビューションを取得できない場合に使用します。既定: Ubuntu。',
      invalid: '有効な WSL ディストリビューション名を入力してください。',
      nonWindows: 'このスイッチは Windows デスクトップでのみ有効です。',
      immediate: '変更は新しいリンクのクリックにすぐ適用されます。開いているプレビュータブは元のアドレスを保持します。',
      defaultOn: '既定でオンです。オフにすると DSH 本来のパス処理に戻ります。',
      scopeNote: '対象は WSL セッション（UNC ワークスペース、Standard WSL プリセット、Relay プリセット）のみです。',
    },
    de: {
      title: 'WSL-Dateilinks',
      toggle: 'WSL-Linux-Pfade aus Dateilinks öffnen',
      description: 'Unter Windows Desktop werden absolute Pfade aus WSL-Sitzungen wie /home/... oder /mnt/c/... in einen von Windows lesbaren Pfad umgewandelt, bevor DSH die Vorschau öffnet. Relative Links und vorhandene UNC-Pfade funktionieren bereits. Öffne eine zuvor fehlgeschlagene Vorschau nach dem Einschalten erneut.',
      distro: 'WSL-Distribution',
      distroHint: 'Wird verwendet, wenn die Sitzung ihre Distribution nicht mitteilt. Standard: Ubuntu.',
      invalid: 'Gib einen gültigen WSL-Distributionsnamen ein.',
      nonWindows: 'Dieser Schalter gilt nur unter Windows Desktop.',
      immediate: 'Änderungen wirken sofort auf neue Linkklicks. Bereits geöffnete Vorschau-Tabs behalten ihre alte Adresse.',
      defaultOn: 'Standardmäßig eingeschaltet. Ausschalten stellt die ursprüngliche Pfadbehandlung von DSH wieder her.',
      scopeNote: 'Nur WSL-Sitzungen sind betroffen: ein UNC-Arbeitsbereich, die Standard-WSL-Voreinstellung oder die Relay-Voreinstellung.',
    },
    es: {
      title: 'Enlaces de archivos WSL',
      toggle: 'Abrir rutas Linux de WSL desde enlaces de archivos',
      description: 'En Windows Desktop, las rutas absolutas de sesiones WSL, como /home/... o /mnt/c/..., se convierten en una ruta legible por Windows antes de que DSH abra la vista previa. Los enlaces relativos y las rutas UNC existentes ya funcionan. Vuelve a abrir una vista previa fallida después de activarlo.',
      distro: 'Distribución WSL',
      distroHint: 'Se usa cuando la sesión no indica su distribución. Valor predeterminado: Ubuntu.',
      invalid: 'Introduce un nombre de distribución WSL válido.',
      nonWindows: 'Este interruptor solo se aplica en Windows Desktop.',
      immediate: 'Los cambios se aplican de inmediato a los nuevos clics de enlace. Las pestañas de vista previa ya abiertas conservan su dirección anterior.',
      defaultOn: 'Activado de forma predeterminada. Desactívalo para restaurar el manejo original de rutas de DSH.',
      scopeNote: 'Solo afecta a sesiones WSL: un espacio de trabajo UNC, el preajuste Standard WSL o el preajuste Relay.',
    },
    fr: {
      title: 'Liens de fichiers WSL',
      toggle: 'Ouvrir les chemins Linux WSL des liens de fichiers',
      description: 'Sous Windows Desktop, les chemins absolus des sessions WSL, comme /home/... ou /mnt/c/..., sont convertis en un chemin lisible par Windows avant que DSH n’ouvre l’aperçu. Les liens relatifs et les chemins UNC existants fonctionnent déjà. Rouvrez un aperçu qui avait échoué après avoir activé l’option.',
      distro: 'Distribution WSL',
      distroHint: 'Utilisée lorsque la session n’indique pas sa distribution. Par défaut : Ubuntu.',
      invalid: 'Saisissez un nom de distribution WSL valide.',
      nonWindows: 'Cet interrupteur ne s’applique que dans Windows Desktop.',
      immediate: 'Les modifications s’appliquent immédiatement aux nouveaux clics de lien. Les onglets d’aperçu déjà ouverts conservent leur ancienne adresse.',
      defaultOn: 'Activé par défaut. Désactivez-le pour rétablir la gestion d’origine des chemins de DSH.',
      scopeNote: 'Seules les sessions WSL sont concernées : espace de travail UNC, préréglage Standard WSL ou préréglage Relay.',
    },
    pt: {
      title: 'Links de arquivos WSL',
      toggle: 'Abrir caminhos Linux do WSL a partir de links de arquivos',
      description: 'No Windows Desktop, caminhos absolutos de sessões WSL, como /home/... ou /mnt/c/..., são convertidos em um caminho legível pelo Windows antes de o DSH abrir a visualização. Links relativos e caminhos UNC existentes já funcionam. Reabra uma visualização que falhou depois de ativar esta opção.',
      distro: 'Distribuição WSL',
      distroHint: 'Usada quando a sessão não informa sua distribuição. Padrão: Ubuntu.',
      invalid: 'Digite um nome de distribuição WSL válido.',
      nonWindows: 'Esta opção se aplica apenas ao Windows Desktop.',
      immediate: 'As alterações valem imediatamente para novos cliques em links. Abas de visualização já abertas mantêm o endereço antigo.',
      defaultOn: 'Ativado por padrão. Desative para restaurar o tratamento original de caminhos do DSH.',
      scopeNote: 'Afeta apenas sessões WSL: um espaço de trabalho UNC, o preset Standard WSL ou o preset Relay.',
    },
    ru: {
      title: 'Ссылки на файлы WSL',
      toggle: 'Открывать Linux-пути WSL из ссылок на файлы',
      description: 'В Windows Desktop абсолютные пути из сессий WSL, например /home/... или /mnt/c/..., преобразуются в доступный Windows путь до открытия просмотра DSH. Относительные ссылки и существующие UNC-пути уже работают. После включения откройте заново ранее неудавшийся просмотр.',
      distro: 'Дистрибутив WSL',
      distroHint: 'Используется, когда сессия не сообщает свой дистрибутив. По умолчанию: Ubuntu.',
      invalid: 'Введите допустимое имя дистрибутива WSL.',
      nonWindows: 'Этот переключатель действует только в Windows Desktop.',
      immediate: 'Изменения сразу применяются к новым щелчкам по ссылкам. Уже открытые вкладки просмотра сохраняют старый адрес.',
      defaultOn: 'Включено по умолчанию. Отключите, чтобы вернуть исходную обработку путей DSH.',
      scopeNote: 'Затрагиваются только сессии WSL: UNC-рабочая область, пресет Standard WSL или пресет Relay.',
    },
  };

  function languageFor(localeId) {
    const raw = String(localeId || 'en').toLowerCase().split(/[-_]/u)[0];
    return Object.prototype.hasOwnProperty.call(STRINGS, raw) ? raw : 'en';
  }

  function translator(localeId) {
    const language = languageFor(localeId);
    const dictionary = STRINGS[language];
    const fallback = STRINGS.en;
    return (key, params) => {
      let template = dictionary[key] ?? fallback[key] ?? key;
      if (params) template = template.replace(/\{(\w+)\}/gu, (match, name) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
      return template;
    };
  }

  function validDistro(value) {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    return trimmed.length > 0 && DISTRO_NAME_RE.test(trimmed) && !RESERVED_WINDOWS.test(trimmed) && !/[. ]$/u.test(trimmed);
  }

  function normalizeSettings(value) {
    const enabled = value?.enabled !== false;
    const distro = validDistro(value?.distro) ? value.distro.trim() : DEFAULT_DISTRO;
    return { enabled, distro };
  }

  function readSettings(storage) {
    if (!storage || typeof storage.getItem !== 'function') return normalizeSettings(undefined);
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (typeof raw !== 'string' || raw === '') return normalizeSettings(undefined);
      return normalizeSettings(JSON.parse(raw));
    } catch (_error) {
      return normalizeSettings(undefined);
    }
  }

  function writeSettings(storage, settings) {
    if (!storage || typeof storage.setItem !== 'function') return;
    try { storage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch (_error) { /* best effort */ }
  }

  function createSettingsStore(storage) {
    let current = readSettings(storage);
    const listeners = new Set();
    return {
      getSnapshot() { return current; },
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      set(patch) {
        const next = normalizeSettings({ ...current, ...patch });
        if (next.enabled === current.enabled && next.distro === current.distro) return;
        current = next;
        writeSettings(storage, current);
        for (const listener of [...listeners]) {
          try { listener(); } catch (_error) { /* observer isolation */ }
        }
      },
    };
  }

  function hostIsWindows(scope, override) {
    if (override === true || override === false) return override;
    try {
      const host = scope?.remote?.$host;
      const platform = typeof host?.platform === 'string' ? host.platform : undefined;
      if (platform) return /^win/iu.test(platform);
    } catch (_error) { /* use page platform */ }
    try {
      const dataset = globalThis.document?.documentElement?.dataset?.platform;
      if (dataset) return dataset === 'win32';
    } catch (_error) { /* use navigator */ }
    try { return /win/iu.test(globalThis.navigator?.platform ?? globalThis.navigator?.userAgent ?? ''); } catch (_error) { return false; }
  }

  function distroFromPath(value) {
    if (typeof value !== 'string' || value === '') return undefined;
    const normalized = value.replace(/\\/gu, '/');
    const lower = normalized.toLowerCase();
    for (const prefix of ['//wsl.localhost/', '//wsl$/']) {
      if (!lower.startsWith(prefix)) continue;
      const rest = normalized.slice(prefix.length);
      const cut = rest.indexOf('/');
      const name = cut < 0 ? rest : rest.slice(0, cut);
      return validDistro(name) ? name.trim() : undefined;
    }
    return undefined;
  }

  function readSessionMeta(sessions, sessionId) {
    if (!sessions || typeof sessionId !== 'string') return undefined;
    let row;
    try {
      const snapshot = sessions.list?.getSnapshot?.();
      if (snapshot?.byId !== undefined) {
        row = snapshot.byId instanceof Map ? snapshot.byId.get(sessionId) : snapshot.byId[sessionId];
      }
    } catch (_error) { /* binding is the fallback */ }
    let binding;
    try { binding = sessions.binding?.(sessionId); } catch (_error) { /* no live binding */ }
    const projections = binding?.session?.projections;
    const projected = name => {
      try { return projections?.faceOf?.(name)?.getSnapshot?.(); } catch (_error) { return undefined; }
    };
    const values = row?.projectionValues ?? {};
    const workingDirectory = values.workingDirectory ?? projected('workingDirectory');
    const host = values.workingDirectoryHost ?? projected('workingDirectoryHost');
    const preset = values.agentPreset ?? projected('agentPreset');
    return {
      cwd: typeof workingDirectory === 'string' ? workingDirectory : undefined,
      alternateCwd: typeof row?.cwd === 'string' ? row.cwd : undefined,
      host: host ?? undefined,
      preset: typeof preset === 'string' ? preset : undefined,
    };
  }

  function sessionWslContext(meta, fallbackDistro) {
    if (!meta) return { eligible: false };
    if (meta.host !== undefined && meta.host !== null) return { eligible: false };
    const uncDistro = distroFromPath(meta.cwd) ?? distroFromPath(meta.alternateCwd);
    const preset = meta.preset;
    const isWslPreset = typeof preset === 'string' && STEP_PRESETS.has(preset);
    const cwdIsPosix = typeof meta.cwd === 'string' && meta.cwd.startsWith('/') && !meta.cwd.startsWith('//');
    if (uncDistro === undefined && !isWslPreset) return { eligible: false };
    // A UNC cwd is definitive. A Windows cwd (or an unknown cwd) needs a WSL
    // preset plus the configured distribution; never guess for other sessions.
    const fallback = validDistro(fallbackDistro) ? fallbackDistro.trim() : DEFAULT_DISTRO;
    const distro = uncDistro ?? fallback;
    if (!validDistro(distro)) return { eligible: false };
    if (uncDistro === undefined && !isWslPreset && !cwdIsPosix) return { eligible: false };
    return { eligible: true, distro };
  }

  function safePosixPart(part) {
    return typeof part === 'string' && part !== '' && part !== '.' && part !== '..'
      && !/[\\\x00-\x1f\x7f]/u.test(part);
  }

  function safeWindowsPart(part) {
    if (!safePosixPart(part)) return false;
    if (/[<>:"|?*]/u.test(part)) return false;
    if (/[ .]$/u.test(part)) return false;
    if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part)) return false;
    return true;
  }

  function mapPosixPath(path, distro) {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || WINDOWS_DRIVE.test(path)) return undefined;
    if (/[\\\x00-\x1f\x7f]/u.test(path)) return undefined;
    const parts = path.slice(1).split('/');
    if (parts.some(part => !safePosixPart(part))) return undefined;
    if (parts[0] === 'mnt' && parts.length >= 3 && /^[A-Za-z]$/u.test(parts[1])) {
      const rest = parts.slice(2);
      if (rest.some(part => !safeWindowsPart(part))) return undefined;
      return `${parts[1].toUpperCase()}:/${rest.join('/')}`;
    }
    if (!validDistro(distro) || !safeWindowsPart(distro.trim()) || restContainsUnsafe(parts)) return undefined;
    return `//wsl.localhost/${distro.trim()}/${parts.join('/')}`;
  }

  function restContainsUnsafe(parts) {
    return parts.some(part => !safeWindowsPart(part));
  }

  function encodeSegment(segment) {
    return encodeURIComponent(segment).replace(/%3A/giu, ':');
  }

  function parseSessionFileAddress(address) {
    if (typeof address !== 'string' || !address.startsWith(FILE_PREFIX)) return undefined;
    if (address.includes('?') || address.includes('#')) return undefined;
    const rest = address.slice(FILE_PREFIX.length);
    const encoded = rest.split('/');
    if (encoded.length < 2 || encoded[0] === '') return undefined;
    let sessionId;
    try { sessionId = decodeURIComponent(encoded[0]); } catch (_error) { return undefined; }
    if (sessionId === '') return undefined;
    const parts = [];
    for (const raw of encoded.slice(1)) {
      let part;
      try { part = raw === '' ? '' : decodeURIComponent(raw); } catch (_error) { return undefined; }
      if (/[\\/\x00-\x1f\x7f]/u.test(part)) return undefined;
      parts.push(part);
    }
    const path = parts.join('/');
    if (!path.startsWith('/') || path.startsWith('//')) return undefined;
    return { sessionId, path };
  }

  function formatSessionFileAddress(sessionId, path) {
    return `${FILE_PREFIX}${encodeSegment(sessionId)}/${path.split('/').map(encodeSegment).join('/')}`;
  }

  /**
   * Translate one dsh-resource file address when it names a WSL POSIX path for
   * a WSL session on Windows. Every other input is returned byte-for-byte.
   */
  function translateFileAddress(address, options = {}) {
    if (typeof address !== 'string' || options.enabled === false || options.hostWindows !== true) return address;
    if (address.includes('?') || address.includes('#')) return address;
    const parsed = parseSessionFileAddress(address);
    if (parsed === undefined) return address;
    const meta = readSessionMeta(options.sessions, parsed.sessionId);
    const context = sessionWslContext(meta, options.distro ?? DEFAULT_DISTRO);
    if (!context.eligible) return address;
    const mapped = mapPosixPath(parsed.path, context.distro);
    if (mapped === undefined) return address;
    return formatSessionFileAddress(parsed.sessionId, mapped);
  }

  function wrapSidebarRight(scope, store, hostWindows) {
    const service = scope?.sidebarRight;
    if (!service || typeof service.openResource !== 'function') return () => {};
    const nativeOpen = service.openResource;
    const nativeOpenIn = typeof service.openResourceIn === 'function' ? service.openResourceIn : undefined;
    const rewrite = address => {
      try {
        const current = store.getSnapshot();
        if (!current.enabled) return address;
        return translateFileAddress(address, {
          enabled: true,
          hostWindows,
          distro: current.distro,
          sessions: scope.sessions,
        });
      } catch (_error) {
        return address;
      }
    };
    const wrappedOpen = function (address) {
      const next = rewrite(address);
      return arguments.length < 2
        ? Reflect.apply(nativeOpen, this, [next])
        : Reflect.apply(nativeOpen, this, [next, arguments[1]]);
    };
    Object.defineProperty(wrappedOpen, '__dshWslFileLinks', { value: true });
    let wrappedOpenIn;
    try { service.openResource = wrappedOpen; } catch (_error) { return () => {}; }
    if (nativeOpenIn !== undefined) {
      wrappedOpenIn = function (sessionId, address) {
        const next = rewrite(address);
        return arguments.length < 3
          ? Reflect.apply(nativeOpenIn, this, [sessionId, next])
          : Reflect.apply(nativeOpenIn, this, [sessionId, next, arguments[2]]);
      };
      Object.defineProperty(wrappedOpenIn, '__dshWslFileLinks', { value: true });
      try { service.openResourceIn = wrappedOpenIn; } catch (_error) { /* openResource still works */ }
    }
    return () => {
      try {
        if (service.openResource === wrappedOpen) service.openResource = nativeOpen;
        if (wrappedOpenIn !== undefined && service.openResourceIn === wrappedOpenIn) service.openResourceIn = nativeOpenIn;
      } catch (_error) { /* a replaced service keeps its current owner */ }
    };
  }

  function createUi() {
    if (typeof React?.createElement !== 'function' || typeof React?.useSyncExternalStore !== 'function') {
      throw new Error('React 19 is required for the WSL file links UI');
    }
    const h = React.createElement;

    function useLocale(scope) {
      const locale = scope?.locale;
      const subscribe = React.useCallback(callback => {
        try {
          if (locale && typeof locale.subscribe === 'function') return locale.subscribe(callback) ?? (() => {});
        } catch (_error) { /* no dictionary subscription */ }
        return () => {};
      }, [locale]);
      const read = React.useCallback(() => {
        try { return locale?.getSnapshot?.().active ?? locale?.getLocale?.().active ?? 'en'; } catch (_error) { return 'en'; }
      }, [locale]);
      return React.useSyncExternalStore(subscribe, read, read);
    }

    const STYLE = `
.dsh-wsl-links-panel{display:flex;flex-direction:column;gap:10px;margin:0 0 18px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;}
.dsh-wsl-links-title{margin:0;font-size:14px;font-weight:600;line-height:22px;}
.dsh-wsl-links-copy{margin:0;color:var(--dsw-alias-label-secondary);}
.dsh-wsl-links-row{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
.dsh-wsl-links-check{display:flex;align-items:flex-start;gap:8px;cursor:pointer;}
.dsh-wsl-links-check input{margin-top:3px;accent-color:var(--dsw-alias-brand-primary);}
.dsh-wsl-links-field{display:flex;flex-direction:column;gap:4px;max-width:320px;}
.dsh-wsl-links-label{font-weight:500;}
.dsh-wsl-links-input{font:inherit;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:5px 9px;min-height:30px;}
.dsh-wsl-links-input[aria-invalid="true"]{border-color:#d64545;}
.dsh-wsl-links-error{margin:0;color:#d64545;}
.dsh-wsl-links-note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}
@media(max-width:560px){.dsh-wsl-links-row{flex-direction:column;}}
`;
    const style = () => h('style', { key: 'dsh-wsl-links-style' }, STYLE);

    function WslFileLinksPanel(props) {
      const { subject, scope, store, hostWindows } = props;
      const match = subject?.kind === 'bundle' && subject?.pkg?.name === 'dsh-ui-enhancement';
      const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
      const localeId = useLocale(scope);
      const t = translator(localeId);
      const [draft, setDraft] = React.useState(state.distro);
      React.useEffect(() => { setDraft(state.distro); }, [state.distro]);
      if (!match) return null;
      const invalid = draft.trim() !== '' && !validDistro(draft);
      return h('section', { className: 'dsh-wsl-links-panel', 'data-dsh-wsl-file-links': '', 'aria-label': t('title') },
        style(),
        h('h3', { className: 'dsh-wsl-links-title' }, t('title')),
        h('p', { className: 'dsh-wsl-links-copy' }, t('description')),
        hostWindows ? h(React.Fragment, null,
          h('div', { className: 'dsh-wsl-links-row' },
            h('label', { className: 'dsh-wsl-links-check' },
              h('input', {
                type: 'checkbox',
                checked: state.enabled,
                onChange: event => { store.set({ enabled: event.currentTarget.checked }); },
              }),
              h('span', null, t('toggle')),
            ),
            h('div', { className: 'dsh-wsl-links-field' },
              h('label', { className: 'dsh-wsl-links-label', htmlFor: 'dsh-wsl-links-distro' }, t('distro')),
              h('input', {
                id: 'dsh-wsl-links-distro',
                type: 'text',
                className: 'dsh-wsl-links-input',
                value: draft,
                spellCheck: false,
                autoComplete: 'off',
                'aria-invalid': invalid ? 'true' : 'false',
                onChange: event => {
                  const next = event.currentTarget.value;
                  setDraft(next);
                  if (validDistro(next)) store.set({ distro: next.trim() });
                },
                onBlur: () => { if (!validDistro(draft)) setDraft(state.distro); },
                onKeyDown: event => { if (event.key === 'Enter') event.currentTarget.blur(); },
              }),
              h('p', { className: 'dsh-wsl-links-note' }, t('distroHint')),
              invalid ? h('p', { className: 'dsh-wsl-links-error', role: 'alert' }, t('invalid')) : null,
            ),
          ),
          h('p', { className: 'dsh-wsl-links-note' }, t('immediate')),
          h('p', { className: 'dsh-wsl-links-note' }, t('scopeNote')),
          h('p', { className: 'dsh-wsl-links-note' }, t('defaultOn')),
        ) : h('p', { className: 'dsh-wsl-links-error', role: 'status' }, t('nonWindows')),
      );
    }

    return { WslFileLinksPanel, useLocale };
  }

  function install(ctx, React, options = {}) {
    if (!ctx || typeof ctx.inject !== 'function') return undefined;
    const ui = createUi.call(null, React);
    return ctx.inject(['slots', 'locale', 'sidebarRight', 'sessions', 'remote'], scope => {
      const storage = options.storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : undefined);
      const store = createSettingsStore(storage);
      const windows = hostIsWindows(scope, options.hostWindows);
      scope.effect(() => wrapSidebarRight(scope, store, windows), 'wsl-file-links: sidebar preview navigation');
      scope.slots.inject('plugins.bundle.settings', () => scope.slots.register({
        name: 'plugins.bundle.settings',
        id: 'ui-enhancement-wsl-file-links',
        order: 6,
      }, props => React.createElement(ui.WslFileLinksPanel, { ...props, scope, store, hostWindows: windows })));
    });
  }

  return {
    STORAGE_KEY,
    DEFAULT_DISTRO,
    STRINGS,
    languageFor,
    translator,
    validDistro,
    normalizeSettings,
    readSettings,
    writeSettings,
    createSettingsStore,
    hostIsWindows,
    distroFromPath,
    readSessionMeta,
    sessionWslContext,
    mapPosixPath,
    parseSessionFileAddress,
    formatSessionFileAddress,
    translateFileAddress,
    wrapSidebarRight,
    createUi,
    install,
  };
}
    // <<< END INLINED HELPERS >>>

    return {
      // DSH 0.4 removed the legacy `timer` Client service key (Cordis timers now
      // live at `std:timer`). This bundle only uses browser timers
      // (setTimeout/setInterval/requestAnimationFrame), so it injects none.
      inject: ['slots', 'theme', 'locale'],
      // Pure import/state surface for format-level verification; never used by
      // the UI itself (which goes through the same functions internally).
      __test: {
        movePluginFocus,
        createGithubUpdaterToolkit,
        createWslFileLinksToolkit,
        parseVsCodeTheme,
        parseJetBrainsTheme,
        parseIclsTheme,
        parseZedThemes,
        normalizeColor,
        ensureWhaleInk,
        contrastRatio,
        buildThemeTokens,
        loadSourceThemes,
        saveSourceThemes,
        UI_SOURCE_STORAGE,
        derivePetState,
        normalizePetConfig,
        getPetConfig,
        setPetConfig,
        petSounds: PET_SOUND_LIBRARY,
        petDefaults: PET_CONFIG_DEFAULTS,
        bundled: { vscode: BUNDLED_THEMES, jetbrains: BUNDLED_JETBRAINS_THEMES, zed: BUNDLED_ZED_THEMES },
      },
      async apply(ctx) {
        // Hold the locale disposer so a re-activation (e.g. the `remote` host
        // service toggling during a settings-page sync) disposes the prior
        // registration before `apply` runs again. Without this, the second
        // `locale.register` throws "namespace already has locale".
        let localeDisposer = null;
        const t = ctx.locale.bind(NS);

        localeDisposer = ctx.locale.register(NS, {
          en: {
          'module.title': 'DSH UI Enhancement',
          'module.subtitle': 'A unified theme studio and desktop companion: VS Code, JetBrains, and Zed palettes, live preview, plus the DSH Pet.',
          'module.sources': 'Theme sources',
          'vscode.title': 'VS Code themes',
          'vscode.subtitle': 'Bundled VS Code palettes, previewed and applied in place. Previously installed themes appear under Imported.',
          'jetbrains.title': 'JetBrains themes',
          'jetbrains.subtitle': 'Bundled JetBrains UI themes plus local imports. *.theme.json maps UI colors; *.icls is an editor-only palette.',
          'zed.title': 'Zed themes',
          'zed.subtitle': 'Bundled Zed variants plus local imports. Each variant keeps its own card, preview, and selection.',
          'import.action': 'Import theme file\u2026',
          'import.busy': 'Importing\u2026',
          'import.empty': 'No {source} themes imported yet. Use \u201cImport theme file\u2026\u201d above.',
          'import.failed': 'Import failed: {error}',
          'import.editorOnly': 'Editor colors only',
          'import.jetbrainsNote': '*.theme.json themes map UI colors. *.icls schemes are editor-only palettes and are labeled accordingly.',
          'import.zedNote': 'Each variant in a Zed theme file keeps its own card, preview, and selection.',
          'bundled.section': 'Bundled',
          'imported.section': 'Imported',
          'tag.bundled': 'Bundled',
          'tag.imported': 'Imported',
          'active': 'Active',
          'import.vscodeNote': 'VS Code theme JSON maps workbench UI colors; include-only themes must be flattened first.',
          'pet.starting.title': 'Starting…',
          'pet.starting.body': 'Connecting to DSH',
          'pet.offline.title': 'Cannot reach DSH 😢',
          'pet.offline.body': 'Session status is unavailable; retrying automatically',
          'pet.attention.title': 'Needs your attention · {count}',
          'pet.attention.item': '{index}. “{title}” · {kind}',
          'pet.kind.approval': 'waiting for approval',
          'pet.kind.question': 'waiting for an answer',
          'pet.kind.plan': 'waiting for plan review',
          'pet.kind.other': 'waiting',
          'pet.working.title': 'Working… ({count} sessions)',
          'pet.working.item': '{index}. “{title}”',
          'pet.working.more': '…and {count} more',
          'pet.working.alsoDone': 'Plus {count} finished, waiting to be viewed',
          'pet.done.title': 'Done 🎉',
          'pet.done.item': '{index}. “{title}”',
          'pet.done.more': '…and {count} more',
          'pet.idle.title': 'Resting 💤',
          'pet.idle.body': 'No running tasks',
          'pet.settings.title': 'Desktop Pet',
          'pet.settings.subtitle': 'A little whale that mirrors your DSH sessions.',
          'pet.show': 'Show pet',
          'pet.bubbleDefault': 'Show bubble on open',
          'pet.sound': 'Sound',
          'pet.size': 'Size',
          'pet.opacity': 'Opacity',
          'pet.bubbleSide': 'Bubble side',
          'pet.bubbleSide.left': 'Left',
          'pet.bubbleSide.right': 'Right',
          'pet.bubbleSide.up': 'Up',
          'pet.bubbleSide.down': 'Down',
          'pet.reset': 'Reset position',
          'pet.test': 'Test sound',
          'pet.menu.hideBubble': 'Hide bubble',
          'pet.menu.showBubble': 'Show bubble',
          'pet.menu.mute': 'Mute sound',
          'pet.menu.unmute': 'Enable sound',
          'pet.menu.smaller': 'Smaller',
          'pet.menu.larger': 'Larger',
          'pet.menu.reset': 'Reset position',
          'pet.menu.hide': 'Hide pet',
          'pet.note': 'The pet floats in the DSH window and in an always-on-top Windows companion window. Drag the whale to move it; the bubble flips automatically to stay on screen.',
          'pet.sound.table': 'Sound library',
          'pet.sound.name': 'Sound',
          'pet.sound.source': 'Source',
          'pet.sound.license': 'License',
          'pet.sound.preview': 'Preview',
          'pet.sound.attention': 'Attention',
          'pet.sound.done': 'Done',
          'pet.sound.play': 'Play',
          'pet.sound.note': 'Pick a sound for each state; Play previews it.',
          'pet.sound.builtinAttention': 'Built-in · Attention',
          'pet.sound.builtinDone': 'Built-in · Done',
          'pet.sound.chime': 'Chime',
          'pet.sound.bright': 'Bright',
          'pet.sound.beep': 'Beep boop',
          'pet.sound.ascend': 'Ascend',
          'pet.sound.friendly': 'Friendly',
          'pet.sound.bink': 'Bink',
          'pet.sound.brlip': 'Brlip',
          'pet.sound.deepTom': 'Deep tom',
          'pet.sound.doubleTap': 'Double tap',
          'pet.sound.down': 'Down',
          'pet.sound.dryBongos': 'Dry bongos',
          'pet.sound.dutdut': 'Dutdut',
          'pet.sound.fastAscend': 'Fast ascend',
          'pet.sound.flute': 'Flute',
          'pet.sound.kickRoll': 'Kick roll',
          'pet.sound.loudTintong': 'Loud tintong',
          'pet.sound.metallicSnare': 'Metallic snare',
          'pet.sound.pan': 'Pan',
          'pet.sound.shaker': 'Shaker',
          'pet.sound.simple': 'Simple',
          'pet.sound.stairs': 'Stairs',
          'pet.sound.swish': 'Swish',
          'pet.sound.tintong': 'Tintong',
          'pet.sound.up': 'Up',
          'pet.sound.woodBlock': 'Wood block',
          'pet.sound.zaping': 'Zaping',
          'pet.sound.zing': 'Zing',
          'pet.sound.zulip': 'Zulip',
          'remove.label': 'Remove',
        },
        zh: {
          'module.title': 'DSH UI Enhancement',
          'module.subtitle': '预览、导入和应用 VS Code、JetBrains 与 Zed 主题，或设置 DSH 桌面宠物。',
          'module.sources': '主题来源',
          'vscode.title': 'VS Code 主题',
          'vscode.subtitle': '预览并应用内置配色。已安装的主题显示在“已导入”中。',
          'jetbrains.title': 'JetBrains 主题',
          'jetbrains.subtitle': '预览内置配色，或导入本地 *.theme.json 界面主题与 *.icls 编辑器配色。',
          'zed.title': 'Zed 主题',
          'zed.subtitle': '浏览内置和导入的配色，每个变体都可以单独预览和应用。',
          'import.action': '导入主题文件…',
          'import.busy': '正在导入…',
          'import.empty': '还没有导入 {source} 主题。可从上方导入主题文件。',
          'import.failed': '导入失败：{error}',
          'import.editorOnly': '仅编辑器配色',
          'import.jetbrainsNote': '*.theme.json 主题映射界面颜色；*.icls 文件只包含编辑器配色。',
          'import.zedNote': 'Zed 主题文件中的每个变体都会保留独立的预览和选择。',
          'bundled.section': '内置主题',
          'imported.section': '已导入',
          'tag.bundled': '内置',
          'tag.imported': '已导入',
          'active': '当前主题',
          'remove.label': '移除',
          'import.vscodeNote': 'VS Code 主题 JSON 只映射工作台 UI 颜色；仅含 include 的主题需要先导出为完整主题。',
          'pet.starting.title': '启动中…',
          'pet.starting.body': '正在连接 DSH',
          'pet.offline.title': '连不上 DSH 😢',
          'pet.offline.body': '无法读取会话状态，我会自动重试',
          'pet.attention.title': '需要你确认 · {count} 项',
          'pet.attention.item': '{index}. 「{title}」· {kind}',
          'pet.kind.approval': '等待审批',
          'pet.kind.question': '等待回答',
          'pet.kind.plan': '等待确认计划',
          'pet.kind.other': '等待处理',
          'pet.working.title': '正在干活…（{count} 个会话）',
          'pet.working.item': '{index}. 「{title}」',
          'pet.working.more': '…还有 {count} 个',
          'pet.working.alsoDone': '另有 {count} 个已完成待查看',
          'pet.done.title': '任务完成啦 🎉',
          'pet.done.item': '{index}. 「{title}」',
          'pet.done.more': '…还有 {count} 个',
          'pet.idle.title': '休息中 💤',
          'pet.idle.body': '没有运行中的任务',
          'pet.settings.title': '桌面宠物',
          'pet.settings.subtitle': '一只跟随 DSH 会话状态的小鲸鱼。',
          'pet.show': '显示桌宠',
          'pet.bubbleDefault': '启动时显示气泡',
          'pet.sound': '音效',
          'pet.size': '大小',
          'pet.opacity': '透明度',
          'pet.bubbleSide': '气泡方向',
          'pet.bubbleSide.left': '向左',
          'pet.bubbleSide.right': '向右',
          'pet.bubbleSide.up': '向上',
          'pet.bubbleSide.down': '向下',
          'pet.reset': '重置位置',
          'pet.test': '试听',
          'pet.menu.hideBubble': '隐藏气泡',
          'pet.menu.showBubble': '显示气泡',
          'pet.menu.mute': '静音',
          'pet.menu.unmute': '开启音效',
          'pet.menu.smaller': '缩小',
          'pet.menu.larger': '放大',
          'pet.menu.reset': '重置位置',
          'pet.menu.hide': '隐藏桌宠',
          'pet.note': '桌宠同时显示在 DSH 窗口和 Windows 置顶小窗中。拖动鲸鱼即可移动，气泡会自动换边以保持可见。',
          'pet.sound.table': '音效库',
          'pet.sound.name': '音效',
          'pet.sound.source': '来源',
          'pet.sound.license': '许可',
          'pet.sound.preview': '试听',
          'pet.sound.attention': '需要确认',
          'pet.sound.done': '任务完成',
          'pet.sound.play': '播放',
          'pet.sound.note': '为两种状态选择音效，点击“试听”可预览。',
          'pet.sound.builtinAttention': '内置 · 需要确认',
          'pet.sound.builtinDone': '内置 · 任务完成',
          'pet.sound.chime': '风铃',
          'pet.sound.bright': '明亮',
          'pet.sound.beep': '电子哔声',
          'pet.sound.ascend': '上升',
          'pet.sound.friendly': '友好',
          'pet.sound.bink': '轻弹',
          'pet.sound.brlip': '弹舌',
          'pet.sound.deepTom': '低音鼓',
          'pet.sound.doubleTap': '双击',
          'pet.sound.down': '下降',
          'pet.sound.dryBongos': '干邦戈鼓',
          'pet.sound.dutdut': '嘟嘟',
          'pet.sound.fastAscend': '快速上升',
          'pet.sound.flute': '长笛',
          'pet.sound.kickRoll': '踢鼓',
          'pet.sound.loudTintong': '大声叮咚',
          'pet.sound.metallicSnare': '金属军鼓',
          'pet.sound.pan': '平底锅',
          'pet.sound.shaker': '沙锤',
          'pet.sound.simple': '简约',
          'pet.sound.stairs': '阶梯',
          'pet.sound.swish': '嗖',
          'pet.sound.tintong': '叮咚',
          'pet.sound.up': '上升',
          'pet.sound.woodBlock': '木鱼',
          'pet.sound.zaping': '电击',
          'pet.sound.zing': '铮',
          'pet.sound.zulip': '雨燕',
        },
        });

        const themeDisposers = [];
        const registeredIds = new Set();

        function registerTheme(theme) {
          if (registeredIds.has(theme.id)) return;
          try {
            const d = ctx.theme.register({ id: theme.id, colorScheme: theme.colorScheme, tokens: theme.tokens });
            themeDisposers.push(d);
            registeredIds.add(theme.id);
          } catch (err) {
            registeredIds.add(theme.id);
            console.error('vscode-themes register failed', theme.id, err);
          }
        }

        let installed = loadInstalled();
        for (const theme of BUNDLED_THEMES) registerTheme(theme);
        for (const theme of installed) registerTheme(theme);
        for (const theme of BUNDLED_JETBRAINS_THEMES) registerTheme(theme);
        for (const theme of BUNDLED_ZED_THEMES) registerTheme(theme);
        // Locally imported sources restore with the same registration path, so
        // a persisted selection resolves again on the next launch.
        for (const source of ['vscode', 'jetbrains', 'zed']) {
          for (const theme of loadSourceThemes(source)) registerTheme(theme);
        }

        const STORAGE_KEY = 'dsh.vscodeThemes.selected';
        let currentSelected = '';
        try { currentSelected = localStorage.getItem(STORAGE_KEY) || ''; } catch (_) {}
        const selectedId = currentSelected;

        // ---- theme application: DSH skin layer + boot reconciliation ----
        // A custom theme id cannot be written to the ui-theme settings section
        // (its schema accepts only light/dark/system), so restoring the palette
        // depends on this plugin running. Applying the palette as an
        // `overrideTokens` layer over the matching built-in scheme keeps it in
        // place even when the runtime adopts its durable preference; the id
        // stays in localStorage and is restored here on every boot. A small
        // diagnostics journal in localStorage records what happened at boot so
        // a stubborn environment can be inspected without DevTools.
        const themeService = ctx.theme;
        const nativeSetTheme = themeService && themeService.setTheme;
        const GUARD_TICK_MS = 100;
        const SKIN_SOURCE = 'ui-enhancement';
        const usesSkinLayers = !!(themeService && typeof themeService.overrideTokens === 'function');
        let skinDisposer = null;
        let skinId = '';
        let skinScheme = '';
        let skinMismatchSince = 0;
        let applyingTheme = false;
        let wrappedSetTheme = null;
        let wrapsThemeService = false;
        let definitionIndex = new Map();

        function recordDiagnostic(kind, details) {
          try {
            const key = 'dsh.uiEnhancement.diagnostics';
            let list = [];
            try {
              const raw = localStorage.getItem(key);
              const parsed = raw ? JSON.parse(raw) : [];
              if (Array.isArray(parsed)) list = parsed;
            } catch (_) { list = []; }
            list = list.slice(-23);
            list.push({ at: new Date().toISOString(), kind, ...details });
            localStorage.setItem(key, JSON.stringify(list));
          } catch (_) { /* best-effort */ }
        }

        function internalSetTheme(id) {
          if (typeof nativeSetTheme !== 'function') return;
          try { nativeSetTheme.call(themeService, id); } catch (_) { /* service not ready */ }
        }

        function refreshDefinitionIndex() {
          const list = [
            ...BUNDLED_THEMES,
            ...BUNDLED_JETBRAINS_THEMES,
            ...BUNDLED_ZED_THEMES,
            ...loadInstalled(),
            ...loadSourceThemes('vscode'),
            ...loadSourceThemes('jetbrains'),
            ...loadSourceThemes('zed'),
          ];
          const next = new Map();
          for (const theme of list) {
            if (theme && typeof theme.id === 'string' && !next.has(theme.id)) next.set(theme.id, theme);
          }
          definitionIndex = next;
        }

        function findDefinition(id) {
          return id ? definitionIndex.get(id) || null : null;
        }

        function disposeSkinLayer() {
          if (skinDisposer) {
            try { skinDisposer(); } catch (_) { /* ignore */ }
            skinDisposer = null;
          }
          skinId = '';
          skinScheme = '';
          skinMismatchSince = 0;
        }

        function skinIsApplied(snapshot, definition) {
          const expected = definition && definition.tokens && definition.tokens['--dsw-alias-bg-base'];
          const actual = snapshot && snapshot.active && snapshot.active.tokens
            && snapshot.active.tokens['--dsw-alias-bg-base'];
          return !!expected && expected === actual;
        }

        function applyThemeDefinition(def) {
          if (!def || typeof def.id !== 'string' || applyingTheme) return false;
          applyingTheme = true;
          try {
            if (usesSkinLayers) {
              const modes = {};
              for (const [name, value] of Object.entries(def.tokens || {})) {
                if (typeof value === 'string' && value) modes[name] = { light: value, dark: value };
              }
              try {
                disposeSkinLayer();
                skinDisposer = themeService.overrideTokens(SKIN_SOURCE, modes);
                skinId = def.id;
                skinScheme = def.colorScheme;
                if (themeService.getTheme().preference !== def.colorScheme) internalSetTheme(def.colorScheme);
                persistSelected(def.id);
                const snapshot = themeService.getTheme();
                recordDiagnostic('apply-skin', {
                  id: def.id,
                  scheme: def.colorScheme,
                  preference: snapshot.preference,
                  matched: skinIsApplied(snapshot, def),
                });
                return true;
              } catch (err) {
                recordDiagnostic('apply-skin-failed', { id: def.id, error: String(err && err.message || err) });
              }
            }
            registerTheme(def);
            persistSelected(def.id);
            internalSetTheme(def.id);
            skinId = def.id;
            skinScheme = def.colorScheme;
            recordDiagnostic('apply-legacy', { id: def.id });
            return true;
          } finally {
            applyingTheme = false;
          }
        }

        function clearSelection(reason) {
          currentSelected = '';
          try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
          applyingTheme = true;
          try { disposeSkinLayer(); } finally { applyingTheme = false; }
          recordDiagnostic('clear', { reason });
        }

        // Any explicit theme switch outside this plugin (the Appearance row or
        // another plugin) wins. Our own calls use `internalSetTheme`, which
        // bypasses this wrapper.
        if (typeof nativeSetTheme === 'function') {
          wrappedSetTheme = function (id) {
            const sameScheme = usesSkinLayers && skinScheme && id === skinScheme;
            if (!sameScheme && (!usesSkinLayers || id !== currentSelected)) {
              clearSelection('external-setTheme');
            }
            return nativeSetTheme.call(themeService, id);
          };
          try {
            themeService.setTheme = wrappedSetTheme;
            wrapsThemeService = themeService.setTheme === wrappedSetTheme;
          } catch (_) { wrapsThemeService = false; }
        }

        function reconcileTheme() {
          if (applyingTheme) return;
          const want = currentSelected;
          if (!want) return;
          const def = findDefinition(want);
          if (!def) return;
          let snapshot = null;
          try { snapshot = themeService.getTheme && themeService.getTheme(); } catch (_) { return; }
          if (!snapshot) return;
          if (usesSkinLayers) {
            if (snapshot.preference !== def.colorScheme) {
              if (!skinMismatchSince) skinMismatchSince = Date.now();
              if (Date.now() - skinMismatchSince > 1500) {
                clearSelection('appearance-changed');
                return;
              }
              internalSetTheme(def.colorScheme);
              return;
            }
            skinMismatchSince = 0;
            if (!skinIsApplied(snapshot, def)) {
              recordDiagnostic('reconcile-skin', { id: def.id, preference: snapshot.preference });
              applyThemeDefinition(def);
            }
          } else if (snapshot.active && snapshot.active.id !== def.id) {
            applyThemeDefinition(def);
          }
        }

        refreshDefinitionIndex();
        if (selectedId) {
          const bootDefinition = findDefinition(selectedId);
          let preference = '';
          try { preference = themeService.getTheme().preference; } catch (_) { /* ignore */ }
          recordDiagnostic('boot', {
            selected: selectedId,
            found: !!bootDefinition,
            skins: usesSkinLayers,
            wraps: wrapsThemeService,
            preference,
          });
          if (bootDefinition) applyThemeDefinition(bootDefinition);
          else recordDiagnostic('boot-missing', { selected: selectedId });
        } else {
          recordDiagnostic('boot-empty', { skins: usesSkinLayers, wraps: wrapsThemeService });
        }

        const guardTimer = setInterval(reconcileTheme, GUARD_TICK_MS);

        let themeChangeDisposer = null;
        try {
          const off = ctx.on && ctx.on('theme/change', reconcileTheme);
          if (typeof off === 'function') themeChangeDisposer = off;
        } catch (_) { /* polling guard still covers this */ }


        function persistSelected(id) {
          // Update the guard tracker FIRST, before the caller applies the
          // theme, so the guard follows a fresh switch immediately.
          currentSelected = id || '';
          try {
            if (id) localStorage.setItem(STORAGE_KEY, id);
            else localStorage.removeItem(STORAGE_KEY);
          } catch (err) {
            console.error('vscode-themes persist failed', err);
          }
        }

        // =====================================================================
        // Theme browser + DSH Pet settings (one settings page, three theme sources).
        // VS Code is intentionally as simple as JetBrains/Zed now: bundled
        // cards plus previously installed themes shown as Imported. The
        // marketplace, GitHub update check, favorites stars and search were
        // removed entirely.
        // =====================================================================
        const THEME_CSS = `
          .due-root{display:flex;flex-direction:column;gap:14px;padding:8px 0 20px;min-width:0;container:due-studio / inline-size;}
          .due-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
          .due-head-text{display:flex;flex-direction:column;gap:4px;min-width:0;}
          .due-source-tabs{display:flex;align-items:center;gap:4px;overflow-x:auto;white-space:nowrap;border-bottom:1px solid var(--dsw-alias-border-l1);}
          .due-source-tab{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:13px;font-weight:600;line-height:1;padding:8px 14px 9px;cursor:pointer;color:var(--dsw-alias-label-secondary);background:transparent;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;}
          .due-source-tab:hover{color:var(--dsw-alias-label-primary);}
          .due-source-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;}
          .due-source-tab.is-active{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-brand-primary);}
          .due-source-count{font-size:10px;font-weight:600;line-height:1;padding:2px 6px;border-radius:999px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);}
          .due-source-tab.is-active .due-source-count{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);}
          .due-pane{display:flex;flex-direction:column;gap:16px;}
          .due-card-name-wrap{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1;}
          .due-card-tags{display:flex;flex-wrap:wrap;gap:4px;}
          .due-tag{font-size:9px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;padding:1px 5px;border-radius:4px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);}
          .due-tag-warn{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary);}
          .due-note{margin:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary);}
          .vst-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;}
          .vst-header-left{display:flex;flex-direction:column;gap:4px;min-width:0;}
          .vst-header-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;flex-shrink:0;}
          .vst-title{margin:0;font-size:18px;font-weight:600;color:var(--dsw-alias-label-primary);}
          .vst-subtitle{margin:0;font-size:13px;color:var(--dsw-alias-label-secondary);}
          .vst-update-btn{font:inherit;font-size:12px;font-weight:600;line-height:1;padding:6px 12px;cursor:pointer;color:#fff;background:var(--dsw-alias-brand-primary);border:1px solid var(--dsw-alias-brand-primary);border-radius:6px;}
          .vst-update-btn:hover{filter:brightness(1.1);}
          .vst-update-btn:disabled{opacity:.6;cursor:default;filter:none;}
          .vst-error{padding:10px 14px;font-size:13px;border-radius:8px;color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-state-error-primary);}
          .vst-section-title{margin:0;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--dsw-alias-label-secondary);}
          .vst-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:8px;}
          .vst-card{display:flex;flex-direction:column;gap:6px;padding:8px;text-align:left;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:9px;color:var(--dsw-alias-label-primary);font:inherit;transition:border-color .12s,transform .06s;}
          .vst-card[role="button"]{cursor:pointer;}
          .vst-card[role="button"]:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
          .vst-card[role="button"]:hover{border-color:var(--dsw-alias-brand-primary);}
          .vst-card[role="button"]:active{transform:scale(.99);}
          .vst-card.selected{border-color:var(--dsw-alias-brand-primary);}
          .vst-card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;}
          .vst-name{font-size:13px;font-weight:600;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
          .vst-sample{display:flex;flex-direction:column;gap:3px;padding:0;border-radius:7px;overflow:hidden;}
          .vst-sample-msg{max-width:88%;padding:4px 7px;border-radius:7px;font-size:10px;line-height:1.3;}
          .vst-sample-user{align-self:flex-end;border-radius:7px 7px 2px 7px;}
          .vst-sample-ai{align-self:flex-start;border-radius:7px 7px 7px 2px;border:1px solid;display:flex;flex-direction:column;gap:4px;}
          .vst-sample-body{display:flex;flex-wrap:wrap;gap:2px;}
          .vst-sample-actions{display:flex;align-items:center;gap:3px;flex-wrap:wrap;}
          .vst-sample-btn{font-size:10px;font-weight:600;padding:2px 6px;border-radius:5px;}
          .vst-sample-chip{font-size:9px;font-weight:600;padding:1px 5px;border-radius:999px;}
          .vst-active-pill{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;border:1px solid;letter-spacing:.01em;flex-shrink:0;}
          .vst-active-dot{width:7px;height:7px;border-radius:999px;flex-shrink:0;}
          .vst-remove-btn{display:inline-flex;align-items:center;justify-content:center;font:inherit;font-size:11px;font-weight:500;line-height:1;padding:4px 6px;cursor:pointer;color:var(--vst-tk-label2,#9aa4b2);background:transparent;border:1px solid var(--vst-tk-border,#3a3f4b);border-radius:6px;}
          .vst-remove-btn:hover{color:var(--vst-tk-error,#c24038);border-color:var(--vst-tk-error,#c24038);}
          .vst-card-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px;}
          .vst-card-actions .vst-remove-btn{margin-left:auto;}
          .vst-empty{padding:32px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:14px;}
          .due-pet-panel{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);}
          .due-pet-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;}
          .due-pet-panel-title{margin:0;font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary);}
          .due-pet-panel-sub{margin:2px 0 0;font-size:12px;color:var(--dsw-alias-label-secondary);}
          .due-pet-panel-row{display:flex;align-items:center;gap:14px;flex-wrap:wrap;}
          .due-pet-toggle{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-primary);cursor:pointer;}
          .due-pet-toggle input{accent-color:var(--dsw-alias-brand-primary);}
          .due-pet-range{width:130px;accent-color:var(--dsw-alias-brand-primary);}
          .due-pet-mini{font:inherit;font-size:12px;font-weight:500;padding:4px 9px;cursor:pointer;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;}
          .due-pet-mini:hover{border-color:var(--dsw-alias-brand-primary);}
          .due-pet-mini.is-active{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);}
          .due-pet-mini:disabled{opacity:.45;cursor:not-allowed;}
          .due-pet-sound-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:10px;margin-top:4px;}
          .due-pet-sound-field{display:flex;align-items:center;gap:8px;min-width:0;font-size:12px;color:var(--dsw-alias-label-primary);}
          .due-pet-sound-field > span{flex:0 0 auto;min-width:72px;font-weight:600;}
          .due-pet-select,.due-pet-side-select{flex:1;min-width:0;font:inherit;font-size:12px;padding:5px 8px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;outline:none;}
          .due-pet-select:focus,.due-pet-side-select:focus{border-color:var(--dsw-alias-brand-primary);}
          .due-pet-select:focus-visible,.due-pet-side-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
          @container due-studio (max-width:380px){
            .due-root .vst-header{flex-direction:column;gap:8px;}
            .due-source-tab{padding-inline:6px;flex:1;justify-content:center;}
            .due-pet-sound-field{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;}
            .due-pet-sound-field>span{grid-column:1/-1;}
            .due-pet-range{min-width:0;width:min(120px,35cqi);}
            .due-pet-toggle{max-width:100%;}
          }
          @container due-studio (max-width:310px){.due-source-tab{flex-direction:column;}}
          @media(pointer:coarse){.due-source-tab,.due-pet-mini,.due-pet-select,.due-pet-side-select{min-height:44px;}}
          .due-pet-sounds{margin-top:4px;border-top:1px solid var(--dsw-alias-border-l1);padding-top:8px;}
          .due-pet-sounds summary{cursor:pointer;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);padding:4px 0;}
          .due-pet-sound-table{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px;color:var(--dsw-alias-label-primary);}
          .due-pet-sound-table th,.due-pet-sound-table td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:middle;}
          .due-pet-sound-table th{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);}
          .due-pet-sound-table input[type="radio"]{accent-color:var(--dsw-alias-brand-primary);}
        `;
        const PET_CSS = `
          .due-pet{position:fixed;z-index:70;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;user-select:none;-webkit-user-select:none;font-family:-apple-system,"PingFang SC","Helvetica Neue",sans-serif;--pet-scale:0.335;}
          .due-pet[data-mode="working"],.due-pet[data-mode="done"]{gap:22px;}
          .due-pet[data-bubble="left"]{flex-direction:row;align-items:center;}
          .due-pet[data-bubble="right"]{flex-direction:row-reverse;align-items:center;}
          .due-pet[data-bubble="down"]{flex-direction:column-reverse;}
          .due-pet[data-bubble="left"] .due-pet-bubble::after{left:100%;top:50%;bottom:auto;transform:translateY(-50%);border:10px solid transparent;border-left-color:rgba(14,26,78,.92);border-bottom-width:10px;}
          .due-pet[data-bubble="right"] .due-pet-bubble::after{right:100%;left:auto;top:50%;bottom:auto;transform:translateY(-50%);border:10px solid transparent;border-right-color:rgba(14,26,78,.92);border-bottom-width:10px;}
          .due-pet[data-bubble="down"] .due-pet-bubble::after{top:-9px;bottom:auto;border:10px solid transparent;border-bottom-color:rgba(14,26,78,.92);border-top-width:0;}
          .due-pet-bubble{pointer-events:auto;position:relative;width:max-content;max-width:min(252px,calc(100vw - 32px));min-width:110px;padding:10px 14px 12px;border-radius:14px;background:rgba(14,26,78,.92);box-shadow:0 6px 18px rgba(10,20,60,.35);color:#fff;backdrop-filter:blur(6px);cursor:grab;}
          .due-pet-bubble::after{content:"";position:absolute;bottom:-9px;left:50%;transform:translateX(-50%);border:10px solid transparent;border-top-color:rgba(14,26,78,.92);border-bottom-width:0;}
          .due-pet-bubble.pop{animation:due-pet-pop .4s cubic-bezier(.34,1.4,.64,1);}
          @keyframes due-pet-pop{0%{transform:scale(.7);opacity:0;}100%{transform:scale(1);opacity:1;}}
          .due-pet-bubble-title{font-size:13px;font-weight:700;margin-bottom:3px;letter-spacing:.2px;}
          .due-pet-bubble-body{font-size:11px;line-height:1.5;color:rgba(255,255,255,.82);white-space:pre-line;max-height:108px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.35) transparent;}
          .due-pet-bubble-body::-webkit-scrollbar{width:4px;}
          .due-pet-bubble-body::-webkit-scrollbar-thumb{background:rgba(255,255,255,.3);border-radius:2px;}
          .due-pet-stage{pointer-events:auto;position:relative;width:calc(262px * var(--pet-scale));height:calc(200px * var(--pet-scale));cursor:grab;flex-shrink:0;touch-action:none;}
          .due-pet-stage{opacity:var(--pet-opacity,1);}
          .due-pet-canvas{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:calc(240px * var(--pet-scale));height:calc(174px * var(--pet-scale));image-rendering:pixelated;image-rendering:crisp-edges;filter:drop-shadow(0 6px 10px rgba(20,35,110,.35));}
          .due-pet .expr-default,.due-pet .expr-happy,.due-pet .expr-sleep,.due-pet .expr-worry,.due-pet .expr-focus,.due-pet .expr-off,.due-pet .zzz,.due-pet .spark,.due-pet .drop,.due-pet .sweat{display:none;}
          .due-pet[data-mode="starting"] .expr-default{display:block;}
          .due-pet[data-mode="done"] .expr-happy{display:block;}
          .due-pet[data-mode="idle"] .expr-sleep{display:block;}
          .due-pet[data-mode="attention"] .expr-worry{display:block;}
          .due-pet[data-mode="working"] .expr-focus{display:block;}
          .due-pet[data-mode="offline"] .expr-off{display:block;}
          .due-pet[data-mode="offline"] .due-pet-canvas{filter:grayscale(1) drop-shadow(0 6px 10px rgba(20,35,110,.3));}
          .due-pet[data-mode="working"] .drop,.due-pet[data-mode="done"] .drop{display:block;animation:due-pet-drop 1.4s ease-in infinite;}
          .due-pet .d1{animation-delay:0s;}.due-pet .d2{animation-delay:.35s;}.due-pet .d3{animation-delay:.7s;}
          @keyframes due-pet-drop{0%{transform:translateY(0);opacity:0;}30%{opacity:1;}100%{transform:translateY(26px);opacity:0;}}
          .due-pet[data-mode="working"] .sweat{display:block;animation:due-pet-sweat 2.2s ease-in infinite;}
          @keyframes due-pet-sweat{0%,60%{transform:translateY(0);opacity:0;}70%{opacity:1;}100%{transform:translateY(14px);opacity:0;}}
          .due-pet[data-mode="idle"] .zzz{display:block;animation:due-pet-zzz 2.6s ease-in infinite;}
          .due-pet .zzz{position:absolute;left:38%;top:12%;font-size:15px;font-weight:800;color:#3B52E8;text-shadow:0 1px 2px rgba(255,255,255,.8);z-index:4;}
          .due-pet .z1{left:40%;top:8%;font-size:12px;animation-delay:.2s;}
          .due-pet .z2{left:48%;top:2%;font-size:17px;animation-delay:.7s;}
          .due-pet .z3{left:56%;top:0;font-size:13px;animation-delay:1.1s;}
          @keyframes due-pet-zzz{0%{transform:translateY(6px) scale(.8);opacity:0;}30%{opacity:1;}100%{transform:translateY(-12px) scale(1.15);opacity:0;}}
          .due-pet[data-mode="done"] .spark{display:block;animation:due-pet-twinkle 1.6s ease-in-out infinite;}
          .due-pet .spark{position:absolute;z-index:4;color:#FFD66B;font-size:15px;text-shadow:0 0 6px rgba(255,214,107,.8);}
          .due-pet .s1{left:12%;top:30%;}.due-pet .s2{left:82%;top:20%;font-size:12px;animation-delay:.3s;}
          .due-pet .s3{left:78%;top:55%;font-size:11px;animation-delay:.6s;}.due-pet .s4{left:15%;top:70%;font-size:12px;animation-delay:.9s;}
          @keyframes due-pet-twinkle{0%,100%{transform:scale(.6) rotate(0);opacity:.4;}50%{transform:scale(1.2) rotate(20deg);opacity:1;}}
          .due-pet[data-mode="idle"] .due-pet-stage,.due-pet[data-mode="done"] .due-pet-stage{animation:due-pet-bob 3.2s ease-in-out infinite;}
          .due-pet[data-mode="working"] .due-pet-stage{animation:due-pet-bob 2.2s ease-in-out infinite;}
          @keyframes due-pet-bob{0%,100%{transform:translateY(0);}50%{transform:translateY(-5px);}}
          .due-pet[data-mode="working"] .tail,.due-pet[data-mode="done"] .tail{animation:due-pet-wag 1.6s ease-in-out infinite;transform-origin:188px 104px;}
          .due-pet[data-mode="attention"] .tail{animation:due-pet-wag .9s ease-in-out infinite;transform-origin:188px 104px;}
          @keyframes due-pet-wag{0%,100%{transform:rotate(-5deg);}50%{transform:rotate(7deg);}}
          .due-pet[data-mode="working"] .spout,.due-pet[data-mode="done"] .spout{display:block;}
          .due-pet[data-mode="working"] .spout{animation:due-pet-spout 1.8s ease-in-out infinite;}
          @keyframes due-pet-spout{0%,100%{transform:translateY(0);opacity:.85;}50%{transform:translateY(-2px);opacity:1;}}
          .due-pet.dragging{cursor:grabbing;}
          .due-pet-menu{pointer-events:auto;position:absolute;right:0;bottom:calc(100% + 8px);z-index:5;min-width:190px;display:flex;flex-direction:column;gap:2px;padding:6px;border-radius:10px;background:rgba(16,22,40,.96);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 24px rgba(0,0,0,.35);}
          .due-pet-menu[data-h="start"]{left:0;right:auto;}
          .due-pet-menu[data-v="down"]{top:calc(100% + 8px);bottom:auto;}
          .due-pet-menu button{font:inherit;font-size:12px;text-align:left;padding:7px 9px;border:0;border-radius:6px;background:transparent;color:#fff;cursor:pointer;}
          .due-pet-menu button:hover{background:rgba(255,255,255,.12);}
          .due-pet-menu .menu-title{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:rgba(255,255,255,.5);padding:5px 9px 2px;}
        `;

        // ---------- shared card presentation ----------
        function themeSample(theme) {
          const tk = theme.tokens || {};
          const bg = tk['--dsw-alias-bg-base'] || '#14151a';
          const layer = tk['--dsw-alias-bg-layer-1'] || bg;
          const label = tk['--dsw-alias-label-primary'] || '#e8e8ec';
          const label2 = tk['--dsw-alias-label-secondary'] || label;
          const brand = tk['--dsw-alias-brand-primary'] || '#4d78cc';
          const success = tk['--dsw-alias-state-success-primary'] || '#109868';
          const warn = tk['--dsw-alias-state-warn-primary'] || '#d19a66';
          const error = tk['--dsw-alias-state-error-primary'] || '#c24038';
          const border = tk['--dsw-alias-border-l2'] || tk['--dsw-alias-border-l1'] || '#3a3f4b';
          const onBrand = contrastOn(brand);
          return h('div', { className: 'vst-sample', 'aria-hidden': true },
            h('div', { className: 'vst-sample-msg vst-sample-user', style: { background: brand, color: onBrand } }, 'How does it look?'),
            h('div', { className: 'vst-sample-msg vst-sample-ai', style: { background: layer, borderColor: border } },
              h('div', { className: 'vst-sample-body' },
                h('span', { style: { color: label } }, 'Here it is, '),
                h('span', { style: { color: label2 } }, 'in your colors.'),
              ),
              h('div', { className: 'vst-sample-actions' },
                h('span', { className: 'vst-sample-btn', style: { background: brand, color: onBrand } }, 'Go'),
                h('span', { className: 'vst-sample-chip', style: { color: success, background: withAlpha(success, .16) } }, 'ok'),
                h('span', { className: 'vst-sample-chip', style: { color: warn, background: withAlpha(warn, .16) } }, 'warn'),
                h('span', { className: 'vst-sample-chip', style: { color: error, background: withAlpha(error, .16) } }, 'err'),
              ),
            ),
          );
        }
        function activePill(tokens) {
          const brand = (tokens && tokens['--dsw-alias-brand-primary']) || '#4d78cc';
          const text = contrastOn(brand);
          return h('span', { className: 'vst-active-pill', style: { background: brand, color: text, borderColor: withAlpha(text, .5) } },
            h('span', { className: 'vst-active-dot', style: { background: text } }), t('active'));
        }
        function activeRingStyle(tokens) {
          const brand = (tokens && tokens['--dsw-alias-brand-primary']) || '#4d78cc';
          return { boxShadow: '0 0 0 3px ' + brand + ', 0 0 0 7px ' + withAlpha(brand, .25) + ', 0 6px 24px ' + withAlpha(brand, .45) };
        }
        function cardSurfaceStyle(tokens, isSelected) {
          const tk = tokens || {};
          return { background: tk['--dsw-alias-bg-base'], borderColor: tk['--dsw-alias-border-l1'] || tk['--dsw-alias-border-l2'], ...(isSelected ? activeRingStyle(tk) : {}) };
        }
        function themeButtonVars(tokens) {
          const tk = tokens || {};
          return { '--vst-tk-label2': tk['--dsw-alias-label-secondary'], '--vst-tk-border': tk['--dsw-alias-border-l1'] || tk['--dsw-alias-border-l2'], '--vst-tk-error': tk['--dsw-alias-state-error-primary'], '--vst-tk-brand': tk['--dsw-alias-brand-primary'], '--vst-tk-bg': tk['--dsw-alias-bg-base'] };
        }
        function trashIcon() {
          return h('svg', { viewBox: '0 0 24 24', width: 14, height: 14, 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
            h('path', { d: 'M3 6h18' }),
            h('path', { d: 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2' }),
            h('path', { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' }),
            h('line', { x1: 10, y1: 11, x2: 10, y2: 17 }),
            h('line', { x1: 14, y1: 11, x2: 14, y2: 17 }),
          );
        }
        function removeButton(tokens, onRemove) {
          return h('button', {
            className: 'vst-remove-btn',
            title: t('remove.label'),
            'aria-label': t('remove.label'),
            style: themeButtonVars(tokens),
            onClick: (event) => { event.stopPropagation(); onRemove(); },
          }, trashIcon());
        }

        // ---------- DSH Pet: locale tick ----------
        function useLocaleTick() {
          const [tick, setTick] = React.useState(0);
          React.useEffect(() => {
            if (ctx.locale && typeof ctx.locale.subscribe === 'function') {
              return ctx.locale.subscribe(() => setTick((value) => value + 1));
            }
            return undefined;
          }, []);
          return tick;
        }

        // ---------- DSH Pet: in-window floating overlay ----------
        function PetOverlay(props) {
          const localeTick = useLocaleTick();
          const config = usePetConfig();
          const slotUseSessions = props.useSessions;
          const slotUseStatus = props.useSessionStatus;
          const useSessionsHook = typeof slotUseSessions === 'function' ? slotUseSessions : () => null;
          const useStatusHook = typeof slotUseStatus === 'function' ? slotUseStatus : () => null;
          const sessions = useSessionsHook((snapshot) => snapshot || null);
          const statuses = useStatusHook((snapshot) => snapshot || null);
          const [offline, setOffline] = React.useState(false);
          React.useEffect(() => {
            if (!sessions || !statuses || sessions.phase === 'ready') { setOffline(false); return undefined; }
            const timer = setTimeout(() => setOffline(true), 6000);
            return () => clearTimeout(timer);
          }, [sessions, statuses]);
          const state = derivePetState(sessions, statuses, { offline, t });
          React.useEffect(() => {
            pushNativePetState(state);
            const timer = setInterval(() => pushNativePetState(state), 2500);
            return () => clearInterval(timer);
          }, [state.mode, state.title, state.body]);
          const [dragPos, setDragPos] = React.useState(null);
          const [menuOpen, setMenuOpen] = React.useState(false);
          const [menuLayout, setMenuLayout] = React.useState({ h: 'end', v: 'up' });
          const nativeDesktop = /Windows/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || '') || /Win/i.test((typeof navigator !== 'undefined' && navigator.platform) || '');
          const rootRef = React.useRef(null);
          const canvasRef = React.useRef(null);
          const movedRef = React.useRef(false);
          const prevModeRef = React.useRef(null);
          const prevAttentionRef = React.useRef(0);

          React.useEffect(() => {
            if (!config.enabled) return undefined;
            const canvas = canvasRef.current;
            if (!canvas) return undefined;
            let context = null;
            try { context = canvas.getContext('2d'); } catch (_) { context = null; }
            if (!context) return undefined;
            let raf = 0;
            const started = (typeof performance !== 'undefined' ? performance.now() : Date.now());
            const paint = (now) => {
              drawPetPixel(context, state.mode, now - started, 6);
              if (state.mode === 'working' || state.mode === 'done') raf = requestAnimationFrame(paint);
            };
            paint(started);
            return () => { if (raf) cancelAnimationFrame(raf); };
          }, [config.enabled, state.mode]);

          React.useEffect(() => {
            if (config.sound) {
              if (state.mode === 'attention') {
                if (prevModeRef.current !== 'attention' || state.attention.length > prevAttentionRef.current) playPetSound('attention');
              } else if (state.mode === 'done' && prevModeRef.current !== 'done') {
                playPetSound('done');
              }
            }
            prevModeRef.current = state.mode;
            prevAttentionRef.current = state.attention.length;
          }, [config.sound, state.mode, state.attention.length]);

          React.useEffect(() => {
            if (config.left == null || config.top == null) return;
            const root = rootRef.current;
            const maxLeft = Math.max(4, window.innerWidth - (root?.offsetWidth || 280) - 4);
            const maxTop = Math.max(4, window.innerHeight - (root?.offsetHeight || 220) - 4);
            if (config.left > maxLeft || config.top > maxTop) {
              setPetConfig({ left: Math.min(config.left, maxLeft), top: Math.min(config.top, maxTop) });
            }
          }, [config.left, config.top]);

          React.useEffect(() => {
            if (!menuOpen) return undefined;
            const close = () => setMenuOpen(false);
            window.addEventListener('pointerdown', close);
            return () => window.removeEventListener('pointerdown', close);
          }, [menuOpen]);

          // Best-effort journal so the real renderer can be inspected without
          // DevTools (the settings tab has its own diagnostics key).
          const petJournalRef = React.useRef('');
          React.useEffect(() => {
            const signature = [
              state.mode,
              sessions && sessions.phase,
              typeof props.useSessions === 'function',
              typeof props.useSessionStatus === 'function',
              (() => { try { return ctx.locale.getLocale().active; } catch (_) { return ''; } })(),
            ].join('|');
            if (signature === petJournalRef.current) return;
            petJournalRef.current = signature;
            try {
              const key = 'dsh.uiEnhancement.pet.diagnostics';
              const raw = localStorage.getItem(key);
              const list = raw ? JSON.parse(raw) : [];
              const rows = Array.isArray(list) ? list.slice(-9) : [];
              rows.push({
                at: new Date().toISOString(),
                mode: state.mode,
                phase: sessions && sessions.phase,
                hasSessionsHook: typeof props.useSessions === 'function',
                hasStatusHook: typeof props.useSessionStatus === 'function',
                locale: (() => { try { return ctx.locale.getLocale().active; } catch (_) { return ''; } })(),
              });
              localStorage.setItem(key, JSON.stringify(rows));
            } catch (_) { /* best-effort */ }
          }, [state.mode, sessions, statuses, props.useSessions, props.useSessionStatus, localeTick]);

          if (!config.enabled) return null;

          function startDrag(event) {
            if (event.button !== 0) return;
            if (event.target.closest && event.target.closest('button,input,.due-pet-menu')) return;
            const root = rootRef.current;
            if (!root) return;
            const rect = root.getBoundingClientRect();
            const start = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
            movedRef.current = false;
            let last = { left: rect.left, top: rect.top };
            const move = (ev) => {
              const dx = ev.clientX - start.x;
              const dy = ev.clientY - start.y;
              if (Math.abs(dx) > 3 || Math.abs(dy) > 3) movedRef.current = true;
              const width = root.offsetWidth || 260;
              const height = root.offsetHeight || 210;
              last = {
                left: Math.min(Math.max(4, start.left + dx), Math.max(4, window.innerWidth - width - 4)),
                top: Math.min(Math.max(4, start.top + dy), Math.max(4, window.innerHeight - height - 4)),
              };
              setDragPos(last);
            };
            const up = () => {
              window.removeEventListener('pointermove', move);
              window.removeEventListener('pointerup', up);
              if (movedRef.current) setPetConfig({ left: last.left, top: last.top });
              setDragPos(null);
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
            event.preventDefault();
          }

          const pos = dragPos || (config.left != null && config.top != null ? { left: config.left, top: config.top } : null);
          const effectiveBubbleSide = config.bubble
            ? choosePetBubbleSide(config.bubbleSide, pos ? pos.left : null, config.scale)
            : config.bubbleSide;
          const rootStyle = {
            '--pet-scale': String(config.scale),
            '--pet-opacity': String(config.opacity),
            ...(pos ? { left: pos.left + 'px', top: pos.top + 'px' } : { right: '24px', bottom: '118px' }),
          };
          return h('div', {
            ref: rootRef,
            className: 'due-pet' + (dragPos ? ' dragging' : ''),
            'data-mode': state.mode,
            'data-bubble': effectiveBubbleSide,
            style: { ...rootStyle, ...(nativeDesktop ? { display: 'none' } : null) },
            onContextMenu: (event) => {
              event.preventDefault();
              const root = rootRef.current;
              const rect = root ? root.getBoundingClientRect() : { left: 0, top: 0 };
              const menuWidth = Math.min(230, (window.innerWidth || 1024) - 16);
              const menuHeight = 250;
              setMenuLayout({
                h: rect.left < menuWidth + 8 ? 'start' : 'end',
                v: rect.top < menuHeight + 8 ? 'down' : 'up',
              });
              setMenuOpen((open) => !open);
            },
          },
            h('style', { dangerouslySetInnerHTML: { __html: PET_CSS + THEME_CSS } }),
            config.bubble ? h('div', { key: state.mode, className: 'due-pet-bubble pop', onPointerDown: startDrag },
              h('div', { className: 'due-pet-bubble-title' }, state.title),
              h('div', { className: 'due-pet-bubble-body' }, state.body),
            ) : null,
            h('div', {
              className: 'due-pet-stage',
              onPointerDown: startDrag,
              onClick: () => { if (!movedRef.current) setPetConfig({ bubble: !config.bubble }); },
              title: 'DSH Pet',
            },
              h('canvas', { ref: canvasRef, className: 'due-pet-canvas', width: 480, height: 348 }),
              h('span', { className: 'zzz z1' }, 'z'),
              h('span', { className: 'zzz z2' }, 'z'),
              h('span', { className: 'zzz z3' }, 'z'),
              h('span', { className: 'spark s1' }, '✦'),
              h('span', { className: 'spark s2' }, '✦'),
              h('span', { className: 'spark s3' }, '✦'),
              h('span', { className: 'spark s4' }, '✦'),
            ),
            menuOpen ? h('div', { className: 'due-pet-menu', 'data-h': menuLayout.h, 'data-v': menuLayout.v, onPointerDown: (event) => event.stopPropagation() },
              h('div', { className: 'menu-title' }, 'DSH Pet'),
              h('button', { onClick: () => setPetConfig({ bubble: !config.bubble }) }, config.bubble ? t('pet.menu.hideBubble') : t('pet.menu.showBubble')),
              h('button', { onClick: () => setPetConfig({ sound: !config.sound }) }, config.sound ? t('pet.menu.mute') : t('pet.menu.unmute')),
              h('button', { onClick: () => setPetConfig({ scale: Math.max(0.125, config.scale - 0.05) }) }, t('pet.menu.smaller')),
              h('button', { onClick: () => setPetConfig({ scale: Math.min(1.1, config.scale + 0.05) }) }, t('pet.menu.larger')),
              h('button', { onClick: () => setPetConfig({ left: null, top: null }) }, t('pet.menu.reset')),
              h('button', { onClick: () => setPetConfig({ enabled: false }) }, t('pet.menu.hide')),
            ) : null,
          );
        }

        function pushNativePetState(state) {
          try {
            if (typeof fetch !== 'function') return;
            const body = JSON.stringify({ mode: state.mode, title: state.title, body: state.body });
            fetch('http://127.0.0.1:47834/state', {
              method: 'POST',
              mode: 'cors',
              headers: { 'Content-Type': 'text/plain' },
              body,
            }).catch(() => { /* native helper not running */ });
          } catch (_) { /* ignore */ }
        }

        function pushNativePetSettings(config) {
          try {
            if (typeof fetch !== 'function') return;
            const body = JSON.stringify({ bubbleSide: config.bubbleSide, scale: config.scale, opacity: config.opacity, bubble: config.bubble, bubbleDefault: config.bubbleDefault, enabled: config.enabled });
            fetch('http://127.0.0.1:47834/settings', {
              method: 'POST',
              mode: 'cors',
              headers: { 'Content-Type': 'text/plain' },
              body,
            }).catch(() => { /* native helper not running */ });
          } catch (_) { /* ignore */ }
        }

        function PetSettingsPanel() {
          useLocaleTick();
          const config = usePetConfig();
          React.useEffect(() => {
            pushNativePetSettings(config);
          }, [config.bubbleSide, config.scale, config.opacity, config.bubble, config.bubbleDefault, config.enabled]);
          return h('section', { className: 'due-pet-panel' },
            h('div', { className: 'due-pet-panel-head' },
              h('div', null,
                h('h3', { className: 'due-pet-panel-title' }, t('pet.settings.title')),
                h('p', { className: 'due-pet-panel-sub' }, t('pet.settings.subtitle')),
              ),
              h('label', { className: 'due-pet-toggle' },
                h('input', { type: 'checkbox', checked: config.enabled, onChange: (event) => setPetConfig({ enabled: event.target.checked }) }),
                t('pet.show'),
              ),
            ),
            h('div', { className: 'due-pet-panel-row' },
              h('label', { className: 'due-pet-toggle' },
                h('input', { type: 'checkbox', checked: config.bubbleDefault, onChange: (event) => setPetConfig({ bubbleDefault: event.target.checked }) }),
                t('pet.bubbleDefault'),
              ),
              h('label', { className: 'due-pet-toggle' },
                h('input', { type: 'checkbox', checked: config.sound, onChange: (event) => setPetConfig({ sound: event.target.checked }) }),
                t('pet.sound'),
              ),
              h('label', { className: 'due-pet-toggle' }, t('pet.bubbleSide'),
                h('select', {
                  className: 'due-pet-side-select',
                  value: config.bubbleSide,
                  onChange: (event) => setPetConfig({ bubbleSide: event.target.value }),
                },
                  h('option', { value: 'left' }, t('pet.bubbleSide.left')),
                  h('option', { value: 'right' }, t('pet.bubbleSide.right')),
                  h('option', { value: 'up' }, t('pet.bubbleSide.up')),
                  h('option', { value: 'down' }, t('pet.bubbleSide.down')),
                ),
              ),
              h('label', { className: 'due-pet-toggle' }, t('pet.size'),
                h('input', { className: 'due-pet-range', type: 'range', min: 0.125, max: 1.1, step: 0.0125, value: config.scale, onChange: (event) => setPetConfig({ scale: Number(event.target.value) }) }),
                Math.round(config.scale * 100) + '%',
              ),
              h('label', { className: 'due-pet-toggle' }, t('pet.opacity'),
                h('input', { className: 'due-pet-range', type: 'range', min: 0.15, max: 1, step: 0.05, value: config.opacity, onChange: (event) => setPetConfig({ opacity: Number(event.target.value) }) }),
                Math.round(config.opacity * 100) + '%',
              ),
              h('button', { type: 'button', className: 'due-pet-mini', onClick: () => setPetConfig({ left: null, top: null }) }, t('pet.reset')),
              h('button', { type: 'button', className: 'due-pet-mini', onClick: () => playPetSound('done', true) }, t('pet.test')),
            ),
            h('p', { className: 'due-note' }, t('pet.note')),
            h('div', { className: 'due-pet-sound-grid' },
              h('label', { className: 'due-pet-sound-field' },
                h('span', null, t('pet.sound.attention')),
                h('select', {
                  className: 'due-pet-select',
                  value: config.attentionSound,
                  onChange: (event) => setPetConfig({ attentionSound: event.target.value }),
                }, PET_SOUND_LIBRARY.map((entry) => h('option', { key: entry.id, value: entry.id }, t(entry.labelKey)))),
                h('button', { type: 'button', className: 'due-pet-mini', onClick: () => playPetSoundById(config.attentionSound, true) }, t('pet.sound.play')),
              ),
              h('label', { className: 'due-pet-sound-field' },
                h('span', null, t('pet.sound.done')),
                h('select', {
                  className: 'due-pet-select',
                  value: config.doneSound,
                  onChange: (event) => setPetConfig({ doneSound: event.target.value }),
                }, PET_SOUND_LIBRARY.map((entry) => h('option', { key: entry.id, value: entry.id }, t(entry.labelKey)))),
                h('button', { type: 'button', className: 'due-pet-mini', onClick: () => playPetSoundById(config.doneSound, true) }, t('pet.sound.play')),
              ),
            ),
            h('p', { className: 'due-note' }, t('pet.sound.note')),
          );
        }


        function EnhancementBrowser() {
          useLocaleTick();
          const tabPrefix = React.useId();
          const sourceTabs = React.useRef([]);
          const [activeSource, setActiveSource] = React.useState('vscode');
          const [selected, setSelected] = React.useState(() => {
            try { return localStorage.getItem('dsh.vscodeThemes.selected') || ''; } catch (_) { return ''; }
          });
          const [installedThemes, setInstalledThemes] = React.useState(() => loadInstalled());
          const [vscodeThemes, setVscodeThemes] = React.useState(() => loadSourceThemes('vscode'));
          const [jetbrainsThemes, setJetbrainsThemes] = React.useState(() => loadSourceThemes('jetbrains'));
          const [zedThemes, setZedThemes] = React.useState(() => loadSourceThemes('zed'));
          const [importState, setImportState] = React.useState({
            vscode: { busy: false, error: '' },
            jetbrains: { busy: false, error: '' },
            zed: { busy: false, error: '' },
          });
          const vscodeInputRef = React.useRef(null);
          const jetbrainsInputRef = React.useRef(null);
          const zedInputRef = React.useRef(null);

          function setImportFeedback(source, patch) {
            setImportState((previous) => ({ ...previous, [source]: { ...previous[source], ...patch } }));
          }
          function applySelected(def) {
            if (!def || typeof def.id !== 'string') return;
            if (applyThemeDefinition(def)) setSelected(def.id);
          }
          function removeTheme(source, id) {
            const bundled = source === 'vscode' ? BUNDLED_THEMES : source === 'jetbrains' ? BUNDLED_JETBRAINS_THEMES : BUNDLED_ZED_THEMES;
            if (source === 'vscode') {
              // VS Code has two import surfaces: legacy marketplace-installed
              // definitions (`installed`) and local JSON imports. Remove the
              // id from whichever list holds it.
              const installedNext = loadInstalled().filter((theme) => theme.id !== id);
              saveInstalled(installedNext);
              setInstalledThemes(installedNext);
              const importedNext = loadSourceThemes('vscode').filter((theme) => theme.id !== id);
              saveSourceThemes('vscode', importedNext);
              setVscodeThemes(importedNext);
              refreshDefinitionIndex();
            } else {
              const next = loadSourceThemes(source).filter((theme) => theme.id !== id);
              saveSourceThemes(source, next);
              setVscodeThemes(loadSourceThemes('vscode'));
              refreshDefinitionIndex();
              if (source === 'vscode') setVscodeThemes(next);
              else if (source === 'jetbrains') setJetbrainsThemes(next);
              else setZedThemes(next);
            }
            if (id !== selected) return;
            const fallback = bundled[0] || BUNDLED_THEMES[0];
            if (fallback) applySelected(fallback);
            else {
              persistSelected('');
              setSelected('');
              internalSetTheme('dark');
            }
          }
          async function importThemeFiles(source, fileList) {
            const files = Array.from(fileList || []);
            if (files.length === 0) return;
            setImportFeedback(source, { busy: true, error: '' });
            const definitions = [];
            const errors = [];
            for (const file of files) {
              try {
                const text = await file.text();
                if (source === 'vscode') {
                  if (/\.json$/i.test(file.name)) definitions.push(parseVsCodeTheme(text, file.name));
                  else throw new Error('expected a .json or .code-theme.json file');
                } else if (source === 'jetbrains') {
                  if (/\.icls$/i.test(file.name)) definitions.push(parseIclsTheme(text, file.name));
                  else if (/\.json$/i.test(file.name)) definitions.push(parseJetBrainsTheme(text, file.name));
                  else throw new Error('expected a .theme.json or .icls file');
                } else {
                  if (!/\.json$/i.test(file.name)) throw new Error('expected a .json file');
                  for (const def of parseZedThemes(text, file.name)) definitions.push(def);
                }
              } catch (err) {
                errors.push(file.name + ': ' + String(err && err.message || err));
              }
            }
            if (definitions.length > 0) {
              const current = loadSourceThemes(source);
              const byId = new Map(current.map((theme) => [theme.id, theme]));
              for (const def of definitions) byId.set(def.id, def);
              const next = [...byId.values()];
              saveSourceThemes(source, next);
              for (const def of definitions) registerTheme(def);
              refreshDefinitionIndex();
              if (source === 'vscode') setVscodeThemes(next);
              else if (source === 'jetbrains') setJetbrainsThemes(next);
              else setZedThemes(next);
            }
            setImportFeedback(source, { busy: false, error: errors.length > 0 ? t('import.failed', { error: errors.join(' · ') }) : '' });
            if (source === 'vscode' && vscodeInputRef.current) vscodeInputRef.current.value = '';
            if (source === 'jetbrains' && jetbrainsInputRef.current) jetbrainsInputRef.current.value = '';
            if (source === 'zed' && zedInputRef.current) zedInputRef.current.value = '';
          }

          function themeCard(def, source, onRemove) {
            const isSelected = def.id === selected;
            const isBundled = !!def.bundled;
            const tk = def.tokens || {};
            return h('div', {
              key: def.id,
              className: 'vst-card' + (isSelected ? ' selected' : ''),
              role: 'button',
              tabIndex: 0,
              'aria-label': def.displayName || def.name,
              'aria-pressed': isSelected,
              title: (def.displayName || def.name) + (def.description ? '\n' + def.description : ''),
              onClick: () => applySelected(def),
              onKeyDown: (event) => {
                if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
                event.preventDefault();
                if (!event.repeat) applySelected(def);
              },
              style: cardSurfaceStyle(tk, isSelected),
            },
              h('div', { className: 'vst-card-top' },
                h('div', { className: 'due-card-name-wrap' },
                  h('span', { className: 'vst-name', style: { color: tk['--dsw-alias-label-primary'] } }, def.displayName || def.name),
                  h('div', { className: 'due-card-tags' },
                    h('span', { className: 'due-tag' }, UI_SOURCE_LABEL[source]),
                    h('span', { className: 'due-tag' }, isBundled ? t('tag.bundled') : t('tag.imported')),
                    def.kind === 'editor' ? h('span', { className: 'due-tag due-tag-warn' }, t('import.editorOnly')) : null,
                  ),
                ),
              ),
              themeSample(def),
              h('div', { className: 'vst-card-actions' },
                isSelected ? activePill(tk) : null,
                isBundled ? null : removeButton(tk, () => onRemove()),
              ),
            );
          }

          function renderPane(source) {
            const isVsCode = source === 'vscode';
            const bundled = isVsCode ? BUNDLED_THEMES : source === 'jetbrains' ? BUNDLED_JETBRAINS_THEMES : BUNDLED_ZED_THEMES;
            const importedAll = isVsCode
              ? [...installedThemes, ...vscodeThemes]
              : source === 'jetbrains' ? jetbrainsThemes : zedThemes;
            const seen = new Set();
            const imported = importedAll.filter((theme) => {
              if (!theme || seen.has(theme.id)) return false;
              seen.add(theme.id);
              return true;
            });
            const feedback = importState[source] || { busy: false, error: '' };
            const inputRef = source === 'vscode' ? vscodeInputRef : source === 'jetbrains' ? jetbrainsInputRef : zedInputRef;
            const title = isVsCode ? t('vscode.title') : source === 'jetbrains' ? t('jetbrains.title') : t('zed.title');
            const subtitle = isVsCode ? t('vscode.subtitle') : source === 'jetbrains' ? t('jetbrains.subtitle') : t('zed.subtitle');
            return h('div', { className: 'due-pane', role: 'tabpanel', id: tabPrefix + '-panel', 'aria-labelledby': tabPrefix + '-' + source },
              h('input', {
                type: 'file',
                multiple: true,
                accept: source === 'vscode'
                  ? '.json,.code-theme.json,application/json'
                  : source === 'jetbrains' ? '.json,.theme.json,.icls,application/json,text/xml' : '.json,application/json',
                style: { display: 'none' },
                ref: inputRef,
                onChange: (event) => { void importThemeFiles(source, event.target.files); },
              }),
              h('div', { className: 'vst-header' },
                h('div', { className: 'vst-header-left' },
                  h('h2', { className: 'vst-title' }, title),
                  h('p', { className: 'vst-subtitle' }, subtitle),
                ),
                h('div', { className: 'vst-header-actions' },
                  h('button', {
                    type: 'button',
                    className: 'vst-update-btn',
                    disabled: feedback.busy,
                    onClick: () => { if (inputRef.current) inputRef.current.click(); },
                  }, feedback.busy ? t('import.busy') : t('import.action')),
                ),
              ),
              feedback.error ? h('div', { className: 'vst-error' }, feedback.error) : null,
              h('h3', { className: 'vst-section-title' }, t('bundled.section')),
              h('div', { className: 'vst-grid' }, bundled.map((def) => themeCard(def, source, null))),
              h('h3', { className: 'vst-section-title' }, t('imported.section')),
              imported.length > 0
                ? h('div', { className: 'vst-grid' }, imported.map((def) => themeCard(def, source, () => removeTheme(source, def.id))))
                : h('div', { className: 'vst-empty' }, t('import.empty', { source: UI_SOURCE_LABEL[source] })),
              h('p', { className: 'due-note' }, t(source === 'vscode' ? 'import.vscodeNote' : source === 'jetbrains' ? 'import.jetbrainsNote' : 'import.zedNote')),
            );
          }

          return h('div', { className: 'due-root' },
            h('style', { dangerouslySetInnerHTML: { __html: THEME_CSS } }),
            h('div', { className: 'due-head' },
              h('div', { className: 'due-head-text' },
                h('h2', { className: 'vst-title' }, t('module.title')),
                h('p', { className: 'vst-subtitle' }, t('module.subtitle')),
              ),
            ),
            h(PetSettingsPanel),
            h('div', { className: 'due-source-tabs', role: 'tablist', 'aria-label': t('module.sources') },
              UI_SOURCES.map((source, index) => h('button', {
                key: source,
                type: 'button',
                role: 'tab',
                id: tabPrefix + '-' + source,
                ref: (node) => { sourceTabs.current[index] = node; },
                tabIndex: source === activeSource ? 0 : -1,
                'aria-controls': tabPrefix + '-panel',
                className: 'due-source-tab' + (source === activeSource ? ' is-active' : ''),
                'aria-selected': source === activeSource,
                onKeyDown: (event) => {
                  const next = movePluginFocus(event, sourceTabs.current, index, true);
                  if (next !== undefined) setActiveSource(UI_SOURCES[next]);
                },
                onClick: () => setActiveSource(source),
              },
                UI_SOURCE_LABEL[source],
                h('span', { className: 'due-source-count' }, String(
                  (source === 'vscode' ? BUNDLED_THEMES.length : source === 'jetbrains' ? BUNDLED_JETBRAINS_THEMES.length : BUNDLED_ZED_THEMES.length)
                  + (source === 'vscode' ? installedThemes.length + vscodeThemes.length : source === 'jetbrains' ? jetbrainsThemes.length : zedThemes.length)
                )),
              )),
            ),
            renderPane(activeSource),
          );
        }

        try {
          ctx.slots.inject('shell.overlay', () => ctx.slots.register({
            name: 'shell.overlay',
            id: 'ui-enhancement.pet',
            order: 50,
            label: () => 'DSH Pet',
          }, PetOverlay));
        } catch (err) {
          console.error('ui-enhancement: pet overlay registration failed', err);
        }

        // Better UI settings live on the Plugins page: the bundle page and the
        // component row both open the same theme, pet, WSL and update surface.
        try {
          ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
            name: 'plugins.bundle.config',
            key: 'dsh-ui-enhancement',
            locale: NS,
          }, () => h(EnhancementBrowser)));
          ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
            name: 'plugins.row.config',
            key: 'dsh-ui-enhancement#ui-enhancement',
            locale: NS,
          }, () => h(EnhancementBrowser)));
        } catch (err) {
          console.error('ui-enhancement: plugins page registration failed', err);
        }

        // Built-in WSL file-link fix. The helper is inlined from the shared
        // wsl-file-links.js (see tools/inline-helpers.cjs) and registers its own
        // switch in the Plugins page bundle settings panel.
        try {
          const wslLinks = createWslFileLinksToolkit(React).install(ctx, React);
          if (wslLinks && typeof wslLinks.then === 'function') {
            wslLinks.then(() => undefined, (err) => {
              console.error('ui-enhancement: WSL file links registration failed', err);
            });
          }
        } catch (err) {
          console.error('ui-enhancement: WSL file links setup failed', err);
        }

        // Built-in GitHub updater. The helper is inlined from the shared
        // github-updater.js and adds its own button/panel to this package's
        // Plugins page; it uses DSH's native plugin manager update path.
        try {
          const updater = createGithubUpdaterToolkit(React).installGithubUpdater(ctx, React, { packageName: 'dsh-ui-enhancement', repo: 'dsh-ui-enhancement' });
          if (updater && typeof updater.then === 'function') {
            updater.then(() => undefined, (err) => {
              console.error('ui-enhancement: GitHub updater registration failed', err);
            });
          }
        } catch (err) {
          console.error('ui-enhancement: GitHub updater setup failed', err);
        }

        // ---- built-in home-whale ink: theme colour with guaranteed contrast ----
        // The bundled PixelWhale canvas paints its dots with the computed CSS
        // `color` and its code fill with `--home-whale-code-ink`. Override both
        // with a contrast-checked brand colour, then let the official canvas
        // keep owning every frame, atlas lookup and animation.
        const WHALE_INK_VAR = '--ui-enhancement-whale-ink';
        const WHALE_CODE_INK_VAR = '--ui-enhancement-whale-code-ink';
        const WHALE_INK_CSS = 'canvas[data-home-whale]{' +
          'filter:none !important;' +
          'color:var(' + WHALE_INK_VAR + ',var(--dsw-alias-brand-primary)) !important;' +
          '--home-whale-code-ink:var(' + WHALE_CODE_INK_VAR + ',var(--dsw-alias-brand-primary)) !important;' +
          'opacity:0.24 !important;' +
          '}';
        let whaleStyle = null;
        let whaleThemeObserver = null;
        let whaleThemeTimer = 0;
        let whaleThemeDisposer = null;

        const readWhaleToken = (element, name) => {
          const roots = [element, document.body, document.documentElement];
          for (const root of roots) {
            if (!root) continue;
            try {
              const inline = root.style && root.style.getPropertyValue(name);
              if (inline && inline.trim()) return inline.trim();
            } catch (_) { /* ignore */ }
            try {
              const computed = getComputedStyle(root).getPropertyValue(name);
              if (computed && computed.trim()) return computed.trim();
            } catch (_) { /* ignore */ }
          }
          return '';
        };

        const refreshWhaleTheme = () => {
          try {
            if (typeof document === 'undefined' || !document.documentElement) return;
            const canvas = document.querySelector('canvas[data-home-whale]');
            const probe = canvas || document.body || document.documentElement;
            const brand = readWhaleToken(probe, '--dsw-alias-brand-primary') || '#4d78cc';
            const background = readWhaleToken(probe, '--dsw-alias-bg-base') || '#10141f';
            // 4:1 keeps the faint 24%-opacity layer distinguishable on both
            // light and dark surfaces. When a brand is too close to its own
            // background, blend it toward white/black while keeping its hue.
            const ink = ensureWhaleInk(brand, background, 4.0);
            const codeInk = ensureWhaleInk(ink, background, 4.0);
            const root = document.documentElement;
            if (root.style.getPropertyValue(WHALE_INK_VAR) !== ink) {
              root.style.setProperty(WHALE_INK_VAR, ink);
            }
            if (root.style.getPropertyValue(WHALE_CODE_INK_VAR) !== codeInk) {
              root.style.setProperty(WHALE_CODE_INK_VAR, codeInk);
            }
          } catch (_) { /* decoration is best-effort */ }
        };
        const scheduleWhaleTheme = () => {
          if (whaleThemeTimer) clearTimeout(whaleThemeTimer);
          whaleThemeTimer = setTimeout(refreshWhaleTheme, 50);
        };

        try {
          if (typeof document !== 'undefined' && document.head) {
            whaleStyle = document.createElement('style');
            whaleStyle.id = 'ui-enhancement-home-whale-ink';
            whaleStyle.textContent = WHALE_INK_CSS;
            document.head.appendChild(whaleStyle);
          }
        } catch (_) { /* ignore */ }
        refreshWhaleTheme();
        setTimeout(refreshWhaleTheme, 120);
        if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
          whaleThemeObserver = new MutationObserver(scheduleWhaleTheme);
          if (document.body) {
            whaleThemeObserver.observe(document.body, {
              attributes: true,
              attributeFilter: ['style', 'class', 'data-ds-dark-theme'],
            });
          }
          whaleThemeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['style', 'data-ds-theme-source', 'data-ds-dark-theme'],
          });
        }
        try {
          if (typeof ctx.on === 'function') {
            whaleThemeDisposer = ctx.on('theme/change', scheduleWhaleTheme);
          }
        } catch (_) { /* polling/observer may still cover this */ }

        // The built-in home whale is click-triggered and starts fully
        // transparent. Arm it once per home canvas so entering a new
        // conversation shows the original Dynamic PixelWhale animation
        // instead of requiring a blank-background click. Do not paint a
        // second/own whale: this only dispatches the trigger the bundled
        // `pixel-whale` layer already listens for.
        let homeWhaleObserver = null;
        let homeWhaleTimer = 0;
        const armedHomeWhales = new WeakSet();
        const armHomeWhale = () => {
          try {
            if (typeof document === 'undefined' || !document.body) return;
            const canvases = document.querySelectorAll('canvas[data-home-whale]');
            if (canvases.length > 0) refreshWhaleTheme();
            for (const canvas of canvases) {
              if (armedHomeWhales.has(canvas)) continue;
              armedHomeWhales.add(canvas);
              setTimeout(() => {
                try {
                  canvas.dispatchEvent(new MouseEvent('click', {
                    bubbles: true,
                    cancelable: true,
                    button: 0,
                    view: window,
                  }));
                } catch (_) { /* built-in layer may have unmounted */ }
              }, 150);
            }
          } catch (_) { /* best-effort decoration */ }
        };
        armHomeWhale();
        if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.body) {
          homeWhaleObserver = new MutationObserver(() => {
            if (homeWhaleTimer) clearTimeout(homeWhaleTimer);
            homeWhaleTimer = setTimeout(armHomeWhale, 80);
          });
          homeWhaleObserver.observe(document.body, { childList: true, subtree: true });
        }

        return async () => {
          if (homeWhaleObserver) {
            try { homeWhaleObserver.disconnect(); } catch (_) { /* ignore */ }
            homeWhaleObserver = null;
          }
          if (homeWhaleTimer) { clearTimeout(homeWhaleTimer); homeWhaleTimer = 0; }
          if (whaleThemeDisposer) {
            try { whaleThemeDisposer(); } catch (_) { /* ignore */ }
            whaleThemeDisposer = null;
          }
          if (whaleThemeObserver) {
            try { whaleThemeObserver.disconnect(); } catch (_) { /* ignore */ }
            whaleThemeObserver = null;
          }
          if (whaleThemeTimer) { clearTimeout(whaleThemeTimer); whaleThemeTimer = 0; }
          if (whaleStyle) {
            try { whaleStyle.remove(); } catch (_) { /* ignore */ }
            whaleStyle = null;
          }
          try {
            document.documentElement.style.removeProperty(WHALE_INK_VAR);
            document.documentElement.style.removeProperty(WHALE_CODE_INK_VAR);
          } catch (_) { /* ignore */ }
          // Stop the selection guard and detach the theme/change reconciler
          // before retracting the skin layer: removing the layer emits
          // theme/change, and a live reconciler would immediately re-apply it
          // while this plugin is unloading.
          try { clearInterval(guardTimer); } catch (err) { /* ignore */ }
          if (themeChangeDisposer) {
            try { themeChangeDisposer(); } catch (err) { /* ignore */ }
            themeChangeDisposer = null;
          }
          try { disposeSkinLayer(); } catch (err) { /* ignore */ }
          // Restore the theme-service method wrapped by the guard, but only
          // while it is still ours (another plugin may have wrapped it later).
          if (wrapsThemeService && typeof wrappedSetTheme === 'function'
            && themeService && themeService.setTheme === wrappedSetTheme) {
            try { delete themeService.setTheme; } catch (err) {
              try { themeService.setTheme = nativeSetTheme; } catch (_) { /* ignore */ }
            }
          }
          if (localeDisposer) {
            try { localeDisposer(); } catch (err) { /* ignore */ }
            localeDisposer = null;
          }
          for (const d of themeDisposers) {
            try { d(); } catch (err) { /* ignore */ }
          }
        };
      },
    };
  },
});
