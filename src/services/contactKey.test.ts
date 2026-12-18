import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CONTACT_KEY_COLUMNS_SQL,
  ContactKeySource,
  computeContactKey,
  normalizeContactPhone,
} from '../../backend/src/utils/contactKey';
import {
  ClickCandidate,
  groupClicksByContactKey,
  pickPreferredClick,
  selectClicksForTrial,
} from '../../backend/src/utils/taskClicks';
import { normalizePhoneNumber } from '../utils/leadIdentityUtils';

const BASE: ContactKeySource = {
  Number: '081288341120',
  Child: 'Flora',
  BU: 'Sparks',
  TimeStampFull: '2026-11-20 09:15:30',
};

const keyOf = (overrides: Partial<ContactKeySource> = {}) =>
  computeContactKey({ ...BASE, ...overrides });

describe('computeContactKey', () => {
  it('produces the same key for 0812..., 62812..., +62 812... and 812... numbers', () => {
    const keys = ['081288341120', '6281288341120', '+62 812-8834-1120', '81288341120'].map(
      (Number) => keyOf({ Number })
    );
    expect(keys[0]).not.toBeNull();
    expect(new Set(keys).size).toBe(1);
  });

  it('is the sha256 hex of phone|child|BU|TimeStamp', () => {
    expect(keyOf()).toBe(
      createHash('sha256')
        .update('6281288341120|flora|Sparks|2026-11-20 09:15:30')
        .digest('hex')
    );
    expect(keyOf()).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each([
    ['null', null],
    ['empty', ''],
    ['blank', '   '],
    ['no digits', 'tidak ada'],
  ])('refuses to build an identity when the phone is %s', (_label, Number) => {
    expect(keyOf({ Number })).toBeNull();
  });

  it.each([
    ['null', null],
    ['empty', ''],
    ['blank', '  \t '],
  ])('refuses to build an identity when the child name is %s', (_label, Child) => {
    expect(keyOf({ Child })).toBeNull();
  });

  it('ignores surrounding spaces and letter case in the child name', () => {
    expect(keyOf({ Child: '  FLORA  ' })).toBe(keyOf({ Child: 'flora' }));
    expect(keyOf({ Child: 'Flora Aurelia' })).toBe(keyOf({ Child: ' flora aurelia ' }));
  });

  it('trims BU but keeps its letter case', () => {
    expect(keyOf({ BU: '  Sparks ' })).toBe(keyOf({ BU: 'Sparks' }));
    expect(keyOf({ BU: 'sparks' })).not.toBe(keyOf({ BU: 'Sparks' }));
  });

  it('produces a different key for a different TimeStamp', () => {
    expect(keyOf({ TimeStampFull: '2026-11-20 09:15:31' })).not.toBe(keyOf());
    expect(keyOf({ TimeStampFull: '2026-11-21 09:15:30' })).not.toBe(keyOf());
  });

  it.each([
    ['null', null],
    ['empty', ''],
    ['blank', '   \t '],
  ])('refuses to build an identity when the TimeStamp is %s', (_label, TimeStampFull) => {
    expect(keyOf({ TimeStampFull })).toBeNull();
  });

  it('still builds a key when BU is empty (BU is not required)', () => {
    expect(keyOf({ BU: null })).toMatch(/^[0-9a-f]{64}$/);
    expect(keyOf({ BU: '   ' })).toBe(keyOf({ BU: null }));
    expect(keyOf({ BU: null })).not.toBe(keyOf());
  });

  it('reads TimeStamp through SQL DATE_FORMAT so JS time zones never matter', () => {
    expect(CONTACT_KEY_COLUMNS_SQL).toContain(
      "DATE_FORMAT(`TimeStamp`, '%Y-%m-%d %H:%i:%s') AS TimeStampFull"
    );
  });
});

describe('normalizeContactPhone', () => {
  it.each([
    '081288341120', '+62 812-8834-1120', '62 812 8834 1120', '812-8834-1120',
    '(0812) 8834.1120', '021-555-1234', '', '   ', 'abc', '12345',
  ])('matches the frontend normalizePhoneNumber for %j', (input) => {
    expect(normalizeContactPhone(input)).toBe(normalizePhoneNumber(input));
  });
});

type Click = ClickCandidate & { trial_response_key: string };

function click(overrides: Partial<Click> & Pick<Click, 'id'>): Click {
  return {
    contact_key: null,
    trial_response_key: 'sha256:old',
    task_type: 'fu_after_trial',
    class_date: '2026-12-14',
    created_at: '2026-12-16 10:00:00.000000',
    ...overrides,
  };
}

describe('matching clicks to cards by contact_key', () => {
  const flora: ContactKeySource = { ...BASE, Child: 'Flora' };

  it('Flora: a click saved under the old _response_key matches the card with the new key', () => {
    const identity = computeContactKey(flora)!;
    // Klik disimpan saat baris aktifnya masih sha256:b84e...
    const clicks = [
      click({ id: 2, contact_key: identity, trial_response_key: 'sha256:b84e', class_date: '2026-12-14' }),
    ];
    // Sync menonaktifkan b84e dan membuat 751e untuk booking yang sama (identitas sama).
    const newCard = { _response_key: 'sha256:751e', ...flora, ClassDate: '2026-12-14' };

    const matched = selectClicksForTrial(
      groupClicksByContactKey(clicks).get(computeContactKey(newCard)!),
      newCard.ClassDate
    );

    expect(matched.map((c) => c.id)).toEqual([2]);
    expect(matched[0].trial_response_key).toBe('sha256:b84e'); // riwayat, tidak dipakai untuk mencocokkan
  });

  it('does not match when the _response_key is the same but the identity differs', () => {
    const clicks = [
      click({ id: 1, contact_key: computeContactKey(flora)!, trial_response_key: 'sha256:751e' }),
    ];
    const otherBooking = { ...flora, TimeStampFull: '2026-12-01 08:00:00' };

    expect(
      selectClicksForTrial(
        groupClicksByContactKey(clicks).get(computeContactKey(otherBooking)!),
        '2026-12-14'
      )
    ).toEqual([]);
  });

  it('never matches clicks that have no contact_key yet (not backfilled)', () => {
    const clicks = [click({ id: 1, contact_key: null })];
    expect(groupClicksByContactKey(clicks).size).toBe(0);
  });

  it('keeps clicks of different task types for the same card', () => {
    const identity = computeContactKey(flora)!;
    const clicks = [
      click({ id: 1, contact_key: identity, task_type: 'book_confirm' }),
      click({ id: 2, contact_key: identity, task_type: 'h1_reminder' }),
    ];
    expect(
      selectClicksForTrial(groupClicksByContactKey(clicks).get(identity), '2026-12-14')
        .map((c) => c.task_type)
        .sort()
    ).toEqual(['book_confirm', 'h1_reminder']);
  });

  it('prefers the click whose class_date equals the active ClassDate, else the newest', () => {
    const identity = computeContactKey(flora)!;
    const oldDate = click({ id: 1, contact_key: identity, class_date: '2026-12-10', created_at: '2026-12-16 12:00:00.000000' });
    const sameDate = click({ id: 2, contact_key: identity, class_date: '2026-12-14', created_at: '2026-12-15 08:00:00.000000' });
    const group = groupClicksByContactKey([oldDate, sameDate]).get(identity);

    expect(selectClicksForTrial(group, '2026-12-14').map((c) => c.id)).toEqual([2]);
    // Tidak ada yang cocok: yang terbaru menang.
    expect(selectClicksForTrial(group, '2026-12-30').map((c) => c.id)).toEqual([1]);
  });

  it('breaks created_at ties by the higher id', () => {
    const identity = computeContactKey(flora)!;
    const a = click({ id: 5, contact_key: identity });
    const b = click({ id: 6, contact_key: identity });
    expect(pickPreferredClick([a, b], new Set(['2026-12-14'])).id).toBe(6);
  });
});
