export interface LeadIdentityFields {
  Number?: string | null;
  Child?: string | null;
  BU?: string | null;
  _response_key?: string | null;
}

/**
 * Normalizes phone numbers consistently to international Indonesian '62' digits
 * without '+' or punctuation. Returns '' if input has no digits.
 */
export function normalizePhoneNumber(rawPhone: string | null | undefined): string {
  if (!rawPhone) return '';
  const trimmed = rawPhone.trim();
  if (!trimmed) return '';

  const digitsOnly = trimmed.replace(/\D/g, '');
  if (!digitsOnly) return '';

  if (digitsOnly.startsWith('62')) {
    return digitsOnly;
  }

  if (digitsOnly.startsWith('0')) {
    return `62${digitsOnly.slice(1)}`;
  }

  if (digitsOnly.startsWith('8')) {
    return `62${digitsOnly}`;
  }

  return digitsOnly;
}

/**
 * Normalizes text values (Child, BU, _response_key) by trimming whitespace,
 * collapsing internal spaces, and lowercasing safely.
 */
export function normalizeIdentityText(rawText: string | null | undefined): string {
  if (!rawText) return '';
  return rawText.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Resolves the deduplication identity key for a lead/booking record:
 * 1. If Number, Child, and BU are all available -> Number × Child × BU
 * 2. If Child is empty but Number and BU are available -> Number × BU
 * 3. If identity is still incomplete -> _response_key fallback
 */
export function resolveLeadIdentityKey(record: LeadIdentityFields): string {
  const normNumber = normalizePhoneNumber(record.Number);
  const normChild = normalizeIdentityText(record.Child);
  const normBu = normalizeIdentityText(record.BU);
  const normResponseKey = (record._response_key ?? '').trim();

  if (normNumber && normChild && normBu) {
    return JSON.stringify(['ncb', normNumber, normChild, normBu]);
  }

  if (normNumber && !normChild && normBu) {
    return JSON.stringify(['nb', normNumber, normBu]);
  }

  if (normResponseKey) {
    return JSON.stringify(['rk', normResponseKey]);
  }

  // Last-resort deterministic fallback if even _response_key is missing
  return JSON.stringify(['incomplete', normNumber, normChild, normBu]);
}
