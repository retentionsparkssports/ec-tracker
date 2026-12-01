import { buildInitialMockData } from '../data/mockData';
import { formatTimeWib } from '../utils/dateUtils';
import {
  buildWhatsappFollowUpUrl,
  formatParentSalutation,
} from '../utils/whatsappUtils';
import { StorageLike } from './checkInStorageService';
import {
  FOLLOWUP_STORAGE_KEY,
  getFollowUpHistory,
  getFollowUpRecord,
  hasFollowUpBeenOpened,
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

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed: ${message}\n  Expected: ${String(expected)}\n  Actual:   ${String(actual)}`
    );
  }
}

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

const CLICK_TIME_1 = new Date('2026-12-01T02:15:00.000Z'); // 09:15 WIB on 2026-12-01
const CLICK_TIME_2 = new Date('2026-12-01T08:40:00.000Z'); // 15:40 WIB on 2026-12-01
const MIDNIGHT_BOUNDARY = new Date('2026-11-30T17:05:00.000Z'); // 00:05 WIB on 2026-12-01

// Scenarios 1, 2, 3, 4, 5: Click, WA Dibuka state, refresh persistence, and original timestamp preservation
runTest('1-5. Saves follow-up click, persists across refresh, and keeps original timestamp on repeat clicks', () => {
  const storage = createMemoryStorage();

  assertEqual(hasFollowUpBeenOpened('ec-001', 'tr-102', storage), false, 'Initially Pending');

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

  assertEqual(saved.ecId, 'ec-001', 'EC ID stored');
  assertEqual(saved.trialId, 'tr-102', 'Trial ID stored');
  assertEqual(saved.childName, 'Alesha Putri', 'Child name stored');
  assertEqual(saved.parentName, 'Bapak Hendra Wijaya', 'Parent name stored');
  assertEqual(saved.parentWhatsapp, '6281399014452', 'Normalized WhatsApp stored');
  assertEqual(saved.clickedAt, '2026-12-01T02:15:00.000Z', 'ISO 8601 timestamp stored');
  assertEqual(saved.clickedDate, '2026-12-01', 'Jakarta date stored');
  assertEqual(hasFollowUpBeenOpened('ec-001', 'tr-102', storage), true, 'Status becomes WA Dibuka');

  // Simulate browser refresh by loading raw JSON into fresh storage handle
  const raw = storage.getItem(FOLLOWUP_STORAGE_KEY);
  assertEqual(typeof raw, 'string', 'Serialized into localStorage');

  const reloadedStorage = createMemoryStorage();
  reloadedStorage.setItem(FOLLOWUP_STORAGE_KEY, raw!);

  assertEqual(hasFollowUpBeenOpened('ec-001', 'tr-102', reloadedStorage), true, 'After refresh status remains WA Dibuka');

  // Repeat click should not duplicate or overwrite original timestamp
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

  assertEqual(secondClick.clickedAt, '2026-12-01T02:15:00.000Z', 'Original click timestamp preserved');
  assertEqual(formatTimeWib(secondClick.clickedAt), '09:15 WIB', 'WIB display reflects original click');
  assertEqual(getFollowUpHistory('ec-001', reloadedStorage).length, 1, 'No duplicate record created');
});

// Scenarios 6, 7, 8: Logout/login persistence, history retrieval, and EC isolation
runTest('6-8. Preserves follow-up history on logout/login and isolates EC001 from EC002', () => {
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

  // Switch to EC002: must not see EC001 follow-up history
  assertEqual(getFollowUpHistory('ec-002', storage).length, 0, 'EC002 starts with isolated history');
  assertEqual(hasFollowUpBeenOpened('ec-002', 'tr-102', storage), false, 'EC002 does not inherit EC001 click');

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

  // Re-login as EC001: history intact, newest click first
  const ec1History = getFollowUpHistory('ec-001', storage);
  assertEqual(ec1History.length, 2, 'EC001 history retains both clicks');
  assertEqual(ec1History[0].trialId, 'tr-104', 'Newest click appears first');
  assertEqual(ec1History[1].trialId, 'tr-102', 'Older click remains preserved');

  const ec2Record = getFollowUpRecord('ec-002', 'tr-202', storage);
  assertEqual(ec2Record?.clickedDate, '2026-12-01', 'UTC 17:05Z records as 2026-12-01 Jakarta date');
  assertEqual(formatTimeWib(ec2Record!.clickedAt), '00:05 WIB', 'Displays 00:05 WIB');
});

// Scenario 9: WhatsApp URL generation, stable identifier resolution, seeding, and corrupted storage
runTest('9. Preserves wa.me links, resolves stable trial IDs, seeds safely, and recovers from corrupted storage', () => {
  const urlBapak = buildWhatsappFollowUpUrl({
    phone: '+62 813-9901-4452',
    parentName: 'Bapak Hendra Wijaya',
    childName: 'Alesha Putri',
    centerName: 'Puri Indah',
    trialDateFormatted: '2 Des 2026',
    trialTime: '16:00 WIB',
  });
  assertEqual(urlBapak.startsWith('https://wa.me/6281399014452?text='), true, 'Valid wa.me URL without + or punctuation');
  assertEqual(
    decodeURIComponent(urlBapak).includes('Halo Bapak Hendra Wijaya, saya dari tim Education Consultant.'),
    true,
    'Does not duplicate Bapak prefix'
  );

  const urlIbu = buildWhatsappFollowUpUrl({
    phone: '0812-8834-1120',
    parentName: 'ibu Dewi Kartika',
    childName: 'Kenzo Pratama',
    centerName: 'PIK Avenue',
    trialDateFormatted: '1 Des 2026',
    trialTime: '15:30 WIB',
  });
  assertEqual(
    decodeURIComponent(urlIbu).includes('Halo ibu Dewi Kartika, saya dari tim Education Consultant.'),
    true,
    'Case-insensitive Ibu prefix avoids duplicate Bapak/Ibu'
  );

  const urlNoPrefix = buildWhatsappFollowUpUrl({
    phone: '0812-8834-1120',
    parentName: '  Hendra   Wijaya  ',
    childName: 'Alesha Putri',
    centerName: 'Puri Indah',
    trialDateFormatted: '2 Des 2026',
    trialTime: '16:00 WIB',
  });
  assertEqual(
    decodeURIComponent(urlNoPrefix).includes('Halo Bapak/Ibu Hendra Wijaya, saya dari tim Education Consultant.'),
    true,
    'Adds Bapak/Ibu prefix when parentName has no salutation'
  );
  assertEqual(formatParentSalutation('Ibu Evelyn Tan'), 'Ibu Evelyn Tan', 'Keeps Ibu Evelyn Tan intact');
  assertEqual(formatParentSalutation('Rudi Setiawan'), 'Bapak/Ibu Rudi Setiawan', 'Adds Bapak/Ibu for plain name');

  // Stable ID resolution without array index
  assertEqual(
    resolveTrialStableId({
      id: '',
      _response_key: 'rk-fallback-99',
      ecId: 'ec-001',
      childName: 'Test Child',
      parentWhatsapp: '08123456789',
      businessUnit: 'Spark Sports Academy',
      trialDate: '2026-12-01',
    }),
    'rk-fallback-99',
    'Falls back to _response_key when id is empty'
  );

  assertEqual(
    resolveTrialStableId({
      id: '',
      _response_key: null,
      ecId: 'ec-001',
      childName: 'Test Child',
      parentWhatsapp: '0812-3456-789',
      businessUnit: 'Spark Sports Academy',
      trialDate: '2026-12-01',
    }),
    'trial:ec-001:628123456789:test child:spark sports academy:2026-12-01',
    'Constructs deterministic composite fallback ID when id and _response_key are absent'
  );

  // Initial seeding runs only when uninitialized
  const storage = createMemoryStorage();
  const dataset = buildInitialMockData(CLICK_TIME_1);
  seedFollowUpRecordsIfUninitialized(dataset.initialFollowUpLogs, dataset.trials, storage);
  assertEqual(hasFollowUpBeenOpened('ec-001', 'tr-101', storage), true, 'Initial mock follow-up seeded once');
  assertEqual(hasFollowUpBeenOpened('ec-001', 'tr-102', storage), false, 'Pending mock trial stays Pending');

  // Corrupted storage recovery
  const corruptStorage = createMemoryStorage();
  corruptStorage.setItem(FOLLOWUP_STORAGE_KEY, '{corrupt-json');
  assertEqual(getFollowUpRecord('ec-001', 'tr-101', corruptStorage), null, 'Malformed JSON handled safely');
  assertEqual(getFollowUpHistory('ec-001', corruptStorage).length, 0, 'Malformed JSON returns empty history');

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
  assertEqual(getFollowUpHistory('ec-001', corruptStorage).length, 1, 'Drops invalid entries while keeping valid records');
});

console.log('All WhatsApp Follow-up persistence tests passed.');
