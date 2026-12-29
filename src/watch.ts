const HASH_RE = /^[0-9A-F]{64}$/;

/** A payment found on the ledger. */
export interface NanoPayment {
  /** Hash of the customer's send block. */
  hash: string;
  /** Sending account. */
  from: string;
  /** Amount in raw, exactly as asked. */
  raw: bigint;
  /** When the node first saw the block, in milliseconds. */
  at: number;
}

export interface WatchOptions {
  /** A node's RPC URL. Called from the browser, so it must allow CORS (your own proxy, for example). */
  nodeUrl: string;
  account: string;
  raw: bigint;
  /** Payments the node saw before this time (ms) are ignored, so an older payment of the same amount does not count. */
  since: number;
  fetch?: typeof fetch;
  /** Extra request headers, for a node that wants a key. */
  headers?: Record<string, string>;
}

/** The node could not be asked; try again later. */
export class NodeUnavailable extends Error {}

async function rpc(o: WatchOptions, body: Record<string, unknown>): Promise<any> {
  const doFetch = o.fetch ?? fetch;
  let res: Response;
  try {
    res = await doFetch(o.nodeUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(o.headers ?? {}) },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new NodeUnavailable(`node request failed: ${(e as Error).message}`);
  }
  if (!res.ok) throw new NodeUnavailable(`node answered ${res.status}`);
  let data: any;
  try {
    data = await res.json();
  } catch {
    throw new NodeUnavailable('node answered with invalid JSON');
  }
  if (!data || typeof data !== 'object') throw new NodeUnavailable('node answered with a non-object');
  return data;
}

async function confirmedSend(o: WatchOptions, hash: string): Promise<NanoPayment | null> {
  const info = await rpc(o, { action: 'block_info', json_block: 'true', hash });
  if (info.error) return null;
  const c = info.contents ?? {};
  if (info.confirmed !== 'true' || info.subtype !== 'send' || c.link_as_account !== o.account) return null;
  if (typeof info.amount !== 'string' || !/^\d+$/.test(info.amount) || BigInt(info.amount) !== o.raw) return null;
  const at = Number(info.local_timestamp) * 1000;
  if (!Number.isFinite(at) || at < o.since) return null;
  return { hash, from: String(info.block_account ?? ''), raw: o.raw, at };
}

/**
 * Looks for a confirmed send of exactly `raw` to `account`, made after `since`.
 * Reads both the blocks waiting to be received and the account's recent history,
 * because a wallet that receives on its own takes a payment out of the first list
 * within seconds. Every candidate is checked again with block_info. Reads only.
 */
export async function findPayment(o: WatchOptions): Promise<NanoPayment | null> {
  const want = o.raw.toString();
  const candidates = new Set<string>();

  const receivable = await rpc(o, { action: 'receivable', account: o.account, count: '100', source: 'true' });
  if (receivable.error && receivable.error !== 'Account not found') throw new NodeUnavailable(String(receivable.error));
  const blocks = receivable.blocks && typeof receivable.blocks === 'object' ? receivable.blocks : {};
  for (const [hash, entry] of Object.entries<any>(blocks)) {
    const amount = typeof entry === 'string' ? entry : entry?.amount;
    if (amount === want && HASH_RE.test(hash)) candidates.add(hash);
  }

  const history = await rpc(o, { action: 'account_history', account: o.account, count: '100', raw: 'true' });
  if (history.error && history.error !== 'Account not found') throw new NodeUnavailable(String(history.error));
  for (const entry of Array.isArray(history.history) ? history.history : []) {
    const receive = entry?.subtype === 'receive' || entry?.subtype === 'open' || entry?.type === 'receive';
    const link = typeof entry?.link === 'string' ? entry.link.toUpperCase() : '';
    if (receive && entry.amount === want && HASH_RE.test(link)) candidates.add(link);
  }

  for (const hash of candidates) {
    const payment = await confirmedSend(o, hash);
    if (payment) return payment;
  }
  return null;
}
