# AssystNet · Marcador de Status 3.9.1 para Firefox e Chrome

Extensão Manifest V3, JavaScript/HTML/CSS puros, sem frameworks, bundlers ou dependências
de execução. Os dados ficam exclusivamente em `browser.storage.local`, no perfil do navegador.
Firefox e Chrome usam o mesmo código de dados, interface e fila. Os manifestos e downloads têm
adaptação por navegador. Veja [CHROME.md](CHROME.md) para atualizar a instalação Chrome.

## Várias tags por chamado

1. Na fila ou no caminho de navegação (breadcrumb) do chamado, use **+ Tag** para escolher
   outra etiqueta na lista do navegador. A opção **+ Criar tag…** abre o formulário de criação.
2. Para trocar ou retirar uma etiqueta, clique nela e escolha outra opção ou **Remover esta tag**.
   A extensão salva cada mudança na hora.
3. As etiquetas ficam lado a lado e dividem a largura da coluna **Referência**. Ao alargar
   a coluna, os nomes ganham espaço. Se a coluna for muito estreita, role os seletores na horizontal.

No painel da extensão, **Editar** abre o formulário no próprio painel com o nome selecionado.
Altere o nome ou a cor e clique em **Salvar alterações**. Em **Suas tags**, **Excluir** pede
confirmação no próprio painel e remove a tag de todos os chamados. Para retirá-la de um único
chamado, abra **Chamados marcados**, busque pelo número ou por qualquer tag e use **Remover tag**
ao lado dela. Em ambos os casos, as demais tags e os contatos ficam preservados.

O número ao lado de cada tag indica quantos chamados a usam. O total **com tag** conta cada
chamado uma única vez, mesmo se ele tiver várias tags.

## Autoria no Chrome

O popup e sua janela de transferência incluem o rodapé discreto “Desenvolvido por Spokey Dokey”.
O manifesto Chrome também declara esse autor. A construção inclui a autoria somente na edição
Chrome. A versão e o autor ficam em `chrome/metadata.json` e o estilo do rodapé em `chrome/branding.css`.

## Organização do popup

O painel começa pelas tags (lista, criação e chamados marcados), seguidas de backup e troca de
computador, relatório, limpeza automática e atualização opcional do AssystNet.

Com o markup Dijit fornecido, o clique automático usa o único input nativo valueNode associado
ao botão. O span visível é a alternativa quando esse input não está identificado com segurança;
nunca são acionados ambos. Não são usados IDs uniqName nem funções privadas do Dojo. O status
mostra tentativas automáticas e conclusões observadas desde o carregamento da página, sem
salvar contadores. A mudança precisa ser validada no AssystNet institucional.

## Tags criadas por cada operador

Novas instalações começam sem tags. Crie as suas no popup ou diretamente no seletor do chamado.
As tags e marcações já existentes são preservadas ao atualizar. Backups antigos recuperam somente
as definições legadas necessárias às suas marcações, além das tags explicitamente salvas.

## Planilha sem voltar à lista

Após uma conferência completa da fila, baixe o CSV de qualquer tela pelo popup da extensão.
A lista dos chamados abertos fica salva localmente com a data da conferência. O CSV traz uma
linha por chamado e usa as tags e caixas atuais. A coluna **Tag** contém todos os nomes
separados por ` · ` (por exemplo, `Urgente · Aguardando`) ou **Sem tag**.
A Página Inicial também permite a conferência automática do painel “Chamados Atribuídos a mim”.
O popup e o nome do CSV indicam a data da fila; mudanças posteriores no servidor requerem nova
conferência. Sem fila salva, a exportação tenta ler a fila visível em uma das duas telas.
Importar JSON ou desfazer uma limpeza invalida essa lista e exige nova conferência.
Veja [QUEUE_REPORT.md](QUEUE_REPORT.md).

Os mesmos recursos estão habilitados nos ambientes interno e externo:
- http://cati.tj.ce.gov.br/assystnet/
- https://cati.tjce.jus.br/assystnet/

