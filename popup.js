'use strict';

document.addEventListener('DOMContentLoaded', async () => {
  const $ = id => document.getElementById(id);
  const transferPage = new URLSearchParams(location.search).has('transfer');
  const source = new URLSearchParams(location.search).get('source');
  const sourceTabId = source !== null && /^\d+$/.test(source) ? Number(source) : undefined;
  const COLORS = ['#DC2626', '#2563EB', '#D97706', '#7C3AED', '#F43F5E', '#EC4899', '#D946EF', '#06B6D4', '#0EA5E9', '#10B981', '#84CC16', '#14B8A6', '#F97316', '#A855F7', '#64748B', '#0284C7', '#059669', '#111827'];
  let state = null;
  let selectedColor = '#2563EB';
  let pendingImport = null;
  let busy = false;
  let ticketLimit = 80;
  const tagRows = new Map();
  const emptyTags = document.createElement('p');
  emptyTags.className = 'empty';

  function feedback(text, error = false) {
    $('feedback').textContent = text;
    $('feedback').classList.toggle('error', error);
  }

  async function request(action, payload = {}) {
    const result = await browser.runtime.sendMessage({ type: 'assyst-tagger', action, ...payload });
    if (!result || !result.ok) throw new Error(result?.error || 'Não foi possível acessar a extensão.');
    if (result.state && (!state || result.state.assyst_revision >= state.assyst_revision)) {
      state = result.state;
      renderTags();
    }
    return result;
  }

  async function run(operation) {
    if (busy) return;
    busy = true;
    document.querySelectorAll('main button').forEach(button => { button.disabled = true; });
    try { await operation(); }
    catch (error) { feedback(error.message, true); }
    finally {
      busy = false;
      document.querySelectorAll('main button').forEach(button => { button.disabled = false; });
    }
  }

  // The extension popup may suppress window.confirm. Keep confirmation in its own document.
  function confirmAction(title, message, action) {
    const dialog = $('confirmation');
    $('confirmTitle').textContent = title;
    $('confirmMessage').textContent = message;
    $('btnConfirm').textContent = action;
    dialog.returnValue = ''; // Escape must never reuse a previous confirmation.
    return new Promise(resolve => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
      dialog.showModal();
    });
  }

  async function showRefreshStatus() {
    try {
      const result = await request('refreshStatus', sourceTabId !== undefined ? { sourceTabId } : {});
      $('refreshStatus').textContent = result.status.message;
    } catch { $('refreshStatus').textContent = 'Não foi possível verificar esta aba. Reabra a extensão a partir do AssystNet.'; }
  }

  function styleBadge(badge, tag) {
    if (badge.textContent !== tag.label) badge.textContent = tag.label;
    badge.style.backgroundColor = tag.bg;
    badge.style.color = tag.color;
  }

  function tagBadge(tag) {
    const badge = document.createElement('span');
    badge.className = 'tag-badge';
    if (tag) styleBadge(badge, tag);
    return badge;
  }

  function createTagRow(id) {
    const item = document.createElement('div');
    item.className = 'tag-item';
    const badge = tagBadge();
    const count = document.createElement('span');
    count.className = 'tag-usage';
    count.title = 'Chamados marcados';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn-icon';
    edit.textContent = 'Editar';
    edit.addEventListener('click', () => {
      const tag = state.assyst_tags.find(item => item.id === id);
      if (!tag) return;
      $('tagId').value = id;
      $('tagName').value = tag.label;
      $('formTitle').textContent = 'Editar tag';
      $('btnSaveTag').textContent = 'Salvar alterações';
      $('tagEditor').open = true;
      $('btnCancelEdit').hidden = false;
      setColor(tag.bg);
      $('tagName').focus({ preventScroll: true });
      $('tagName').select();
      $('tagEditor').scrollIntoView({ block: 'center' });
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn-icon danger';
    remove.textContent = 'Excluir';
    remove.addEventListener('click', () => run(async () => {
      const tag = state.assyst_tags.find(item => item.id === id);
      if (!tag || !await confirmAction(`Excluir “${tag.label}”?`,
        `A tag será excluída e removida de ${count.textContent} chamado(s). As outras tags e os contatos serão preservados. Salve um backup se quiser recuperar depois.`, 'Excluir tag')) return;
      await request('deleteTag', { id });
      if ($('tagId').value === id) resetForm();
      feedback('Tag excluída e marcações removidas.');
    }));
    item.append(badge, count, edit, remove);
    return { item, badge, count, edit, remove };
  }

  function renderTagList() {
    if (!state) return;
    const list = $('tagList');
    const usage = new Map();
    for (const value of Object.values(state.assyst_ticket_tags)) {
      for (const id of AssystData.tagIds(value)) usage.set(id, (usage.get(id) || 0) + 1);
    }
    const search = $('tagSearch').value.toLocaleLowerCase('pt-BR').trim();
    const tags = state.assyst_tags.filter(tag => tag.label.toLocaleLowerCase('pt-BR').includes(search));
    const shown = new Set(tags.map(tag => tag.id));
    for (const [id, row] of tagRows) {
      if (shown.has(id)) continue;
      row.item.remove();
      tagRows.delete(id);
    }
    if (!tags.length) {
      emptyTags.textContent = search ? 'Nenhuma tag encontrada.' : 'Crie sua primeira tag abaixo.';
      if (emptyTags.parentNode !== list) list.append(emptyTags);
      return;
    }
    emptyTags.remove();
    // Keep the same buttons in place during storage updates to preserve focus and clicks.
    let next = list.firstElementChild;
    for (const tag of tags) {
      let row = tagRows.get(tag.id);
      if (!row) {
        row = createTagRow(tag.id);
        tagRows.set(tag.id, row);
      }
      styleBadge(row.badge, tag);
      const count = String(usage.get(tag.id) || 0);
      if (row.count.textContent !== count) row.count.textContent = count;
      row.edit.setAttribute('aria-label', `Editar ${tag.label}`);
      row.remove.setAttribute('aria-label', `Excluir ${tag.label}`);
      row.edit.disabled = busy;
      row.remove.disabled = busy;
      if (row.item !== next) list.insertBefore(row.item, next);
      next = row.item.nextElementSibling;
    }
  }

  function renderTags() {
    if (!state) return;
    $('tagCount').textContent = `${state.assyst_tags.length} tags`;
    $('ticketCount').textContent = `${Object.keys(state.assyst_ticket_tags).length} com tag`;
    $('autoSync').checked = state.assyst_auto_sync;
    const refresh = state.assyst_refresh_settings;
    $('refreshEnabled').checked = refresh.enabled;
    $('refreshInterval').value = String(refresh.intervalSeconds);
    $('refreshBackground').checked = refresh.background;
    const sync = state.assyst_last_queue_sync;
    $('queueCount').textContent = sync ? `Última fila: ${sync.total}` : 'Fila ainda não conferida';
    $('queueStatus').textContent = sync ? `Última conferência: ${sync.total} chamado(s), ${sync.removed} registro(s) antigo(s) removido(s), em ${new Date(sync.at).toLocaleString('pt-BR')}.` : 'Abra sua fila completa e atualizada no AssystNet. Durante buscas e carregamento, nenhuma marcação é apagada.';
    const snapshot = state.assyst_queue_snapshot;
    $('reportStatus').textContent = snapshot ?
      `Fila conferida em ${new Date(snapshot.at).toLocaleString('pt-BR')}: ${snapshot.tickets.length} aberto(s) de ${snapshot.total} chamado(s). Baixe de qualquer tela, sem abrir a lista novamente.` :
      'Ainda não há uma fila salva neste navegador. Abra a Página Inicial ou “Chamados atribuídos a mim”, sem filtros, e aguarde a conferência automática. Você também pode exportar diretamente dessas telas.';
    $('btnRestoreCleanup').hidden = !state.assyst_has_cleanup_backup;
    $('btnCleanupBackup').hidden = !state.assyst_has_cleanup_backup;
    $('btnUpgradeBackup').hidden = !state.assyst_has_upgrade_backup;
    renderTickets();
    renderTagList();
  }

  function renderTickets() {
    if (!state || !$('ticketManager').open) return;
    const tags = new Map(state.assyst_tags.map(tag => [tag.id, tag]));
    const search = $('ticketSearch').value.trim().toLocaleLowerCase('pt-BR');
    const entries = [...new Set([...Object.keys(state.assyst_ticket_tags),
      ...Object.keys(state.assyst_contacts).filter(ticket => { const info = AssystData.contactInfo(state.assyst_contacts[ticket]); return info.count || info.respondedOn; })])]
      .map(ticket => [ticket, AssystData.tagIds(state.assyst_ticket_tags[ticket]).map(id => tags.get(id))])
      .filter(([ticket, items]) => !search || (ticket + ' ' + (items.map(tag => tag.label).join(' ') || 'Sem tag')).toLocaleLowerCase('pt-BR').includes(search))
      .sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    $('ticketList').replaceChildren();
    for (const [ticket, items] of entries.slice(0, ticketLimit)) {
      const item = document.createElement('div'); item.className = 'tag-item';
      const label = document.createElement('span'); label.className = 'ticket-info';
      const expected = state.assyst_contacts[ticket];
      const contact = AssystData.contactInfo(expected);
      label.textContent = ticket + (items.length ? '' : ' · Sem tag') + (contact.count ? ` · Contato ${contact.count}/4` : '');
      item.append(label);
      if (contact.count || contact.respondedOn) {
        label.title = [...contact.markedOn.map((date, index) => date ? `${index + 1}ª marcação: ${AssystData.displayDate(date)}` : ''), contact.status].filter(Boolean).join(' · ');
        const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'btn-icon danger';
        clear.textContent = 'Limpar contatos'; clear.disabled = busy;
        clear.setAttribute('aria-label', `Limpar contatos do chamado ${ticket}`);
        clear.addEventListener('click', () => run(async () => {
          if (!await confirmAction(`Limpar contatos do chamado ${ticket}?`,
            'As tags serão preservadas. Salve um backup antes de limpar para recuperar o histórico.', 'Limpar contatos')) return;
          await request('contact', { ticket, operation: 'clear', expected });
          feedback(`Contatos do chamado ${ticket} removidos.`);
        }));
        item.append(clear);
      }
      for (const tag of items) {
        const row = document.createElement('div'); row.className = 'ticket-tag';
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'btn-icon danger remove-tag';
        remove.textContent = 'Remover tag'; remove.disabled = busy;
        remove.setAttribute('aria-label', `Remover ${tag.label} do chamado ${ticket}`);
        remove.addEventListener('click', () => run(async () => {
          if (!await confirmAction(`Remover “${tag.label}” do chamado ${ticket}?`,
            'As demais tags e os contatos serão preservados. A tag continuará disponível.', 'Remover tag')) return;
          await request('removeTag', { ticket, id: tag.id });
          feedback(`Tag “${tag.label}” removida do chamado ${ticket}.`);
        }));
        row.append(tagBadge(tag), remove); item.append(row);
      }
      $('ticketList').append(item);
    }
    $('btnMoreTickets').hidden = entries.length <= ticketLimit;
    $('ticketListCount').textContent = entries.length ? `${Math.min(ticketLimit, entries.length)} de ${entries.length} chamado(s).` : 'Nenhuma marcação encontrada.';
  }
  $('ticketManager').addEventListener('toggle', renderTickets);
  $('ticketSearch').addEventListener('input', () => { ticketLimit = 80; renderTickets(); });
  $('btnMoreTickets').addEventListener('click', () => { ticketLimit += 80; renderTickets(); });

  function preview() {
    $('tagPreview').textContent = $('tagName').value.trim() || 'Prévia';
    $('tagPreview').style.backgroundColor = selectedColor;
    $('tagPreview').style.color = AssystData.textColor(selectedColor);
  }

  function setColor(color) {
    selectedColor = AssystData.hex(color);
    $('hexInput').value = selectedColor; $('colorPicker').value = selectedColor;
    $('hexInput').setCustomValidity(''); $('hexInput').removeAttribute('aria-invalid');
    for (const swatch of $('colorSwatches').children) swatch.setAttribute('aria-pressed', String(swatch.dataset.color === selectedColor));
    preview();
  }

  for (const color of COLORS) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'swatch';
    button.dataset.color = color; button.style.backgroundColor = color; button.title = color;
    button.setAttribute('aria-label', `Usar cor ${color}`);
    button.addEventListener('click', () => setColor(color)); $('colorSwatches').append(button);
  }
  $('colorPicker').addEventListener('input', event => setColor(event.target.value));
  $('hexInput').addEventListener('input', () => {
    try {
      selectedColor = AssystData.hex($('hexInput').value);
      $('colorPicker').value = selectedColor; $('hexInput').setCustomValidity('');
      $('hexInput').removeAttribute('aria-invalid');
      for (const swatch of $('colorSwatches').children) swatch.setAttribute('aria-pressed', String(swatch.dataset.color === selectedColor));
      preview();
    } catch (error) { $('hexInput').setCustomValidity(error.message); $('hexInput').setAttribute('aria-invalid', 'true'); }
  });
  $('hexInput').addEventListener('blur', () => { if ($('hexInput').validity.valid) setColor(selectedColor); });
  $('tagName').addEventListener('input', preview);
  $('tagSearch').addEventListener('input', renderTagList);

  function resetForm() {
    $('tagId').value = ''; $('tagName').value = ''; $('formTitle').textContent = 'Criar tag';
    $('btnSaveTag').textContent = 'Adicionar tag'; $('btnCancelEdit').hidden = true; setColor('#2563EB');
    $('tagEditor').open = false;
  }
  $('btnCancelEdit').addEventListener('click', resetForm);
  $('tagForm').addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      await request('saveTag', { tag: { id: $('tagId').value || undefined,
        label: $('tagName').value.trim(), bg: AssystData.hex($('hexInput').value) } });
      resetForm(); feedback('Tag salva. A tabela é atualizada automaticamente.');
    });
  });

  $('btnExport').addEventListener('click', () => run(async () => {
    await request('export', { format: 'json' }); feedback('Backup enviado aos downloads do navegador. Confira se o arquivo foi salvo antes de trocar de computador.');
  }));
  $('btnCSV').addEventListener('click', () => run(async () => {
    feedback(state.assyst_queue_snapshot ? 'Preparando a planilha da última fila conferida.' : 'Conferindo a fila visível. Aguarde; a tabela pode rolar automaticamente.');
    const result = await request('export', { format: 'csv', ...(sourceTabId !== undefined ? { sourceTabId } : {}) });
    feedback(`Planilha enviada aos downloads: ${result.count} chamado(s) aberto(s)${result.savedQueue ? ` na conferência de ${new Date(result.confirmedAt).toLocaleString('pt-BR')}` : ' da fila conferida agora'}, ordenados por tag e número.`);
  }));
  $('btnUpgradeBackup').addEventListener('click', () => run(async () => {
    await request('exportUpgradeBackup');
    feedback('Cópia dos dados anteriores à primeira migração enviada aos downloads. Para as marcações atuais, use Salvar backup JSON.');
  }));
  async function openTransferWindow() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    const origin = Number.isInteger(tab?.id) ? `&source=${tab.id}` : '';
    await browser.windows.create({ url: browser.runtime.getURL(`popup.html?transfer=1${origin}#backupSection`),
      type: 'popup', width: 620, height: 720 });
  }
  $('btnTransferTab').addEventListener('click', () => run(openTransferWindow));
  $('btnImport').addEventListener('click', () => {
    // A separate window stays open while the native file picker is in use.
    if (!transferPage) { run(openTransferWindow); return; }
    $('fileInput').click();
  });

  function explainImport() {
    $('importExplanation').textContent = $('importMode').value === 'replace'
      ? 'Todos os dados deste computador serão apagados e substituídos pelo backup. Exporte um backup local antes de continuar.'
      : 'Mantém os dados locais. Para o mesmo chamado ou identificador de tag, prevalece o que está no arquivo importado, incluindo o histórico de contatos. Backups antigos não alteram os contatos locais ao mesclar.';
  }
  $('importMode').addEventListener('change', explainImport);
  $('fileInput').addEventListener('change', () => run(async () => {
    const file = $('fileInput').files[0]; $('fileInput').value = '';
    if (!file) return;
    pendingImport = null; $('importPreview').hidden = true;
    if (file.size > 32 * 1024 * 1024) throw new Error('O arquivo excede 32 MB. Escolha um backup JSON menor.');
    pendingImport = AssystData.parseBackup(await file.text());
    const count = Object.keys(pendingImport.assyst_ticket_tags).length;
    const overlap = Object.keys(pendingImport.assyst_ticket_tags).filter(ticket => Object.prototype.hasOwnProperty.call(state.assyst_ticket_tags, ticket)).length;
    const contacts = Object.values(pendingImport.assyst_contacts).filter(value => AssystData.contactInfo(value).count).length;
    $('importSummary').textContent = `${file.name}: ${pendingImport.assyst_tags.length} tags, ${count} chamados marcados e ${contacts} histórico(s) de contato. ${overlap} chamado(s) já existem neste computador.`;
    $('importMode').value = 'merge'; explainImport(); $('importPreview').hidden = false;
    $('importPreview').scrollIntoView({ block: 'nearest' });
    feedback('Arquivo validado. Confira os dados antes de confirmar.');
  }));
  $('btnCancelImport').addEventListener('click', () => { pendingImport = null; $('importPreview').hidden = true; feedback('Importação cancelada.'); });
  $('btnConfirmImport').addEventListener('click', () => run(async () => {
    if (!pendingImport) return;
    const mode = $('importMode').value;
    if (mode === 'replace' && !await confirmAction('Substituir todas as tags, marcações e contatos deste computador?',
      'Esta ação não pode ser desfeita sem um backup.', 'Substituir dados')) return;
    await request('import', { backup: pendingImport, mode });
    pendingImport = null; $('importPreview').hidden = true; resetForm();
    feedback('Backup importado. As abas abertas do AssystNet são atualizadas automaticamente.');
  }));

  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && AssystData.KEYS.some(key => key in changes)) {
      request('get').catch(error => feedback(error.message, true));
    }
  });
  $('autoSync').addEventListener('change', () => run(async () => {
    await request('setAutoSync', { enabled: $('autoSync').checked });
    feedback(state.assyst_auto_sync ? 'Limpeza automática ativada para a fila completa e sem filtros.' : 'Limpeza automática pausada.');
  }));
  for (const id of ['refreshEnabled', 'refreshInterval', 'refreshBackground']) {
    $(id).addEventListener('change', async () => {
      try {
        await request('setRefreshSettings', { settings: {
          enabled: $('refreshEnabled').checked,
          intervalSeconds: Number($('refreshInterval').value),
          background: $('refreshBackground').checked
        } });
        feedback('Preferências de atualização salvas neste navegador.');
        await showRefreshStatus();
      } catch (error) { feedback(error.message, true); request('get').catch(() => {}); }
    });
  }
  $('btnRefreshStatus').addEventListener('click', () => run(showRefreshStatus));
  $('btnSync').addEventListener('click', () => run(async () => {
    feedback('Conferindo a fila duas vezes. Aguarde sem alterar a página.');
    const payload = sourceTabId !== undefined ? { sourceTabId } : {};
    let result = await request('syncQueue', payload);
    if (result.needsEmptyConfirmation) {
      if (!await confirmAction('Limpar todas as marcações e contatos salvos?',
        'A fila foi lida como vazia. Será guardada uma cópia para recuperação.', 'Limpar tudo')) return;
      result = await request('syncQueue', { ...payload, allowEmpty: true });
    }
    feedback(`Fila conferida: ${result.total} chamado(s). ${result.removed} registro(s) antigo(s) removido(s).`);
  }));
  $('btnRestoreCleanup').addEventListener('click', () => run(async () => {
    const result = await request('restoreCleanup');
    feedback(`${result.restored} registro(s) recuperado(s). A limpeza automática foi pausada para evitar nova exclusão. Confira a fila antes de reativar.`);
  }));
  $('btnCleanupBackup').addEventListener('click', () => run(async () => {
    await request('exportCleanupBackup'); feedback('Cópia anterior à última limpeza enviada aos downloads.');
  }));
  if (transferPage) {
    document.body.classList.add('transfer-page'); $('btnTransferTab').hidden = true;
    document.querySelector('h1').textContent = 'Transferir minhas marcações';
  }
  setColor(selectedColor);
  await run(() => request('get'));
  await showRefreshStatus();
});
