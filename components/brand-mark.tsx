const markPath = 'M3 16l7 7 11-14h8M27 5v9';

export function BrandMark({ size = 32, className = '' }: { size?: 16 | 24 | 32; className?: string }) {
  const stroke = size === 16 ? 1.75 : size === 24 ? 2 : 3;

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={markPath} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
