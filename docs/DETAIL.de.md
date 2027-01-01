# DSH UI Enhancement — 1.6.0

Autor: shuoli-roy · Repository: https://github.com/shuoli-roy/dsh-ui-enhancement · Lizenz: MIT

DSH UI Enhancement ist ein DeepSeek-Harness-Plugin für Oberflächenanpassung und einen Desktop-Begleiter: ein Theme-Studio für VS-Code-, JetBrains- und Zed-Paletten, das DSH-Pet mit Benachrichtigungstönen, die integrierte Wal-Tinte und -Dekoration der Startseite, den Schalter für WSL-Dateilinks und native GitHub-Updates. Es basiert auf zxbc's dsh-vscode-themes2.

## Installation

1. Öffne links in der Seitenleiste **Plugins → Add plugin**.
2. Empfohlen: Füge die Git-Adresse mit Fixierung auf einen vollständigen 40-stelligen Commit hinzu:
   `git+https://github.com/shuoli-roy/dsh-ui-enhancement.git#<vollständiger 40-stelliger Commit>`
   Die Release-Seiten des Repositorys nennen die Adresse mit dem tatsächlichen vollständigen Commit-SHA.
3. Alternativ lädst du die `.tgz` unter **Releases** herunter und installierst sie über denselben Einstieg. Git-Kopien lassen sich auf der Plugin-Seite mit einem Klick aktualisieren; `.tgz`- und Release-Kopien müssen manuell aktualisiert werden.

Die vorherige Version 1.5.1 verwendet den alten Einstieg „Settings → Plugin settings“ und denselben Paketnamen. Beende vor dem Ersetzen durch 1.6.0 aktive Arbeit und sichere dein DSH-Profil. Aktiviere nicht zwei Kopien des Bundles gleichzeitig. Vorhandene Theme-, Pet-, Ton- und Diagnoseeinstellungen behalten ihre Speicherschlüssel `dsh.vscodeThemes.*` und `dsh.uiEnhancement.*`; zuvor installierte Themes erscheinen weiterhin unter Imported. Profil-Overrides, die die alte Settings-Section oder den alten Modulnamen nennen, müssen möglicherweise gegen die neue Registrierung auf der Plugins-Seite geprüft werden. Dies ist keine garantierte Ein-Klick-Migration der Konfiguration.

## Einstellungen und Funktionen

Öffne links **Plugins → DSH UI Enhancement**. Es gibt keine separate Settings-Dialogseite: Der **Settings**-Tab der Bundle-Seite enthält das Hauptpanel, und **Configure** in der Komponentenzeile `ui-enhancement` öffnet dasselbe Theme- und Pet-Panel. Die Plugin-Seite enthält das Update-Panel, das Theme-Studio, Pet- und Toneinstellungen sowie das Panel für WSL-Dateilinks. Der alte Einstieg „Settings → Plugin settings“ wird nicht mehr verwendet.

- **Theme-Studio:** gebündelte und lokal importierte VS-Code-, JetBrains- und Zed-Paletten mit Live-Vorschau, Ein-Klick-Anwendung und dauerhafter Auswahl. Importiere VS-Code-Theme-JSON, JetBrains `*.theme.json` / `*.icls` und Zed-Theme-JSON. Das Studio ist rein lokal: Die alte VS-Code-Marketplace-Brücke und ihre Update-Prüfungen wurden entfernt; früher installierte Paletten erscheinen weiterhin unter Imported, alte Favoriten-/Entfernt-Listen bleiben unberührt, werden aber nicht mehr gelesen.
- **DSH Pet und Töne:** ein fünfstufiger Pixelwal, der die Sitzungsaktivität widerspiegelt, mit verschiebbarer Platzierung, konfigurierbarer Größe, Bubbleseite und Aufmerksamkeits-/Abschlusstönen aus 28 gebündelten Open-Source-Klängen. Das optionale transparente, immer sichtbare Windows-Begleitfenster (WebView2) zeigt dasselbe Pet, wenn DSH minimiert oder nicht im Vordergrund ist; es erfordert einen Windows-Host. Die integrierte Wal-Tinte und -Dekoration der Startseite bleiben erhalten.
- **WSL-Dateilinks:** Unter Windows Desktop ist dieser Schalter standardmäßig aktiv; Ubuntu ist die Standarddistribution, wenn die Sitzung keine nennt; Schalter und Distribution lassen sich hier ändern. Nur für WSL-Sitzungen (ein UNC-Workspace, das Preset `standard-wsl` oder das Preset `relay-codex`) ordnet er absolute Linux-Pfade in Markdown- und Tool-Dateilinks von `/home/...`, `/root/...` und Ähnlichem `//wsl.localhost/<distro>/...` und `/mnt/c/...` `C:/...` zu, damit die Windows-DSH-Vorschau sie lesen kann. Relative Pfade, vorhandene UNC-Pfade und Windows-Laufwerkpfade werden nicht umgeschrieben; unsichere Pfade bleiben unverändert. Das Ausschalten stellt das ursprüngliche DSH-Verhalten wieder her. Früher fehlgeschlagene Vorschau-Tabs müssen durch erneutes Klicken auf den Link geöffnet werden. Es behebt nur Dateivorschau/Öffnen; Schreibzugriffe, Bild-API-Lesezugriffe oder „In App öffnen“-Wege werden nicht verändert. Es ist keine Sicherheits-Sandbox; öffne nur vertrauenswürdige Links. Es gilt nur unter Windows Desktop.

