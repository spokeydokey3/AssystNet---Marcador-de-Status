# Validação do AssystNet 3.9.1

## Painel nativo do Chrome

No Chrome 159, a versão 3.9.0 regravava as etiquetas em toda leitura. O Chrome devolvia
as propriedades das etiquetas em outra ordem, embora os valores fossem iguais. Com o painel
aberto e sem editar dados, a revisão subiu de 17 para 206 em 400 ms numa das reproduções.
Os botões eram recriados entre pressionar e soltar o mouse e o navegador não completava o clique.

Com o ZIP 3.9.1 carregado num perfil de teste, a revisão ficou estável. No painel real,
com área de 395 × 510 px, o formulário de edição e o botão de salvar ficaram visíveis.
Os testes editaram o nome, cancelaram uma exclusão e confirmaram outra. Também aplicaram
mudanças de marcação durante os cliques e conferiram a etiqueta restante.

## Lista nativa e largura da coluna

A lista do navegador abriu por clique no Chrome. O teclado acrescentou uma terceira etiqueta
e Esc fechou a lista, preservando as marcações. Ao aumentar a coluna, as três etiquetas e os
contatos ficaram visíveis e os nomes couberam por inteiro, sem recarregar. Retirar uma etiqueta
pelo detalhe preservou as outras após recarregar a fila.

No Firefox ESR 153.8.0, o ZIP original passou na instalação temporária e nos testes de edição
e exclusão no painel nativo. Num perfil atualizado da 3.8.4, a fila já marcada manteve a tag
e o contato. Foram verificadas três tags, a largura da coluna e a remoção de uma etiqueta.
Os testes de fila foram feitos com cópias restritas a uma página de teste local
nos dois navegadores. O AssystNet institucional ainda precisa ser validado.
O `web-ext lint` 10.8.0 verificou o pacote Firefox sem erros, avisos ou notificações.

## Histórico da 3.9.0

A base foi o commit `7622e08` da branch `codex/chrome-credit-3.8.5`, com Chrome 3.8.5 e Firefox 3.8.4.

## Edição e exclusão

Com oito tags e painel de 380 × 600 px no Chromium, a versão 3.8.5 abria o editor com
**Salvar alterações** abaixo da área visível. Na 3.9.0, **Editar** exibe o formulário inteiro
e seleciona o nome. Os testes verificaram mudança de nome e cor, cancelamento e exclusão
confirmada no painel, sem depender de `window.confirm`.

No Firefox ESR 153.8.0, a instalação temporária do ZIP original permitiu testar o painel
nativo da extensão. Os botões de salvar, confirmar e cancelar ficaram visíveis. As alterações
persistiram ao fechar e reabrir o painel.

## Várias tags

No Firefox, uma cópia de teste de cada versão usou apenas a página local de teste nos campos
`host_permissions` e `matches`. A atualização da 3.8.4 para a 3.9.0 no mesmo perfil preservou
as marcações. Na fila e no detalhe, foi possível marcar duas tags, criar uma terceira e
remover uma de cada vez. A última tag e a caixa de contato persistiram após recarregar a página.

O Chromium 156 gerenciado bloqueia o carregamento de extensões locais. Os testes da edição
Chrome usaram Playwright 1.62.1 com páginas locais, os arquivos do pacote e APIs de extensão
simuladas. Cobriram o painel, seleção e desmarcação de várias tags, criação pelo seletor,
busca por uma tag secundária e preservação das demais tags e dos contatos.

## Verificações reproduzíveis

- Os 116 testes Node e DOM descritos em [CONSTRUIR.md](CONSTRUIR.md) verificam as duas edições,
  incluindo migração para o esquema 4, ida e volta do JSON v4, compatibilidade com JSON v3,
  uma linha por chamado no CSV, gravações rápidas, falhas de armazenamento e recuperação da fila.
