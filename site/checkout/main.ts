/**
 * PixiForm Cloud checkout (Paddle, merchant of record). Cloud creates the transaction on its server and sends the
 * owner here with ?_ptxn=<transaction id>&token=<Paddle client-side token>. Paddle.js runs on this page, on the
 * website, never on the Cloud dashboard: the dashboard keeps owners' private keys, so no third-party script runs
 * there.
 *
 * The page accepts only a transaction id and a client-side token (both public by design) and returns only to Cloud.
 */
interface PaddleEvent { name?: string }
interface PaddleGlobal {
  Environment: { set(env: 'sandbox' | 'production'): void };
  Initialize(opts: { token: string; checkout?: { settings?: Record<string, unknown> }; eventCallback?: (e: PaddleEvent) => void }): void;
  Checkout: { open(opts: { transactionId: string; settings?: Record<string, unknown> }): void };
}

const CLOUD = 'https://cloud.pixiformui.lets.gen.in';
const note = document.getElementById('status')!;
const back = document.getElementById('back') as HTMLAnchorElement;
const params = new URLSearchParams(location.search);
const txn = params.get('_ptxn') ?? '';
const token = params.get('token') ?? '';

/** Where to go afterwards: Cloud, or a local Cloud during development. */
function returnTo(): string {
  const r = params.get('return');
  if (r) {
    try {
      const u = new URL(r);
      if (u.origin === CLOUD || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'))) return `${u.origin}/billing`;
    } catch { /* ignore */ }
  }
  return `${CLOUD}/billing`;
}

function fail(message: string): void {
  note.textContent = message;
}

const billing = returnTo();
back.href = billing;

if (!/^txn_[a-z0-9]{10,40}$/.test(txn) || !/^(test|live)_[A-Za-z0-9]{20,40}$/.test(token)) {
  fail('This checkout link is incomplete. Start again from Billing in PixiForm Cloud.');
} else {
  const script = document.createElement('script');
  script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
  script.onerror = () => fail('The checkout couldn’t load. Check your connection or content blockers, then try again.');
  script.onload = () => {
    const Paddle = (window as unknown as { Paddle?: PaddleGlobal }).Paddle;
    if (!Paddle) return fail('The checkout couldn’t load. Please try again.');
    if (token.startsWith('test_')) Paddle.Environment.set('sandbox');
    let loaded = false;
    let completed = false;
    Paddle.Initialize({
      token,
      checkout: { settings: { displayMode: 'overlay', successUrl: `${billing}?upgraded=1`, allowLogout: false } },
      eventCallback: (e) => {
        if (e.name === 'checkout.loaded') {
          loaded = true;
          note.textContent = 'Complete your payment in the checkout window.';
        } else if (e.name === 'checkout.completed') {
          completed = true;
          note.textContent = 'Payment received. Taking you back to Billing…';
        } else if (e.name === 'checkout.closed' && !completed) {
          location.href = billing;
        } else if (e.name === 'checkout.error') {
          fail('The checkout reported a problem. Please try again from Billing.');
        }
      },
    });
    // Paddle.js opens the checkout for ?_ptxn= by itself; open it explicitly if that didn't happen.
    setTimeout(() => {
      if (!loaded) Paddle.Checkout.open({ transactionId: txn });
    }, 4000);
  };
  document.head.append(script);
}

export {};
