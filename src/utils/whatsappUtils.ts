/**
 * Normalizes an Indonesian phone number to international '62' format
 * without '+' or any non-digit characters.
 */
export function normalizeIndonesianWhatsappNumber(rawPhone: string): string {
  const digitsOnly = rawPhone.replace(/\D/g, '');

  if (digitsOnly.startsWith('62')) {
    return digitsOnly;
  }

  if (digitsOnly.startsWith('0')) {
    return `62${digitsOnly.slice(1)}`;
  }

  return `62${digitsOnly}`;
}

export function formatWhatsappDisplay(rawPhone: string): string {
  const normalized = normalizeIndonesianWhatsappNumber(rawPhone);
  return `+${normalized}`;
}

export function buildWhatsappFollowUpUrl(params: {
  phone: string;
  parentName: string;
  childName: string;
  centerName: string;
  trialDateFormatted: string;
  trialTime: string;
}): string {
  const normalized = normalizeIndonesianWhatsappNumber(params.phone);
  const message =
    `Halo Bapak/Ibu ${params.parentName}, saya dari tim Education Consultant. ` +
    `Ingin mengonfirmasi jadwal trial ${params.childName} di ${params.centerName} ` +
    `pada ${params.trialDateFormatted} pukul ${params.trialTime}. Apakah jadwalnya masih sesuai?`;

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
