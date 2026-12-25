import { claimExpiredOrders, getInProgressOrders, resolveOrder } from '@/lib/db/queries/orders';
import { countUnswipedProducts } from '@/lib/db/queries/products';
import { executeCheckout, pollCheckoutStatus } from './checkout-executor';
import { runQueueRefreshAgent } from './discovery-agent';

const DEMO_USER_ID = process.env.DEMO_USER_ID!;
const TICK_MS = 2000;
const QUEUE_REFILL_THRESHOLD = 5;
// Wait at least this long between discovery runs, so a run that finds nothing
// doesn't call Gemini and TinyFish again every tick.
const REFILL_COOLDOWN_MS = 60_000;
let lastRefillAt = 0;

async function tick(): Promise<void> {
  // 1. Claim expired pending orders and fire checkout
  const claimed = await claimExpiredOrders();
  for (const order of claimed) {
    // If the checkout run never starts, mark the order failed. Otherwise it keeps
    // tinyfish_run_id = 'claiming' and status 'pending' forever, and the UI spins on
    // "Order processing…" with nothing behind it.
    await executeCheckout(order).catch(async (err) => {
      console.error(`[checkout] could not start order ${order.id}`, err);
      await resolveOrder(order.id, 'failed', { error: String(err) }).catch(console.error);
    });
  }

  // 2. Poll in-progress orders
  const inProgress = await getInProgressOrders();
  for (const order of inProgress) {
    await pollCheckoutStatus(order).catch(console.error);
  }

  // 3. Top up queue if low
  const queueSize = await countUnswipedProducts(DEMO_USER_ID);
  if (queueSize < QUEUE_REFILL_THRESHOLD && Date.now() - lastRefillAt > REFILL_COOLDOWN_MS) {
    lastRefillAt = Date.now();
    await runQueueRefreshAgent(DEMO_USER_ID).catch(console.error);
  }
}

async function main(): Promise<void> {
  if (!DEMO_USER_ID) {
    console.error('[agent] DEMO_USER_ID env var is required');
    process.exit(1);
  }
  console.log('[agent] loop started');
  while (true) {
    await tick().catch(console.error);
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

main();
