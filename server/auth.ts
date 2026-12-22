import crypto from 'node:crypto';
import type { AuthSessionUser, UserRole } from '../src/types.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
      ? crypto.createHash('sha256').update(`ggc-session:${process.env.ADMIN_PASSCODE.trim()}`).digest('hex')
      : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const revokedTokenIds = new Set<string>();

interface TokenPayload {
  jti: string;
  sub: string;
  name: string;
  email: string;
  role: UserRole;
  exp: number;
}

export function hashSecret(raw: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(raw, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifySecret(raw: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!storedHash || !storedHash.includes(':')) {
      return resolve(false);
    }
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return resolve(false);
    crypto.scrypt(raw, salt, 64, (err, derivedKey) => {
      if (err) return resolve(false);
      const expected = Buffer.from(keyHex, 'hex');
      if (expected.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(expected, derivedKey));
    });
  });
}

export function verifyPlainSecretTimingSafe(input: string, expected: string): boolean {
  const inputBuf = Buffer.from(input, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (inputBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(inputBuf, expectedBuf);
}

export function signSessionToken(user: AuthSessionUser): string {
  const payload: TokenPayload = {
    jti: crypto.randomUUID(),
    sub: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${signature}`;
}

export function verifySessionToken(token: string | undefined): AuthSessionUser | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.jti || revokedTokenIds.has(parsed.jti)) {
      return null;
    }
    if (parsed.role !== 'student' && parsed.role !== 'admin') {
      return null;
    }
    return {
      id: parsed.sub,
      name: parsed.name,
      email: parsed.email,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string | undefined): void {
  if (!token || !token.includes('.')) return;
  const [body] = token.split('.');
  if (!body) return;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (parsed?.jti) {
      revokedTokenIds.add(parsed.jti);
    }
  } catch {
    // Ignore malformed token on logout
  }
}
