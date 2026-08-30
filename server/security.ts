/**
 * Smart Home Memory - Secure Area & PIN Management
 * Ensures sensitive household assets (gold, silver, jewellery, property docs, cash)
 * are locked and require authenticated PIN authorization before viewing, creating, or moving.
 */

import crypto from 'crypto';
import { getDatabase, persistDatabase } from './db.js';

// In-memory active security session tokens with expiration timestamp
const activeSessions = new Map<string, number>();

// Keywords that indicate sensitive assets
const SENSITIVE_KEYWORDS = [
  'gold', 'sona', 'silver', 'chandi', 'jewel', 'jewelry', 'jewellery', 'gehne', 
  'cash', 'paisa', 'paise', 'rupees', 'locker', 'tijori', 'property', 'registry', 
  'passport', 'will', 'deed', 'fd', 'fixed deposit', 'diamond', 'heera', 'crypto', 
  'secret', 'confidential', 'private document'
];

export function isSensitiveText(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return SENSITIVE_KEYWORDS.some(kw => lower.includes(kw));
}

// Generate salted hash
function hashPin(pin: string, salt: string): string {
  return crypto.pbkdf2Sync(pin, salt, 10000, 32, 'sha256').toString('hex');
}

export function isSecurityConfigured(): boolean {
  const db = getDatabase();
  return Boolean(db.securityConfig && db.securityConfig.isConfigured && db.securityConfig.pinHash);
}

export async function setSecurityPin(pin: string, lockTimeoutMinutes = 5): Promise<boolean> {
  if (!pin || pin.trim().length < 4) {
    throw new Error('PIN must be at least 4 characters long.');
  }

  const db = getDatabase();
  const salt = crypto.randomBytes(16).toString('hex');
  const pinHash = hashPin(pin.trim(), salt);

  db.securityConfig = {
    isConfigured: true,
    pinHash,
    salt,
    lockTimeoutMinutes,
    updatedAt: new Date().toISOString()
  };

  await persistDatabase();
  return true;
}

export function verifySecurityPin(pin: string): { success: boolean; sessionToken?: string; error?: string; expiresInSeconds?: number } {
  const db = getDatabase();
  if (!db.securityConfig || !db.securityConfig.isConfigured || !db.securityConfig.pinHash || !db.securityConfig.salt) {
    return { success: false, error: 'Secure Area PIN has not been configured yet.' };
  }

  const computedHash = hashPin(pin.trim(), db.securityConfig.salt);
  if (computedHash !== db.securityConfig.pinHash) {
    return { success: false, error: 'Incorrect PIN. Please try again.' };
  }

  // Create active session token
  const token = crypto.randomBytes(24).toString('hex');
  const timeoutMs = (db.securityConfig.lockTimeoutMinutes || 5) * 60 * 1000;
  const expiresAt = Date.now() + timeoutMs;
  activeSessions.set(token, expiresAt);

  return {
    success: true,
    sessionToken: token,
    expiresInSeconds: Math.floor(timeoutMs / 1000)
  };
}

export function validateSessionToken(token?: string): boolean {
  if (!token) return false;
  const expiresAt = activeSessions.get(token);
  if (!expiresAt) return false;

  if (Date.now() > expiresAt) {
    activeSessions.delete(token);
    return false;
  }

  // Extend session on active use
  const db = getDatabase();
  const timeoutMs = (db.securityConfig?.lockTimeoutMinutes || 5) * 60 * 1000;
  activeSessions.set(token, Date.now() + timeoutMs);
  return true;
}

export function revokeSessionToken(token?: string): boolean {
  if (!token) return false;
  return activeSessions.delete(token);
}
