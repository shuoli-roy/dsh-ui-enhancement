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
export { createGithubUpdaterToolkit };
