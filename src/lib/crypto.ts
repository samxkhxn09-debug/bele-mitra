/**
 * Cryptographic helpers for Bele Mitra:
 * - SHA-256 + per-user random salt for PINs and normalized security answers
 * - AES-GCM 256-bit local encryption for Document Wallet files
 * Works cleanly in modern browsers and Node 22+ test runtime via globalThis.crypto.subtle.
 */

function toBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/**
 * Security rule: trim extra spaces and convert to lowercase before hashing/comparing.
 */
export function normalizeSecurityAnswer(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function sha256Salted(secret: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const payload = encoder.encode(`${salt}:${secret}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', payload);
  return toHex(new Uint8Array(digest));
}

export async function hashPin(pin: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const salt = existingSalt || generateSalt(16);
  const hash = await sha256Salted(pin, salt);
  return { hash, salt };
}

export async function verifyPin(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!pin || !salt || !expectedHash) return false;
  const computed = await sha256Salted(pin, salt);
  return timingSafeEqualHex(computed, expectedHash);
}

export async function hashSecurityAnswer(
  answer: string,
  existingSalt?: string,
): Promise<{ hash: string; salt: string }> {
  const salt = existingSalt || generateSalt(16);
  const normalized = normalizeSecurityAnswer(answer);
  const hash = await sha256Salted(normalized, salt);
  return { hash, salt };
}

export async function verifySecurityAnswer(
  answer: string,
  salt: string,
  expectedHash: string,
): Promise<boolean> {
  if (!answer.trim() || !salt || !expectedHash) return false;
  const normalized = normalizeSecurityAnswer(answer);
  const computed = await sha256Salted(normalized, salt);
  return timingSafeEqualHex(computed, expectedHash);
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 60000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBytesWithAesGcm(
  plainBytes: Uint8Array,
  passphrase: string,
): Promise<{ ivBase64: string; cipherBase64: string; saltBase64: string }> {
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);
  const key = await deriveAesKey(passphrase, salt);
  const encrypted = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plainBytes as BufferSource,
  );
  return {
    ivBase64: toBase64(iv),
    cipherBase64: toBase64(new Uint8Array(encrypted)),
    saltBase64: toBase64(salt),
  };
}

export async function decryptBytesWithAesGcm(
  cipherBase64: string,
  ivBase64: string,
  saltBase64: string,
  passphrase: string,
): Promise<Uint8Array> {
  const salt = fromBase64(saltBase64);
  const iv = fromBase64(ivBase64);
  const cipher = fromBase64(cipherBase64);
  const key = await deriveAesKey(passphrase, salt);
  const decrypted = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    cipher as BufferSource,
  );
  return new Uint8Array(decrypted);
}