No mesmo perfil/navegador, ambos usam as mesmas marcações. Entre computadores ou navegadores,
transfira o backup JSON; a fila conferida deve ser lida novamente no destino.

## Seleção não pausa a atualização

Selecionar texto, marcar linhas ou manter foco em seletores checkbox/radio não pausa mais
os cliques automáticos. A extensão não consulta a seleção de texto nem usa classes/atributos
de seleção das linhas para decidir atualizar. Ela não desmarca nem limpa a seleção.
O próprio AssystNet pode refazer a tabela e desfazer essa seleção ao atualizar.

Permanecem as pausas por edição de campos, menus/diálogos abertos, gravação de marcações,
carregamento e conferência da fila. Botões e checkboxes focados não são tratados como texto
em edição. As regras de segurança da limpeza da fila são independentes e permanecem iguais.

## Proteções da atualização automática mantidas

Menus Dojo fechados e guardados fora da tela não são mais tratados como abertos. A conclusão
reconhece a animação de Standby por display/opacity, inclusive sem alteração dos chamados.
A animação não reinicia o temporizador de segurança; a atualização manual também protege
leituras da fila quando o agendamento automático está desligado.

O popup mostra o estado da atualização. **Verificar funcionamento** consulta a aba de origem,
sem atualizar o AssystNet. Indica espera, carregamento, campo em edição, menu/diálogo aberto, leitura da
fila ou código ainda não carregado. Após instalar esta atualização, recarregue a aba pelo
navegador (F5/Ctrl+R), uma vez; o botão nativo do AssystNet não recarrega os scripts da extensão.

## Atualizar os dados no AssystNet