## Updates

Die Plugin-Seite liest die öffentlichen GitHub-Tags dieses Repositorys und zeigt die aktuelle Version sowie den neuesten Release. **Erneut prüfen** startet die Prüfung neu. Gibt es einen neueren stabilen Release und meldet DSH, dass diese Kopie aus dem erwarteten Git-Repository stammt, erscheint **Auf vX aktualisieren**. Der native Plugin-Manager von DSH deaktiviert das Plugin kurz, entfernt die alte Kopie, installiert die commit-gebundene Git-Angabe und stellt die vorherige Version wieder her, wenn die Installation scheitert. Starte DSH neu, wenn das Panel dazu auffordert, und warte, bis aktive Arbeit beendet ist.

Prüfergebnisse werden etwa eine Stunde lang zwischengespeichert. Netzwerkfehler, Limits, fehlende Tags und ungültige Antworten werden im Panel gemeldet; eine zwischengespeicherte oder fehlgeschlagene Prüfung ist kein Beleg dafür, dass das Plugin aktuell ist. Bei `.tgz`-, Tag- oder anderen Kopien lädst du das neue Archiv unter **Releases** herunter und ersetzt das Bundle über den DSH-Plugin-Manager. Bearbeite das Profil nicht von Hand und lösche keine installierten Module.

## Kompatibilitäts- und Sicherheitshinweise

- Zielt auf DSH `^0.4.0-rc.1` mit React-19-Client; das optionale native Begleitfenster und der WSL-Dateilinks-Schalter erfordern einen Windows-Host mit WSL2. Das Plugin hat eine Web-Profil-Client-Hälfte und eine Host-Hälfte für das Pet-Fenster.
- Das Deaktivieren entfernt die Plugins-Seite, Theme-/Pet-Funktionen und die WSL-Linkzuordnung, ohne gespeicherte Theme-, Pet- oder importierte Theme-Daten zu ändern. Themes sind rein lokal; es findet keine Marketplace-Installation, -Suche oder Remote-Theme-Aktualisierung statt.
- WSL-Dateilinks sind keine Sicherheitsgrenze. Sie ändern die Adresse, mit der DSH einen Dateilink auf Windows zur Vorschau öffnet, nur in WSL-Sitzungen; Schreibzugriffe, Bild-API-Lesezugriffe und andere Umgehungswege liegen außerhalb des Umfangs. Öffne nur Links und Dateien, denen du vertraust.
- Das Windows-Begleitfenster des Pets arbeitet nach bestem Bemühen: Ein Kompilierungs- oder Startfehler beeinträchtigt DeepSeek Harness selbst nicht.

## Attribution

Basiert auf zxbc's dsh-vscode-themes2 (MIT); der ursprüngliche MIT-Copyright- und Lizenzhinweis bleibt erhalten. Attributionen für gebündelte Themes und Klänge bleiben im Paket erhalten. Klassifikation des Update-Zustands und Versionsvergleich sind aus DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao) adaptiert. Autor: shuoli-roy.
