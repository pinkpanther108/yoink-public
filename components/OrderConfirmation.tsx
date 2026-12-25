'use client';

interface OrderConfirmationProps {
  orderNumber: string;
  productTitle: string;
  price: number;
}

export function OrderConfirmation({ orderNumber, productTitle, price }: OrderConfirmationProps) {
  return (
    <div className="flex flex-col items-center gap-3 p-8 text-center bg-gray-900 border border-gray-700 rounded-2xl shadow-2xl">
      <div className="text-4xl">✓</div>
      <p className="text-xl font-bold text-white">Order placed!</p>
      <p className="text-gray-300 truncate max-w-xs">{productTitle}</p>
      <p className="text-gray-400">${(price / 100).toFixed(2)}</p>
      <p className="text-gray-500 text-sm font-mono">Order #{orderNumber}</p>
    </div>
  );
}
