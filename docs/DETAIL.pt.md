# DSH UI Enhancement — 1.6.0

Autor: shuoli-roy · Repositório: https://github.com/shuoli-roy/dsh-ui-enhancement · Licença: MIT

DSH UI Enhancement é um plug-in do DeepSeek Harness para personalização da interface e um companheiro de desktop: um estúdio de temas para paletas VS Code, JetBrains e Zed, o DSH Pet com sons de notificação, a tinta e decoração de baleia integradas na página inicial, o interruptor de WSL file links e atualizações nativas do GitHub. É baseado no dsh-vscode-themes2 de zxbc.

## Instalação

1. Abra **Plugins → Add plugin** na barra lateral esquerda.
2. Recomendado: adicione o endereço Git fixado em um commit completo de 40 caracteres:
   `git+https://github.com/shuoli-roy/dsh-ui-enhancement.git#<commit completo de 40 caracteres>`
   As páginas de versões do repositório trazem o endereço com o SHA completo real.
3. Você também pode baixar o `.tgz` em **Releases** e instalá-lo pela mesma entrada. Cópias instaladas por Git permitem atualização com um clique na página do plug-in; cópias `.tgz` e de Release precisam ser atualizadas manualmente.

A versão anterior 1.5.1 usa o antigo hub Settings → configurações de plug-ins e o mesmo nome de pacote. Antes de substituí-la por 1.6.0, conclua o trabalho ativo e faça backup do seu perfil do DSH. Não mantenha duas cópias do pacote habilitadas ao mesmo tempo. As preferências existentes de tema, pet, som e diagnóstico mantêm suas chaves de armazenamento `dsh.vscodeThemes.*` e `dsh.uiEnhancement.*`; temas instalados anteriormente continuam aparecendo em Imported. Substituições no perfil que citam a antiga seção de configurações ou o nome antigo do módulo podem precisar de revisão frente ao novo registro na página Plugins. Não é uma migração de configuração com um clique garantida.

## Configurações e recursos

Abra **Plugins → DSH UI Enhancement** na barra lateral. Não há uma página de diálogo Settings separada: a aba **Settings** da página do pacote contém o painel principal, e a ação **Configure** da linha de componente `ui-enhancement` abre o mesmo painel de temas e pet. A página do plug-in contém o painel de atualização, o estúdio de temas, as configurações de pet e sons e o painel de WSL file links. A antiga entrada Settings → configurações de plug-ins não é mais usada.

- **Estúdio de temas:** paletas VS Code, JetBrains e Zed integradas e importadas localmente, com visualização ao vivo, aplicação com um clique e seleção persistente. Importe JSON de temas do VS Code, `*.theme.json` / `*.icls` do JetBrains e JSON de temas do Zed. O estúdio é somente local: a antiga ponte do VS Code Marketplace e suas verificações de atualização foram removidas; paletas instaladas anteriormente ainda aparecem em Imported, e listas legadas de favoritos/removidos permanecem intactas, mas não são mais lidas.
- **DSH Pet e sons:** uma baleia pixelada de cinco estados que reflete a atividade das sessões, com posicionamento arrastável, tamanho configurável, lado do balão e sons de atenção/conclusão entre 28 sons de código aberto integrados. A janela companheira opcional transparente e sempre visível do Windows (WebView2) mostra o mesmo pet quando o DSH está minimizado ou sem foco; requer um host Windows. A tinta e a decoração de baleia integradas na página inicial são mantidas.
- **WSL file links:** no Windows Desktop este interruptor fica ativado por padrão, e Ubuntu é a distribuição padrão quando a sessão não revela uma; tanto o interruptor quanto a distribuição podem ser alterados aqui. Somente para sessões WSL (um workspace UNC, o preset `standard-wsl` ou o preset `relay-codex`), ele mapeia caminhos Linux absolutos em links de arquivos de Markdown e ferramentas de `/home/...`, `/root/...` e similares para `//wsl.localhost/<distro>/...`, e `/mnt/c/...` para `C:/...`, para que a visualização do DSH no Windows possa lê-los. Caminhos relativos, caminhos UNC existentes e caminhos de unidade do Windows não são reescritos, e caminhos inseguros permanecem inalterados. Desativar o interruptor restaura o comportamento original do DSH. Abas de visualização antigas que falharam precisam ser reabertas clicando no link novamente. Ele corrige apenas a visualização/abertura de arquivos; não altera gravações, leituras da API de imagens ou caminhos de "abrir no aplicativo". Não é uma caixa de segurança; abra apenas links confiáveis. Aplica-se apenas no Windows Desktop.

## Atualizações

A página do plug-in lê as tags públicas do GitHub deste repositório e mostra a versão atual e a última versão publicada. **Verificar novamente** atualiza a verificação. Quando há uma versão estável mais recente e o DSH informa que esta cópia veio do repositório Git esperado, aparece **Atualizar para vX**. O gerenciador de plug-ins nativo do DSH desativa brevemente o plug-in, remove a cópia antiga, instala a especificação Git fixada no commit e restaura a versão anterior se a instalação falhar. Reinicie o DSH se o painel disser que é necessário e aguarde a conclusão do trabalho ativo.

Os resultados da verificação ficam em cache por cerca de uma hora. Erros de rede, limites, tags ausentes e respostas inválidas são relatados no painel; uma verificação em cache ou malsucedida não prova que o plug-in está atualizado. Em cópias `.tgz`, de tag ou outras, baixe o novo arquivo em **Releases** e substitua o pacote pelo gerenciador de plug-ins do DSH. Não edite o perfil manualmente e não exclua módulos instalados.

## Compatibilidade e segurança

- Destina-se a DSH `^0.4.0-rc.1` com cliente React 19; a janela companheira nativa opcional e o interruptor WSL file links requerem um host Windows com WSL2. O plug-in tem uma metade cliente de perfil web e uma metade host para a janela do pet.
- Desativar o plug-in remove sua página Plugins, os recursos de tema/pet e o mapeamento de links WSL sem alterar os dados salvos de tema, pet ou temas importados. Os temas são somente locais; nenhuma instalação, pesquisa ou atualização remota de tema de marketplace é realizada.
- WSL file links não é uma fronteira de segurança. Ele altera o endereço que o DSH usa para abrir um link de arquivo para visualização no Windows somente em sessões WSL; gravações, leituras da API de imagens e outros desvios estão fora do escopo. Abra apenas links e arquivos confiáveis.
- A janela companheira do Windows do pet é de melhor esforço: uma falha de compilação ou inicialização nunca afeta o próprio DeepSeek Harness.

## Créditos

Baseado no dsh-vscode-themes2 de zxbc (MIT); o aviso original de copyright e licença MIT é mantido. As atribuições de temas e sons integrados são mantidas no pacote. A classificação do estado de atualização e a comparação de versões foram adaptadas do DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Autor: shuoli-roy.
