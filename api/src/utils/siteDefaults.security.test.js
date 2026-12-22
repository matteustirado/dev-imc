import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeExternalUrl } from './secureUrl.js';

test('site external URLs must use HTTPS without embedded credentials', () => {
  assert.equal(sanitizeExternalUrl(' https://example.org/path?x=1 '), 'https://example.org/path?x=1');
  for (const url of ['http://example.org', '//example.org', 'javascript:alert(1)', 'data:text/html,test', 'https://user:pass@example.org']) {
    assert.equal(sanitizeExternalUrl(url), '');
  }
});
