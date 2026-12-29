import { afterEach, describe, expect, it, vi } from 'vitest';

import '../src/index.js';
import type { NanoPay } from '../src/nano-pay.js';
import type { NanoPayment } from '../src/watch.js';
import { FakeNode, hash } from './fake-node.js';

const SHOP = 'nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3';

async function mount(attrs: Record<string, string>): Promise<NanoPay> {
  const el = document.createElement('nano-pay');
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  await el.updateComplete;
  return el;
}

const q = (el: NanoPay, sel: string) => el.shadowRoot!.querySelector(sel);

describe('<nano-pay>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('shows the amount, the account, the nano: link and a QR code', async () => {
    const el = await mount({ account: SHOP, amount: '0.25', label: 'Shop', message: 'Order 7' });
    const link = `nano:${SHOP}?amount=250000000000000000000000000000&label=Shop&message=Order%207`;
    expect(q(el, '.amount')?.textContent).toContain('0.25 XNO');
    expect(q(el, '.account')?.textContent).toBe(SHOP);
    expect(q(el, 'a.open')?.getAttribute('href')).toBe(link);
    expect(q(el, 'svg.qr path')?.getAttribute('d')).toMatch(/^M\d+ \d+h1v1h-1z/);
    expect(q(el, '.status')).toBeNull();
    expect(el.status).toBe('idle');
  });

  it('accepts the legacy xrb_ form and shows the nano_ one', async () => {
    const el = await mount({ account: SHOP.replace('nano_', 'xrb_'), amount: '1' });
    expect(q(el, '.account')?.textContent).toBe(SHOP);
  });

  it('refuses a mistyped account instead of showing it', async () => {
    const el = await mount({ account: SHOP.slice(0, -1) + '1', amount: '0.25' });
    expect(q(el, '[role=alert]')?.textContent).toContain('not a valid Nano account');
    expect(q(el, 'a.open')).toBeNull();
    expect(q(el, 'svg')).toBeNull();
  });

  it('refuses an amount that is not a positive XNO decimal', async () => {
    const el = await mount({ account: SHOP, amount: '-1' });
    expect(q(el, '[role=alert]')?.textContent).toContain('not a valid XNO amount');
  });

  it('updates when the amount property changes', async () => {
    const el = await mount({ account: SHOP, amount: '1' });
    el.amount = '2.5';
    await el.updateComplete;
    expect(q(el, '.amount')?.textContent).toContain('2.5 XNO');
    expect(q(el, 'a.open')?.getAttribute('href')).toContain('amount=2500000000000000000000000000000');
  });

  it('watches the node and fires nano-paid once the payment is confirmed', async () => {
    const node = new FakeNode();
    vi.stubGlobal('fetch', node.fetch);
    const el = await mount({ account: SHOP, amount: '0.25', 'node-url': 'https://node.example/rpc', 'poll-seconds': '1' });
    const paid = new Promise<NanoPayment>((resolve) => el.addEventListener('nano-paid', (e) => resolve(e.detail)));

    const raw = el.raw!;
    expect(raw > 25n * 10n ** 28n && raw < 25n * 10n ** 28n + 10n ** 24n).toBe(true);
    expect(q(el, 'a.open')?.getAttribute('href')).toBe(`nano:${SHOP}?amount=${raw}`);
    await vi.waitFor(() => expect(el.status).toBe('waiting'));

    node.sends.push({ hash: hash(1), to: SHOP, raw, at: Math.floor(Date.now() / 1000) });
    expect((await paid).hash).toBe(hash(1));
    await el.updateComplete;
    expect(q(el, '.status')?.textContent).toContain('Paid');
  });

  it('keeps trying while the node is down', async () => {
    const node = new FakeNode();
    node.down = true;
    vi.stubGlobal('fetch', node.fetch);
    const el = await mount({ account: SHOP, amount: '0.25', 'node-url': 'https://node.example/rpc', 'poll-seconds': '1' });
    await vi.waitFor(() => expect(el.status).toBe('error'));
    node.down = false;
    node.sends.push({ hash: hash(2), to: SHOP, raw: el.raw!, at: Math.floor(Date.now() / 1000) });
    await vi.waitFor(() => expect(el.status).toBe('paid'), { timeout: 4000 });
  });

  it('stops watching when removed from the page', async () => {
    const node = new FakeNode();
    vi.stubGlobal('fetch', node.fetch);
    const el = await mount({ account: SHOP, amount: '0.25', 'node-url': 'https://node.example/rpc', 'poll-seconds': '1' });
    await vi.waitFor(() => expect(node.calls.length).toBeGreaterThan(0));
    el.remove();
    await new Promise((r) => setTimeout(r, 50));
    const before = node.calls.length;
    await new Promise((r) => setTimeout(r, 1500));
    expect(node.calls.length).toBe(before);
  });
});
