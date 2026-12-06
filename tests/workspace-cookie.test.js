import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signWorkspaceToken,
  verifyWorkspaceToken,
  generateWorkspaceCode,
} from '../lib/auth/workspace.js';

test('signWorkspaceToken and verifyWorkspaceToken round-trip validly', () => {
  const secret = 'test-secret-key-32-chars-minimum-xyz';
  const token = signWorkspaceToken('ws-1234', secret);
  assert.equal(verifyWorkspaceToken(token, secret), 'ws-1234');
});

test('verifyWorkspaceToken rejects tampered workspace ID or signature', () => {
  const secret = 'test-secret-key-32-chars-minimum-xyz';
  const token = signWorkspaceToken('ws-1234', secret);
  const [, sig] = token.split('.');

  assert.equal(verifyWorkspaceToken(`ws-9999.${sig}`, secret), null);
  assert.equal(verifyWorkspaceToken('ws-1234.' + '0'.repeat(64), secret), null);
  assert.equal(verifyWorkspaceToken('malformed', secret), null);
  assert.equal(verifyWorkspaceToken(null, secret), null);
  assert.equal(verifyWorkspaceToken(token, 'wrong-secret'), null);
});

test('generateWorkspaceCode matches FN-XXXX-XXXX format', () => {
  const code = generateWorkspaceCode();
  assert.match(code, /^FN-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
});
