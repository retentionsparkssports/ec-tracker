import { describe, expect, it } from 'vitest';
import { buildInitialMockData } from '../data/mockData';
import { TrialRecord } from '../types/ec';
import { formatTimeWib } from '../utils/dateUtils';
import { normalizePhoneNumber } from '../utils/leadIdentityUtils';
import {
  buildWhatsappFollowUpUrl,
  formatParentSalutation,
  getValidIndonesianWhatsappNumber,
  normalizeIndonesianWhatsappNumber,
  validateIndonesianWhatsappNumber,
} from '../utils/whatsappUtils';
import { StorageLike } from './checkInStorageService';
import {
  FOLLOWUP_STORAGE_KEY,
  buildFollowUpKey,
  getFollowUpHistory,
  getFollowUpRecord,
  hasFollowUpBeenOpened,
  removeFollowUpRecord,
  resolveTrialStableId,
  saveFollowUpRecord,
  seedFollowUpRecordsIfUninitialized,
} from './followUpStorageService';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

const CLICK_TIME_1 = new Date('2026-12-01T02:15:00.000Z'); // 09:15 WIB on 2026-12-01
const CLICK_TIME_2 = new Date('2026-12-01T08:40:00.000Z'); // 15:40 WIB on 2026-12-01
const MIDNIGHT_BOUNDARY = new Date('2026-11-30T17:05:00.000Z'); // 00:05 WIB on 2026-12-01

