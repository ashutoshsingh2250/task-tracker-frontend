import { describe, expect, it } from 'vitest';
import { clampSlideValue, shouldCompleteSlide } from '../../lib/slide-track';

describe('slide track', () => {
  it('clamps keyboard and pointer values to the slider bounds', () => {
    expect(clampSlideValue(-10)).toBe(0);
    expect(clampSlideValue(45)).toBe(45);
    expect(clampSlideValue(140)).toBe(100);
  });

  it('requires reaching the 85 percent threshold before confirmation', () => {
    expect(shouldCompleteSlide(84)).toBe(false);
    expect(shouldCompleteSlide(85)).toBe(true);
    expect(shouldCompleteSlide(100)).toBe(true);
  });
});
