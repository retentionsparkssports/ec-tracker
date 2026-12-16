import { describe, expect, it } from 'vitest';
import {
  countRejectedNbd,
  normalizeNbd,
  normalizeTta,
} from '../../backend/src/utils/syncValues';

describe('normalizeTta', () => {
  it.each([
    [0, 0],
    [7, 7],
    ['7', 7],
    [' 7 ', 7],
    [2147483647, 2147483647],
  ])('accepts %j', (input, expected) => {
    expect(normalizeTta(input)).toBe(expected);
  });

  it.each([
    -1, 1.5, NaN, Infinity, 2147483648,
    '-1', '1.5', '7 hari', '#REF!', ' ', '', true, null, undefined, {}, [7],
  ])('turns %j into NULL instead of throwing', (input) => {
    expect(normalizeTta(input)).toBeNull();
  });
});

describe('normalizeNbd', () => {
  it.each([
    '2026-10-11',
    '2026-10-11 09:05',
    '2026-10-11 23:59:59',
    '2026-10-11T09:05:00',
    '2028-02-29',
  ])('keeps %s unchanged', (input) => {
    expect(normalizeNbd(input)).toBe(input);
  });

  it.each([
    '11/10/12', '11/10/2026', '#REF!', '2026-11-31', '2026-02-29',
    '2026-12-12T17:00:00.000Z', '2026-12-12 17:00:00+07:00',
    '2026-10-11 24:00', '2026-10-11 9:05', '0000-00-00', '2026-1-2',
    46300, 261011, '', ' ', true, null, undefined, {},
  ])('turns %j into NULL', (input) => {
    expect(normalizeNbd(input)).toBeNull();
  });

  it('counts only filled values that are rejected', () => {
    expect(
      countRejectedNbd([
        { NBD: '2026-10-11' },
        { NBD: '#REF!' },
        { NBD: 46300 },
        { NBD: '' },
        { NBD: null },
        {},
      ])
    ).toBe(2);
  });
});
