'use client';

import { useState } from 'react';

export interface ProductCardProps {
  id: string;
  title: string;
  price: number;
  image_url: string;
  attributes: Record<string, string>;
}

export function ProductCard({ title, price, image_url, attributes }: ProductCardProps) {
  const { brand, material, style, color, fit } = attributes;
  const tags = [material, color, fit, style].filter(Boolean).slice(0, 4);
  const [imgFailed, setImgFailed] = useState(false);
  // Some store sites refuse images requested from other sites, so send no referrer,
  // and fall back to a plain panel instead of a broken image.
  const src = image_url?.startsWith('//') ? `https:${image_url}` : image_url;
  const showImage = Boolean(src) && !imgFailed;

  return (
    <div
      className="w-full h-full flex flex-col bg-white select-none overflow-hidden"
      style={{
        borderRadius: '20px',
        boxShadow: '0 4px 32px rgba(27, 42, 74, 0.13), 0 1px 4px rgba(27, 42, 74, 0.07)',
      }}
    >
      {/* Image — top 52% */}
      <div className="relative shrink-0" style={{ height: '54%' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {showImage ? (
          <img
            src={src}
            alt={title}
            className="w-full h-full object-cover"
            draggable={false}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center font-jost"
            style={{ backgroundColor: 'rgba(27, 42, 74, 0.06)', color: 'rgba(27, 42, 74, 0.5)', fontSize: '12px', letterSpacing: '0.1em', textTransform: 'uppercase' }}
          >
            {attributes.brand || 'Photo unavailable'}
          </div>
        )}
        {/* Subtle vignette at the bottom of the image */}
        <div
          className="absolute bottom-0 left-0 right-0"
          style={{
            height: '40px',
            background: 'linear-gradient(to top, rgba(255,255,255,0.25), transparent)',
          }}
        />
      </div>

      {/* Divider */}
      <div style={{ height: '1px', backgroundColor: 'rgba(27, 42, 74, 0.08)', flexShrink: 0 }} />

      {/* Content — bottom 48% */}
      <div className="flex flex-col flex-1 px-5 pt-4 pb-4 gap-1 min-h-0 overflow-hidden">
        {brand && (
          <span
            className="font-jost text-navy shrink-0"
            style={{ fontSize: '9px', letterSpacing: '0.18em', textTransform: 'uppercase', fontWeight: 500 }}
          >
            {brand}
          </span>
        )}

        <h2
          className="font-cormorant text-ink leading-tight shrink-0"
          style={{ fontSize: '19px', fontWeight: 600, lineHeight: 1.25 }}
        >
          {title}
        </h2>

        <p
          className="font-jost font-medium shrink-0"
          style={{ fontSize: '15px', color: 'var(--gold)', marginTop: '2px' }}
        >
          ${(price / 100).toFixed(2)}
        </p>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-auto pt-2 shrink-0">
            {tags.map((tag, i) => (
              <span
                key={i}
                className="font-jost"
                style={{
                  fontSize: '9px',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: 'rgba(27, 42, 74, 0.65)',
                  border: '1px solid rgba(27, 42, 74, 0.18)',
                  borderRadius: '20px',
                  padding: '3px 8px',
                  whiteSpace: 'nowrap',
                }}
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
