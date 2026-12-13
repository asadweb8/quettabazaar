import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AppError } from '../middleware/errorHandler.js';

const PRIVATE_UPLOAD_ROOT = path.resolve(process.cwd(), 'private_uploads', 'rider_docs');
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf'
};

function ensurePrivateDir() {
  if (!fs.existsSync(PRIVATE_UPLOAD_ROOT)) {
    fs.mkdirSync(PRIVATE_UPLOAD_ROOT, { recursive: true });
  }
}

/**
 * Validates a base64 data URL and saves it to private non-public storage.
 * Returns the relative storage key (filename only, never a public URL).
 */
export function savePrivateDocument(dataUrl: string, prefix: string): string {
  if (!dataUrl || typeof dataUrl !== 'string') {
    throw new AppError('Document payload is required.', 400, 'INVALID_DOCUMENT');
  }

  const match = dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
  if (!match) {
    throw new AppError('Invalid file format. Expected base64 data URL (JPEG, PNG, WEBP, or PDF).', 400, 'INVALID_FILE_FORMAT');
  }

  const mimeType = match[1].toLowerCase();
  const ext = ALLOWED_MIME_EXT[mimeType];
  if (!ext) {
    throw new AppError(`Unsupported file type "${mimeType}". Allowed: JPEG, PNG, WEBP, PDF.`, 400, 'UNSUPPORTED_FILE_TYPE');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) {
    throw new AppError('Uploaded file is empty.', 400, 'EMPTY_FILE');
  }
  if (buffer.length > MAX_FILE_BYTES) {
    throw new AppError('File exceeds maximum allowed size of 5 MB.', 400, 'FILE_TOO_LARGE');
  }

  ensurePrivateDir();
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safePrefix}-${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(PRIVATE_UPLOAD_ROOT, filename);

  fs.writeFileSync(fullPath, buffer);
  return filename;
}

/**
 * Resolves a stored private document filename safely, preventing path traversal.
 */
export function resolvePrivateDocument(storageKey: string): { fullPath: string; mimeType: string } {
  const safeName = path.basename(storageKey);
  const fullPath = path.resolve(PRIVATE_UPLOAD_ROOT, safeName);
  if (!fullPath.startsWith(PRIVATE_UPLOAD_ROOT) || !fs.existsSync(fullPath)) {
    throw new AppError('Requested document not found in private storage.', 404, 'DOCUMENT_NOT_FOUND');
  }

  const ext = path.extname(safeName).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf'
  };

  return {
    fullPath,
    mimeType: mimeMap[ext] || 'application/octet-stream'
  };
}

function getEncryptionKey(): Buffer {
  const secret = process.env.CNIC_ENCRYPTION_KEY || process.env.JWT_SECRET || 'quettabazaar-default-dev-key-change-in-prod';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptSensitiveText(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitiveText(cipherPayload: string): string | null {
  try {
    const parts = cipherPayload.split(':');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = Buffer.from(parts[2], 'hex');
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function maskCnic(cnic: string): string {
  const digits = cnic.replace(/[^0-9]/g, '');
  if (digits.length === 13) {
    return `${digits.slice(0, 5)}-****${digits.slice(9, 12)}-${digits.slice(12)}`;
  }
  if (cnic.length >= 6) {
    return `${cnic.slice(0, 5)}-****-${cnic.slice(-2)}`;
  }
  return '*****';
}
