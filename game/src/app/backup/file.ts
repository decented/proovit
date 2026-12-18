/** The download and its code travel separately. A fresh AES key for each
 * file means there is no password verifier, reusable key or recovery
 * service. Nothing is written to local storage by the file codec.
 *
 * Version 1: ASCII PROOVIT, 0x01, 12 random IV bytes, AES-GCM ciphertext,
 * 16-byte tag. The fixed eight-byte header is authenticated as AAD. */
const header = new Uint8Array([80, 82, 79, 79, 86, 73, 84, 1]);
const ivBytes = 12;
const overhead = header.length + ivBytes + 16;
export const MAX_FILE_BYTES = 48 * 1024 * 1024;

export function canUseFiles(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle?.generateKey === 'function'
    && typeof crypto.getRandomValues === 'function';
}

export interface KeeperFile {
  data: Uint8Array<ArrayBuffer>;
  code: string;
}

export async function seal(body: string): Promise<KeeperFile> {
  if (!canUseFiles()) throw new Error('Web Crypto unavailable');
  const bytes = new TextEncoder().encode(body);
  if (!bytes.length || bytes.length + overhead > MAX_FILE_BYTES) throw new RangeError('Invalid file size');
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(ivBytes));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header, tagLength: 128 }, key, bytes);
  const data = new Uint8Array(header.length + iv.length + encrypted.byteLength);
  data.set(header);
  data.set(iv, header.length);
  data.set(new Uint8Array(encrypted), header.length + iv.length);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  const code = Array.from(raw, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g)!.join('-');
  raw.fill(0);
  bytes.fill(0);
  return { data, code };
}

export async function unseal(data: Uint8Array<ArrayBuffer>, code: string): Promise<string> {
  const digits = code.replace(/[\s-]/g, '');
  if (!canUseFiles() || !/^[0-9a-fA-F]{32}$/.test(digits) || data.length > MAX_FILE_BYTES || data.length <= overhead
    || !header.every((n, i) => data[i] === n)) throw new Error('Could not read keeper file');
  const raw = Uint8Array.from(digits.match(/../g)!, pair => parseInt(pair, 16));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  raw.fill(0);
  const iv = data.slice(header.length, header.length + ivBytes);
  const result = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: header, tagLength: 128 }, key,
    data.subarray(header.length + ivBytes));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(result); }
  finally { new Uint8Array(result).fill(0); }
}
