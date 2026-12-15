import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { DATA_DIR, db } from './db.ts';
import type { AuthUser, UserRole } from '../src/types/spmb.ts';

export const SESSION_COOKIE_NAME = 'spmb_session';
const SESSION_TTL_HOURS = 12;
const CSRF_TTL_HOURS = 4;

let cachedCipherKey: Buffer | null = null;

function getCipherKey(): Buffer {
  if (cachedCipherKey) return cachedCipherKey;

  const keyFilePath = path.resolve(DATA_DIR, '.cipher_key');
  try {
    const dir = path.dirname(keyFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(keyFilePath)) {
      const raw = fs.readFileSync(keyFilePath, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(raw)) {
        cachedCipherKey = Buffer.from(raw, 'hex');
        return cachedCipherKey;
      }
    }
    const newKey = crypto.randomBytes(32);
    fs.writeFileSync(keyFilePath, newKey.toString('hex'), { mode: 0o600 });
    cachedCipherKey = newKey;
    return cachedCipherKey;
  } catch {
    const envSecret = process.env.SESSION_SECRET || process.env.GEMINI_API_KEY;
    cachedCipherKey = envSecret
      ? crypto.createHash('sha256').update(envSecret).digest()
      : crypto.randomBytes(32);
    return cachedCipherKey;
  }
}

export function encryptAccessSecret(plain: string): string {
  const key = getCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptAccessSecret(payload: string | null | undefined): string | null {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 3) return null;
  try {
    const key = getCipherKey();
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const data = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

export function generateSecurePassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%*!';
  const all = upper + lower + digits + symbols;

  const chars: string[] = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    symbols[crypto.randomInt(symbols.length)],
  ];

  for (let i = chars.length; i < length; i++) {
    chars.push(all[crypto.randomInt(all.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function issuePublicCsrfToken(): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const exp = String(Date.now() + CSRF_TTL_HOURS * 3600 * 1000);
  const payload = `${nonce}.${exp}`;
  const sig = crypto.createHmac('sha256', getCipherKey()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyPublicCsrfToken(token: string | undefined): boolean {
  if (!token || typeof token !== 'string' || token.length < 32) {
    return false;
  }

  // Stateless HMAC-signed CSRF token format: nonce.expMs.sigHex
  const parts = token.split('.');
  if (parts.length === 3) {
    const [nonce, expStr, sig] = parts;
    if (!/^[0-9a-f]{32}$/i.test(nonce) || !/^\d+$/.test(expStr) || !/^[0-9a-f]{64}$/i.test(sig)) {
      return false;
    }
    const expMs = Number(expStr);
    if (!Number.isFinite(expMs) || expMs < Date.now()) {
      return false;
    }
    const expectedSig = crypto
      .createHmac('sha256', getCipherKey())
      .update(`${nonce}.${expStr}`)
      .digest('hex');
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // Fallback check against SQLite csrf_tokens table for backwards compatibility
  try {
    const row = db
      .prepare(`SELECT token, expires_at FROM csrf_tokens WHERE token = ?`)
      .get(token) as { token: string; expires_at: string } | undefined;
    if (!row) return false;
    if (new Date(row.expires_at).getTime() < Date.now()) {
      db.prepare(`DELETE FROM csrf_tokens WHERE token = ?`).run(token);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function createSession(userId: number): { token: string; csrfToken: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000).toISOString();

  db.prepare(`DELETE FROM sessions WHERE expires_at < datetime('now')`).run();
  db.prepare(
    `INSERT INTO sessions (token, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)`
  ).run(token, userId, csrfToken, expiresAt);

  return { token, csrfToken };
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.APP_URL?.startsWith('https://');

  const maxAgeSec = SESSION_TTL_HOURS * 3600;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];

  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.APP_URL?.startsWith('https://');

  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  sessionToken?: string;
  sessionCsrfToken?: string;
}

export function verifyOriginOrAjaxHeader(req: Request): boolean {
  const origin = req.headers.origin;
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      const allowedHosts = new Set<string>();
      if (req.headers.host) {
        allowedHosts.add(req.headers.host.trim().toLowerCase());
      }
      const xForwardedHost = req.headers['x-forwarded-host'];
      if (typeof xForwardedHost === 'string') {
        for (const h of xForwardedHost.split(',')) {
          const trimmed = h.trim().toLowerCase();
          if (trimmed) allowedHosts.add(trimmed);
        }
      }
      if (process.env.APP_URL) {
        try {
          allowedHosts.add(new URL(process.env.APP_URL).host.toLowerCase());
        } catch {
          // ignore invalid APP_URL
        }
      }
      if (allowedHosts.size > 0 && !allowedHosts.has(parsedOrigin.host.toLowerCase())) {
        return false;
      }
    } catch {
      return false;
    }
  }
  const xrw = req.headers['x-requested-with'];
  if (!origin && xrw !== 'XMLHttpRequest') {
    return false;
  }
  return true;
}

export function requirePublicCsrf(req: Request, res: Response, next: NextFunction): void {
  if (!verifyOriginOrAjaxHeader(req)) {
    res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
    return;
  }
  const csrfHeader = req.headers['x-csrf-token'];
  const token = Array.isArray(csrfHeader) ? csrfHeader[0] : csrfHeader;
  if (!verifyPublicCsrfToken(token)) {
    res.status(403).json({ error: 'Token CSRF tidak valid atau kedaluwarsa. Muat ulang halaman.' });
    return;
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk kembali.' });
    return;
  }

  const row = db
    .prepare(
      `
      SELECT
        s.token AS session_token,
        s.csrf_token AS csrf_token,
        s.expires_at AS expires_at,
        u.id AS user_id,
        u.username AS username,
        u.role AS role,
        u.full_name AS full_name,
        u.must_change_password AS must_change_password,
        u.applicant_id AS applicant_id
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ?
    `
    )
    .get(token) as
    | {
        session_token: string;
        csrf_token: string;
        expires_at: string;
        user_id: number;
        username: string;
        role: UserRole;
        full_name: string;
        must_change_password: number;
        applicant_id: number | null;
      }
    | undefined;

  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    if (row) {
      db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    }
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan login kembali.' });
    return;
  }

  req.authUser = {
    id: row.user_id,
    username: row.username,
    role: row.role,
    fullName: row.full_name,
    mustChangePassword: row.must_change_password === 1,
    applicantId: row.applicant_id,
  };
  req.sessionToken = row.session_token;
  req.sessionCsrfToken = row.csrf_token;

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    if (!verifyOriginOrAjaxHeader(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const csrfHeader = req.headers['x-csrf-token'];
    const clientCsrf = Array.isArray(csrfHeader) ? csrfHeader[0] : csrfHeader;
    if (!clientCsrf || clientCsrf.length !== row.csrf_token.length) {
      res.status(403).json({ error: 'Verifikasi CSRF sesi gagal.' });
      return;
    }
    const valid = crypto.timingSafeEqual(
      Buffer.from(clientCsrf, 'utf8'),
      Buffer.from(row.csrf_token, 'utf8')
    );
    if (!valid) {
      res.status(403).json({ error: 'Verifikasi CSRF sesi tidak cocok.' });
      return;
    }
  }

  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur ini.' });
      return;
    }
    next();
  };
}

export function requirePasswordChanged(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (req.authUser?.mustChangePassword) {
    res.status(403).json({
      error: 'Wajib mengganti kata sandi sementara terlebih dahulu sebelum mengakses fitur ini.',
      code: 'MUST_CHANGE_PASSWORD',
    });
    return;
  }
  next();
}

export function safeMagicBytesCheck(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  return false;
}
