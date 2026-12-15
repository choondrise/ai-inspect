import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactPreview, pages } from './site.mjs';

const fixture = {
  AI_INSPECT_PUBLISHER_DISPLAY_NAME: 'Synthetic & Co',
  AI_INSPECT_PRIVACY_EN: 'Public information & approved English copy',
  AI_INSPECT_PRIVACY_HR: 'Javne informacije na hrvatskom jeziku',
  AI_INSPECT_SUPPORT_EMAIL: 'team@synthetic-website.hr',
  AI_INSPECT_PRIVACY_URL: 'https://synthetic-website.hr/privacy.html',
  INTERNAL_TOKEN: 'never-render-this',
};

test('offline drafts expose neither a mail address nor an unmarked policy', () => {
  const draft = pages();
  assert.deepEqual(
    draft.map(([file]) => file),
    ['index.html', 'privacy.html', 'hr.html', 'privatnost.html'],
  );
  for (const [, page] of draft) {
    assert.match(page, /noindex,nofollow/);
    assert.match(page, /class="draft"/);
    assert.doesNotMatch(page, /mailto:|https?:|<script/);
  }
});

test('release pages use only public fields and the matching language', () => {
  for (const [file, page] of pages(fixture)) {
    assert.match(page, /Synthetic &amp; Co/);
    assert.match(page, /href="mailto:team@synthetic-website.hr"/);
    assert.doesNotMatch(page, /never-render-this|<script|noindex|class="draft"/);
    if (file === 'privacy.html')
      assert.match(page, /Public information &amp; approved English copy/);
    if (file === 'privatnost.html') assert.match(page, /Javne informacije na hrvatskom jeziku/);
    if (file !== 'privacy.html') assert.doesNotMatch(page, /approved English copy/);
  }
});

test('incomplete or unsafe public details cannot generate a publishable site', () => {
  for (const key of Object.keys(fixture).filter((name) => name.startsWith('AI_INSPECT_'))) {
    assert.throws(() => pages({ ...fixture, [key]: undefined }));
  }
  for (const override of [
    { AI_INSPECT_PRIVACY_EN: '<script>bad()</script>' },
    { AI_INSPECT_PRIVACY_HR: '  ' },
    { AI_INSPECT_SUPPORT_EMAIL: 'hello@example.com' },
    { AI_INSPECT_SUPPORT_EMAIL: 'hello@synthetic-website.hr?body=test' },
    { AI_INSPECT_PRIVACY_URL: 'https://synthetic-website.hr/?token=do-not-log' },
  ])
    assert.throws(() => pages({ ...fixture, ...override }));
});

test('configured drafts keep the review warning and never use unapproved disclosures', () => {
  for (const [, page] of contactPreview(fixture)) {
    assert.match(page, /Synthetic &amp; Co/);
    assert.match(page, /mailto:team@synthetic-website.hr/);
    assert.match(page, /noindex,nofollow/);
    assert.match(page, /class="draft"/);
    assert.doesNotMatch(page, /approved English copy|Javne informacije|never-render-this/);
  }
  assert.throws(() => contactPreview({ ...fixture, AI_INSPECT_PUBLISHER_DISPLAY_NAME: '' }));
});
