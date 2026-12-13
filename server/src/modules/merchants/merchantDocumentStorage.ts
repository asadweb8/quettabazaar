import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import type { MerchantApplicationDocumentType } from '@prisma/client';
import multer from 'multer';
import { AppError } from '../../middleware/errorHandler.js';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const MERCHANT_DOCUMENT_ROOT = path.join(serverRoot, 'private_uploads', 'merchant_documents');
const INCOMING_ROOT = path.join(MERCHANT_DOCUMENT_ROOT, '.incoming');
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const allowedMimeTypes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']);

function ensureIncomingDirectory() {
  fs.mkdirSync(INCOMING_ROOT, { recursive: true });
}

export const receiveMerchantDocument = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => {
      try {
        ensureIncomingDirectory();
        callback(null, INCOMING_ROOT);
      } catch (error) {
        callback(error instanceof Error ? error : new Error('Could not create private document directory.'), '');
      }
    },
    filename: (_req, _file, callback) => callback(null, `${randomUUID()}.upload`)
  }),
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 0, parts: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype.toLowerCase())) {
      callback(new AppError('Unsupported document type. Upload a JPEG, PNG, WebP, or PDF file.', 400, 'UNSUPPORTED_DOCUMENT_TYPE'));
      return;
    }
    callback(null, true);
  }
}).single('document');

export function mapMerchantUploadError(error: unknown): Error {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return new AppError('Document exceeds the 5 MB limit.', 413, 'DOCUMENT_TOO_LARGE');
    }
    return new AppError('Document upload request is invalid.', 400, 'INVALID_DOCUMENT_UPLOAD');
  }
  return error instanceof Error ? error : new Error('Document upload failed.');
}

function detectDocumentFormat(buffer: Buffer): { mimeType: string; extension: string } | null {
  if (buffer.length >= 12 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9) {
    let offset = 2;
    let hasFrame = false;
    let hasScan = false;

    while (offset < buffer.length - 2) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (buffer[offset] === 0xff) offset += 1;
      const marker = buffer[offset++];
      if (marker === 0xda) {
        if (offset + 2 > buffer.length) break;
        const segmentLength = buffer.readUInt16BE(offset);
        if (segmentLength < 2 || offset + segmentLength > buffer.length) break;
        hasScan = true;
        break;
      }
      if (marker === 0xd9) break;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > buffer.length) break;
      const segmentLength = buffer.readUInt16BE(offset);
      if (segmentLength < 2 || offset + segmentLength > buffer.length) break;
      const isStartOfFrame = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker);
      if (isStartOfFrame && segmentLength >= 8) {
        const height = buffer.readUInt16BE(offset + 3);
        const width = buffer.readUInt16BE(offset + 5);
        hasFrame = width > 0 && height > 0;
      }
      offset += segmentLength;
    }

    if (hasFrame && hasScan) return { mimeType: 'image/jpeg', extension: '.jpg' };
  }

  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (isStructurallyValidPng(buffer, pngSignature)) {
    return { mimeType: 'image/png', extension: '.png' };
  }

  const webpChunk = buffer.toString('ascii', 12, 16);
  if (
    buffer.length >= 21 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP' &&
    buffer.readUInt32LE(4) === buffer.length - 8 &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(webpChunk) &&
    buffer.readUInt32LE(16) > 0 &&
    20 + buffer.readUInt32LE(16) <= buffer.length
  ) {
    return { mimeType: 'image/webp', extension: '.webp' };
  }

  if (buffer.length >= 100 && buffer.toString('ascii', 0, 5) === '%PDF-') {
    const tail = buffer.subarray(Math.max(0, buffer.length - 1024)).toString('latin1').trimEnd();
    if (tail.endsWith('%%EOF') && (buffer.includes(Buffer.from(' obj')) || buffer.includes(Buffer.from('/Type/XRef')))) {
      return { mimeType: 'application/pdf', extension: '.pdf' };
    }
  }

  return null;
}

