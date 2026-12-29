/** A Nano node for tests: answers receivable, account_history and block_info from a list of sends. */
export interface FakeSend {
  hash: string;
  to: string;
  from?: string;
  raw: bigint;
  /** Unix seconds. */
  at: number;
  confirmed?: boolean;
  /** Already pocketed by the receiving wallet: in history, not in receivable. */
  received?: boolean;
}

export function hash(n: number): string {
  return n.toString(16).toUpperCase().padStart(64, '0');
}

export class FakeNode {
  sends: FakeSend[] = [];
  down = false;
  calls: string[] = [];

  readonly fetch = (async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    this.calls.push(body.action);
    if (this.down) return new Response('busy', { status: 502 });
    return Response.json(this.answer(body));
  }) as unknown as typeof fetch;

  private answer(body: any): unknown {
    switch (body.action) {
      case 'receivable': {
        const blocks: Record<string, unknown> = {};
        for (const s of this.sends) if (s.to === body.account && !s.received) blocks[s.hash] = { amount: s.raw.toString(), source: s.from };
        return { blocks: Object.keys(blocks).length ? blocks : '' };
      }
      case 'account_history':
        return {
          account: body.account,
          history: this.sends
            .filter((s) => s.to === body.account && s.received)
            .map((s, i) => ({ type: 'state', subtype: 'receive', hash: hash(9000 + i), link: s.hash, amount: s.raw.toString(), local_timestamp: String(s.at), confirmed: 'true' })),
        };
      case 'block_info': {
        const s = this.sends.find((x) => x.hash === body.hash);
        if (!s) return { error: 'Block not found' };
        return {
          block_account: s.from ?? 'nano_1payer',
          amount: s.raw.toString(),
          local_timestamp: String(s.at),
          confirmed: s.confirmed === false ? 'false' : 'true',
          subtype: 'send',
          contents: { type: 'state', link_as_account: s.to },
        };
      }
      default:
        return { error: 'unknown action' };
    }
  }
}
