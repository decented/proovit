/**
 * Opaque identifier generation.
 *
 * Not part of the deterministic core — ids are deliberately unpredictable, so
 * this never goes through @core/rng (which must stay replayable).
 */

/**
 * A random UUID v4, without requiring a secure context.
 *
 * crypto.randomUUID exists only over HTTPS/localhost, but the bundle is meant
 * to be served from a school portal, a LAN address or a USB stick, so we fall
 * back through getRandomValues to Math.random rather than throwing.
 */
export function newId(): string {
  const c: Crypto | undefined = typeof crypto !== 'undefined' ? crypto : undefined;

  if (typeof c?.randomUUID === 'function') return c.randomUUID();

  const bytes = new Uint8Array(16);
  if (typeof c?.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  // Pin the version (4) and variant (10xx) nibbles so the shape is a real v4.
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
