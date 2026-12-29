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
export declare class NodeUnavailable extends Error {
}
/**
 * Looks for a confirmed send of exactly `raw` to `account`, made after `since`.
 * Reads both the blocks waiting to be received and the account's recent history,
 * because a wallet that receives on its own takes a payment out of the first list
 * within seconds. Every candidate is checked again with block_info. Reads only.
 */
export declare function findPayment(o: WatchOptions): Promise<NanoPayment | null>;
