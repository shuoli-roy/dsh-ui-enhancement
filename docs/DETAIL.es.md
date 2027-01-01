# DSH UI Enhancement — 1.6.0

Autor: shuoli-roy · Repositorio: https://github.com/shuoli-roy/dsh-ui-enhancement · Licencia: MIT

DSH UI Enhancement es un complemento de DeepSeek Harness para personalizar la interfaz y un compañero de escritorio: un estudio de temas para paletas de VS Code, JetBrains y Zed, la mascota DSH con sonidos de notificación, la tinta y decoración de ballena integradas en la página de inicio, el interruptor de WSL file links y actualizaciones nativas de GitHub. Está basado en dsh-vscode-themes2 de zxbc.

## Instalación

1. Abre **Plugins → Add plugin** en la barra lateral izquierda.
2. Recomendado: añade la dirección Git fijada a un commit completo de 40 caracteres:
   `git+https://github.com/shuoli-roy/dsh-ui-enhancement.git#<commit completo de 40 caracteres>`
   Las páginas de versiones del repositorio incluyen la dirección con el SHA completo real.
3. También puedes descargar el `.tgz` desde **Releases** e instalarlo por la misma entrada. Las copias de Git permiten actualizar con un clic desde la página del complemento; las copias `.tgz` y de Release deben actualizarse manualmente.

La versión anterior 1.5.1 usa el antiguo centro Settings → ajustes de complementos y el mismo nombre de paquete. Antes de sustituirla por 1.6.0, termina el trabajo activo y haz una copia de seguridad de tu perfil de DSH. No mantengas dos copias del paquete habilitadas a la vez. Las preferencias existentes de tema, mascota, sonido y diagnóstico conservan sus claves de almacenamiento `dsh.vscodeThemes.*` y `dsh.uiEnhancement.*`; los temas instalados anteriormente siguen apareciendo en Imported. Las sobrescrituras del perfil que citen la antigua sección de ajustes o el antiguo nombre de módulo pueden necesitar revisión frente al nuevo registro en la página Plugins. Esto no es una migración de configuración con un clic garantizada.

## Ajustes y funciones

Abre **Plugins → DSH UI Enhancement** en la barra lateral. No hay una página de diálogo Settings separada: la pestaña **Settings** de la página del paquete contiene el panel principal, y la acción **Configure** de la fila de componente `ui-enhancement` abre el mismo panel de temas y mascota. La página del complemento contiene el panel de actualización, el estudio de temas, los ajustes de mascota y sonido, y el panel de WSL file links. La antigua entrada Settings → ajustes de complementos ya no se utiliza.

- **Estudio de temas:** paletas de VS Code, JetBrains y Zed integradas e importadas localmente, con vista previa en vivo, aplicación con un clic y selección persistente. Importa JSON de temas de VS Code, `*.theme.json` / `*.icls` de JetBrains y JSON de temas de Zed. El estudio es solo local: el antiguo puente de VS Code Marketplace y sus comprobaciones de actualización se eliminaron; las paletas instaladas anteriormente siguen apareciendo en Imported, y las listas heredadas de favoritos/eliminados se dejan intactas pero ya no se leen.
- **Mascota DSH y sonidos:** una ballena pixelada de cinco estados que refleja la actividad de la sesión, con colocación arrastrable, tamaño configurable, lado de la burbuja y sonidos de atención/finalización de 28 sonidos de código abierto integrados. La ventana compañera opcional transparente y siempre visible de Windows (WebView2) muestra la misma mascota cuando DSH está minimizado o sin foco; requiere un host Windows. Se conservan la tinta y la decoración de ballena integradas en la página de inicio.
- **WSL file links:** en Windows Desktop este interruptor está activado de forma predeterminada y Ubuntu es la distribución predeterminada cuando la sesión no revela ninguna; tanto el interruptor como la distribución pueden cambiarse aquí. Solo para sesiones WSL (un espacio de trabajo UNC, el preset `standard-wsl` o el preset `relay-codex`), asigna rutas Linux absolutas en enlaces de archivos de Markdown y herramientas desde `/home/...`, `/root/...` y similares a `//wsl.localhost/<distro>/...`, y `/mnt/c/...` a `C:/...`, para que la vista previa de DSH en Windows pueda leerlas. Las rutas relativas, las rutas UNC existentes y las rutas de unidad de Windows no se reescriben, y las rutas no seguras se dejan sin cambios. Desactivar el interruptor restaura el comportamiento original de DSH. Las pestañas de vista previa antiguas que fallaron deben volver a abrirse haciendo clic en el enlace. Solo corrige la vista previa/apertura de archivos; no modifica escrituras, lecturas de la API de imágenes ni rutas de «abrir en la aplicación». No es una caja de seguridad; abre solo enlaces de confianza. Solo se aplica en Windows Desktop.

## Actualizaciones

La página del complemento lee las etiquetas públicas de GitHub de este repositorio y muestra la versión actual y la última versión publicada. **Volver a comprobar** actualiza la comprobación. Si existe una versión estable más reciente y DSH indica que esta copia procede del repositorio Git esperado, aparece **Actualizar a vX**. El gestor de complementos nativo de DSH desactiva brevemente el complemento, quita la copia anterior, instala la especificación Git fijada al commit y restaura la versión anterior si falla la instalación. Reinicia DSH si el panel indica que es necesario y espera a que termine el trabajo activo.

Los resultados de la comprobación se guardan en caché durante aproximadamente una hora. Los errores de red, los límites, las etiquetas ausentes y las respuestas no válidas se informan en el panel; una comprobación en caché o fallida no demuestra que el complemento esté actualizado. En copias `.tgz`, de etiqueta u otras, descarga el nuevo archivo desde **Releases** y sustituye el paquete mediante el gestor de complementos de DSH. No edites el perfil a mano ni elimines módulos instalados.

## Compatibilidad y seguridad

- Destinado a DSH `^0.4.0-rc.1` con cliente React 19; la ventana compañera nativa opcional y el interruptor WSL file links requieren un host Windows con WSL2. El complemento tiene una mitad cliente de perfil web y una mitad host para la ventana de la mascota.
- Deshabilitar el complemento elimina su página Plugins, las funciones de temas/mascota y el mapeo de enlaces WSL sin cambiar los datos guardados de temas, mascota o temas importados. Los temas son solo locales; no se realiza instalación, búsqueda ni actualización remota de temas del mercado.
- WSL file links no es un límite de seguridad. Cambia la dirección que DSH usa para abrir un enlace de archivo para vista previa en Windows solo en sesiones WSL; las escrituras, las lecturas de la API de imágenes y otras vías no están incluidas. Abre solo enlaces y archivos de confianza.
- La ventana compañera de Windows de la mascota es de mejor esfuerzo: un fallo de compilación o inicio nunca afecta a DeepSeek Harness.

## Atribución

Basado en dsh-vscode-themes2 de zxbc (MIT); se conserva el aviso original de copyright y licencia MIT. Se conservan las atribuciones de temas y sonidos integrados en el paquete. La clasificación del estado de actualización y la comparación de versiones se adaptaron de DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Autor: shuoli-roy.
