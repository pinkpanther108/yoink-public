import { fireCheckout, pollCheckoutRunStatus } from '@/lib/tinyfish/checkout';
import { updateOrderRunId, resolveOrder, Order } from '@/lib/db/queries/orders';
import { db } from '@/lib/db/client';

async function getProductUrl(productId: string): Promise<string> {
  const { rows } = await db.query<{ product_url: string }>(
    'SELECT product_url FROM products WHERE id = $1',
    [productId]
  );
  if (!rows[0]) throw new Error(`Product not found: ${productId}`);
  return rows[0].product_url;
}

export async function executeCheckout(order: Order): Promise<void> {
  const productUrl = await getProductUrl(order.product_id);
  const { runId } = await fireCheckout(productUrl);
  await updateOrderRunId(order.id, runId);
  console.log(`[checkout] fired run ${runId} for order ${order.id}`);
}

export async function pollCheckoutStatus(order: Order): Promise<void> {
  const result = await pollCheckoutRunStatus(order.tinyfish_run_id!);
  if (!result.done) return;

  if (result.success) {
    await resolveOrder(order.id, 'confirmed', { orderNumber: result.orderNumber });
    console.log(`[checkout] confirmed order ${order.id}`);
  } else {
    await resolveOrder(order.id, 'failed');
    console.log(`[checkout] failed order ${order.id}`);
  }
}
