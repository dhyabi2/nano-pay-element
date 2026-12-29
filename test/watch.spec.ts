import { beforeEach, describe, expect, it } from 'vitest';

import { FakeNode, hash } from './fake-node.js';
import { NodeUnavailable, findPayment } from '../src/watch.js';

const SHOP = 'nano_3t6k35gi95xu6tergt6p69ck76ogmitsa8mnijtpxm9fkcm736xtoncuohr3';
const NOW = 1_800_000_000;
const PRICE = 25n * 10n ** 28n + 123n;

describe('findPayment', () => {
  let node: FakeNode;
  const find = () => findPayment({ nodeUrl: 'https://node.example/rpc', account: SHOP, raw: PRICE, since: (NOW - 60) * 1000, fetch: node.fetch });

  beforeEach(() => (node = new FakeNode()));

  it('finds a payment still waiting to be received', async () => {
    node.sends.push({ hash: hash(1), to: SHOP, raw: PRICE, at: NOW, from: 'nano_1customer' });
    expect(await find()).toEqual({ hash: hash(1), from: 'nano_1customer', raw: PRICE, at: NOW * 1000 });
  });

  it('finds a payment the wallet has already received', async () => {
    node.sends.push({ hash: hash(2), to: SHOP, raw: PRICE, at: NOW, received: true });
    expect((await find())?.hash).toBe(hash(2));
  });

  it('ignores other amounts, other accounts, older payments and unconfirmed ones', async () => {
    node.sends.push(
      { hash: hash(3), to: SHOP, raw: PRICE - 1n, at: NOW },
      { hash: hash(4), to: 'nano_1other', raw: PRICE, at: NOW },
      { hash: hash(5), to: SHOP, raw: PRICE, at: NOW - 3600, received: true },
      { hash: hash(6), to: SHOP, raw: PRICE, at: NOW, confirmed: false },
    );
    expect(await find()).toBeNull();
  });

  it('says the node is unavailable instead of "not paid" when it fails', async () => {
    node.down = true;
    await expect(find()).rejects.toBeInstanceOf(NodeUnavailable);
  });

  it('only reads: receivable, account_history and block_info', async () => {
    node.sends.push({ hash: hash(7), to: SHOP, raw: PRICE, at: NOW });
    await find();
    expect(new Set(node.calls)).toEqual(new Set(['receivable', 'account_history', 'block_info']));
  });
});