O novo módulo autoRefresh.js aciona somente os botões nativos das duas telas fornecidas:
Página Inicial (#homepage), dentro do painel “Chamados Atribuídos a mim”, e fila própria
(#eventMonitor/4). O recurso é opcional e começa desligado, com intervalo padrão de um minuto.
Há opções de 30 segundos, 1, 2 e 5 minutos, e segundo plano desligado por padrão.
Ele não recarrega a página, não reproduz requisições internas e não altera chamados.
As preferências ficam no perfil em browser.storage.local, separadas do backup de chamados.

Há pausas para edição, menus/diálogos, carregamento e varredura da fila, um único temporizador por
controlador e nenhum observer adicional. Sem confirmação observável de término, não são
repetidos cliques. Consulte AUTO_REFRESH.md para seletores, limites e validação real necessária.
A atualização dos dados pelo botão nativo e a limpeza das marcações locais são opções distintas.

## Marcações em qualquer página de chamado

O seletor de tags e as quatro caixas de contato aparecem na fila e no breadcrumb da página individual.
A referência completa da rota `#events/` precisa coincidir com um breadcrumb visível e único.
O índice do breadcrumb pode variar: Página Inicial, fila, busca e links diretos usam a mesma
referência. `eventType` e `currentIndex` não identificam o chamado. Prefixos R/S são preservados.
Controles antigos são bloqueados durante a navegação e recriados para o chamado correto.

## Contatos livres

As quatro caixas são independentes: qualquer uma pode ser marcada ou desmarcada sem confirmação.
Não há bloqueio por datas, intervalo entre contatos, dias úteis, feriados ou resposta informada.
Cada marcação recebe a data local atual. A data pode não ser a do contato real, que deve ser
conferido no histórico do AssystNet. Datas e dias corridos ficam nos detalhes/tooltip, com uma
referência informativa de sete dias. A extensão não autoriza nem realiza encerramentos.
Informar resposta mantém as marcações; limpar o acompanhamento inteiro ainda pede confirmação.

## Limpeza automática da fila

Ao abrir/atualizar o painel próprio na Página Inicial `#homepage` ou a fila `#eventMonitor/4`, a extensão tenta duas varreduras completas
do dgrid, conferindo referências únicas, contador, nome da fila, filtros e estabilidade da página.
Os dois resultados precisam coincidir, e o contexto é verificado novamente antes da gravação.
São removidos os vínculos de tags e os contatos de chamados ausentes. As definições das tags
permanecem. A comparação usa todos os chamados da fila, inclusive um resolvido que ainda esteja
listado; o CSV continua incluindo somente os abertos.

Buscas preenchidas, filtros detectados, carregamento, outras filas, contagens incompletas ou
mudanças de página impedem a limpeza. Uma fila vazia nunca apaga tudo automaticamente:
use **Conferir e limpar agora** e confirme a leitura vazia. A identificação dos filtros depende
do DOM institucional; se o AssystNet alterar esses controles, valide antes de retomar a limpeza.
Não se consulta a API privada do sistema nem se força uma atualização de dados do servidor.
A fila deve estar atualizada no próprio AssystNet, sem filtros. Fora dessas duas telas não há limpeza.

O popup mostra a quantidade de registros com tag separada do total da última fila conferida.
A limpeza automática pode ser pausada. Antes de remover registros, é salva uma única cópia de
recuperação na mesma gravação dos dados novos. **Desfazer a última limpeza e pausar** recupera
registros removidos que ainda não foram alterados, sem sobrescrever edições posteriores, e
desliga a limpeza até o operador reativá-la. Uma nova limpeza com remoções substitui a cópia.
Também é possível baixar essa cópia como JSON. O backup normal contém apenas os dados atuais.
Marcar um chamado fora da fila continua possível; a próxima limpeza poderá remover esse registro.

## Atualização e troca de computador

Mantenha o ID Firefox `assyst-status-tagger@tjce.local` e atualize sem desinstalar.
Fechar uma instalação permanente mantém os dados no mesmo perfil. Salve um JSON antes de
atualizar, remover a extensão, mudar de perfil ou trocar de computador. Instalações temporárias
não substituem uma instalação permanente assinada pela Mozilla.

A atualização migra os dados locais para o esquema 4 e preserva tags, tentativas e datas.
A extensão aceita backups sem versão e versões 1 a 4. Ao salvar um backup JSON, o formato
depende das marcações existentes e vale para ambos os navegadores.

| Tags por chamado | Formato salvo | Versão mínima no destino |
| --- | --- | --- |
| Todos com no máximo uma tag | JSON v3 | 3.6.0 |
| Pelo menos um com várias tags | JSON v4 | 3.9.0 |

Os dois formatos preservam as posições das quatro caixas. As preferências locais e as cópias
de recuperação ficam fora do backup normal. Na janela de transferência, confira a prévia.
**Mesclar** mantém os registros locais sem conflito. Quando o mesmo chamado aparece nos dois
conjuntos de marcações, a lista de tags do arquivo substitui a lista local. O mesmo critério vale
para definições de tags com o mesmo ID e para históricos de contato. Um backup antigo sem contatos
preserva os contatos locais ao mesclar. **Substituir** troca todos os dados locais de tags,
marcações e contatos pelos do arquivo e exige confirmação.

## Construção e validação

Veja [CONSTRUIR.md](CONSTRUIR.md), [VALIDACAO.md](VALIDACAO.md) e [PUBLICAR.md](PUBLICAR.md).
Python 3.12+ constrói pacotes reproduzíveis. Node 24 roda os testes de dados e background sem dependências extras.
Ferramentas de revisão como jsdom, Playwright e web-ext ficam fora da extensão.

Há um único MutationObserver, com agrupamento por frame e exclusão da UI própria.
A sincronização usa esse observer, debounce, limite de frequência e restauração da rolagem.
Não há acesso ao armazenamento dentro do callback do observer. Gravações são serializadas no
background; a UI de tags e caixas é otimista e reverte se houver erro.

Permissões Firefox: storage, downloads e somente os dois hosts AssystNet declarados no manifesto.
Não há código remoto, telemetria, sincronização automática entre computadores ou envio de dados
a terceiros. A integração institucional real ainda precisa ser testada no Firefox e no Chrome da equipe.
