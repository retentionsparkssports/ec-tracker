import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolveApiBaseUrl } from '../config/resolveApiBaseUrl';
import { validateAppUrlForProduction } from '../../backend/src/utils/appUrl';
import { errorCode } from '../../backend/src/utils/logSafe';

describe('resolveApiBaseUrl (frontend)', () => {
  it('produksi tanpa VITE_API_BASE_URL melempar error yang jelas', () => {
    for (const value of [undefined, '', '   ']) {
      expect(() => resolveApiBaseUrl({ PROD: true, VITE_API_BASE_URL: value })).toThrow(
        /VITE_API_BASE_URL wajib/
      );
    }
  });

  it('produksi dengan nilai: dipakai apa adanya (trim), tanpa fallback localhost', () => {
    expect(resolveApiBaseUrl({ PROD: true, VITE_API_BASE_URL: ' https://contoh.test ' })).toBe(
      'https://contoh.test'
    );
  });

  it('dev: fallback localhost boleh; nilai env tetap diutamakan', () => {
    const devFallback = 'http://localhost:4000';
    expect(resolveApiBaseUrl({ PROD: false, VITE_API_BASE_URL: undefined, devFallback })).toBe(devFallback);
    expect(resolveApiBaseUrl({ PROD: false, VITE_API_BASE_URL: 'https://x.test', devFallback })).toBe('https://x.test');
    expect(() => resolveApiBaseUrl({ PROD: false })).toThrow();
  });

  it('produksi mengabaikan devFallback (tidak pernah dipakai)', () => {
    expect(() =>
      resolveApiBaseUrl({ PROD: true, VITE_API_BASE_URL: '', devFallback: 'http://localhost:4000' })
    ).toThrow(/VITE_API_BASE_URL wajib/);
  });

  it('localhost di appConfig.ts hanya ada di cabang import.meta.env.DEV (dibuang di produksi)', () => {
    const src = readFileSync('src/config/appConfig.ts', 'utf8');
    const hits = src.match(/localhost/g) ?? [];
    expect(hits).toHaveLength(1);
    expect(src).toMatch(/import\.meta\.env\.DEV\s*\?\s*'http:\/\/localhost:4000'\s*:\s*undefined/);
    expect(src).toContain('resolveApiBaseUrl');
  });
});

describe('validateAppUrlForProduction (backend)', () => {
  it('produksi: kosong, spasi, atau localhost/127.0.0.1 ditolak', () => {
    for (const value of [undefined, '', '   ', 'http://localhost:3000', 'https://LOCALHOST', 'http://127.0.0.1:3000']) {
      expect(validateAppUrlForProduction('production', value)).toEqual(expect.any(String));
    }
  });

  it('pesan error tidak memuat nilai env', () => {
    const message = validateAppUrlForProduction('production', 'http://localhost:3000')!;
    expect(message).not.toContain('3000');
    expect(message).not.toContain('http');
  });

  it('produksi dengan domain sungguhan lolos', () => {
    expect(validateAppUrlForProduction('production', 'https://app.contoh.test')).toBeNull();
  });

  it('di luar produksi tidak ada batasan (default localhost boleh)', () => {
    for (const env of [undefined, 'development', 'test']) {
      expect(validateAppUrlForProduction(env, undefined)).toBeNull();
      expect(validateAppUrlForProduction(env, 'http://localhost:3000')).toBeNull();
    }
  });

  it('server.ts memanggil validasi sebelum app berjalan dan CORS tanpa credentials', () => {
    const src = readFileSync('backend/src/server.ts', 'utf8');
    expect(src.indexOf('validateAppUrlForProduction(')).toBeGreaterThan(-1);
    expect(src.indexOf('process.exit(1)')).toBeLessThan(src.indexOf('app.listen('));
    expect(src).not.toMatch(/credentials\s*:/);
    expect(src).toMatch(/origin:\s*APP_URL/);
  });
});

describe('log tidak meneruskan objek error mentah', () => {
  const FILES = [
    'backend/src/server.ts',
    'backend/src/routes/sync.ts',
    'backend/src/routes/checkIns.ts',
    'backend/src/routes/tasks.ts',
    'backend/src/routes/followUps.ts',
    'backend/src/routes/trials.ts',
    'backend/src/routes/ecVisits.ts',
  ];

  it('errorCode hanya mengembalikan kode string', () => {
    expect(errorCode(Object.assign(new Error('SELECT secret'), { code: 'ER_DUP_ENTRY' }))).toBe('ER_DUP_ENTRY');
    expect(errorCode(new Error('pesan berisi password'))).toBe('unknown');
    expect(errorCode(null)).toBe('unknown');
    expect(errorCode({ code: 1062 })).toBe('unknown');
    expect(errorCode('string')).toBe('unknown');
  });

  it.each(FILES)('%s: console.error/warn tidak menerima error mentah', (file) => {
    const src = readFileSync(file, 'utf8');
    const calls = src.match(/console\.(error|warn)\((?:[^;])*?\);/gs) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    for (const callText of calls) {
      // argumen terakhir tidak boleh pengenal polos bernama error/err/xxxError
      expect(callText, callText).not.toMatch(/,\s*[A-Za-z_]*(?:[eE]rror|err)\s*\)\s*;$/);
      expect(callText, callText).not.toMatch(/\.(sql|message|stack)\b/);
    }
  });
});
