const HASH_RE = /^[0-9A-F]{64}$/;
/** The node could not be asked; try again later. */
export class NodeUnavailable extends Error {
}
async function rpc(o, body) {
    const doFetch = o.fetch ?? fetch;
    let res;
    try {
        res = await doFetch(o.nodeUrl, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(o.headers ?? {}) },
            body: JSON.stringify(body),
        });
    }
    catch (e) {
        throw new NodeUnavailable(`node request failed: ${e.message}`);
    }
    if (!res.ok)
        throw new NodeUnavailable(`node answered ${res.status}`);
    let data;
    try {
        data = await res.json();
    }
    catch {
        throw new NodeUnavailable('node answered with invalid JSON');
    }
    if (!data || typeof data !== 'object')
        throw new NodeUnavailable('node answered with a non-object');
    return data;
}
async function confirmedSend(o, hash) {
    const info = await rpc(o, { action: 'block_info', json_block: 'true', hash });
    if (info.error)
        return null;
    const c = info.contents ?? {};
    if (info.confirmed !== 'true' || info.subtype !== 'send' || c.link_as_account !== o.account)
        return null;
    if (typeof info.amount !== 'string' || !/^\d+$/.test(info.amount) || BigInt(info.amount) !== o.raw)
        return null;
    const at = Number(info.local_timestamp) * 1000;
    if (!Number.isFinite(at) || at < o.since)
        return null;
    return { hash, from: String(info.block_account ?? ''), raw: o.raw, at };
}
/**
 * Looks for a confirmed send of exactly `raw` to `account`, made after `since`.
 * Reads both the blocks waiting to be received and the account's recent history,
 * because a wallet that receives on its own takes a payment out of the first list
 * within seconds. Every candidate is checked again with block_info. Reads only.
 */
export async function findPayment(o) {
    const want = o.raw.toString();
    const candidates = new Set();
    const receivable = await rpc(o, { action: 'receivable', account: o.account, count: '100', source: 'true' });
    if (receivable.error && receivable.error !== 'Account not found')
        throw new NodeUnavailable(String(receivable.error));
    const blocks = receivable.blocks && typeof receivable.blocks === 'object' ? receivable.blocks : {};
    for (const [hash, entry] of Object.entries(blocks)) {
        const amount = typeof entry === 'string' ? entry : entry?.amount;
        if (amount === want && HASH_RE.test(hash))
            candidates.add(hash);
    }
    const history = await rpc(o, { action: 'account_history', account: o.account, count: '100', raw: 'true' });
    if (history.error && history.error !== 'Account not found')
        throw new NodeUnavailable(String(history.error));
    for (const entry of Array.isArray(history.history) ? history.history : []) {
        const receive = entry?.subtype === 'receive' || entry?.subtype === 'open' || entry?.type === 'receive';
        const link = typeof entry?.link === 'string' ? entry.link.toUpperCase() : '';
        if (receive && entry.amount === want && HASH_RE.test(link))
            candidates.add(link);
    }
    for (const hash of candidates) {
        const payment = await confirmedSend(o, hash);
        if (payment)
            return payment;
    }
    return null;
}
//# sourceMappingURL=watch.js.map