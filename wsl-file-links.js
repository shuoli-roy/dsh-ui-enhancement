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
export { createWslFileLinksToolkit };
