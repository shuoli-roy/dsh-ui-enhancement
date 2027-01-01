# DSH UI Enhancement — 1.6.0

Auteur : shuoli-roy · Dépôt : https://github.com/shuoli-roy/dsh-ui-enhancement · Licence : MIT

DSH UI Enhancement est un plugin DeepSeek Harness de personnalisation de l’interface et de compagnon de bureau : un studio de thèmes pour les palettes VS Code, JetBrains et Zed, l’animal DSH avec ses sons de notification, l’encre et la décoration de baleine intégrées à l’accueil, l’interrupteur des liens de fichiers WSL et des mises à jour GitHub natives. Il est basé sur dsh-vscode-themes2 de zxbc.

## Installation

1. Ouvrez **Plugins → Add plugin** dans la barre latérale gauche.
2. Recommandé : ajoutez l’adresse Git épinglée à un commit complet de 40 caractères :
   `git+https://github.com/shuoli-roy/dsh-ui-enhancement.git#<commit complet de 40 caractères>`
   Les pages de versions du dépôt fournissent l’adresse avec le SHA complet réel.
3. Vous pouvez aussi télécharger le `.tgz` depuis **Releases** et l’installer par la même entrée. Les copies Git se mettent à jour en un clic depuis la page du plugin ; les copies `.tgz` et Release doivent être mises à jour manuellement.

La version précédente 1.5.1 utilise l’ancien hub Settings → réglages des plugins et le même nom de paquet. Avant de la remplacer par 1.6.0, terminez le travail actif et sauvegardez votre profil DSH. N’activez pas deux copies du bundle en même temps. Les préférences existantes de thème, d’animal, de son et de diagnostic conservent leurs clés de stockage `dsh.vscodeThemes.*` et `dsh.uiEnhancement.*` ; les thèmes installés précédemment apparaissent toujours sous Imported. Les surcharges de profil qui citent l’ancienne section de réglages ou l’ancien nom de module peuvent devoir être revues par rapport au nouvel enregistrement sur la page Plugins. Il ne s’agit pas d’une migration de configuration en un clic garantie.

## Réglages et fonctionnalités

Ouvrez **Plugins → DSH UI Enhancement** dans la barre latérale. Il n’y a pas de page de dialogue Settings distincte : l’onglet **Settings** de la page du bundle contient le panneau principal, et l’action **Configure** de la ligne de composant `ui-enhancement` ouvre le même panneau de thèmes et d’animal. La page du plugin contient le panneau de mise à jour, le studio de thèmes, les réglages de l’animal et des sons, et le panneau des liens de fichiers WSL. L’ancienne entrée Settings → réglages des plugins n’est plus utilisée.

- **Studio de thèmes :** palettes VS Code, JetBrains et Zed intégrées et importées localement, avec aperçu en direct, application en un clic et sélection persistante. Importez du JSON de thème VS Code, des fichiers JetBrains `*.theme.json` / `*.icls` et du JSON de thème Zed. Le studio est uniquement local : l’ancien pont VS Code Marketplace et ses vérifications de mise à jour ont été supprimés ; les palettes installées auparavant apparaissent toujours sous Imported, et les anciennes listes de favoris/supprimés restent intactes mais ne sont plus lues.
- **Animal DSH et sons :** une baleine pixelisée à cinq états qui reflète l’activité des sessions, avec placement par glisser-déposer, taille configurable, côté de la bulle et sons d’attention/fin parmi 28 sons open source intégrés. La fenêtre compagnon facultative transparente et toujours au premier plan de Windows (WebView2) affiche le même animal lorsque DSH est réduit ou sans focus ; elle nécessite un hôte Windows. L’encre et la décoration de baleine intégrées à l’accueil sont conservées.
- **Liens de fichiers WSL :** sous Windows Desktop, cet interrupteur est activé par défaut et Ubuntu est la distribution par défaut lorsque la session n’en révèle aucune ; l’interrupteur et la distribution peuvent être modifiés ici. Uniquement pour les sessions WSL (un espace de travail UNC, le preset `standard-wsl` ou le preset `relay-codex`), il associe les chemins Linux absolus des liens de fichiers Markdown et d’outils depuis `/home/...`, `/root/...` et similaires vers `//wsl.localhost/<distro>/...`, et `/mnt/c/...` vers `C:/...`, afin que l’aperçu DSH sous Windows puisse les lire. Les chemins relatifs, les chemins UNC existants et les chemins de lecteur Windows ne sont pas réécrits, et les chemins non sûrs sont laissés tels quels. Désactiver l’interrupteur restaure le comportement d’origine de DSH. Les anciens onglets d’aperçu en échec doivent être rouverts en cliquant à nouveau sur le lien. Il ne corrige que l’aperçu/l’ouverture de fichiers ; il ne modifie pas les écritures, les lectures de l’API d’images ni les chemins « ouvrir dans l’application ». Ce n’est pas un bac à sable de sécurité ; ouvrez uniquement des liens de confiance. Il s’applique uniquement sous Windows Desktop.

## Mises à jour

La page du plugin lit les tags GitHub publics de ce dépôt et affiche la version actuelle et la dernière version publiée. **Vérifier à nouveau** relance la vérification. Lorsqu’une version stable plus récente existe et que DSH indique que cette copie provient du dépôt Git attendu, **Mettre à jour vers vX** apparaît. Le gestionnaire de plugins natif de DSH désactive brièvement le plugin, supprime l’ancienne copie, installe la spécification Git épinglée au commit et restaure la version précédente si l’installation échoue. Redémarrez DSH si le panneau l’indique et attendez la fin du travail actif.

Les résultats de vérification sont mis en cache pendant environ une heure. Les erreurs réseau, limites, tags manquants et réponses invalides sont signalés dans le panneau ; une vérification en cache ou échouée ne prouve pas que le plugin est à jour. Pour les copies `.tgz`, de tag ou autres, téléchargez la nouvelle archive depuis **Releases** et remplacez le bundle via le gestionnaire de plugins DSH. Ne modifiez pas le profil à la main et ne supprimez pas les modules installés.

## Compatibilité et sécurité

- Cible DSH `^0.4.0-rc.1` avec un client React 19 ; la fenêtre compagnon native facultative et l’interrupteur des liens de fichiers WSL nécessitent un hôte Windows avec WSL2. Le plugin comporte une moitié client de profil web et une moitié hôte pour la fenêtre de l’animal.
- Désactiver le plugin retire sa page Plugins, les fonctions de thèmes/animal et le mappage des liens WSL sans modifier les données enregistrées de thèmes, d’animal ou de thèmes importés. Les thèmes sont uniquement locaux ; aucune installation, recherche ou mise à jour distante de thème via un marketplace n’est effectuée.
- Les liens de fichiers WSL ne sont pas une frontière de sécurité. Ils modifient l’adresse utilisée par DSH pour ouvrir un lien de fichier en aperçu sous Windows uniquement dans les sessions WSL ; les écritures, les lectures de l’API d’images et autres contournements sont hors périmètre. N’ouvrez que des liens et fichiers de confiance.
- La fenêtre compagnon Windows de l’animal fonctionne au mieux : un échec de compilation ou de lancement n’affecte jamais DeepSeek Harness lui-même.

## Attribution

Basé sur dsh-vscode-themes2 de zxbc (MIT) ; l’avis de copyright et de licence MIT d’origine est conservé. Les attributions des thèmes et sons intégrés sont conservées dans le paquet. La classification de l’état de mise à jour et la comparaison de versions sont adaptées de DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Auteur : shuoli-roy.
