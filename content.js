(() => {
  'use strict';

  const CELL = 'td.field-eventRef';
  const TAG_BUTTON = 'button.assyst-tag-select';
  const CONTACT = '.assyst-contact-controls';
  const OWNED = '[data-assyst-ui]';
  const pendingCells = new Set();
  const pendingAssignments = new Map();
  const pendingContacts = new Map();
  const temporaryTags = new Map();
  let state = null;
  let tagsVersion = '';
  let tagsById = new Map();
  let frame = 0;
  let activeDialog = null;
  let stopped = false;
  let reloadPending = false;
  let dayTimer = 0;

  async function request(action, payload = {}) {
    const response = await browser.runtime.sendMessage({ type: 'assyst-tagger', action, ...payload });
    if (!response || !response.ok) throw new Error(response?.error || 'Não foi possível salvar a marcação.');
    if (response.state) acceptState(response.state);
    return response;
  }

  function acceptState(next) {
    if (stopped || (state && next.assyst_revision < state.assyst_revision)) return;
    state = next;
    rebuildTags();
    queueVisibleCells();
  }

  function rebuildTags() {
    const tags = [...(state?.assyst_tags || [])];
    for (const tag of temporaryTags.values()) {
      if (!tags.some(item => item.id === tag.id)) tags.push(tag);
    }
    tagsVersion = JSON.stringify(tags);
    tagsById = new Map(tags.map(tag => [tag.id, tag]));
    activeDialog?.refreshTags?.();
  }

  function schedule() {
    if (!stopped && !frame && pendingCells.size && state) frame = requestAnimationFrame(flush);
  }

  function queueVisibleCells() {
    for (const cell of document.querySelectorAll(CELL)) pendingCells.add(cell);
    globalThis.AssystDetailView?.refresh();
    schedule();
  }

  function queueNode(node) {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!element || element.closest(OWNED)) return;
    const cell = element.closest(CELL);
    if (cell) pendingCells.add(cell);
    if (element.matches(CELL)) pendingCells.add(element);
    for (const child of element.querySelectorAll(CELL)) pendingCells.add(child);
  }

  function ticketIn(cell) {
    // Avoid cloning the complete cell and its controls on every mutation.
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.closest(`${OWNED}, .axios-offscreen-content`)
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    let text = '';
    while (walker.nextNode()) text += walker.currentNode.textContent;
    return text.trim();
  }

  function selectedIds(ticket) {
    const ids = new Set(AssystData.tagIds(state.assyst_ticket_tags[ticket]));
    for (const [id, change] of pendingAssignments.get(ticket) || []) {
      if (change.add) ids.add(id);
      else ids.delete(id);
    }
    return ids;
  }

  function renderTagButton(button, ticket) {
    const tags = [...selectedIds(ticket)].map(id => tagsById.get(id)).filter(Boolean);
    const signature = JSON.stringify([ticket, tags]);
    if (button.dataset.rendered === signature) return;
    button.dataset.rendered = signature;
    button.dataset.ticketId = ticket;
    const names = tags.map(tag => tag.label).join(' · ');
    button.title = names ? names + ' — Alterar tags' : 'Adicionar tags';
    button.setAttribute('aria-label', 'Tags do chamado ' + ticket + (names ? ': ' + names : ''));
    button.replaceChildren();
    // Keep the virtual grid compact, with space for the four contact controls.
    const detail = !!button.closest('[data-assyst-ui="detail-controls"]');
    const limit = detail ? 3 : 2;
    if (!tags.length) button.textContent = '+ Tag';
    for (const tag of tags.slice(0, limit)) {
      const badge = element('span', tag.label, button);
      badge.style.cssText = 'all: initial; font: inherit; min-width: 0; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; border-radius: 8px; padding: 1px 5px;';
      badge.style.backgroundColor = tag.bg;
      badge.style.color = tag.color;
    }
    if (tags.length > limit) element('span', '+' + (tags.length - limit), button).style.flexShrink = '0';
    button.style.setProperty('max-width', detail ? '300px' : '95px', 'important');
  }

  function validTarget(button, ticket) {
    if (!button.isConnected || button.dataset.ticketId !== ticket) return false;
    const cell = button.closest(CELL);
    if (cell) return ticketIn(cell) === ticket;
    return !!button.closest('[data-assyst-ui="detail-controls"]') && !!globalThis.AssystDetailView?.canEdit(button, ticket);
  }

  function createTagButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'assyst-tag-select'; button.dataset.assystUi = 'tags';
    button.setAttribute('aria-haspopup', 'dialog');
    button.style.cssText = 'all: initial !important; display: inline-flex !important; align-items: center !important; gap: 2px !important; vertical-align: middle !important; box-sizing: border-box !important; margin-left: 6px !important; padding: 1px 4px !important; border: 1px solid #cbd5e1 !important; border-radius: 10px !important; background: #f1f5f9 !important; color: #334155 !important; font: 700 10px/14px system-ui,sans-serif !important; cursor: pointer !important; white-space: nowrap !important;';
    button.addEventListener('focus', () => button.style.setProperty('outline', '2px solid #2563eb', 'important'));
    button.addEventListener('blur', () => button.style.setProperty('outline', 'none', 'important'));
    for (const event of ['mousedown', 'click', 'dblclick', 'keydown']) button.addEventListener(event, e => e.stopPropagation());
    button.addEventListener('click', () => {
      const ticket = button.dataset.ticketId;
      if (!validTarget(button, ticket)) return;
      if (!tagsById.size) showCreateDialog(ticket, button);
      else showTagDialog(ticket, button);
    });
    return button;
  }

  function bindControls(target, ticket) {
    let button = target.querySelector(TAG_BUTTON);
    let contacts = target.querySelector(CONTACT);
    if (!button) { button = createTagButton(); target.append(button); }
    if (!contacts) { contacts = createContacts(); target.append(contacts); }
    renderTagButton(button, ticket);
    contacts.dataset.ticketId = ticket;
    renderContacts(contacts);
  }

  function flush() {
    frame = 0;
    if (stopped || !state) return;
    const cells = [...pendingCells]; pendingCells.clear();
    for (const cell of cells) {
      if (!cell.isConnected) continue;
      const ticket = cell.matches(CELL) && ticketIn(cell);
      if (ticket) bindControls(cell, ticket);
      else { cell.querySelector(TAG_BUTTON)?.remove(); cell.querySelector(CONTACT)?.remove(); }
    }
  }

  function contactFor(ticket) { return pendingContacts.get(ticket)?.value || AssystData.contact(state?.assyst_contacts?.[ticket]); }

  function renderContacts(host) {
    const ticket = host.dataset.ticketId;
    const value = contactFor(ticket);
    const info = AssystData.contactInfo(value);
    const busy = pendingContacts.has(ticket);
    const signature = JSON.stringify([ticket, value, busy, AssystData.today()]);
    if (host.dataset.rendered === signature) return;
    host.dataset.rendered = signature;
    host.title = `Contatos do chamado ${ticket}: ${info.count}/4. ${info.status}`;
    const group = host.shadowRoot.querySelector('.contacts');
    group.setAttribute('aria-label', host.title);
    group.dataset.state = info.respondedOn ? 'responded' : info.reminder ? 'ready' : 'pending';
    for (const [index, checkbox] of [...host.shadowRoot.querySelectorAll('input')].entries()) {
      const checked = info.checks[index];
      checkbox.checked = checked;
      checkbox.disabled = busy;
      const explanation = checked ? `Marcada${info.markedOn[index] ? ` em ${AssystData.displayDate(info.markedOn[index])}` : ''}. Clique para desmarcar.` : 'Clique para marcar. Data e prazo são apenas informativos.';
      checkbox.title = `${index + 1}ª tentativa. ${explanation}`;
      checkbox.setAttribute('aria-label', `${index + 1}ª tentativa do chamado ${ticket}. ${explanation}`);
    }
  }

  function updateContactControls(ticket) {
    for (const host of document.querySelectorAll(CONTACT)) {
      if (host.dataset.ticketId === ticket) renderContacts(host);
    }
  }

  async function changeContact(ticket, operation, opener, index) {
    if (globalThis.AssystDetailView && !globalThis.AssystDetailView.canEdit(opener, ticket)) {
      updateContactControls(ticket);
      showError('Aguarde o carregamento do chamado antes de registrar contatos.');
      return;
    }
    if (pendingContacts.has(ticket)) return;
    const expected = AssystData.contact(state.assyst_contacts?.[ticket]);
    let value;
    try { value = AssystData.changeContact(expected, operation, AssystData.today(), index); }
    catch (error) { updateContactControls(ticket); showError(error.message); return; }
    pendingContacts.set(ticket, { value });
    // Apply immediately; observers and storage events may only confirm or roll back this state.
    updateContactControls(ticket);
    try { await request('contact', { ticket, operation, expected, index }); }
    catch (error) {
      try { await request('get'); } catch { /* Retain the last confirmed state on storage failure. */ }
      showError(error.message);
    } finally { pendingContacts.delete(ticket); updateContactControls(ticket); }
  }

  function createContacts() {
    const host = document.createElement('span');
    host.className = 'assyst-contact-controls'; host.dataset.assystUi = 'contacts';
    host.style.cssText = 'all: initial !important; display: inline-flex !important; vertical-align: middle !important; margin-left: 4px !important;';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = element('style', undefined, shadow);
    style.textContent = `
      :host { color-scheme: light; } * { box-sizing: border-box; }
      .contacts { display: inline-flex; align-items: center; gap: 2px; padding: 2px; border-radius: 4px; background: #eef2ff; }
      .contacts[data-state=ready] { background: #fef3c7; outline: 1px solid #d97706; }
      .contacts[data-state=responded] { background: #dcfce7; }
      input { appearance: auto; width: 12px; height: 12px; margin: 0; accent-color: #2563eb; cursor: pointer; }
      input:disabled { cursor: default; } button { width: 14px; height: 14px; padding: 0; border: 0; background: transparent; color: #334155; font: bold 11px system-ui,sans-serif; cursor: pointer; }
      input:focus-visible,button:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
    `;
    const group = element('span', undefined, shadow); group.className = 'contacts'; group.setAttribute('role', 'group');
    for (let index = 0; index < 4; index++) {
      const checkbox = element('input', undefined, group); checkbox.type = 'checkbox';
      checkbox.addEventListener('change', () => {
        const ticket = host.dataset.ticketId;
        // Native checkboxes toggle before this handler; render from confirmed state on cancellation.
        host.dataset.rendered = '';
        if (pendingContacts.has(ticket)) { renderContacts(host); return; }
        changeContact(ticket, 'toggle', host, index);
      });
    }
    const details = element('button', '⋯', group); details.type = 'button'; details.title = 'Ver histórico e informar resposta';
    details.setAttribute('aria-label', 'Detalhes das tentativas de contato');
    details.addEventListener('click', () => showContactDialog(host.dataset.ticketId, details));
    for (const event of ['mousedown', 'click', 'dblclick', 'keydown', 'change']) host.addEventListener(event, e => e.stopPropagation());
    return host;
  }

  function showContactDialog(ticket, opener) {
    if (globalThis.AssystDetailView && !globalThis.AssystDetailView.canEdit(opener, ticket)) {
      showError('Aguarde o carregamento do chamado antes de consultar contatos.');
      return;
    }
    const panel = dialog(`Contatos · ${ticket}`, opener);
    if (!panel) return;
    const info = AssystData.contactInfo(contactFor(ticket));
    element('p', info.status, panel.box);
    element('p', 'Marque e desmarque livremente. Datas são da marcação, não necessariamente do contato. Dias corridos e a referência de 7 dias são apenas informativos; confira fins de semana, feriados e o histórico oficial do chamado.', panel.box);
    for (const [index, checked] of info.checks.entries()) if (checked) element('p', `${index + 1}ª caixa marcada${info.markedOn[index] ? ` em ${AssystData.displayDate(info.markedOn[index])}` : ' (sem data)'}`, panel.box);
    if (info.respondedOn) element('p', `Resposta informada em ${AssystData.displayDate(info.respondedOn)}`, panel.box);
    const actions = element('div', undefined, panel.box); actions.className = 'actions';
    if (info.count || info.respondedOn) {
      const response = element('button', info.respondedOn ? 'Desmarcar resposta' : 'Usuário respondeu', actions);
      response.type = 'button'; response.disabled = pendingContacts.has(ticket);
      response.addEventListener('click', () => { panel.close(); changeContact(ticket, info.respondedOn ? 'resume' : 'respond', opener); });
      const clear = element('button', 'Limpar', actions); clear.type = 'button'; clear.disabled = pendingContacts.has(ticket);
      clear.addEventListener('click', () => {
        if (!confirm(`Apagar as datas de contato do chamado ${ticket} e iniciar um novo acompanhamento? Salve um backup para preservar esse histórico.`)) return;
        panel.close(); changeContact(ticket, 'clear', opener);
      });
    }
    const close = element('button', 'Fechar', panel.box); close.type = 'button'; close.addEventListener('click', panel.close); close.focus();
  }

  // Track pending changes separately so rapid clicks on different tags compose.
  function optimistic(ticket, id, add, tag) {
    const changes = pendingAssignments.get(ticket) || new Map();
    const change = { add };
    changes.set(id, change);
    pendingAssignments.set(ticket, changes);
    if (tag) { temporaryTags.set(tag.id, tag); rebuildTags(); }
    for (const button of document.querySelectorAll(TAG_BUTTON)) {
      if (button.dataset.ticketId === ticket) renderTagButton(button, ticket);
    }
    return () => {
      if (changes.get(id) === change) changes.delete(id);
      if (!changes.size) pendingAssignments.delete(ticket);
      if (tag) { temporaryTags.delete(tag.id); rebuildTags(); }
      activeDialog?.refreshTags?.();
      queueVisibleCells();
    };
  }

  function showTagDialog(ticket, opener) {
    const panel = dialog('Tags · ' + ticket, opener);
    if (!panel) return;
    element('p', 'Marque quantas tags quiser. Cada alteração é salva automaticamente.', panel.box);
    const list = element('div', undefined, panel.box);
    list.className = 'tag-list';
    const error = element('p', '', panel.box);
    error.className = 'error'; error.setAttribute('role', 'alert');
    const actions = element('div', undefined, panel.box); actions.className = 'actions';
    const create = element('button', '+ Criar tag', actions);
    create.addEventListener('click', () => {
      panel.close();
      if (validTarget(opener, ticket)) showCreateDialog(ticket, opener);
    });
    const done = element('button', 'Concluir', actions);
    done.className = 'primary'; done.addEventListener('click', panel.close);

    let version;
    function refreshTags() {
      if (version !== tagsVersion) {
        version = tagsVersion;
        list.replaceChildren();
        for (const tag of tagsById.values()) {
          const row = element('label', undefined, list);
          const input = element('input', undefined, row);
          input.type = 'checkbox'; input.value = tag.id;
          const badge = element('span', tag.label, row);
          badge.className = 'preview'; badge.style.backgroundColor = tag.bg; badge.style.color = tag.color;
        }
      }
      const selected = selectedIds(ticket);
      for (const box of list.querySelectorAll('input')) box.checked = selected.has(box.value);
    }
    activeDialog.refreshTags = refreshTags;
    refreshTags();
    list.addEventListener('change', async event => {
      const box = event.target;
      if (!validTarget(opener, ticket)) {
        panel.close();
        showError('O chamado mudou. Abra as tags no chamado atual.');
        return;
      }
      const add = box.checked;
      const id = box.value;
      error.textContent = '';
      const finish = optimistic(ticket, id, add);
      try {
        await request(add ? 'assign' : 'removeTag', { ticket, id });
      } catch (failure) {
        try { await request('get'); } catch { /* Keep the last confirmed state. */ }
        if (error.isConnected) error.textContent = failure.message;
        else showError(failure.message);
      } finally { finish(); }
    });
    (list.querySelector('input:checked') || list.querySelector('input') || create).focus();
  }

  function element(tag, text, parent) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (parent) parent.append(node);
    return node;
  }

  function dialog(title, opener) {
    if (activeDialog) return null;
    const host = document.createElement('div'); host.dataset.assystUi = 'dialog';
    host.style.cssText = 'all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important; display: block !important;';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = element('style', undefined, shadow);
    style.textContent = `
      :host { color-scheme: light; } * { box-sizing: border-box; }
      .overlay { position: fixed; inset: 0; background: #0f172a88; display: flex; align-items: center; justify-content: center; padding: 16px; font: 14px system-ui,sans-serif; color: #17233c; }
      .box { width: 340px; max-width: 100%; max-height: 90vh; overflow-y: auto; background: white; padding: 20px; border-radius: 14px; box-shadow: 0 16px 50px #0f172a44; }
      h2 { font-size: 18px; margin: 0 0 6px; } p { font-size: 12px; line-height: 1.5; color: #526079; margin: 6px 0 14px; }
      label { display: block; font-size: 12px; font-weight: 600; margin: 12px 0 5px; }
      input[type=text] { width: 100%; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; font: inherit; }
      input[type=color] { width: 50px; height: 38px; padding: 2px; border: 1px solid #cbd5e1; border-radius: 8px; background: white; cursor: pointer; }
      .tag-list { max-height: 45vh; overflow-y: auto; }
      .tag-list label { display: flex; align-items: center; gap: 9px; margin: 0; padding: 6px; border-radius: 8px; cursor: pointer; }
      .tag-list label:hover, .tag-list label:focus-within { background: #eff6ff; }
      .tag-list input { margin: 0; width: 16px; height: 16px; accent-color: #2563eb; cursor: pointer; }
      .tag-list .preview { max-width: calc(100% - 25px); font-size: 12px; }
      .colors,.actions { display: flex; gap: 8px; align-items: center; margin-top: 12px; } .colors input[type=text] { width: 100px; font: 13px monospace; }
      .preview { font-size: 11px; font-weight: 700; padding: 5px 9px; border-radius: 20px; overflow-wrap: anywhere; max-width: 130px; }
      button { padding: 10px 14px; font: 600 13px system-ui,sans-serif; border: 1px solid #cbd5e1; border-radius: 8px; background: #f8fafc; color: #17233c; cursor: pointer; }
      .primary { flex: 1; color: white; background: #2563eb; border-color: #2563eb; } button:disabled { opacity: .5; cursor: wait; }
      button:focus-visible,input:focus-visible { outline: 3px solid #93c5fd; outline-offset: 2px; } .error { color: #b91c1c; margin: 12px 0 0; }
    `;
    const overlay = element('div', undefined, shadow); overlay.className = 'overlay';
    const box = element('div', undefined, overlay); box.className = 'box';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'assystDialogTitle');
    const heading = element('h2', title, box); heading.id = 'assystDialogTitle';
    let locked = false;
    const close = (force = false) => {
      if (locked && force !== true) return;
      host.remove(); if (activeDialog?.host === host) activeDialog = null;
      if (opener?.isConnected) opener.focus();
    };
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    shadow.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key === 'Tab') {
        const focusable = [...box.querySelectorAll('input:not(:disabled), button:not(:disabled)')];
        const first = focusable[0], last = focusable.at(-1);
        if (event.shiftKey && shadow.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && shadow.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    });
    document.body.append(host); activeDialog = { host, close, opener };
    return { box, close, lock(value) { locked = value; } };
  }

  function showError(message) {
    if (activeDialog) return;
    const panel = dialog('Não foi possível salvar');
    if (!panel) return;
    element('p', message, panel.box);
    const button = element('button', 'Fechar', panel.box); button.addEventListener('click', panel.close); button.focus();
  }

  function showCreateDialog(ticket, opener) {
    const panel = dialog('Criar e atribuir tag', opener);
    if (!panel) return;
    element('p', `A nova tag será aplicada ao chamado ${ticket}.`, panel.box);
    const form = element('form', undefined, panel.box);
    const nameLabel = element('label', 'Nome da tag', form); nameLabel.htmlFor = 'assystInlineName';
    const name = element('input', undefined, form); name.type = 'text'; name.id = 'assystInlineName'; name.maxLength = 80; name.required = true; name.placeholder = 'Ex.: Aguardando retorno';
    const colorLabel = element('label', 'Cor da tag', form); colorLabel.htmlFor = 'assystInlineColor';
    const colors = element('div', undefined, form); colors.className = 'colors';
    const picker = element('input', undefined, colors); picker.type = 'color'; picker.id = 'assystInlineColor'; picker.value = '#0ea5e9';
    const hex = element('input', undefined, colors); hex.type = 'text'; hex.value = '#0EA5E9'; hex.maxLength = 7; hex.required = true; hex.setAttribute('aria-label', 'Cor HEX');
    const badge = element('span', 'Prévia', colors); badge.className = 'preview';
    let color = '#0EA5E9';
    const preview = () => { badge.textContent = name.value.trim() || 'Prévia'; badge.style.backgroundColor = color; badge.style.color = AssystData.textColor(color); };
    picker.addEventListener('input', () => { color = AssystData.hex(picker.value); hex.value = color; hex.setCustomValidity(''); preview(); });
    hex.addEventListener('input', () => {
      try { color = AssystData.hex(hex.value); picker.value = color; hex.setCustomValidity(''); preview(); }
      catch (error) { hex.setCustomValidity(error.message); }
    });
    name.addEventListener('input', preview); preview();
    const errorText = element('p', '', form); errorText.className = 'error'; errorText.setAttribute('role', 'alert');
    const actions = element('div', undefined, form); actions.className = 'actions';
    const save = element('button', 'Criar e atribuir', actions); save.type = 'submit'; save.className = 'primary';
    const cancel = element('button', 'Cancelar', actions); cancel.type = 'button'; cancel.addEventListener('click', panel.close);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (save.disabled) return;
      if (!validTarget(opener, ticket)) {
        errorText.textContent = 'O chamado mudou. Reabra o formulário no chamado atual.';
        return;
      }
      let tag;
      try {
        // getRandomValues also works on the HTTP host; randomUUID requires a secure context.
        const id = 'TAG_' + [...crypto.getRandomValues(new Uint8Array(16))]
          .map(value => value.toString(16).padStart(2, '0')).join('');
        tag = AssystData.tag({ id, label: name.value.trim(), bg: AssystData.hex(hex.value) });
      }
      catch (error) { errorText.textContent = error.message; return; }
      const finish = optimistic(ticket, tag.id, true, tag);
      panel.lock(true); save.disabled = true; cancel.disabled = true; save.textContent = 'Salvando…';
      try {
        await request('createAndAssign', { ticket, tag });
        panel.lock(false); panel.close();
      } catch (error) {
        errorText.textContent = error.message;
        try { await request('get'); } catch { /* Keep the last confirmed state. */ }
      } finally {
        finish();
        panel.lock(false); save.disabled = false; cancel.disabled = false; save.textContent = 'Criar e atribuir';
      }
    });
    name.focus();
  }

  const observer = new MutationObserver(records => {
    for (const record of records) {
      const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      if (!target || target.closest(OWNED)) continue;
      if (record.type === 'childList') {
        const changed = [...record.addedNodes, ...record.removedNodes];
        if (changed.length && changed.every(node => node.nodeType === Node.ELEMENT_NODE && node.matches(OWNED))) continue;
        // Removed subtrees are never retained. Only the affected cell and added subtrees matter.
        const cell = target.closest(CELL);
        if (cell) pendingCells.add(cell);
        for (const node of record.addedNodes) queueNode(node);
      } else if (record.attributeName !== 'style' && record.attributeName !== 'hidden') {
        queueNode(record.target);
        if (target.matches('td') && target.querySelector(TAG_BUTTON)) pendingCells.add(target);
      }
    }
    schedule();
    globalThis.AssystDetailView?.nativeChanged(records);
    globalThis.AssystAutoRefresh?.changed(records);
    globalThis.AssystQueueSync?.changed(records);
  });

  function onStorage(changes, area) {
    if (stopped || area !== 'local' || !['assyst_tags', 'assyst_ticket_tags', 'assyst_contacts'].some(key => key in changes) || reloadPending) return;
    reloadPending = true;
    // Coalesce storage events; never read storage from the MutationObserver.
    queueMicrotask(async () => {
      reloadPending = false;
      if (stopped) return;
      try { await request('get'); } catch (error) { showError(error.message); }
    });
  }

  function refreshDay() {
    clearTimeout(dayTimer);
    if (stopped) return;
    queueVisibleCells();
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 50);
    dayTimer = setTimeout(refreshDay, Math.max(1000, next.getTime() - now.getTime()));
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden && !stopped) refreshDay(); });
  function start() {
    stopped = false;
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled', 'aria-disabled', 'aria-busy', 'style', 'hidden'] });
    browser.storage.onChanged.addListener(onStorage);
    request('get').catch(error => showError(error.message));
    refreshDay();
  }
  window.addEventListener('pagehide', () => {
    stopped = true; observer.disconnect(); browser.storage.onChanged.removeListener(onStorage);
    clearTimeout(dayTimer); dayTimer = 0;
    if (frame) cancelAnimationFrame(frame);
    frame = 0; pendingCells.clear();
    activeDialog?.host.remove(); activeDialog = null;
  });
  window.addEventListener('pageshow', event => { if (event.persisted && stopped) start(); });
  // Shared controls for the breadcrumb view; all state and writes remain here.
  globalThis.AssystTaggerUI = {
    isReady() { return !!state && !stopped; },
    isBusy() { return pendingAssignments.size > 0 || pendingContacts.size > 0 || !!activeDialog; },
    refreshAfterLoading() { queueVisibleCells(); },
    bind(target, ticket) {
      if (!state || stopped) return;
      bindControls(target, ticket);
    },
    closeDialogs(target) {
      const opener = activeDialog?.opener;
      const host = opener?.getRootNode()?.host || opener;
      if (host && target.contains(host)) activeDialog.close(true);
    }
  };
  start();
})();
