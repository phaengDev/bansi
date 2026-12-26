import { useState } from 'react';

/** ສີຂອງຕົວອັກສອນຫຍໍ້ (ຄູ່ຄ້າທີ່ບໍ່ມີໂລໂກ້) — ຄູ່ຄ້າດຽວກັນໄດ້ສີເດີມທຸກບ່ອນ */
const TONES = ['#0b8a6a', '#1d7fc4', '#7a5af8', '#c2570c', '#0f8ea3', '#b8407f', '#5f7d1f', '#4d6478'];
/** ຄຳນຳໜ້າທີ່ບໍ່ບອກວ່າແມ່ນໃຜ — "ບໍລິສັດ ກຂຄ" ໃຊ້ "ກ" ບໍ່ແມ່ນ "ບ" */
const PREFIX = /^(ບໍລິສັດ|ຮ້ານ|ໂຮງແຮມ|ໂຮງຮຽນ|ທະນາຄານ|ທ່ານ|ນາງສາວ|ນາງ|ທ້າວ|ບ\.|company|the)\s+/i;
/** ສະຫຼະລາວທີ່ຢູ່ໜ້າພະຍັນຊະນະ (ເ ແ ໂ ໃ ໄ) */
const LEADING_VOWEL = /^[\u0ec0-\u0ec4]/;

const partnerInitial = (name: string | null | undefined) => {
  const text = (name ?? '').trim().replace(PREFIX, '');
  return (text.replace(LEADING_VOWEL, '')[0] ?? text[0] ?? '').toUpperCase();
};

/** ໂລໂກ້ຄູ່ຄ້າ (ກ່ອງມົນພື້ນຂາວ); ບໍ່ມີ = ຕົວອັກສອນຫຍໍ້ຂອງຊື່ໃນພື້ນສີ. ຂະໜາດ: xs 22, sm 30, lg 112 */
const PartnerLogo = ({ url, name, size = 'sm' }: { url?: string | null; name?: string | null; size?: 'xs' | 'sm' | 'md' | 'lg' }) => {
  const [broken, setBroken] = useState<string | null>(null);
  const shown = url && url !== broken;
  const initial = partnerInitial(name);
  const tone = TONES[[...(name ?? '').trim()].reduce((sum, ch) => sum + (ch.codePointAt(0) ?? 0), 0) % TONES.length];
  return (
    <span className={`partner-logo is-${size}${shown ? '' : ' is-text'}`} style={shown || !initial ? undefined : { background: tone }} aria-hidden="true">
      {shown ? <img src={url} alt="" loading="lazy" onError={() => setBroken(url)} /> : initial || <i className="fa-solid fa-building" />}
    </span>
  );
};

export default PartnerLogo;
