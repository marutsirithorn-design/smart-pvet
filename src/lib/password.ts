// PBKDF2-SHA256 via Web Crypto (works in Workers and Node >= 20).
const ITERATIONS = 100_000; // Workers' maximum for PBKDF2
const enc = new TextEncoder();

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const dk = await derive(password, salt, ITERATIONS);
  return `pbkdf2_sha256$${ITERATIONS}$${toB64(salt)}$${toB64(dk)}`;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > ITERATIONS) return false;
  const dk = await derive(password, fromB64(parts[2]), iterations);
  return timingSafeEqual(dk, fromB64(parts[3]));
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomToken(bytes = 32): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return toB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Marker for "initial password = the account id (10-digit school code)". Used for school import and
 * password reset: the code is public anyway, and hashing 450 passwords at 100k iterations in one
 * Worker request would exceed CPU limits. Such accounts always have must_change_password = 1.
 */
export const INITIAL_PASSWORD = '!initial';

/** Verify a password for an account, honouring the INITIAL_PASSWORD marker. */
export async function checkPassword(account: { id: string; passwordHash: string }, password: string): Promise<boolean> {
  if (account.passwordHash === INITIAL_PASSWORD) {
    const a = enc.encode(password);
    const b = enc.encode(account.id);
    return timingSafeEqual(a, b);
  }
  return verifyPassword(password, account.passwordHash);
}
