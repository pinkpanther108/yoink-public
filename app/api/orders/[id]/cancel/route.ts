import { NextRequest, NextResponse } from 'next/server';
import { cancelOrder } from '@/lib/db/queries/orders';

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const cancelled = await cancelOrder(params.id);
  return NextResponse.json({ cancelled });
}
