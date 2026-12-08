import { describe, expect, it } from 'vitest';
import { clampOffset, isDrag, offsetKey } from './drag';

describe('isDrag', () => {
  it('uses a 4 px threshold', () => {
    expect(isDrag(0, 0)).toBe(false);
    expect(isDrag(3, 0)).toBe(false);
    expect(isDrag(2, 2)).toBe(false);
    expect(isDrag(4, 0)).toBe(true);
    expect(isDrag(-3, -3)).toBe(true);
  });
});

describe('clampOffset', () => {
  it('keeps offsets that fit', () => {
    expect(clampOffset(100, 1000, 80)).toBe(100);
    expect(clampOffset(-100, 1000, 80)).toBe(-100);
  });

  it('clamps to the viewport edges', () => {
    expect(clampOffset(600, 1000, 80)).toBe(460);
    expect(clampOffset(-600, 1000, 80)).toBe(-460);
  });

  it('returns 0 when the latch is wider than the viewport or the offset is not a number', () => {
    expect(clampOffset(50, 60, 80)).toBe(0);
    expect(clampOffset(Number.NaN, 1000, 80)).toBe(0);
  });
});

describe('offsetKey', () => {
  it('uses the service, or the rule when there is none', () => {
    expect(offsetKey({ service: 'argocd', rule: { id: 'r' } })).toBe('argocd');
    expect(offsetKey({ rule: { id: 'r' } })).toBe('rule:r');
  });
});
