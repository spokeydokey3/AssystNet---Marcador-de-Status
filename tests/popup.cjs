const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require(process.env.ASSYST_JSDOM_MODULE || 'jsdom');
const { background, root } = require('./harness.cjs');

async function until(ready) {
  const end = Date.now() + 5000;
  while (!ready()) {
    if (Date.now() > end) throw new Error('Popup condition timed out');
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

async function setup(t, chrome) {
  const bg = background({
    assyst_tags: [{ id: 'A', label: 'Pendente', bg: '#dc2626' }, { id: 'B', label: 'Análise', bg: '#2563eb' }],
    assyst_ticket_tags: { S1: ['A', 'B'], R2: 'A' },
    assyst_contacts: { S1: { attempts: ['2026-06-01'], respondedOn: null } }
  }, { chrome });
  const read = file => fs.readFileSync(root + '/' + file, 'utf8');
  const w = new JSDOM(read('popup.html'), { url: 'https://extension.test/popup.html', runScripts: 'outside-only' }).window;
  t.after(async () => {
    // Drain the serialized reads scheduled by storage.onChanged before destroying JSDOM.
    await bg.send('get');
    w.close();
  });
  const $ = selector => w.document.querySelector(selector);
  const api = { runtime: { ...bg.browser.runtime, sendMessage: message => bg.send(message.action, message) },
    storage: bg.browser.storage };
  if (chrome) { w.chrome = api; w.eval(read('chrome/compat.js')); }
  else w.browser = api;

  // JSDOM exposes <dialog> but lacks its modal and form submission behavior.
  const dialog = $('#confirmation');
  dialog.showModal = () => { dialog.open = true; };
  dialog.querySelector('form[method="dialog"]').addEventListener('submit', event => {
    event.preventDefault();
    dialog.returnValue = event.submitter.value;
    dialog.open = false;
    dialog.dispatchEvent(new w.Event('close'));
  });
  let scrolled;
  w.HTMLElement.prototype.scrollIntoView = function () { scrolled = this; };
  w.confirm = () => { throw new Error('External confirmation is unavailable'); };
  w.eval(read('data.js'));
  w.eval(read('popup.js'));
  const idle = () => until(() => !$('#btnSaveTag').disabled);
  await until(() => $('#ticketCount').textContent === '2 com tag');
  await idle();
  return { w, bg, $, dialog, idle, scrolled: () => scrolled };
}

for (const chrome of [false, true]) {
  const platform = chrome ? 'Chrome' : 'Firefox';

  test(platform + ' popup keeps focused tag buttons while usage changes in another view', async t => {
    const { w, bg, $ } = await setup(t, chrome);
    const edit = $('#tagList [aria-label="Editar Pendente"]');
    const remove = $('#tagList [aria-label="Excluir Pendente"]');
    edit.focus();
    assert.ok((await bg.send('assign', { ticket: 'S3', id: 'A' })).ok);
    await until(() => $('#tagList .tag-usage').textContent === '3');
    assert.equal(w.document.activeElement, edit);
    assert.equal($('#tagList [aria-label="Editar Pendente"]'), edit);
    assert.equal($('#tagList [aria-label="Excluir Pendente"]'), remove);
    edit.click();
    assert.ok($('#tagEditor').open);
  });

  test(platform + ' popup edits inline and confirms global tag deletion internally', async t => {
    const { w, bg, $, dialog, idle, scrolled } = await setup(t, chrome);
    $('#tagList [aria-label="Editar Pendente"]').click();
    assert.ok($('#tagEditor').open);
    assert.equal(scrolled(), $('#tagEditor'));
    const input = $('#tagName');
    assert.equal(w.document.activeElement, input);
    assert.deepEqual([input.selectionStart, input.selectionEnd], [0, input.value.length]);
    assert.equal(dialog.open, false);
    input.value = 'Prioridade';
    $('#hexInput').value = '#FAC';
    $('#btnSaveTag').click();
    await idle();
    assert.equal($('#tagEditor').open, false);
    assert.equal(bg.read().assyst_tags[0].label, 'Prioridade');
    assert.equal(bg.read().assyst_tags[0].bg, '#FFAACC');
    assert.deepEqual(bg.read().assyst_ticket_tags, { S1: ['A', 'B'], R2: 'A' });

    const remove = () => $('#tagList [aria-label="Excluir Prioridade"]').click();
    remove();
    assert.ok(dialog.open);
    assert.match($('#confirmTitle').textContent, /Prioridade/);
    assert.match($('#confirmMessage').textContent, /2 chamado/);
    $('#btnCancel').click();
    await idle();
    assert.equal(dialog.open, false);
    assert.equal(bg.read().assyst_tags.length, 2);
    remove();
    $('#btnConfirm').click();
    await idle();
    assert.deepEqual(bg.read().assyst_tags.map(tag => tag.id), ['B']);
    assert.deepEqual(bg.read().assyst_ticket_tags, { S1: 'B' });
    assert.equal(bg.read().assyst_contacts.S1.markedOn[0], '2026-06-01');
  });

  test(platform + ' popup counts and searches every tag, removing only the selected assignment', async t => {
    const { w, bg, $, dialog, idle } = await setup(t, chrome);
    const counts = () => Array.from(w.document.querySelectorAll('.tag-usage'), node => node.textContent);
    assert.deepEqual(counts(), ['2', '1']);
    $('#ticketManager').open = true;
    $('#ticketSearch').value = 'ANÁLISE';
    $('#ticketSearch').dispatchEvent(new w.Event('input'));
    assert.equal(w.document.querySelectorAll('#ticketList .tag-item').length, 1);
    assert.match($('.ticket-info').textContent, /S1 · Contato 1\/4/);
    assert.deepEqual(Array.from(w.document.querySelectorAll('.ticket-tag .tag-badge'), node => node.textContent), ['Pendente', 'Análise']);
    $('[aria-label="Remover Pendente do chamado S1"]').click();
    assert.ok(dialog.open);
    $('#btnConfirm').click();
    await idle();
    assert.deepEqual(counts(), ['1', '1']);
    assert.deepEqual(bg.read().assyst_ticket_tags, { S1: 'B', R2: 'A' });
    assert.equal(bg.read().assyst_contacts.S1.markedOn[0], '2026-06-01');
    assert.equal($('#ticketCount').textContent, '2 com tag');
    $('[aria-label="Limpar contatos do chamado S1"]').click();
    assert.ok(dialog.open);
    $('#btnConfirm').click();
    await idle();
    assert.equal(bg.read().assyst_contacts.S1.markedOn[0], null);
    assert.deepEqual(bg.read().assyst_ticket_tags, { S1: 'B', R2: 'A' });
  });
}
