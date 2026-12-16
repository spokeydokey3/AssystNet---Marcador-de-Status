# Testar e publicar o Firefox 3.9.0

1. Na extensão instalada, salve e confira um backup JSON antes da atualização.
2. Para teste temporário, extraia `AssystNet-3.9.0-submissao.zip`, abra
   `about:debugging#/runtime/this-firefox`, escolha **Carregar extensão temporária** e selecione
   manifest.json. Instalações temporárias não são uma distribuição permanente.
3. Recarregue as abas pelo navegador (F5/Ctrl+R) depois de atualizar; o botão nativo do AssystNet
   não carrega os scripts novos. Teste um chamado aberto pela Página
   Inicial, pela fila e por link direto, incluindo referências com R/S.
4. Na fila, clique em **+ Tag** ou nas tags atuais e marque duas. Confira o salvamento imediato
   no caminho de navegação (breadcrumb) da página do chamado. Remova uma e confira a outra e os
   contatos. Marque e desmarque caixas de contato intermediárias sem confirmação nas duas telas.
   No painel, edite nome e cor de uma tag de teste. Cancele uma exclusão e depois confirme
   a exclusão no próprio painel.
5. Abra a Página Inicial ou a fila completa, atualizada e sem filtros. A limpeza automática estará ativada por padrão.
   Confira o total mostrado no popup. Antes de distribuir amplamente, teste filtros e carregamento
   no AssystNet real; se necessário, pause a limpeza no popup.
6. Teste **Conferir e limpar agora**, **Desfazer a última limpeza e pausar** e o download da cópia
   anterior. Confira se a limpeza preserva as definições das tags. Filas vazias requerem
   confirmação manual para apagar todos os registros.
7. Após conferir a fila, abra um chamado e baixe CSV sem retornar à lista. Confira a data da
   lista salva, os chamados sem tag e a exclusão dos resolvidos. Teste ambos os hosts.
   Confira uma linha por chamado com os nomes na coluna **Tag** separados por ` · `. Em perfil
   novo, confira que não existem tags predefinidas. Teste a transferência JSON nos dois sentidos
   com o Chrome. Com até uma tag por chamado, o backup v3 exige 3.6.0+ no destino. Com várias
   tags em algum chamado, o backup v4 exige 3.9.0+. Backups antigos continuam aceitos.
8. No cadastro existente da Mozilla, envie `AssystNet-3.9.0-submissao.zip` como nova versão e
   `AssystNet-3.9.0-fontes.zip` no campo dos fontes. Ambos devem pertencer à versão 3.9.0.
9. Use NOTAS-AMO.txt para as notas ao revisor e CONSTRUIR.md para a reprodução. Selecione desktop;
   o fluxo Android não foi validado. A assinatura e a aprovação são realizadas pela Mozilla.

Para atualizar uma instalação permanente, instale a nova versão com o mesmo ID
`assyst-status-tagger@tjce.local`, sem desinstalar a anterior. Fechar o Firefox preserva
storage.local no mesmo perfil. Remover extensão/perfil pode apagar esses dados.
Ao trocar de computador, exporte o JSON atualizado e importe no perfil de destino.
Na passagem de temporária para permanente, use o JSON para garantir a transferência.

## Testar a atualização automática

Siga AUTO_REFRESH.md. Ela começa desativada: habilite com um minuto e observe dois ciclos
em cada tela, filtros, seleção de texto/linhas, sessão expirada e rede lenta. Seleções não
pausam mais; o botão nativo pode desfazê-las ao recriar a tabela. A extensão
não recarrega a página; os botões são os fornecidos pelo próprio AssystNet. O comportamento
real de Ajax/Dojo e seus sinais de carregamento precisam ser conferidos pelo operador.

## Notas de atualização sugeridas

```text
Versão 3.9.0
- Aplique várias tags ao mesmo chamado na fila ou na página individual. Cada mudança é salva na hora.
- Edite tags e confirme exclusões no painel. Remover uma tag preserva as demais e os contatos.
- Veja todas as tags de um chamado na mesma célula da planilha CSV.
- Importe backups antigos. Para transferir várias tags por chamado, use a versão 3.9.0 ou posterior no destino.
Depois de instalar, recarregue a aba pelo navegador uma vez (F5/Ctrl+R).
```
