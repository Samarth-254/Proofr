import crypto from 'node:crypto';

export const WORKSPACE_COOKIE_NAME = 'footnote_ws';

const FALLBACK_DEV_SECRET = 'footnote-keyless-dev-secret-do-not-use-in-prod';

export function getSessionSecret() {
  return process.env.SESSION_SECRET || FALLBACK_DEV_SECRET;
}

/**
 * Sign a workspace ID into `wsId.hmacHex`.
 * @param {string} workspaceId
 * @param {string} [secret]
 * @returns {string}
 */
export function signWorkspaceToken(workspaceId, secret = getSessionSecret()) {
  const sig = crypto.createHmac('sha256', secret).update(workspaceId).digest('hex');
  return `${workspaceId}.${sig}`;
}

/**
 * Verify a signed workspace token using timing-safe comparison.
 * @param {string|undefined|null} token
 * @param {string} [secret]
 * @returns {string|null}
 */
export function verifyWorkspaceToken(token, secret = getSessionSecret()) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const workspaceId = token.slice(0, dot);
  const sigHex = token.slice(dot + 1);
  if (!/^[a-f0-9]{64}$/i.test(sigHex)) return null;

  const expectedHex = crypto.createHmac('sha256', secret).update(workspaceId).digest('hex');
  const a = Buffer.from(sigHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? workspaceId : null;
}

/**
 * Generate a human-readable workspace code (e.g. "PROOF-7K3M-9X2A").
 */
export function generateWorkspaceCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = (len) =>
    Array.from(crypto.randomBytes(len), (b) => chars[b % chars.length]).join('');
  return `FN-${seg(4)}-${seg(4)}`;
}
