import { NextRequest, NextResponse } from 'next/server';
import { recordSwipe } from '@/lib/db/queries/swipes';
import { createOrder } from '@/lib/db/queries/orders';

export async function POST(req: NextRequest) {
  // A right swipe places a real order with the stored payment details, so the user comes
  // from the server, not from the request body. (Single demo user for now; swap this for the
  // signed-in session's user when accounts exist.)
  const userId = process.env.DEMO_USER_ID;
  if (!userId) {
    return NextResponse.json({ error: 'server not configured' }, { status: 500 });
  }
  const { productId, direction } = await req.json();
  if (!productId || (direction !== 'right' && direction !== 'left')) {
    return NextResponse.json({ error: "productId and direction ('right' or 'left') required" }, { status: 400 });
  }

  const swipeId = await recordSwipe(userId, productId, direction);

  let order = null;
  if (direction === 'right') {
    order = await createOrder(userId, productId);
  }

  return NextResponse.json({
    swipeId,
    order: order ? { id: order.id, cancelDeadline: order.cancel_deadline } : null,
  });
}
