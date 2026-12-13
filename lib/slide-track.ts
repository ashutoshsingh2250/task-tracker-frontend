export const SLIDE_COMPLETE_AT = 85;
export const SLIDE_KEY_STEP = 10;

export function clampSlideValue(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function shouldCompleteSlide(value: number): boolean {
  return value >= SLIDE_COMPLETE_AT;
}
