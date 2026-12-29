import { LitElement, type PropertyValues } from 'lit';
import { type NanoPayment } from './watch.js';
export type NanoPayStatus = 'idle' | 'waiting' | 'paid' | 'error';
/**
 * `<nano-pay>` asks for a payment in Nano (XNO). It shows:
 * - the amount;
 * - the account, with its checksum verified;
 * - a `nano:` link that opens a wallet with the account and the exact amount
 *   filled in;
 * - the link's QR code.
 *
 * With a `node-url` it watches for the payment and fires `nano-paid` once the
 * send is confirmed. The money goes straight from the customer's wallet to
 * `account`; the element holds no key and moves nothing.
 *
 * @fires nano-paid - `detail` is the confirmed payment: `{ hash, from, raw, at }`.
 * @csspart qr - The QR code.
 * @csspart amount - The amount line.
 * @csspart account - The account.
 * @csspart button - Each button.
 * @csspart status - The status line.
 * @csspart error - The error shown for a bad account or amount.
 */
export declare class NanoPay extends LitElement {
    static styles: import("lit").CSSResult;
    /** The Nano account to pay (`nano_…`, or the legacy `xrb_…`). */
    account: string;
    /** The price in XNO, as a decimal string such as `"0.25"`. */
    amount: string;
    /** Shown by the wallet as who is asking. */
    label?: string;
    /** Shown by the wallet as what the payment is for. */
    message?: string;
    /**
     * RPC URL of a Nano node to watch for the payment. It is called from the
     * browser, so it must allow CORS. Without it, nothing is watched.
     */
    nodeUrl?: string;
    /** Seconds between checks while watching. */
    pollSeconds: number;
    /** Where the payment stands. */
    status: NanoPayStatus;
    /** The exact amount asked, in raw: the price, plus a reference while the payment is watched. */
    raw: bigint | null;
    private copied;
    private timer;
    private run;
    /** The account in its `nano_` form, or null when it is not a valid Nano account. */
    get payTo(): string | null;
    /** The `nano:` payment link, or null while the account or amount is invalid. */
    get link(): string | null;
    disconnectedCallback(): void;
    connectedCallback(): void;
    protected willUpdate(changed: PropertyValues<this>): void;
    private get problem();
    render(): import("lit-html").TemplateResult<1>;
    private statusLine;
    private copy;
    private stop;
    private restart;
}
declare global {
    interface HTMLElementTagNameMap {
        'nano-pay': NanoPay;
    }
    interface HTMLElementEventMap {
        'nano-paid': CustomEvent<NanoPayment>;
    }
}