- `tests/chrome-browser.cjs` verifica também se o botão Salvar está visível antes de rolar.
  A variável `ASSYST_CHROME_PACKAGE_DIR` permite testar o painel do ZIP Chrome extraído.
  Para a portabilidade, use também `ASSYST_FIREFOX_PACKAGE_DIR` com o ZIP Firefox extraído.
- O pacote Firefox passou pelo `web-ext lint` 10.8.0 sem erros, avisos ou notificações.
  Os hashes dos pacotes estão em [REPRODUCAO.txt](REPRODUCAO.txt).

Os testes usaram dados fictícios. O comportamento das telas institucionais ainda requer
validação em uma sessão do AssystNet.

## Histórico de validação das versões 3.8.4 e 3.8.5

### Verificação pontual da assinatura Chrome 3.8.5

A alteração é visual e de metadados. A comparação dos ZIPs Chrome confirma que apenas
manifest.json e popup.html mudaram e chrome/branding.css foi acrescentado. Os JavaScripts,
CSS compartilhado, dados e permissões são idênticos aos do Chrome 3.8.4. O Firefox foi
reproduzido byte a byte contra o ZIP 3.8.4 original. Não há mudança na funcionalidade de
atualização automática. A reprodução do Chrome a partir do ZIP de fontes também foi conferida.
O HTML, o CSS e a autoria foram conferidos estaticamente no pacote. A prévia automática
no Chromium deste ambiente excedeu o tempo limite; não se afirma inspeção visual nem
instalação desta edição. As suítes funcionais abaixo pertencem à base 3.8.4
e não foram repetidas por esta alteração de baixo impacto.

### Validação funcional anterior — base 3.8.4

- `node --test tests/*.test.cjs`: 72 testes aprovados, com persistência/validação das preferências,
  migração dos dados, callbacks Chrome, transferência JSON/CSV, perfis novos sem presets, fila
  salva após reinício, exportação sem aba, invalidação por importação/undo e falhas atômicas.
- `tests/dom.cjs`: onze cenários aprovados, incluindo os controles do popup e um único observer.
- `tests/refresh-dom.cjs`: vinte e cinco cenários aprovados com jsdom 26.1.0 e temporizadores simulados
  por @sinonjs/fake-timers 13.0.5. Usam o HTML dos botões fornecido pelo usuário e grids sintéticos.
- `tests/chrome-browser.cjs`: quatro verificações Chromium/Playwright 1.64.1 aprovadas com APIs
  WebExtension simuladas, incluindo a UI existente e URLs Blob com Unicode.
- `tests/refresh-browser.cjs`: quatro cenários Chromium aprovados com DOM real e relógio
  controlado: dois hosts, duas telas, clique direto no input valueNode único do markup fornecido,
  animação de um segundo sem mudanças de dados, menu estacionado, wrapper vazio, lista permanente, checkbox booleano, diálogo offscreen e
  dois ciclos com um observer.
  A resposta do servidor, APIs da extensão e o widget são simulados; não executa o Dojo real.
- Pacote Firefox: web-ext 10.8.0, zero erros, avisos e notificações.
- Pacotes reproduzidos byte a byte a partir do ZIP de fontes. JavaScripts compartilhados iguais
  nas duas edições. Nenhuma nova permissão.
- Os quatro testes de portabilidade foram executados também com os arquivos dos ZIPs 3.6.0 e
  3.8.4, em ambas as combinações Firefox/Chrome. O JSON permanece v3 e o CSV mantém os bytes/BOM.

### Popup e botão nativo em 3.8.4

O popup foi renderizado a 380px no Chromium e inspecionado visualmente. A lista de tags,
criação/gerenciamento, backup, relatório, limpeza e atualização estão nessa ordem. Os handlers
existentes do popup passam pelos mesmos testes de preferências, relatório e recuperação.
O caso novo do Dijit confere input desabilitado, IDs dinâmicos e um único acionamento do
valueNode nas duas telas, sem segundo clique no span. O Chromium usa o markup completo
fornecido e mantém dois ciclos por tela/host simulado. Os contadores verificam tentativas e
conclusões observadas. A versão/DOM implantados no tribunal não foram acessados; a falha real
não foi reproduzida numa sessão autenticada e este ajuste ainda depende de teste do operador.

