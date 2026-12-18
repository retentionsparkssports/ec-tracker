// Identitas lead untuk KPI. Dipindahkan apa adanya dari routes/ecVisits.ts
// agar dipakai bersama oleh KPI harian dan bulanan (dan bisa diuji tanpa database).

export interface LeadIdentitySource {
  Number: string | null;
  Child: string | null;
  BU: string | null;
  _response_key: string;
}

export function normalizePhoneNumber(rawPhone: string | null): string {
  if (!rawPhone) return "";

  const digitsOnly = rawPhone.trim().replace(/\D/g, "");
  if (!digitsOnly) return "";

  if (digitsOnly.startsWith("62")) return digitsOnly;
  if (digitsOnly.startsWith("0")) return `62${digitsOnly.slice(1)}`;
  if (digitsOnly.startsWith("8")) return `62${digitsOnly}`;

  return digitsOnly;
}

export function normalizeIdentityText(rawText: string | null): string {
  if (!rawText) return "";
  return rawText.trim().replace(/\s+/g, " ").toLowerCase();
}

export function resolveLeadIdentityKey(record: LeadIdentitySource): string {
  const number = normalizePhoneNumber(record.Number);
  const child = normalizeIdentityText(record.Child);
  const bu = normalizeIdentityText(record.BU);
  const responseKey = (record._response_key ?? "").trim();

  if (number && child && bu) {
    return JSON.stringify(["ncb", number, child, bu]);
  }

  if (number && !child && bu) {
    return JSON.stringify(["nb", number, bu]);
  }

  if (responseKey) {
    return JSON.stringify(["rk", responseKey]);
  }

  return JSON.stringify(["incomplete", number, child, bu]);
}
