import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enforceHttps } from '../worker/transport.ts';

test('HTTP navigation redirects before app routing and preserves path and query', () => {
  const response = enforceHttps(new Request('http://arnz.dev/api/admin/report?view=recent'));
  assert.equal(response?.status, 308);
  assert.equal(response.headers.get('location'), 'https://arnz.dev/api/admin/report?view=recent');
});

test('HTTP writes cannot reach credential handlers or replay automatically', () => {
  const response = enforceHttps(new Request('http://arnz.dev/api/admin/login', { method: 'POST' }));
  assert.equal(response?.status, 403);
  assert.equal(response.headers.get('location'), null);
});

test('HTTPS and local previews continue to their handlers', () => {
  assert.equal(enforceHttps(new Request('https://arnz.dev/api/admin/login', { method: 'POST' })), null);
  assert.equal(enforceHttps(new Request('http://127.0.0.1:8787/api/pulse')), null);
  assert.equal(enforceHttps(new Request('http://localhost:8787/')), null);
});
