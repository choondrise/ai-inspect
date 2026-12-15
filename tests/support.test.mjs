import { test } from 'node:test';
import assert from 'node:assert/strict';
import { supportConfig } from '../scripts/support-config.mjs';

const config = {
  AI_INSPECT_SUPPORT_EMAIL: 'team@example.invalid',
  AI_INSPECT_PRIVACY_URL: 'https://example.invalid/privacy',
};

test('only the two validated public support values reach the renderer', () => {
  assert.deepEqual(supportConfig({ ...config, OTHER_VALUE: 'omitted' }), {
    email: config.AI_INSPECT_SUPPORT_EMAIL,
    privacyUrl: config.AI_INSPECT_PRIVACY_URL,
  });
  assert.equal(supportConfig({}), null);
  assert.throws(() => supportConfig({}, true));
  assert.throws(() => supportConfig(config, true));
});

test('reject incomplete contact details, untrusted URL formats and injected addresses', () => {
  for (const AI_INSPECT_SUPPORT_EMAIL of [
    undefined,
    'not-an-address',
    'team@example.invalid\nbcc:other@example.invalid',
  ]) {
    assert.throws(() => supportConfig({ ...config, AI_INSPECT_SUPPORT_EMAIL }));
  }
  for (const AI_INSPECT_PRIVACY_URL of [
    undefined,
    'http://example.invalid/',
    'https://name:password@example.invalid/',
    'https://example.invalid/path?secret=private',
    'https://example.invalid/path#fragment',
    'https://127.0.0.1/',
    'file:///path',
    ['javascript', 'void(0)'].join(':'),
  ]) {
    assert.throws(() => supportConfig({ ...config, AI_INSPECT_PRIVACY_URL }));
  }
});