describe('WhatsApp Follow-up persistence service', () => {
  it('1-5. Saves follow-up click, persists across refresh, and keeps original timestamp on repeat clicks', () => {
    const storage = createMemoryStorage();

    expect(hasFollowUpBeenOpened('ec-001', 'tr-102', storage)).toBe(false);

    const saved = saveFollowUpRecord(
      'ec-001',
      'tr-102',
      {
        childName: 'Alesha Putri',
        parentName: 'Bapak Hendra Wijaya',
        parentWhatsapp: '+62 813-9901-4452',
        clickedAt: CLICK_TIME_1,
      },
      storage
    );

    expect(saved.ecId).toBe('ec-001');
    expect(saved.trialId).toBe('tr-102');
    expect(saved.childName).toBe('Alesha Putri');
    expect(saved.parentName).toBe('Bapak Hendra Wijaya');
    expect(saved.parentWhatsapp).toBe('6281399014452');
    expect(saved.clickedAt).toBe('2026-12-01T02:15:00.000Z');
    expect(saved.clickedDate).toBe('2026-12-01');
    expect(hasFollowUpBeenOpened('ec-001', 'tr-102', storage)).toBe(true);

    const raw = storage.getItem(FOLLOWUP_STORAGE_KEY);
    expect(typeof raw).toBe('string');

    const reloadedStorage = createMemoryStorage();
    reloadedStorage.setItem(FOLLOWUP_STORAGE_KEY, raw!);

    expect(hasFollowUpBeenOpened('ec-001', 'tr-102', reloadedStorage)).toBe(true);

    const secondClick = saveFollowUpRecord(
      'ec-001',
      'tr-102',
      {
        childName: 'Alesha Putri',
        parentName: 'Bapak Hendra Wijaya',
        parentWhatsapp: '+62 813-9901-4452',
        clickedAt: CLICK_TIME_2,
      },
      reloadedStorage
    );

    expect(secondClick.clickedAt).toBe('2026-12-01T02:15:00.000Z');
    expect(formatTimeWib(secondClick.clickedAt)).toBe('09:15 WIB');
    expect(getFollowUpHistory('ec-001', reloadedStorage)).toHaveLength(1);
  });

  it('restores Pending when a follow-up record is undone and clears its timestamp', () => {
    const storage = createMemoryStorage();

    saveFollowUpRecord(
      'ec-001',
      'tr-102',
      {
        childName: 'Alesha Putri',
        parentName: 'Bapak Hendra Wijaya',
        parentWhatsapp: '0813-9901-4452',
        clickedAt: CLICK_TIME_1,
      },
      storage
    );

    expect(hasFollowUpBeenOpened('ec-001', 'tr-102', storage)).toBe(true);
    expect(getFollowUpRecord('ec-001', 'tr-102', storage)?.clickedAt).toBe(
      CLICK_TIME_1.toISOString()
    );

    expect(removeFollowUpRecord('ec-001', 'tr-102', storage)).toBe(true);
    expect(hasFollowUpBeenOpened('ec-001', 'tr-102', storage)).toBe(false);
    expect(getFollowUpRecord('ec-001', 'tr-102', storage)).toBeNull();
    expect(getFollowUpHistory('ec-001', storage)).toHaveLength(0);

    // Repeated undo is safe and does not affect another EC's record.
    expect(removeFollowUpRecord('ec-001', 'tr-102', storage)).toBe(false);
  });

  it('6-8. Preserves follow-up history on logout/login and isolates EC001 from EC002', () => {
    const storage = createMemoryStorage();

    saveFollowUpRecord(
      'ec-001',
      'tr-102',
      {
        childName: 'Alesha Putri',
        parentName: 'Bapak Hendra Wijaya',
        parentWhatsapp: '0813-9901-4452',
        clickedAt: CLICK_TIME_1,
      },
      storage
    );
    saveFollowUpRecord(
      'ec-001',
      'tr-104',
      {
        childName: 'Nadia Kusuma',
        parentName: 'Ibu Ratna Kusuma',
        parentWhatsapp: '0856-7721-9088',
        clickedAt: CLICK_TIME_2,
      },
      storage
    );

    expect(getFollowUpHistory('ec-002', storage)).toHaveLength(0);
    expect(hasFollowUpBeenOpened('ec-002', 'tr-102', storage)).toBe(false);

    saveFollowUpRecord(
      'ec-002',
      'tr-202',
      {
        childName: 'Zara Alika',
        parentName: 'Bapak Fajar Nugroho',
        parentWhatsapp: '0813-7766-5544',
        clickedAt: MIDNIGHT_BOUNDARY,
      },
      storage
    );

    const ec1History = getFollowUpHistory('ec-001', storage);
    expect(ec1History).toHaveLength(2);
    expect(ec1History[0].trialId).toBe('tr-104');
    expect(ec1History[1].trialId).toBe('tr-102');

    const ec2Record = getFollowUpRecord('ec-002', 'tr-202', storage);
    expect(ec2Record?.clickedDate).toBe('2026-12-01');
    expect(formatTimeWib(ec2Record!.clickedAt)).toBe('00:05 WIB');
  });

  it('9. Seeds initial mock records once and recovers safely from corrupted storage', () => {
    const storage = createMemoryStorage();
    const dataset = buildInitialMockData(CLICK_TIME_1);
    seedFollowUpRecordsIfUninitialized(dataset.initialFollowUpLogs, dataset.trials, storage);
    expect(hasFollowUpBeenOpened('ec-001', 'tr-101', storage)).toBe(true);
    expect(hasFollowUpBeenOpened('ec-001', 'tr-102', storage)).toBe(false);

    const corruptStorage = createMemoryStorage();
    corruptStorage.setItem(FOLLOWUP_STORAGE_KEY, '{corrupt-json');
    expect(getFollowUpRecord('ec-001', 'tr-101', corruptStorage)).toBeNull();
    expect(getFollowUpHistory('ec-001', corruptStorage)).toHaveLength(0);

    corruptStorage.setItem(
      FOLLOWUP_STORAGE_KEY,
      JSON.stringify({
        'ec-001::tr-102': {
          ecId: 'ec-001',
          trialId: 'tr-102',
          childName: 'Alesha Putri',
          parentName: 'Bapak Hendra Wijaya',
          parentWhatsapp: '6281399014452',
          clickedAt: '2026-12-01T02:15:00.000Z',
          clickedDate: '2026-12-01',
        },
        'bad-entry': {
          ecId: 'ec-001',
          trialId: '',
          clickedAt: 'bad',
        },
      })
    );
    expect(getFollowUpHistory('ec-001', corruptStorage)).toHaveLength(1);
  });
});

