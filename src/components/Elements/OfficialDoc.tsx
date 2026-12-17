import moment, { type Moment } from 'moment';
import type { Company } from '../../pages/hr/hrApi';

type Translate = (key: string) => string;

/** ແທນ {key} ໃນຂໍ້ຄວາມ (ວັດຈະນານຸກົມ) ດ້ວຍຄ່າ — "{company} ຂໍນຳສົ່ງ ..." */
export const fillText = (text: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), text);

/** ຊື່ເດືອນເປັນຄຳ (ດັດຊະນີ = moment.month()) — ໃຊ້ຄີຂອງວັດຈະນານຸກົມທີ່ມີຢູ່ແລ້ວ */
const MONTH_KEYS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** ວັນທີແບບເອກະສານທາງການ: "17 ທັນວາ 2026" */
export const officialDate = (value: Moment | string | Date, t: Translate) => {
  const m = moment(value);
  return `${m.date()} ${t(MONTH_KEYS[m.month()])} ${m.year()}`;
};

/** ແຂວງ/ນະຄອນຫຼວງ ຂອງບໍລິສັດ — ໃຊ້ເປັນບ່ອນອອກເອກະສານ ("ນະຄອນຫຼວງວຽງຈັນ, ວັນທີ ...") */
export const companyPlaceOf = (company: Company | null | undefined) => company?.district?.province?.province_name?.trim() ?? '';

/** ໃສ່ຄຳນຳໜ້າ (ບ້ານ / ເມືອງ / ແຂວງ) — ຊື່ທີ່ມີຄຳນັ້ນ ຫຼື ຂຶ້ນຕົ້ນດ້ວຍ ນະຄອນຫຼວງ ຢູ່ແລ້ວ = ບໍ່ໃສ່ຊ້ຳ */
export const withPrefix = (prefix: string, name: string | null | undefined) => {
  const text = name?.trim() ?? '';
  if (!text) return '';
  return text.startsWith(prefix) || text.startsWith('ນະຄອນຫຼວງ') ? text : `${prefix} ${text}`;
};

/** ທີ່ຕັ້ງບໍລິສັດ: ບ້ານ ..., ເມືອງ ..., ແຂວງ ... */
export const companyAddressOf = (company: Company | null | undefined, t: Translate) => [
  withPrefix(t('ivpVillage'), company?.village),
  withPrefix(t('ivpDistrict'), company?.district?.district_name),
  withPrefix(t('ivpProvince'), companyPlaceOf(company)),
].filter(Boolean).join(', ');

/**
 * ຫົວປະເທດ ຂອງເອກະສານທາງການ ສປປ ລາວ — ສອງແຖວເຄິ່ງກາງເທິງສຸດ (+ ເສັ້ນປະດັບ).
 * ວິສາຫະກິດໃຊ້ຫົວນີ້ ກັບ ໂລໂກ້ ແລະ ກາປະທັບຂອງຕົນເອງ; ກາເຄື່ອງໝາຍແຫ່ງຊາດ ເປັນຂອງອົງການລັດ ຈຶ່ງບໍ່ໃສ່
 */
export const NationalHeader = ({ ornament = true }: { ornament?: boolean }) => (
  <p className="acc-ivp-nation">
    <span>ສາທາລະນະລັດ ປະຊາທິປະໄຕ ປະຊາຊົນລາວ</span>
    <span>ສັນຕິພາບ ເອກະລາດ ປະຊາທິປະໄຕ ເອກະພາບ ວັດທະນະຖາວອນ</span>
    {ornament && <span className="acc-nation-ornament" aria-hidden="true">⚬⚬⚬⚬⚬⚬⚬⚬⚬⚬</span>}
  </p>
);
