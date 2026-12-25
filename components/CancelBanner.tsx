'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { OrderConfirmation } from './OrderConfirmation';

interface CancelBannerProps {
  orderId: string;
  cancelDeadline: string;
  productTitle: string;
  productPrice: number;
  onDismiss: () => void;
}

export function CancelBanner({ orderId, cancelDeadline, productTitle, productPrice, onDismiss }: CancelBannerProps) {
  const [secondsLeft, setSecondsLeft] = useState(() => {
    return Math.max(0, Math.ceil((new Date(cancelDeadline).getTime() - Date.now()) / 1000));
  });
  const [phase, setPhase] = useState<'countdown' | 'polling' | 'confirmed' | 'failed' | 'too-late'>('countdown');
  const [orderNumber, setOrderNumber] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const tick = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((new Date(cancelDeadline).getTime() - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) {
        clearInterval(tick);
        setPhase('polling');
      }
    }, 500);
    return () => clearInterval(tick);
  }, [cancelDeadline]);

  useEffect(() => {
    if (phase !== 'polling') return;
    pollRef.current = setInterval(async () => {
      const res = await fetch(`/api/orders/${orderId}/status`).catch(() => null);
      if (!res || !res.ok) return;
      const data = await res.json();
      if (data.status === 'confirmed') {
        clearInterval(pollRef.current!);
        setOrderNumber(orderId.slice(0, 8).toUpperCase());
        setPhase('confirmed');
      } else if (data.status === 'failed' || data.status === 'cancelled') {
        clearInterval(pollRef.current!);
        setPhase('failed');
      }
    }, 3000);
    return () => clearInterval(pollRef.current!);
  }, [phase, orderId]);

  async function handleCancel() {
    // The cancel route answers { cancelled: false } when the order is already past the point of
    // no return. Before, the banner closed either way, so a late cancel looked like it worked
    // while the order still went through.
    try {
      const res = await fetch(`/api/orders/${orderId}/cancel`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.cancelled) {
        onDismiss();
        return;
      }
    } catch {
      // fall through
    }
    setPhase('too-late');
  }

  if (phase === 'confirmed') {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-black/60 z-50" onClick={onDismiss}>
        <OrderConfirmation orderNumber={orderNumber} productTitle={productTitle} price={productPrice} />
      </div>
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        className="fixed bottom-6 left-0 right-0 mx-auto w-fit z-50"
      >
        <div
          className="flex items-center gap-4 px-6 py-4"
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid rgba(27, 42, 74, 0.12)',
            borderRadius: '18px',
            boxShadow: '0 8px 40px rgba(27, 42, 74, 0.16)',
          }}
        >
          {phase === 'countdown' && (
            <>
              <div className="text-center">
                <p
                  className="font-jost"
                  style={{ fontSize: '9px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'rgba(27,42,74,0.45)', marginBottom: '2px' }}
                >
                  cancels in
                </p>
                <p
                  className="font-cormorant font-semibold"
                  style={{ fontSize: '28px', lineHeight: 1, color: 'var(--navy)' }}
                >
                  {secondsLeft}s
                </p>
              </div>
              <div style={{ width: '1px', height: '40px', backgroundColor: 'rgba(27,42,74,0.1)' }} />
              <div>
                <p
                  className="font-jost font-medium truncate"
                  style={{ fontSize: '13px', color: 'var(--ink)', maxWidth: '160px' }}
                >
                  {productTitle}
                </p>
                <p
                  className="font-jost"
                  style={{ fontSize: '12px', color: 'var(--gold)' }}
                >
                  ${(productPrice / 100).toFixed(2)}
                </p>
              </div>
              <button
                onClick={handleCancel}
                className="font-jost font-medium transition-opacity hover:opacity-70"
                style={{ fontSize: '12px', letterSpacing: '0.08em', color: '#B94040', marginLeft: '4px' }}
              >
                Cancel
              </button>
            </>
          )}
          {phase === 'polling' && (
            <p
              className="font-jost"
              style={{ fontSize: '13px', color: 'rgba(27,42,74,0.6)' }}
            >
              Order processing…
            </p>
          )}
          {phase === 'too-late' && (
            <p className="font-jost" style={{ fontSize: '13px', color: '#B94040' }}>
              Too late to cancel, this order is already going through.{' '}
              <button onClick={() => setPhase('polling')} className="underline">OK</button>
            </p>
          )}
          {phase === 'failed' && (
            <p
              className="font-jost"
              style={{ fontSize: '13px', color: '#B94040' }}
            >
              Order failed.{' '}
              <button onClick={onDismiss} className="underline">Dismiss</button>
            </p>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
