import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commands } from '../src/desktop/contract.ts';
import { calendarDate, language, preferredLocale } from '../src/shared/localization.ts';
import { dialogText, setDialogLanguage } from '../electron/dialogLanguage.ts';

test('Croatian follows the locale tag, falls back to English, and handles Croatian plural forms', () => {
  assert.equal(preferredLocale('hr-HR'), 'hr');
  assert.equal(preferredLocale('HR'), 'hr');
  assert.equal(preferredLocale('en-HR'), 'en');
  assert.equal(preferredLocale('de'), 'en');
  const hr = language('hr');
  assert.equal(hr.t('Run workflow'), 'Pokreni postupak');
  assert.deepEqual(
    [0, 1, 2, 4, 5, 11, 12, 21, 24].map((n) => hr.countLabel(n, 'workflow')),
    [
      '0 postupaka',
      '1 postupak',
      '2 postupka',
      '4 postupka',
      '5 postupaka',
      '11 postupaka',
      '12 postupaka',
      '21 postupak',
      '24 postupka',
    ],
  );
  assert.equal(hr.countLabel(22, 'file'), '22 datoteke');
  assert.equal(language('en').countLabel(1, 'input'), '1 input');
  assert.equal(language('en').countLabel(7, 'output'), '7 outputs');
});

test('Calendar dates never shift a day, including leap day and year boundaries', () => {
  for (const [iso, expected] of [
    ['2024-02-29', '29.02.2024.'],
    ['2026-01-01', '01.01.2026.'],
    ['2026-12-31', '31.12.2026.'],
  ]) {
    assert.equal(calendarDate(iso, 'hr').replaceAll(/\s/g, ''), expected);
  }
  assert.equal(calendarDate('', 'hr'), '');
});

test('Croatian localizes feedback while keeping dynamic names intact', () => {
  const hr = language('hr');
  assert.equal(hr.message('Connection failed.'), 'Povezivanje nije uspjelo.');
  assert.equal(hr.message('Choose a .xlsx file.'), 'Odaberite datoteku vrste .xlsx.');
  assert.equal(
    hr.message('Choose a .pdf file for Name.pdf.'),
    'Odaberite datoteku vrste .pdf za Name.pdf.',
  );
  assert.equal(
    hr.message('Saved 2 of 4. Not saved: A.txt, Čaj.pdf'),
    'Spremljeno 2 od 4. Nije spremljeno: A.txt, Čaj.pdf',
  );
  assert.equal(hr.message('Unknown warning.'), 'Unknown warning.');
  assert.equal(language('en').message('Connection failed.'), 'Connection failed.');
});

test('Native dialog language is scoped to the current window and accepts only known IPC locales', () => {
  const first = {},
    second = {};
  const command = { action: 'language', locale: 'hr' };
  assert.ok(commands.safeParse(command).success);
  for (const patch of [
    { locale: 'hr-HR' },
    { locale: 'fr' },
    { locale: null },
    { title: 'Injected' },
  ])
    assert.equal(commands.safeParse({ ...command, ...patch }).success, false);
  setDialogLanguage(first, 'hr');
  assert.equal(dialogText(first, 'Choose documents'), 'Odaberite dokumente');
  assert.equal(dialogText(second, 'Choose documents'), 'Choose documents');
  setDialogLanguage(first, 'en');
  assert.equal(dialogText(first, 'Choose documents'), 'Choose documents');
});
