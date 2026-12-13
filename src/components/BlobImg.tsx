"use client";

import { useEffect, useRef, useState } from "react";

export function useBlobUrl(b?: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!b) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(b);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [b]);
  return url;
}

export function BlobImg({ blob, alt, className }: { blob?: Blob | null; alt: string; className?: string }) {
  const url = useBlobUrl(blob);
  if (!url) return <div className={`bg-nevoa ${className ?? ""}`} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={className} />;
}

/** Comparação de duas imagens com divisor arrastável. */
export function CompareSlider({
  before,
  after,
  labelBefore,
  labelAfter,
  className,
}: {
  before?: Blob | null;
  after?: Blob | null;
  labelBefore: string;
  labelAfter: string;
  className?: string;
}) {
  const a = useBlobUrl(before);
  const b = useBlobUrl(after);
  const [pos, setPos] = useState(50);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const move = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    setPos(Math.min(97, Math.max(3, ((x - r.left) / r.width) * 100)));
  };
  return (
    <div
      ref={ref}
      className={`relative touch-none select-none overflow-hidden bg-ameixa-900 ${className ?? ""}`}
      onPointerDown={(e) => {
        drag.current = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        move(e.clientX);
      }}
      onPointerMove={(e) => drag.current && move(e.clientX)}
      onPointerUp={() => (drag.current = false)}
    >
      {b && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={b} alt={labelAfter} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      )}
      {a && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={a}
          alt={labelBefore}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
          draggable={false}
        />
      )}
      <div className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-rose" style={{ left: `${pos}%` }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Divisor da comparação"
        aria-valuenow={Math.round(pos)}
        aria-valuemin={0}
        aria-valuemax={100}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setPos((p) => Math.max(3, p - 5));
          if (e.key === "ArrowRight") setPos((p) => Math.min(97, p + 5));
        }}
        className="absolute top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-rose text-ameixa shadow-lg"
        style={{ left: `${pos}%` }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m9 6-6 6 6 6M15 6l6 6-6 6" />
        </svg>
      </div>
      <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white backdrop-blur">
        {labelBefore}
      </span>
      <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-rose px-3 py-1 text-xs font-semibold text-ameixa">
        {labelAfter}
      </span>
    </div>
  );
}
