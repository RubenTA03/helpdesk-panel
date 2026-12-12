// The interface is available in English and Spanish. These tests keep both dictionaries in step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { en, es, LANGUAGES } from '../client/src/i18n/messages.js';
import { detectLang, messageText, setLang, t, translateError } from '../client/src/i18n/translate.js';
import { AGENTS, CATEGORIES, PRIORITIES, STATUSES, SLA_STATES } from '../shared/constants.js';

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('English and Spanish have exactly the same keys', () => {
  const onlyEn = Object.keys(en).filter((key) => !(key in es));
  const onlyEs = Object.keys(es).filter((key) => !(key in en));
  assert.deepEqual(onlyEn, [], 'keys missing in Spanish');
  assert.deepEqual(onlyEs, [], 'keys missing in English');
});

test('every text is filled in and uses the same {placeholders} in both languages', () => {
  for (const key of Object.keys(en)) {
    assert.ok(en[key].trim() !== '' || key === 'filter.or', `empty English text: ${key}`);
    assert.ok(es[key].trim() !== '' || key === 'filter.or', `empty Spanish text: ${key}`);
    assert.equal(placeholders(es[key]), placeholders(en[key]), `placeholders differ in ${key}`);
  }
});

test('values stored in the data all have a label in both languages', () => {
  const needed = [...STATUSES, ...PRIORITIES, ...SLA_STATES].map((v) => `label.${v}`)
    .concat(CATEGORIES.map((c) => `cat.${c}`));
  for (const key of needed) {
    assert.ok(key in en && key in es, `missing ${key}`);
  }
  assert.ok(AGENTS.length > 0);
});

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : sourceFiles(path);
    return /\.jsx?$/.test(name) ? [path] : [];
  });
}

test('every t("key") used in the client exists in both dictionaries', () => {
  const used = new Set();
  for (const file of sourceFiles('client/src')) {
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(/\bt\(\s*'([\w.\-]+)'/g)) used.add(m[1]);
    for (const m of code.matchAll(/\bt\('([\w.]+)',/g)) used.add(m[1]);
  }
  assert.ok(used.size > 50, 'the scan found too few keys');
  for (const key of used) {
    const found = key in en || `${key}_one` in en;
    assert.ok(found, `unknown key used in the client: ${key}`);
    assert.ok(key in es || `${key}_one` in es, `Spanish is missing: ${key}`);
  }
});

test('t() fills placeholders, picks plural forms and falls back to English', () => {
  setLang('en');
  assert.equal(t('toast.created', { id: 7 }), 'Ticket #7 created.');
  assert.equal(t('toolbar.count', { count: 1 }), '1 ticket');
  assert.equal(t('toolbar.count', { count: 3 }), '3 tickets');
  setLang('es');
  assert.equal(t('toast.created', { id: 7 }), 'Ticket #7 creado.');
  assert.equal(t('toolbar.countFiltered', { count: 1 }), '1 ticket coincide con los filtros');
  assert.equal(t('no.such.key'), 'no.such.key');
  setLang('en');
});

test('validation messages from the shared rules are translated', () => {
  setLang('es');
  assert.equal(translateError('Title is required'), 'El título es obligatorio');
  assert.equal(translateError('Requester needs at least 2 characters'), 'El solicitante necesita al menos 2 caracteres');
  assert.equal(translateError('Note can have at most 1000 characters'), 'La nota puede tener como máximo 1000 caracteres');
  assert.equal(translateError('Choose a priority'), 'Elige una prioridad');
  assert.equal(translateError('Request failed (500)'), 'La petición falló (500)');
  assert.equal(translateError('Some text from a server'), 'Some text from a server');
  setLang('en');
  assert.equal(translateError('Title is required'), 'Title is required');
});

test('the starting language follows the saved choice, then the browser', () => {
  assert.equal(detectLang('en', 'es-ES'), 'en');
  assert.equal(detectLang(null, 'es-MX'), 'es');
  assert.equal(detectLang(null, 'de-DE'), 'en');
  assert.deepEqual(LANGUAGES, ['en', 'es']);
});

test('a message kept as data is translated when drawn, so it follows a language switch', () => {
  const ok = { key: 'drawer.assignedTo', params: { name: 'Ana' }, tone: 'ok' };
  const failed = { error: 'Nothing to update', tone: 'error' };
  setLang('en');
  const before = [messageText(ok), messageText(failed)];
  setLang('es');
  const after = [messageText(ok), messageText(failed)];
  setLang('en');
  assert.notEqual(before[0], after[0]);
  assert.notEqual(before[1], after[1]);
  assert.ok(after[0].includes('Ana'));
  assert.equal(messageText({ tone: 'ok' }), '');
});
