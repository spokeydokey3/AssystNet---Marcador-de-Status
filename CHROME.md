# AssystNet para Chrome — 3.9.0

Esta é uma extensão Manifest V3 para Chrome desktop 116 ou posterior. Usa os mesmos
dados, tags, quatro tentativas de contato, interface e relatórios da versão Firefox.
É desenvolvida no mesmo projeto, com pacote e manifesto específicos para cada navegador.

## Assinatura de autoria

O rodapé do popup e da janela de transferência mostra “Desenvolvido por Spokey Dokey”, em
11px e cinza discreto. O manifesto também declara Spokey Dokey como autor. A versão e o autor
da edição Chrome ficam em `chrome/metadata.json` e o estilo do rodapé em `chrome/branding.css`.

## Instalar para testar

1. Baixe e extraia `AssystNet-3.9.0-chrome.zip` em uma pasta permanente.
2. Abra `chrome://extensions` e ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta extraída que contém `manifest.json`.
4. No menu de extensões, fixe o ícone do AssystNet se desejar.
5. Recarregue a página do AssystNet e teste as marcações na fila e na página individual.

Esse modo não exige iniciar um programa auxiliar. A instalação permanece no perfil ao
fechar o Chrome. Mantenha a pasta extraída; não use uma pasta temporária nem remova a extensão.
Para atualizar durante os testes, substitua os arquivos na mesma pasta e use **Recarregar**
no cartão da extensão. Não remova a instalação anterior nem carregue a atualização de outra
pasta como uma extensão diferente: o ID da instalação sem compactação depende da pasta.
Exporte um backup JSON antes de atualizar e recarregue todas as abas do AssystNet depois.
Em computadores administrados, a política do Chrome pode restringir o modo do desenvolvedor;
nesse caso a distribuição precisa ser combinada com a TI.

## Usar várias tags

Na fila ou ao lado da referência do chamado no caminho de navegação (breadcrumb), clique em
**+ Tag** ou nas tags aplicadas. Se ainda não houver tags, crie a primeira. Marque ou desmarque
tags na lista. A extensão salva cada mudança imediatamente. **+ Criar tag** acrescenta outra ao
chamado. **Concluir** fecha a lista.

No painel, **Editar** exibe o formulário com o nome selecionado. Use **Salvar alterações** para
atualizar o nome e a cor. **Excluir** pede confirmação no próprio painel antes de apagar a tag
de todos os chamados. Para retirar a tag de apenas um chamado, localize-o em **Chamados marcados**
pelo número ou por uma das tags e use **Remover tag**. As demais tags e os contatos permanecem.

## Levar os dados do Firefox

1. Para transferir várias tags por chamado, mantenha **Firefox e Chrome na versão 3.9.0 ou posterior**.
   No navegador de origem, use **Salvar backup JSON** e confira o download.
2. No Chrome, abra a extensão e **Importar backup JSON**. Uma janela de transferência será aberta.
3. Nessa janela, escolha o JSON, confira a prévia e confirme **Mesclar** ou **Substituir**.
   Ao mesclar, as marcações importadas prevalecem por chamado. Se o mesmo chamado já tem tags,
   o conjunto importado substitui o local. **Substituir** troca todos os registros pelos do arquivo.
4. Confira alguns chamados, tags e tentativas antes de abandonar o perfil anterior.

JSON é o formato de restauração. CSV é o relatório da última fila conferida, cuja data aparece no popup e no nome do arquivo. Os dois navegadores e os
diferentes computadores têm armazenamentos separados; não há sincronização automática.
A extensão migra o armazenamento local para o esquema 4. O JSON preserva as posições das quatro
caixas, tags, cores, referências completas e datas. Backups antigos continuam aceitos. Com até
uma tag por chamado, a exportação usa JSON v3 e requer a versão 3.6.0 ou posterior no destino.
Com várias tags em algum chamado, usa JSON v4 e requer a versão 3.9.0 ou posterior no destino.
As preferências e as cópias de recuperação ficam no perfil. Para levar a cópia anterior à limpeza,
baixe-a pelo botão específico. O CSV usa UTF-8/BOM, ponto e vírgula e datas de marcação.
Dados ficam em `browser.storage.local`, que a adaptação Chrome direciona somente a
`chrome.storage.local`. Fechar o navegador não os apaga. Remover a extensão ou o perfil
pode apagá-los. Continuem exportando o JSON ao trocar de computador.

## Testes operacionais sugeridos

- Criar duas tags, incluindo uma com acentos, e aplicar ambas ao mesmo chamado na fila.
- Conferir as duas na página do chamado. Desmarcar uma e conferir a outra e os contatos.
- Editar nome e cor no painel. Cancelar uma exclusão e depois confirmar a exclusão de uma tag de teste.
- Marcar/desmarcar qualquer caixa de contato sem confirmação, incluindo posições intermediárias.
- Abrir o chamado por `#events/2142782` e por uma referência com prefixo, como `#events/R2478233`.
- Navegar entre chamados e rolar a fila; a marcação deve permanecer ligada ao número correto.
- Exportar/importar JSON entre Chrome e Firefox, conferindo as marcações.
- Conferir a fila completa na Página Inicial ou em “Chamados atribuídos a mim” e baixar CSV
  de qualquer tela. Somente abertos da conferência devem aparecer, com marcações atuais.
