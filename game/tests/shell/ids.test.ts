/**
 * Profile-id generation must not depend on a secure context.
 *
 * crypto.randomUUID is only exposed over HTTPS or localhost. The bundle is
 * meant to be hostable from a school portal, a LAN address or a USB stick
 * (see vite.config.ts), so any of those would otherwise hand us an undefined
 * randomUUID and kill profile creation dead.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { newId } from '../../src/app/ids';

const realCrypto = globalThis.crypto;

afterEach(() => {
  vi.unstubAllGlobals();
  Object.defineProperty(globalThis, 'crypto', { value: realCrypto, configurable: true });
});

/** Replace globalThis.crypto for one test (it is a getter-only global). */
function stubCrypto(value: unknown): void {
  Object.defineProperty(globalThis, 'crypto', { value, configurable: true });
}

describe('newId', () => {
  it('uses crypto.randomUUID when the context provides it', () => {
    stubCrypto({ randomUUID: () => 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' });
    expect(newId()).toBe('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  });

  it('still returns an id when randomUUID is missing (plain-HTTP origin)', () => {
    stubCrypto({ getRandomValues: realCrypto.getRandomValues.bind(realCrypto) });
    const id = newId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('still returns an id when crypto is absent entirely', () => {
    stubCrypto(undefined);
    const id = newId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('does not collide across a large batch', () => {
    stubCrypto({ getRandomValues: realCrypto.getRandomValues.bind(realCrypto) });
    const ids = new Set(Array.from({ length: 5000 }, () => newId()));
    expect(ids.size).toBe(5000);
  });
});
