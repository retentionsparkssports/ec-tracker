import React from 'react';

/** "-" untuk nama kosong. Backend mengisi "-" untuk parent kosong. */
function orDash(value: string | null | undefined): string {
  const text = (value ?? '').trim();
  return text === '' ? '-' : text;
}

/** Blok nama yang sama di kartu Booking dan Leads: parent utama, "Anak: …" secondary. */
export const NameBlock: React.FC<{ parentName: string | null | undefined; childName: string | null | undefined }> = ({
  parentName,
  childName,
}) => (
  <>
    <h3 className="mt-2 text-base font-bold text-[#0F2544] leading-snug break-words">
      {orDash(parentName)}
    </h3>
    <p className="text-xs text-slate-500 mt-0.5 break-words">Anak: {orDash(childName)}</p>
  </>
);
