import { NextRequest, NextResponse } from 'next/server';
import { getOrder } from '@/lib/db/queries/orders';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const order = await getOrder(params.id);
  if (!order) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  return NextResponse.json({ status: order.status, confirmationData: order.confirmation_data });
}
