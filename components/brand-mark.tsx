const markPath = 'M3 8v16m26-16v16M3 16h7l5 6L24 11h5';

export function BrandMark({ size = 32, className = '' }: { size?: 16 | 24 | 32; className?: string }) {
  const stroke = size === 16 ? 1.75 : size === 24 ? 2 : 3;

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={markPath} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
