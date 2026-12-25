'use client';

import { useState } from 'react';
import { CardStack } from '@/components/CardStack';
import { CancelBanner } from '@/components/CancelBanner';
import type { ProductCardProps } from '@/components/ProductCard';

interface ActiveOrder {
  id: string;
  cancelDeadline: string;
  productTitle: string;
  productPrice: number;
}

interface DiscoverClientProps {
  userId: string;
  initialCards: ProductCardProps[];
}

export default function DiscoverClient({ userId, initialCards }: DiscoverClientProps) {
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(null);
  const [topTags, setTopTags] = useState<string[]>([]);

  async function handleSwipe(product: ProductCardProps, direction: 'right' | 'left') {
    const res = await fetch('/api/swipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, productId: product.id, direction }),
    });
    const data = await res.json();
    if (direction === 'right' && data.order) {
      setActiveOrder({
        id: data.order.id,
        cancelDeadline: data.order.cancelDeadline,
        productTitle: product.title,
        productPrice: product.price,
      });
    }
  }

  return (
    <main
      className="flex min-h-screen flex-col items-center justify-between"
      style={{ backgroundColor: 'var(--cream)', paddingTop: '36px', paddingBottom: '32px' }}
    >
      {/* Header */}
      <header className="flex flex-col items-center gap-1 w-full px-6">
        <h1
          className="font-cormorant text-navy"
          style={{ fontSize: '36px', fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1 }}
        >
          Y<span style={{ fontSize: '30px' }}>🐽</span>
          <span style={{ color: 'var(--gold)' }}>ink</span>
        </h1>
        <p
          className="font-jost text-center"
          style={{ fontSize: '11px', letterSpacing: '0.14em', color: 'rgba(27,42,74,0.5)', textTransform: 'uppercase' }}
        >
          curated for you
        </p>
      </header>

      {/* Card stack — vertically centered in remaining space */}
      <div className="flex flex-col items-center gap-5 flex-1 justify-center w-full">
        <CardStack
          initialCards={initialCards}
          userId={userId}
          onSwipe={handleSwipe}
          onTagsUpdate={setTopTags}
        />

        {/* Swipe hint */}
        <div
          className="flex items-center gap-3 font-jost"
          style={{ fontSize: '10px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(27,42,74,0.35)' }}
        >
          <span>← pass</span>
          <span style={{ color: 'rgba(27,42,74,0.18)' }}>·</span>
          <span>yoink →</span>
        </div>
      </div>

      {/* Preference tags */}
      {topTags.length > 0 && (
        <div className="flex gap-2 flex-wrap justify-center px-6 w-full max-w-sm">
          {topTags.map(tag => (
            <span
              key={tag}
              className="font-jost"
              style={{
                fontSize: '9px',
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: 'rgba(27, 42, 74, 0.5)',
                border: '1px solid rgba(27, 42, 74, 0.15)',
                borderRadius: '20px',
                padding: '3px 9px',
              }}
            >
              {tag.split(':')[1] ?? tag}
            </span>
          ))}
        </div>
      )}

      {activeOrder && (
        <CancelBanner
          orderId={activeOrder.id}
          cancelDeadline={activeOrder.cancelDeadline}
          productTitle={activeOrder.productTitle}
          productPrice={activeOrder.productPrice}
          onDismiss={() => setActiveOrder(null)}
        />
      )}
    </main>
  );
}
