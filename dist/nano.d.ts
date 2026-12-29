/** 1 XNO is 10^30 raw, the unit a Nano node and a payment link count in. */
export declare const RAW_PER_XNO: bigint;
/**
 * The account in its nano_ spelling, or null when it is not a Nano account.
 * The last 8 characters are a checksum, so a mistyped account is refused
 * rather than shown to a customer who would send money nobody can spend.
 */
export declare function canonicalAccount(account: unknown): string | null;
/** "0.25" XNO to raw. Null for anything that is not a positive amount with at most 30 decimals. */
export declare function rawFromXno(xno: unknown): bigint | null;
/** Raw to XNO without rounding: 2.5 * 10^29 raw is "0.25". */
export declare function formatXno(raw: bigint): string;
/**
 * A raw amount just above `raw`, different in its last digits on every call,
 * so that a payment of it can be told apart from other payments of the same
 * price to the same account. The difference is below a millionth of an XNO,
 * so it does not show in a wallet; the customer must pay through the link or
 * the QR code, which carry the exact amount.
 */
export declare function withReference(raw: bigint): bigint;
export interface PaymentLinkOptions {
    /** Shown by the wallet as who is asking, for example the shop's name. */
    label?: string;
    /** Shown by the wallet as what the payment is for. */
    message?: string;
}
/** nano:<account>?amount=<raw>&label=...&message=..., the link a Nano wallet opens with everything filled in. */
export declare function paymentLink(account: string, raw: bigint, options?: PaymentLinkOptions): string;
