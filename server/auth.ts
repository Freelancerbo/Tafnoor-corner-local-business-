import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export const OWNER_EMAIL = (process.env.ADMIN_EMAIL || 'workerst6@gmail.com').trim().toLowerCase();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 8;

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const loginAttempts = new Map<string, AttemptRecord>();

export function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHashHex: string, saltHex: string): boolean {
  const { hash } = hashPassword(password, saltHex);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function safeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hasEnvPassword(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
}

export function getStoredCredentials(): { email: string; password_hash: string; salt: string } | undefined {
  return db
    .prepare(`SELECT email, password_hash, salt FROM admin_credentials WHERE id = 1`)
    .get() as { email: string; password_hash: string; salt: string } | undefined;
}

export function isSetupRequired(): boolean {
  if (hasEnvPassword()) return false;
  return !getStoredCredentials();
}

export function isStrongPassword(password: string): string | null {
  if (password.length < 10) return 'Password must be at least 10 characters long.';
  if (password.length > 128) return 'Password is too long.';
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  const score = [hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length;
  if (score < 3) {
    return 'Password must include at least 3 of: uppercase, lowercase, number, symbol.';
  }
  return null;
}

export function saveOwnerPassword(email: string, password: string): void {
  const { hash, salt } = hashPassword(password);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO admin_credentials (id, email, password_hash, salt, updated_at)
    VALUES (1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      email = excluded.email,
      password_hash = excluded.password_hash,
      salt = excluded.salt,
      updated_at = excluded.updated_at
  `).run(email.trim().toLowerCase(), hash, salt, now);
}

export function verifyOwnerLogin(email: string, password: string): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  if (!safeCompareStrings(normalizedEmail, OWNER_EMAIL)) {
    return false;
  }

  // Env password always takes precedence when configured
  if (hasEnvPassword()) {
    return safeCompareStrings(password, process.env.ADMIN_PASSWORD!.trim());
  }

  const creds = getStoredCredentials();
  if (!creds) return false;
  return verifyPassword(password, creds.password_hash, creds.salt);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createSession(email: string): { token: string; expiresAt: string } {
  const now = Date.now();
  // Clean up expired sessions opportunistically
  db.prepare(`DELETE FROM admin_sessions WHERE expires_at < ?`).run(new Date(now).toISOString());

  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
  db.prepare(`
    INSERT INTO admin_sessions (token_hash, email, created_at, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, email.trim().toLowerCase(), new Date(now).toISOString(), expiresAt);

  return { token, expiresAt };
}

export function revokeSession(rawToken: string): void {
  db.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?`).run(hashSessionToken(rawToken));
}

export function revokeAllSessions(): void {
  db.prepare(`DELETE FROM admin_sessions`).run();
}

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

export function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearFailedLogins(ip: string): void {
  loginAttempts.delete(ip);
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length >= 20 ? token : null;
}

export interface AuthedRequest extends Request {
  adminEmail?: string;
  sessionToken?: string;
}

export function requireAdminAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const tokenHash = hashSessionToken(token);
  const session = db
    .prepare(`SELECT email, expires_at FROM admin_sessions WHERE token_hash = ?`)
    .get(tokenHash) as { email: string; expires_at: string } | undefined;

  if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
    if (session) {
      db.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?`).run(tokenHash);
    }
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  req.adminEmail = session.email;
  req.sessionToken = token;
  next();
}
