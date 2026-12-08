import { describe, expect, it } from 'vitest';
import { moveItem } from './editors';

describe('moveItem', () => {
  it('moves an item down and up', () => {
    const list = ['a', 'b', 'c', 'd'];
    moveItem(list, 0, 2);
    expect(list).toEqual(['b', 'c', 'a', 'd']);
    moveItem(list, 3, 0);
    expect(list).toEqual(['d', 'b', 'c', 'a']);
  });

  it('ignores out-of-range targets', () => {
    const list = ['a', 'b'];
    moveItem(list, 0, -1);
    moveItem(list, 1, 2);
    expect(list).toEqual(['a', 'b']);
  });
});
