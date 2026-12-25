'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useTransform, animate } from 'framer-motion';
import { ProductCard, type ProductCardProps } from './ProductCard';

interface CardStackProps {
  initialCards: ProductCardProps[];
  userId: string;
  onSwipe: (product: ProductCardProps, direction: 'right' | 'left') => void;
  onTagsUpdate?: (tags: string[]) => void;
}

export function CardStack({ initialCards, userId, onSwipe, onTagsUpdate }: CardStackProps) {
  const [cards, setCards] = useState(initialCards);
  const [topIndex, setTopIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const fetching = useRef(false);
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-150, 0, 150], [-30, 0, 30]);
  const opacity = useTransform(x, [-200, -100, 0, 100, 200], [0, 1, 1, 1, 0]);

  const visibleCards = cards.slice(topIndex, topIndex + 3);

  const fetchMore = useCallback(async () => {
    // Only one refill at a time, otherwise two refills can queue the same products twice.
    if (fetching.current) return;
    fetching.current = true;
    try {
      const res = await fetch(`/api/cards?userId=${encodeURIComponent(userId)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.products?.length) {
        // /api/cards returns every unswiped product, which includes cards already waiting in
        // this stack. Without this filter a product could show up twice, and a second right
        // swipe on it would place a second order.
        setCards((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          return [...prev, ...data.products.filter((p: ProductCardProps) => !seen.has(p.id))];
        });
      }
      if (data.topTags && onTagsUpdate) onTagsUpdate(data.topTags);
    } finally {
      fetching.current = false;
    }
  }, [userId, onTagsUpdate]);

  const swipe = useCallback(
    async (direction: 'right' | 'left') => {
      const card = cards[topIndex];
      if (!card || busy) return;
      setBusy(true);
      await animate(x, direction === 'right' ? 500 : -500, { duration: 0.2 });
      x.set(0);
      onSwipe(card, direction);
      const next = topIndex + 1;
      setTopIndex(next);
      setBusy(false);
      if (cards.length - next < 5) fetchMore();
    },
    [cards, topIndex, busy, x, onSwipe, fetchMore]
  );

  function handleDragEnd(_: unknown, info: { offset: { x: number } }) {
    if (Math.abs(info.offset.x) > 100) {
      swipe(info.offset.x > 0 ? 'right' : 'left');
    } else {
      animate(x, 0, { type: 'spring', stiffness: 300, damping: 20 });
    }
  }

  // Keyboard: left arrow passes, right arrow yoinks.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') swipe('right');
      if (e.key === 'ArrowLeft') swipe('left');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [swipe]);

  // Try to refill once when the stack runs out instead of stopping at a dead end.
  useEffect(() => {
    if (visibleCards.length === 0) fetchMore();
  }, [visibleCards.length, fetchMore]);

  if (visibleCards.length === 0) {
    return (
      <p className="font-jost text-center" style={{ fontSize: '13px', color: 'rgba(27,42,74,0.5)' }}>
        You&apos;re all caught up. New finds are on the way.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative w-[340px] h-[520px]" aria-live="polite">
        {visibleCards
          .slice()
          .reverse()
          .map((card, reversedIdx) => {
            const stackIdx = visibleCards.length - 1 - reversedIdx;
            const isTop = stackIdx === 0;
            const scale = 1 - stackIdx * 0.04;
            const translateY = stackIdx * 12;

            return (
              <motion.div
                key={card.id}
                className="absolute inset-0"
                aria-hidden={!isTop}
                style={isTop ? { x, rotate, opacity, zIndex: 10 } : { scale, y: translateY, zIndex: 10 - stackIdx }}
                drag={isTop ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                onDragEnd={isTop ? handleDragEnd : undefined}
              >
                <ProductCard {...card} />
              </motion.div>
            );
          })}
      </div>

      {/* Buttons, so swiping also works by tap, keyboard and screen reader */}
      <div className="flex items-center gap-6">
        <button
          type="button"
          onClick={() => swipe('left')}
          disabled={busy}
          aria-label={`Pass on ${visibleCards[0].title}`}
          className="font-jost"
          style={{ width: 56, height: 56, borderRadius: '50%', border: '1px solid rgba(27,42,74,0.18)', background: '#fff', fontSize: 20, color: 'rgba(27,42,74,0.6)' }}
        >
          ✕
        </button>
        <button
          type="button"
          onClick={() => swipe('right')}
          disabled={busy}
          aria-label={`Yoink ${visibleCards[0].title}, this places an order`}
          className="font-jost"
          style={{ width: 56, height: 56, borderRadius: '50%', border: 'none', background: 'var(--navy)', fontSize: 20, color: 'var(--gold)' }}
        >
          ♥
        </button>
      </div>
    </div>
  );
}