describe('Indonesian WhatsApp validation & URL builder', () => {
  it('accepts valid Indonesian mobile WhatsApp formats and normalizes to 628...', () => {
    expect(getValidIndonesianWhatsappNumber('08123456789')).toBe('628123456789'); // 9 digits after 62
    expect(getValidIndonesianWhatsappNumber('0812-8834-1120')).toBe('6281288341120');
    expect(getValidIndonesianWhatsappNumber('81288341120')).toBe('6281288341120');
    expect(getValidIndonesianWhatsappNumber('6281288341120')).toBe('6281288341120');
    expect(getValidIndonesianWhatsappNumber('+62 813-9901-4452')).toBe('6281399014452');
    expect(getValidIndonesianWhatsappNumber('(0812) 3456.7890')).toBe('6281234567890');
    expect(getValidIndonesianWhatsappNumber('0812345678901')).toBe('62812345678901'); // 12 digits after 62

    expect(validateIndonesianWhatsappNumber('+62 813-9901-4452')).toBe(true);
    expect(normalizeIndonesianWhatsappNumber('0812-8834-1120')).toBe('6281288341120');
  });

  it('rejects invalid, non-mobile, non-numeric, empty, and out-of-range numbers', () => {
    const invalidInputs: Array<string | null | undefined> = [
      '',
      '   ',
      null,
      undefined,
      '0812abc1234',
      'tidak-ada',
      '+62812CALLME',
      '0215551234', // Jakarta landline
      '+62215551234', // landline with +62
      '+14155551234', // US number
      '6591234567', // Singapore number
      '1234567890', // arbitrary digits without valid prefix
      '081234567', // too short (8 digits after 62)
      '+6281234567', // too short (8 digits after 62)
      '08123456789012', // too long (13 digits after 62)
      '6281234567890123', // too long (14 digits after 62)
      '++628123456789',
      '62+8123456789',
    ];

    for (const input of invalidInputs) {
      expect(getValidIndonesianWhatsappNumber(input)).toBeNull();
      expect(validateIndonesianWhatsappNumber(input)).toBe(false);
    }

    expect(normalizeIndonesianWhatsappNumber('0215551234')).toBe('');
    expect(normalizeIndonesianWhatsappNumber('0812abc1234')).toBe('');

    // Ensure KPI normalizePhoneNumber remains untouched for KPI deduplication compatibility
    expect(normalizePhoneNumber('021-555-1234')).toBe('62215551234');
  });

  it('builds valid wa.me URL without double salutation and returns null for invalid phone', () => {
    const urlBapak = buildWhatsappFollowUpUrl({
      phone: '+62 813-9901-4452',
      parentName: 'Bapak Hendra Wijaya',
      childName: 'Alesha Putri',
      centerName: 'Puri Indah',
      trialDateFormatted: '2 Des 2026',
      trialTime: '16:00 WIB',
    });
    expect(urlBapak).not.toBeNull();
    expect(urlBapak!.startsWith('https://wa.me/6281399014452?text=')).toBe(true);
    expect(decodeURIComponent(urlBapak!)).toContain(
      'Halo Bapak Hendra Wijaya, saya dari tim Education Consultant.'
    );

    const urlIbu = buildWhatsappFollowUpUrl({
      phone: '0812-8834-1120',
      parentName: 'ibu Dewi Kartika',
      childName: 'Kenzo Pratama',
      centerName: 'PIK Avenue',
      trialDateFormatted: '1 Des 2026',
      trialTime: '15:30 WIB',
    });
    expect(urlIbu).not.toBeNull();
    expect(decodeURIComponent(urlIbu!)).toContain(
      'Halo ibu Dewi Kartika, saya dari tim Education Consultant.'
    );

    const urlNoPrefix = buildWhatsappFollowUpUrl({
      phone: '812-8834-1120',
      parentName: '  Hendra   Wijaya  ',
      childName: 'Alesha Putri',
      centerName: 'Puri Indah',
      trialDateFormatted: '2 Des 2026',
      trialTime: '16:00 WIB',
    });
    expect(urlNoPrefix).not.toBeNull();
    expect(decodeURIComponent(urlNoPrefix!)).toContain(
      'Halo Bapak/Ibu Hendra Wijaya, saya dari tim Education Consultant.'
    );

    expect(formatParentSalutation('Ibu Evelyn Tan')).toBe('Ibu Evelyn Tan');
    expect(formatParentSalutation('Rudi Setiawan')).toBe('Bapak/Ibu Rudi Setiawan');

    // Invalid numbers must NOT produce a wa.me link
    const invalidUrlLandline = buildWhatsappFollowUpUrl({
      phone: '021-555-1234',
      parentName: 'Bapak Hendra Wijaya',
      childName: 'Alesha Putri',
      centerName: 'Puri Indah',
      trialDateFormatted: '2 Des 2026',
      trialTime: '16:00 WIB',
    });
    expect(invalidUrlLandline).toBeNull();

    const invalidUrlShort = buildWhatsappFollowUpUrl({
      phone: '08123456',
      parentName: 'Ibu Dewi Kartika',
      childName: 'Kenzo Pratama',
      centerName: 'PIK Avenue',
      trialDateFormatted: '1 Des 2026',
      trialTime: '15:30 WIB',
    });
    expect(invalidUrlShort).toBeNull();

    const invalidUrlEmpty = buildWhatsappFollowUpUrl({
      phone: '   ',
      parentName: 'Ibu Dewi Kartika',
      childName: 'Kenzo Pratama',
      centerName: 'PIK Avenue',
      trialDateFormatted: '1 Des 2026',
      trialTime: '15:30 WIB',
    });
    expect(invalidUrlEmpty).toBeNull();
  });
});

