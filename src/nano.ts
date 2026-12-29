import { blake2b } from '@noble/hashes/blake2.js';

const ALPHABET = '13456789abcdefghijkmnopqrstuwxyz';
const ACCOUNT_RE = /^(nano|xrb)_[13][13456789abcdefghijkmnopqrstuwxyz]{59}$/;

/** 1 XNO is 10^30 raw, the unit a Nano node and a payment link count in. */
export const RAW_PER_XNO = 10n ** 30n;

function encode5(bytes: Uint8Array, chars: number): string {
  let value = 0n;
  for (const b of bytes) value = (value << 8n) | BigInt(b);
  let out = '';
  for (let i = 0; i < chars; i++) {
    out = ALPHABET[Number(value & 31n)] + out;
    value >>= 5n;
  }
  return out;
}

function decode5(text: string): bigint {
  let value = 0n;
  for (const ch of text) value = (value << 5n) | BigInt(ALPHABET.indexOf(ch));
  return value;
}

function toBytes(value: bigint, length: number): Uint8Array {
  const out = new Uint8Array(length);
  for (let i = length - 1; i >= 0; i--) {
    out[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  return out;
}

function checksum(pub: Uint8Array): Uint8Array {
  return blake2b(pub, { dkLen: 5 }).reverse();
}

function encodeAccount(pub: Uint8Array): string {
  const padded = new Uint8Array(35);
  padded.set(pub, 3);
  return 'nano_' + encode5(padded, 52) + encode5(checksum(pub), 8);
}

/**
 * The account in its nano_ spelling, or null when it is not a Nano account.
 * The last 8 characters are a checksum, so a mistyped account is refused
 * rather than shown to a customer who would send money nobody can spend.
 */
export function canonicalAccount(account: unknown): string | null {
  if (typeof account !== 'string') return null;
  const text = account.trim();
  if (!ACCOUNT_RE.test(text)) return null;
  const body = text.slice(text.indexOf('_') + 1);
  const key = decode5(body.slice(0, 52));
  if (key >> 256n !== 0n) return null;
  const pub = toBytes(key, 32);
  const sum = toBytes(decode5(body.slice(52)), 5);
  const want = checksum(pub);
  return sum.every((b, i) => b === want[i]) ? encodeAccount(pub) : null;
}

/** "0.25" XNO to raw. Null for anything that is not a positive amount with at most 30 decimals. */
export function rawFromXno(xno: unknown): bigint | null {
  if (typeof xno !== 'string' && typeof xno !== 'number') return null;
  const text = String(xno).trim();
  const m = /^(\d*)(?:\.(\d{1,30}))?$/.exec(text);
  if (!m || (m[1] === '' && m[2] === undefined)) return null;
  const raw = BigInt(m[1] || '0') * RAW_PER_XNO + BigInt((m[2] ?? '').padEnd(30, '0'));
  return raw > 0n ? raw : null;
}

/** Raw to XNO without rounding: 2.5 * 10^29 raw is "0.25". */
export function formatXno(raw: bigint): string {
  const whole = raw / RAW_PER_XNO;
  const frac = (raw % RAW_PER_XNO).toString().padStart(30, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

/**
 * A raw amount just above `raw`, different in its last digits on every call,
 * so that a payment of it can be told apart from other payments of the same
 * price to the same account. The difference is below a millionth of an XNO,
 * so it does not show in a wallet; the customer must pay through the link or
 * the QR code, which carry the exact amount.
 */
export function withReference(raw: bigint): bigint {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let r = 0n;
  for (const b of bytes) r = (r << 8n) | BigInt(b);
  return raw + 1n + (r % (10n ** 24n - 1n));
}

export interface PaymentLinkOptions {
  /** Shown by the wallet as who is asking, for example the shop's name. */
  label?: string;
  /** Shown by the wallet as what the payment is for. */
  message?: string;
}

/** nano:<account>?amount=<raw>&label=...&message=..., the link a Nano wallet opens with everything filled in. */
export function paymentLink(account: string, raw: bigint, options: PaymentLinkOptions = {}): string {
  const params = [`amount=${raw}`];
  if (options.label) params.push(`label=${encodeURIComponent(options.label)}`);
  if (options.message) params.push(`message=${encodeURIComponent(options.message)}`);
  return `nano:${account}?${params.join('&')}`;
}