- Fechar completamente e reabrir o Chrome no mesmo perfil, conferindo os dados.
- Abrir uma referência pela Página Inicial e conferir os mesmos controles da fila.
- Conferir a limpeza da fila sem filtros, a recuperação da última limpeza e a pausa automática.

Cada marcação recebe a data atual, que pode não ser a data do contato real. Datas, dias corridos
e referência de sete dias são apenas informativos; não há bloqueio por intervalo, fins de
semana, feriados ou resposta informada. A extensão não autoriza nem realiza encerramentos.

## Popup e acionamento

Tags vêm primeiro, seguidas de backup, relatório, limpeza automática e atualização do AssystNet.
O input nativo valueNode do botão Dijit fornecido é acionado uma única vez quando identificado
sem ambiguidade; o span é a alternativa para outros markups. Permanecem as proteções de edição e loading. O status conta tentativas e conclusões observadas nesta sessão da página;
recarregar reinicia os contadores.

## Tags e planilha

Novas instalações começam sem tags; cada operador cria as suas. Atualizações preservam tags e
marcações existentes. Depois da conferência automática, o CSV pode ser baixado de qualquer tela,
sem reabrir a fila. A lista salva contém os chamados abertos da conferência, incluindo “Sem tag”;
as marcações são lidas no momento do download. Há uma linha por chamado. Todas as tags aparecem
na coluna **Tag**, separadas por ` · `. O popup e o nome do arquivo indicam a data da
lista. Alterações posteriores no servidor exigem nova conferência. A lista não viaja no JSON e
é invalidada ao importar JSON ou desfazer limpeza. Ambos os hosts do manifesto usam os mesmos
recursos e dados no mesmo perfil. Veja QUEUE_REPORT.md.

## Seleções não bloqueiam a atualização

Texto selecionado, linhas marcadas e foco em checkbox/radio não pausam a atualização.
A extensão não limpa a seleção; o refresh nativo pode desfazê-la ao recriar a tabela.
Continuam as pausas de edição de campos, menus/diálogos abertos, gravações, loading e leitura
da fila. As proteções da limpeza e do CSV continuam iguais.

## Correção de agendamento mantida

A extensão reconhece o fim da animação de Standby mesmo sem mudança de dados e ignora menus
Dojo estacionados fora da tela. A leitura da fila aguarda atualizações manuais e automáticas.
O popup mostra o estado da atualização; **Verificar funcionamento** consulta sem clicar no
AssystNet. Recarregue a aba pelo navegador uma vez após atualizar, para carregar o código novo.

## Atualização automática da lista

Ative “Acionar automaticamente o botão Atualizar” no popup e escolha
30 segundos, 1, 2 ou 5 minutos. O padrão é desligado, um minuto, sem segundo plano.
O recurso usa os botões nativos da Página Inicial e da fila própria, sem recarregar a página.
São adiados cliques durante edição, menus/diálogos, carregamento, gravação ou conferência da fila.
Se o término não for observado, novas tentativas automáticas são pausadas.
Veja AUTO_REFRESH.md para testar o comportamento nativo, os filtros e a sessão autenticada.
As preferências de atualização são locais e ficam fora do backup JSON.

## Limpeza da fila

Está ativada por padrão ao abrir/atualizar o painel próprio na Página Inicial (#homepage)
ou “Chamados atribuídos a mim” na rota #eventMonitor/4. Outros painéis são ignorados.
São exigidas duas leituras completas da grade e uma nova verificação do contexto. Filtros
detectados, carregamento, outra fila ou leitura incompleta impedem exclusões. Somente vínculos
de tags e contatos de chamados ausentes são removidos; as definições das tags permanecem.
Uma fila vazia exige confirmação manual. O popup separa o total da última fila conferida
do número de registros com tag. A cópia anterior à última limpeza permite recuperar registros;
desfazer pausa a limpeza para evitar apagá-los novamente. Uma nova limpeza com remoções
substitui essa cópia. Confira o comportamento no AssystNet real antes de distribuir à equipe.

## Publicar para a equipe

Depois de testar no ambiente real, envie `AssystNet-3.9.0-chrome.zip` como atualização no mesmo cadastro da Chrome Web Store.
O ZIP já contém o manifesto e os arquivos de execução na raiz. A listagem, imagens, justificativas
das permissões e declarações de privacidade são preenchidas no painel; esta entrega não publica na loja.
Após a instalação da loja, as atualizações da mesma extensão mantêm o ID e o armazenamento.
A passagem da instalação de teste para a instalação da loja pode mudar o ID: transfira os dados
por JSON antes de remover a instalação anterior.

Permissões: `storage` para os dados locais, `downloads` para JSON/CSV e `offscreen` para criar
os arquivos localmente quando o serviço de segundo plano do Chrome não tem acesso a URLs Blob.
O documento auxiliar é fechado depois que seus downloads terminam ou são cancelados.
Não há telemetria, código remoto, envio de chamados para terceiros ou permissões para outros sites.
O acesso está restrito aos dois endereços AssystNet já usados pela equipe.

## Construir

```sh
python3 build.py --browser chrome
```

O resultado é `releases/AssystNet-3.9.0-chrome.zip`. Veja `CONSTRUIR.md` para todos os comandos,
requisitos e verificações de reprodução. O arquivo `AssystNet-3.9.0-fontes.zip` contém o código
compartilhado e os adaptadores dos dois navegadores.
