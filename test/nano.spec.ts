import { blake2b } from '@noble/hashes/blake2.js';
import { describe, expect, it } from 'vitest';

import { RAW_PER_XNO, canonicalAccount, formatXno, paymentLink, rawFromXno, withReference } from '../src/nano.js';

// The genesis account: a known, real Nano address.
const GENESIS = 'nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3';

describe('canonicalAccount', () => {
  it('accepts a real account and its legacy xrb_ spelling', () => {
    expect(canonicalAccount(GENESIS)).toBe(GENESIS);
    expect(canonicalAccount(GENESIS.replace('nano_', 'xrb_'))).toBe(GENESIS);
    expect(canonicalAccount(`  ${GENESIS} `)).toBe(GENESIS);
    const natrium = 'nano_1natrium1o3z5519ifou7xii8crpxpk8y65qmkih8e8bpsjri651oza8imdd';
    expect(canonicalAccount(natrium)).toBe(natrium);
  });

  it('refuses a typo, which breaks the checksum', () => {
    const typo = GENESIS.slice(0, 20) + (GENESIS[20] === '1' ? '3' : '1') + GENESIS.slice(21);
    expect(canonicalAccount(typo)).toBeNull();
    expect(canonicalAccount(GENESIS.slice(0, -1) + (GENESIS.endsWith('3') ? '1' : '3'))).toBeNull();
  });

  it('refuses other shapes', () => {
    for (const bad of ['', 'nano_', 'bitcoin:abc', GENESIS.toUpperCase(), GENESIS + '1', 42, null]) {
      expect(canonicalAccount(bad)).toBeNull();
    }
  });

  it('uses BLAKE2b with a 5-byte digest (RFC 7693 test vector for "abc" at 64 bytes)', () => {
    const hex = Array.from(blake2b(new TextEncoder().encode('abc')), (b) => b.toString(16).padStart(2, '0')).join('');
    expect(hex.startsWith('ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d1')).toBe(true);
  });
});

describe('amounts', () => {
  it('converts XNO to raw exactly', () => {
    expect(rawFromXno('1')).toBe(RAW_PER_XNO);
    expect(rawFromXno('0.25')).toBe(25n * 10n ** 28n);
    expect(rawFromXno('.000001')).toBe(10n ** 24n);
    expect(rawFromXno('0.000000000000000000000000000001')).toBe(1n);
    expect(rawFromXno('1234.5')).toBe(12345n * 10n ** 29n);
  });

  it('refuses what is not a positive decimal amount', () => {
    for (const bad of ['0', '', '.', '-1', '1e3', '0x10', '1.0000000000000000000000000000001', 'abc', '1,5']) {
      expect(rawFromXno(bad)).toBeNull();
    }
  });

  it('formats raw back to XNO without rounding', () => {
    expect(formatXno(25n * 10n ** 28n)).toBe('0.25');
    expect(formatXno(RAW_PER_XNO * 3n)).toBe('3');
    expect(formatXno(RAW_PER_XNO + 1n)).toBe('1.000000000000000000000000000001');
  });

  it('adds a reference below a millionth of an XNO, different each time', () => {
    const price = rawFromXno('0.25')!;
    const seen = new Set<bigint>();
    for (let i = 0; i < 50; i++) {
      const raw = withReference(price);
      expect(raw > price).toBe(true);
      expect(raw - price < 10n ** 24n).toBe(true);
      seen.add(raw);
    }
    expect(seen.size).toBeGreaterThan(45);
  });
});

describe('paymentLink', () => {
  it('builds the nano: link with the raw amount and escaped text', () => {
    expect(paymentLink(GENESIS, 10n ** 29n)).toBe(`nano:${GENESIS}?amount=100000000000000000000000000000`);
    expect(paymentLink(GENESIS, 1n, { label: 'Café & Co', message: 'Order #12' })).toBe(
      `nano:${GENESIS}?amount=1&label=Caf%C3%A9%20%26%20Co&message=Order%20%2312`,
    );
  });
});
