(() => {
  'use strict';

  const CELL = 'td.field-eventRef';
  const CONTROLS = '.assyst-ticket-controls';
  const TAG_SELECTS = '.assyst-tag-selects';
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

  function readReference(cell) {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.closest(`${OWNED}, .axios-offscreen-content`)
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    let text = '';
    while (walker.nextNode()) {
      const node = walker.currentNode;
      text += node.textContent;
      if (node.textContent.trim()) nodes.push(node);
    }
    return { ticket: text.trim(), nodes };
  }

  function referenceWidth(cell, nodes) {
    const range = document.createRange();
    if (!range.getBoundingClientRect) return 0;
    const style = getComputedStyle(cell);
    const start = cell.getBoundingClientRect().left +
      (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.paddingLeft) || 0);
    let end = start;
    // Measure the original reference, including any space or icon before it.
    // The extension controls and the offscreen AssystNet text do not take part.
    for (const node of nodes) {
      range.selectNodeContents(node);
      const bounds = range.getBoundingClientRect();
      if (bounds.width) end = Math.max(end, bounds.right);
    }
    return Math.ceil(end - start);
  }

  function tagIdsFor(ticket) {
    let ids = AssystData.tagIds(state.assyst_ticket_tags[ticket]);
    for (const { previous, next } of pendingAssignments.get(ticket) || []) {
      ids = AssystData.updateTagIds(ids, previous, next);
    }
    return ids.filter(id => tagsById.has(id));
  }

  function validTarget(select, ticket) {
    if (!select.isConnected || select.dataset.ticketId !== ticket) return false;
    const cell = select.closest(CELL);
    if (cell) return readReference(cell).ticket === ticket;
    return !!select.closest('[data-assyst-ui="detail-controls"]') && !!globalThis.AssystDetailView?.canEdit(select, ticket);
  }

  function createTagSlot() {
    const slot = document.createElement('span');
    slot.style.cssText = 'all: initial !important; position: relative !important; display: inline-block !important; flex: 0 1 auto !important; min-width: 28px !important; height: 18px !important;';
    // Size each select from its current label and the native arrow, independent of
    // the longest option. Older Chrome and Firefox also support this flex sizing.
    const size = element('span', undefined, slot);
    size.setAttribute('aria-hidden', 'true');
    size.style.cssText = 'all: initial !important; display: block !important; visibility: hidden !important; white-space: nowrap !important; padding: 0 27px 0 5px !important; font: 700 10px/18px system-ui, sans-serif !important;';
    const select = element('select', undefined, slot);
    select.className = 'assyst-tag-select';
    select.style.cssText = `
      all: initial !important;
      position: absolute !important;
      inset: 0 !important;
      display: block !important;
      box-sizing: border-box !important;
      width: 100% !important;
      height: 100% !important;
      appearance: auto !important;
      border: 1px solid rgba(0,0,0,.2) !important;
      border-radius: 10px !important;
      padding: 0 4px !important;
      font: 700 10px system-ui, sans-serif !important;
      cursor: pointer !important;
      white-space: nowrap !important;
      text-overflow: ellipsis !important;
      outline-offset: -2px !important;
    `;
    select.addEventListener('focus', () => select.style.setProperty('outline', '2px solid #2563eb', 'important'));
    select.addEventListener('blur', () => select.style.removeProperty('outline'));
    for (const type of ['mousedown', 'click', 'dblclick', 'keydown']) {
      select.addEventListener(type, event => event.stopPropagation());
    }
    select.addEventListener('change', event => {
      event.stopPropagation();
      const id = select.value;
      select.value = select.dataset.tagId;
      const ticket = select.dataset.ticketId;
      if (!validTarget(select, ticket)) return;
      if (id === 'CREATE_NEW') showCreateDialog(ticket, select);
      else changeAssignment(select, ticket, id);
    });
    return slot;
  }

  function renderTagSelects(group, ticket) {
    const ids = tagIdsFor(ticket);
    const signature = JSON.stringify([ticket, ids, tagsVersion]);
    if (group.dataset.rendered === signature) return;
    if (group.dataset.ticketId !== ticket) group.replaceChildren();
    group.dataset.rendered = signature;
    group.dataset.ticketId = ticket;

    const selected = new Set(ids);
    const slots = new Map([...group.children].map(slot => [slot.dataset.tagId, slot]));
    for (const [id, slot] of slots) {
      if (id !== 'NONE' && !selected.has(id)) slot.remove();
    }
    let next = group.firstElementChild;
    for (const id of [...ids, 'NONE']) {
      const tag = tagsById.get(id);
      const slot = slots.get(id) || createTagSlot();
      slot.dataset.tagId = id;
      slot.firstElementChild.textContent = tag?.label || '+ Tag';
      const select = slot.lastElementChild;
      select.dataset.ticketId = ticket;
      select.dataset.tagId = id;
      select.title = tag?.label || 'Adicionar tag';
      select.setAttribute('aria-label', tag ? `Tag ${tag.label} do chamado ${ticket}` : `Adicionar tag ao chamado ${ticket}`);
      select.style.setProperty('background-color', tag?.bg || '#E5E7EB', 'important');
      select.style.setProperty('color', tag?.color || '#374151', 'important');

      const options = document.createDocumentFragment();
      function addOption(value, label, disabled = false) {
        const option = element('option', label, options);
        option.value = value;
        option.disabled = disabled;
        option.style.backgroundColor = '#FFFFFF';
        option.style.color = '#111827';
      }
      addOption('NONE', tag ? 'Remover esta tag' : '+ Tag');
      for (const item of tagsById.values()) addOption(item.id, item.label, item.id !== id && selected.has(item.id));
      addOption('CREATE_NEW', '+ Criar tag…');
      select.replaceChildren(options);
      select.value = id;
      if (slot !== next) group.insertBefore(slot, next);
      next = slot.nextElementSibling;
    }
  }

  function createTicketControls() {
    const host = document.createElement('span');
    host.className = 'assyst-ticket-controls';
    host.dataset.assystUi = 'ticket-controls';
    host.style.cssText = 'all: initial !important; display: inline-flex !important; align-items: center !important; vertical-align: middle !important; box-sizing: border-box !important; min-width: 0 !important; max-width: 100% !important; padding-left: 5px !important;';
    const tags = element('span', undefined, host);
    tags.className = 'assyst-tag-selects';
    tags.style.cssText = 'all: initial !important; display: inline-flex !important; align-items: center !important; gap: 2px !important; min-width: 0 !important; overflow: auto hidden !important; scrollbar-width: thin !important;';
    const contacts = createContacts();
    contacts.style.setProperty('flex', 'none', 'important');
    host.append(contacts);
    return host;
  }

  function bindControls(target, ticket, prefix) {
    let controls = target.querySelector(CONTROLS);
    if (!controls) {
      controls = createTicketControls();
      target.append(controls);
    }
    if (prefix !== undefined && controls.dataset.referenceWidth !== String(prefix)) {
      controls.dataset.referenceWidth = String(prefix);
      controls.style.setProperty('max-width', `max(0px, calc(100% - ${prefix}px))`, 'important');
    }
    renderTagSelects(controls.firstElementChild, ticket);
    const contacts = controls.lastElementChild;
    contacts.dataset.ticketId = ticket;
    renderContacts(contacts);
  }

  function flush() {
    frame = 0;
    if (stopped || !state) return;
    const cells = [...pendingCells];
    pendingCells.clear();
    // Read native cell geometry before writing controls to the grid.
    const rows = [];
    for (const cell of cells) {
      if (!cell.isConnected) continue;
      const reference = cell.matches(CELL) ? readReference(cell) : null;
      if (reference?.ticket) rows.push([cell, reference.ticket, referenceWidth(cell, reference.nodes)]);
      else rows.push([cell, null]);
    }
    for (const [cell, ticket, prefix] of rows) {
      if (ticket) bindControls(cell, ticket, prefix);
      else cell.querySelector(CONTROLS)?.remove();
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

  function changeAssignment(select, ticket, id) {
    const previous = select.dataset.tagId === 'NONE' ? null : select.dataset.tagId;
    const next = id === 'NONE' ? null : id;
    if (previous === next) return;
    const action = previous === null ? 'assign' : next === null ? 'removeTag' : 'replaceTag';
    const group = select.closest(TAG_SELECTS);
    const focused = document.activeElement === select;
    const finish = optimistic(ticket, previous, next);
    // Keep the keyboard in the row after replacing or removing its focused select.
    if (focused && !select.isConnected) {
      const replacement = [...group.querySelectorAll('select')]
        .find(node => node.dataset.tagId === (next || 'NONE'));
      replacement?.focus({ preventScroll: true });
    }
    request(action, { ticket, previous, id: next || previous }).catch(async error => {
      try { await request('get'); } catch { /* Keep the last confirmed state. */ }
      showError(error.message);
    }).finally(finish);
  }

  function optimistic(ticket, previous, next, tag) {
    const changes = pendingAssignments.get(ticket) || new Set();
    const change = { previous, next };
    changes.add(change);
    pendingAssignments.set(ticket, changes);
    if (tag) {
      temporaryTags.set(tag.id, tag);
      rebuildTags();
    }
    for (const group of document.querySelectorAll(TAG_SELECTS)) {
      if (group.dataset.ticketId === ticket) renderTagSelects(group, ticket);
    }
    return () => {
      changes.delete(change);
      if (!changes.size) pendingAssignments.delete(ticket);
      if (tag) {
        temporaryTags.delete(tag.id);
        rebuildTags();
      }
      queueVisibleCells();
    };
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
      const finish = optimistic(ticket, null, tag.id, tag);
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
        if (target.matches('td') && target.querySelector(CONTROLS)) pendingCells.add(target);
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
