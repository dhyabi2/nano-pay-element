# nano-pay-element

`<nano-pay>` is a web component, built with [Lit](https://lit.dev), that asks for a payment in [Nano (XNO)](https://docs.nano.org/). It shows:

- the amount;
- your account, with its checksum verified;
- a `nano:` link that opens the customer's wallet with the account and the exact amount filled in;
- the link's QR code.

Give it a node URL and it also watches for the payment. It fires `nano-paid` once the send is confirmed.

The money goes straight from the customer's wallet to your account. There is no payment provider in between, and the element holds no key that could move funds. Nano has no fees and confirms in about a second.

It is a standard custom element, so it works in plain HTML and in any framework: React, Vue, Svelte, Angular, htmx, server-rendered pages.

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/dhyabi2/nano-pay-element@v0.1.0/dist/nano-pay.bundle.js"></script>

<nano-pay
  account="nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3"
  amount="0.25"
  label="My Shop"
  message="Order 1042"
  node-url="/api/nano-node"
></nano-pay>

<script>
  document.querySelector('nano-pay').addEventListener('nano-paid', (e) => {
    // e.detail.hash is the customer's send block; confirm it on your server before you ship.
    console.log('paid', e.detail.hash);
  });
</script>
```

## Install

The bundle above has no dependencies (Lit included, 54 KB minified). To use it with a bundler instead:

```bash
npm install https://github.com/dhyabi2/nano-pay-element/releases/download/v0.1.0/nano-pay-element-0.1.0.tgz
```

```js
import 'nano-pay-element';
```

## Attributes, properties and event

| Attribute | Property | |
|---|---|---|
| `account` (required) | `account` | Your Nano account, `nano_…` (or the legacy `xrb_…`). A mistyped account shows an error instead of a QR code. |
| `amount` (required) | `amount` | The price in XNO as a decimal string, such as `"0.25"`. Up to 30 decimals; `1 XNO = 10^30 raw`. |
| `label`, `message` | same | Shown by the wallet: who is asking, and what for. |
| `node-url` | `nodeUrl` | RPC URL of a Nano node to watch. Without it, nothing is watched. |
| `poll-seconds` | `pollSeconds` | Seconds between checks (default 5). |
| | `status` | `idle`, `waiting`, `paid` or `error` (node unreachable, still trying). |
| | `raw` | The exact amount asked, in raw, as a `bigint`. |

`nano-paid` bubbles and crosses shadow roots. Its `detail` is `{ hash, from, raw, at }`.

Style it from outside with the parts `qr`, `amount`, `account`, `button`, `status` and `error`, for example `nano-pay::part(button) { border-radius: 6px; }`. The component's custom elements manifest is `custom-elements.json`.

## How a payment is recognised

Nano payments carry no reference, so the amount carries it. With `node-url` set, the element asks for the price plus a few random raw, always less than a millionth of an XNO. That exact amount goes into the link and the QR code, so the customer must pay through one of them.

The element reads two lists from the node:

- `receivable`: payments not received yet;
- `account_history`: payments a wallet that receives automatically has already pocketed.

It confirms each candidate with `block_info`. A candidate counts only if it is a confirmed send, to your account, of exactly that amount, seen in the last minute or later. Those three calls only read; nothing is signed or sent.

The browser calls the node, so the node must allow CORS. The usual setup is a small endpoint on your own server that forwards those three actions to your node. Your node URL and any key then stay private.

**`nano-paid` is a convenience for the customer's screen, not proof.** Anyone can open the browser's developer tools. Before you ship anything, check the block hash on your server with `block_info`: a confirmed send, to your account, of the amount you asked.

## Helpers

The same module exports the pieces it is built from:

```js
import { canonicalAccount, rawFromXno, formatXno, paymentLink, withReference, findPayment } from 'nano-pay-element';

canonicalAccount('xrb_3t6k…');         // 'nano_3t6k…', or null if the checksum is wrong
rawFromXno('0.25');                     // 250000000000000000000000000000n
paymentLink(account, raw, { label });   // 'nano:nano_…?amount=…&label=…'
await findPayment({ nodeUrl, account, raw, since });  // { hash, from, raw, at } or null
```

## Development

```bash
npm install
npm test          # vitest + happy-dom
npm run build     # dist/, the CDN bundle and custom-elements.json
```

Contributions are welcome: open an issue or a pull request.

MIT licensed.