describe('Deterministic Trial Identity resolution', () => {
  it('follows priority: id -> _response_key -> composite fallback', () => {
    expect(
      resolveTrialStableId({
        id: 'tr-101',
        _response_key: 'rk-101',
        ecId: 'ec-001',
        childName: 'Test Child',
        parentWhatsapp: '08123456789',
        businessUnit: 'Spark Sports Academy',
        trialDate: '2026-12-01',
      })
    ).toBe('tr-101');

    expect(
      resolveTrialStableId({
        id: '   ',
        _response_key: 'rk-fallback-99',
        ecId: 'ec-001',
        childName: 'Test Child',
        parentWhatsapp: '08123456789',
        businessUnit: 'Spark Sports Academy',
        trialDate: '2026-12-01',
      })
    ).toBe('rk-fallback-99');

    expect(
      resolveTrialStableId({
        id: '',
        _response_key: null,
        ecId: 'ec-001',
        childName: 'Test Child',
        parentWhatsapp: '0812-3456-789',
        businessUnit: 'Spark Sports Academy',
        trialDate: '2026-12-01',
      })
    ).toBe('trial:ec-001:628123456789:test child:spark sports academy:2026-12-01');
  });

  it('remains stable when trial records are reordered and keeps follow-up state bound to the same record', () => {
    const storage = createMemoryStorage();
    const trials: TrialRecord[] = [
      {
        id: 'tr-primary',
        ecId: 'ec-001',
        childName: 'Kenzo Pratama',
        parentName: 'Ibu Dewi Kartika',
        parentWhatsapp: '0812-8834-1120',
        businessUnit: 'Spark Sports Academy',
        centerName: 'PIK Avenue',
        trialDate: '2026-12-01',
        trialTime: '15:30 WIB',
        bookingCreatedDate: '2026-11-30',
        isUpcomingQueue: true,
        trialStatus: 'Belum Trial',
        attendance: null,
        paymentConversion: null,
        noPaidReason: null,
      },
      {
        id: '',
        _response_key: 'sheet-row-key-88',
        ecId: 'ec-001',
        childName: 'Alesha Putri',
        parentName: 'Bapak Hendra Wijaya',
        parentWhatsapp: '+62 813-9901-4452',
        businessUnit: 'Coding Bee Academy',
        centerName: 'Puri Indah',
        trialDate: '2026-12-02',
        trialTime: '16:00 WIB',
        bookingCreatedDate: '2026-11-30',
        isUpcomingQueue: true,
        trialStatus: 'Belum Trial',
        attendance: null,
        paymentConversion: null,
        noPaidReason: null,
      },
      {
        id: '',
        _response_key: null,
        ecId: 'ec-001',
        childName: 'Rafa Ramadhan',
        parentName: 'Bapak Arif',
        parentWhatsapp: '0856-7721-9088',
        businessUnit: 'Kidea Preschool',
        centerName: 'Menteng',
        trialDate: '2026-12-03',
        trialTime: '10:00 WIB',
        bookingCreatedDate: '2026-11-30',
        isUpcomingQueue: true,
        trialStatus: 'Belum Trial',
        attendance: null,
        paymentConversion: null,
        noPaidReason: null,
      },
    ];

    const originalIds = trials.map((t) => resolveTrialStableId(t));

    // Save follow-up using _response_key trial (index 1 in original array)
    saveFollowUpRecord(
      'ec-001',
      originalIds[1],
      {
        childName: trials[1].childName,
        parentName: trials[1].parentName,
        parentWhatsapp: trials[1].parentWhatsapp,
        clickedAt: CLICK_TIME_1,
      },
      storage
    );

    // Reverse array order so every record shifts array index
    const reversedTrials = [...trials].reverse();
    const reversedIds = reversedTrials.map((t) => resolveTrialStableId(t));

    expect(reversedIds[2]).toBe(originalIds[0]);
    expect(reversedIds[1]).toBe(originalIds[1]);
    expect(reversedIds[0]).toBe(originalIds[2]);

    // Follow-up status remains attached to Alesha Putri regardless of index shift
    expect(hasFollowUpBeenOpened('ec-001', reversedIds[1], storage)).toBe(true);
    expect(hasFollowUpBeenOpened('ec-001', reversedIds[0], storage)).toBe(false);
    expect(hasFollowUpBeenOpened('ec-001', reversedIds[2], storage)).toBe(false);
    expect(buildFollowUpKey('ec-001', reversedIds[1])).toBe('ec-001::sheet-row-key-88');
  });
});
