import { normalizePhoneNumber } from './leadIdentityUtils';

/**
 * Normalizes an Indonesian phone number to international '62' format
 * without '+' or any non-digit characters.
 */
export function normalizeIndonesianWhatsappNumber(rawPhone: string): string {
  return normalizePhoneNumber(rawPhone);
}

export function formatWhatsappDisplay(rawPhone: string): string {
  const normalized = normalizePhoneNumber(rawPhone);
  return normalized ? `+${normalized}` : '-';
}

export function formatParentSalutation(parentName: string): string {
  const cleaned = parentName.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return 'Bapak/Ibu';
  }

  if (/^(bapak\/ibu|bapak|ibu)\s+/i.test(cleaned)) {
    return cleaned;
  }

  return `Bapak/Ibu ${cleaned}`;
}

export function buildWhatsappFollowUpUrl(params: {
  phone: string;
  parentName: string;
  childName: string;
  centerName: string;
  trialDateFormatted: string;
  trialTime: string;
}): string {
  const normalized = normalizePhoneNumber(params.phone);
  const salutation = formatParentSalutation(params.parentName);
  const message =
    `Halo ${salutation}, saya dari tim Education Consultant. ` +
    `Ingin mengonfirmasi jadwal trial ${params.childName} di ${params.centerName} ` +
    `pada ${params.trialDateFormatted} pukul ${params.trialTime}. Apakah jadwalnya masih sesuai?`;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
