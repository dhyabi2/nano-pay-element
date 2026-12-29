import { LitElement, css, html, nothing, svg, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

import { canonicalAccount, formatXno, paymentLink, rawFromXno, withReference } from './nano.js';
import { qrPath } from './qr.js';
import { type NanoPayment, findPayment } from './watch.js';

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
@customElement('nano-pay')
export class NanoPay extends LitElement {
  static override styles = css`
    :host { display: inline-block; max-width: 22rem; font: inherit; color: inherit; }
    [hidden] { display: none; }
    .qr { display: block; width: 100%; max-width: 16rem; height: auto; margin: 0 auto 0.75rem; background: #fff; }
    .row { display: flex; gap: 0.5rem; align-items: center; margin: 0.25rem 0; }
    .row code { flex: 1; overflow-wrap: anywhere; font-size: 0.8em; }
    .amount { font-size: 1.25em; font-weight: 600; margin: 0.25rem 0; }
    .status { margin: 0.5rem 0 0; }
    .error { color: #b00020; }
  `;

  /** The Nano account to pay (`nano_…`, or the legacy `xrb_…`). */
  @property() account = '';
  /** The price in XNO, as a decimal string such as `"0.25"`. */
  @property() amount = '';
  /** Shown by the wallet as who is asking. */
  @property() label?: string;
  /** Shown by the wallet as what the payment is for. */
  @property() message?: string;
  /**
   * RPC URL of a Nano node to watch for the payment. It is called from the
   * browser, so it must allow CORS. Without it, nothing is watched.
   */
  @property({ attribute: 'node-url' }) nodeUrl?: string;
  /** Seconds between checks while watching. */
  @property({ attribute: 'poll-seconds', type: Number }) pollSeconds = 5;

  /** Where the payment stands. */
  @state() status: NanoPayStatus = 'idle';
  /** The exact amount asked, in raw: the price, plus a reference while the payment is watched. */
  @state() raw: bigint | null = null;
  @state() private copied: string | null = null;

  private timer: ReturnType<typeof setTimeout> | undefined;
  private run = 0;

  /** The account in its `nano_` form, or null when it is not a valid Nano account. */
  get payTo(): string | null {
    return canonicalAccount(this.account);
  }

  /** The `nano:` payment link, or null while the account or amount is invalid. */
  get link(): string | null {
    const account = this.payTo;
    if (!account || this.raw === null) return null;
    return paymentLink(account, this.raw, { label: this.label, message: this.message });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.stop();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Moved in the page: start watching again.
    if (this.hasUpdated) this.restart();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('amount') || changed.has('nodeUrl') || changed.has('account')) {
      const price = rawFromXno(this.amount);
      // The reference makes the amount unique, so it is only added when the
      // payment is watched. A new one is drawn whenever the price changes.
      this.raw = price === null ? null : this.nodeUrl ? withReference(price) : price;
      this.restart();
    }
  }

  private get problem(): string | null {
    if (!this.payTo) return 'This is not a valid Nano account.';
    if (this.raw === null) return 'This is not a valid XNO amount.';
    return null;
  }

  override render() {
    const problem = this.problem;
    if (problem) return html`<p class="error" part="error" role="alert">${problem}</p>`;
    const link = this.link!;
    const account = this.payTo!;
    const { size, path } = qrPath(link);
    return html`
      <a href=${link} aria-label="Open in a Nano wallet">
        <svg class="qr" part="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label=${`QR code for ${link}`}>
          ${svg`<path d=${path} fill="#000" shape-rendering="crispEdges"></path>`}
        </svg>
      </a>
      <p class="amount" part="amount"><bdi>${formatXno(this.raw!)} XNO</bdi></p>
      <div class="row">
        <code class="account" part="account">${account}</code>
        <button type="button" part="button" class="copy-account" @click=${() => this.copy(account)}>
          ${this.copied === account ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div class="row">
        <a class="open" href=${link}>Open in wallet</a>
        <button type="button" part="button" class="copy-link" @click=${() => this.copy(link)}>
          ${this.copied === link ? 'Copied' : 'Copy link'}
        </button>
      </div>
      ${this.statusLine()}
    `;
  }

  private statusLine() {
    const text = { idle: '', waiting: 'Waiting for the payment…', paid: 'Paid.', error: 'Cannot reach the node; still trying.' }[this.status];
    if (!text) return nothing;
    return html`<p class="status ${this.status}" part="status" aria-live="polite">${text}</p>`;
  }

  private async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied = text;
    } catch {
      this.copied = null;
    }
  }

  private stop(): void {
    this.run++;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private restart(): void {
    this.stop();
    const nodeUrl = this.nodeUrl;
    const account = this.payTo;
    const raw = this.raw;
    if (!nodeUrl || !account || raw === null || !this.isConnected) {
      this.status = 'idle';
      return;
    }
    const run = this.run;
    const since = Date.now() - 60_000;
    this.status = 'waiting';
    const tick = async (): Promise<void> => {
      let payment: NanoPayment | null = null;
      try {
        payment = await findPayment({ nodeUrl, account, raw, since });
        if (run !== this.run) return;
        this.status = 'waiting';
      } catch {
        // The node failed or answered something unexpected: keep trying.
        if (run !== this.run) return;
        this.status = 'error';
      }
      if (payment) {
        this.status = 'paid';
        this.dispatchEvent(new CustomEvent<NanoPayment>('nano-paid', { detail: payment, bubbles: true, composed: true }));
        return;
      }
      this.timer = setTimeout(tick, Math.max(1, this.pollSeconds) * 1000);
    };
    void tick();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'nano-pay': NanoPay;
  }
  interface HTMLElementEventMap {
    'nano-paid': CustomEvent<NanoPayment>;
  }
}