function isStructurallyValidPng(buffer: Buffer, signature: Buffer): boolean {
  if (buffer.length < 45 || !buffer.subarray(0, signature.length).equals(signature)) return false;
  let offset = signature.length;
  let hasHeader = false;
  let hasImageData = false;

  while (offset + 12 <= buffer.length) {
    const dataLength = buffer.readUInt32BE(offset);
    const chunkEnd = offset + 12 + dataLength;
    if (chunkEnd > buffer.length) return false;

    const type = buffer.toString('ascii', offset + 4, offset + 8);
    if (!hasHeader) {
      if (type !== 'IHDR' || dataLength !== 13) return false;
      if (buffer.readUInt32BE(offset + 8) === 0 || buffer.readUInt32BE(offset + 12) === 0) return false;
      hasHeader = true;
    } else if (type === 'IHDR') {
      return false;
    }

    if (type === 'IDAT' && dataLength > 0) hasImageData = true;
    if (type === 'IEND') return dataLength === 0 && hasImageData && chunkEnd === buffer.length;
    offset = chunkEnd;
  }
  return false;
}

function normalizeMimeType(mimeType: string): string {
  return mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();
}

export function validateMerchantDocumentContent(
  buffer: Buffer,
  declaredMimeType: string,
  documentType: MerchantApplicationDocumentType
) {
  if (buffer.length === 0) {
    throw new AppError('Uploaded document is empty.', 400, 'EMPTY_DOCUMENT');
  }
  if (buffer.length > MAX_FILE_BYTES) {
    throw new AppError('Document exceeds the 5 MB limit.', 413, 'DOCUMENT_TOO_LARGE');
  }
  const detected = detectDocumentFormat(buffer);
  if (!detected || detected.mimeType !== normalizeMimeType(declaredMimeType)) {
    throw new AppError('Uploaded document content does not match a supported file signature.', 400, 'INVALID_DOCUMENT_CONTENT');
  }
  if (documentType === 'PROFILE_PHOTO' && detected.mimeType === 'application/pdf') {
    throw new AppError('Profile photos must be an image file.', 400, 'INVALID_PROFILE_PHOTO');
  }
  return detected;
}

export async function persistMerchantDocument(
  file: Express.Multer.File,
  documentType: MerchantApplicationDocumentType
) {
  const buffer = await fs.promises.readFile(file.path);
  const detected = validateMerchantDocumentContent(buffer, file.mimetype, documentType);

  await fs.promises.mkdir(MERCHANT_DOCUMENT_ROOT, { recursive: true });
  const storageKey = `${randomUUID()}${detected.extension}`;
  const fullPath = path.join(MERCHANT_DOCUMENT_ROOT, storageKey);
  await fs.promises.rename(file.path, fullPath);

  const originalFileName = path.basename(file.originalname)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 255);

  return {
    storageKey,
    mimeType: detected.mimeType,
    sizeBytes: buffer.length,
    originalFileName: originalFileName || null
  };
}

export async function removeIncomingMerchantDocument(file?: Express.Multer.File) {
  if (!file?.path) return;
  await fs.promises.rm(file.path, { force: true });
}

export async function removeStoredMerchantDocument(storageKey: string) {
  const fullPath = resolveMerchantDocument(storageKey);
  await fs.promises.rm(fullPath, { force: true });
}

export function resolveMerchantDocument(storageKey: string): string {
  if (!storageKey || path.basename(storageKey) !== storageKey) {
    throw new AppError('Requested document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  const fullPath = path.resolve(MERCHANT_DOCUMENT_ROOT, storageKey);
  const relativePath = path.relative(MERCHANT_DOCUMENT_ROOT, fullPath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath) || !fs.existsSync(fullPath)) {
    throw new AppError('Requested document not found.', 404, 'DOCUMENT_NOT_FOUND');
  }
  return fullPath;
}

export function getMerchantDocumentExtension(storageKey: string): string {
  return path.extname(storageKey).toLowerCase();
}