### Fila salva e Página Inicial

A grade virtual do painel próprio é percorrida duas vezes, ignorando grade, contador e filtro de
outros painéis. Os testes cobrem os dois hosts permitidos, conferência automática sem abrir a
fila completa, tags nas duas entradas de chamado e atualização nativa nas duas telas. Filtros,
loading, títulos duplicados, contador ausente ou linhas incompletas impedem exclusão e exportação
sem lista salva. A fila salva inclui sem tag, exclui resolvidos/ausentes e usa marcações atuais.
Fila vazia pode gerar relatório vazio sem apagar as marcações. Mudanças de status entre duas
leituras rejeitam a nova conferência. São preservadas a última lista válida e a cópia de recuperação
quando a gravação falha. Há apenas um observer. Os hosts são simulados, não acessados na rede.

### Pausas de seleção removidas em 3.8.4

O cenário de regressão mantém texto selecionado, row aria-selected=true/dgrid-selected e
seletores checkbox/radio marcados e focados. Dois ciclos completam nas duas telas e nos dois
hosts simulados sem a extensão limpar a seleção. A execução Chromium também mantém seleção
real de texto, linha e checkbox focado durante os dois ciclos. Campos em edição, menus,
diálogos, gravações e leitura da fila continuam bloqueando em seus testes existentes.
Não houve alteração das regras destrutivas da limpeza, do armazenamento ou do JSON.

### Correção de atualização nativa mantida

Quatro cenários novos reproduziram falhas da 3.8.0 antes da alteração: Standby somente por style,
menu offscreen, ausência de proteção de clique manual com a opção desligada e animações
adiando o watchdog. Todos passaram após a correção. O observer real do content.js foi testado
no Chromium com display/opacity, sem recriar linhas. O teste DOM de interrupção de captura
confirma que não se restaura scroll nem se apagam marcas durante a atualização manual.
As mensagens de estado explicam pausas e ausência do receptor na aba; não alteram dados.
O formato de Standby foi consultado no fonte público DojoX 1.17.3, sem assumir que essa é a
versão instalada no tribunal. A causa exata na sessão do usuário requer seu novo teste.

### Atualização nativa mantida

Padrão desativado, intervalo de um minuto, opções válidas 30/60/120/300, segundo plano opt-in,
persistência após reinício, interrupção de cliques ao desligar, troca de intervalo sem duplicar
temporizadores, Página Inicial limitada ao painel nomeado, IDs dinâmicos, navegação SPA,
botões ausentes/desabilitados e painéis ambíguos, edição, menus e diálogos,
gravações e leituras da fila, cliques manuais, conclusão lenta/ausente, botão recriado, BFCache e
liberação tardia da espera. A proteção de limpeza/CSV é mantida durante uma atualização.

### Limites e validação institucional

Não foi acessada uma sessão real do AssystNet. Os testes simulam o comportamento de clique,
carregamento e conclusão da grade; não confirmam como o Ajax/Dojo real responde ao clique,
se preserva filtros/rolagem nem quais sinais de carregamento são emitidos em cada instalação.
Siga QUEUE_REPORT.md e AUTO_REFRESH.md para validar lista salva, filtros, dois ciclos por tela,
resposta lenta, sessão expirada,
preservação dos estados e interação com CSV/limpeza no Firefox e Chrome da equipe.

Se não observar conclusão, o controlador pausa novos cliques nessa tela para impedir
sobreposição. Se o navegador suspender ou limitar temporizadores em abas ocultas, os
intervalos podem atrasar. Não há alteração de políticas administrativas nem instalação
permanente/publicação nas lojas por esta entrega.
