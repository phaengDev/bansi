import { useT } from '../context/LanguageContext';

/** dict key ຂອງຊື່ເດືອນ (lao-dict: january … december) */
export const MONTH_KEYS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

/**
 * ຊື່ເດືອນ / ວັນ ຕາມພາສາທີ່ເລືອກ ຈາກ dict — ບໍ່ໃຊ້ Intl ເພາະ browser ສ່ວນຫຼາຍບໍ່ມີຂໍ້ມູນພາສາລາວ (ຂຶ້ນເປັນອັງກິດ).
 * monthName('2026-12') = "ທັນວາ 2026"; weekdayName(1) = "ຈັນ", weekdayName(1, true) = "ວັນຈັນ" (0 = ອາທິດ … 6 = ເສົາ);
 * dayName('2026-12-10') = "ວັນພະຫັດ 10 ທັນວາ"
 */
export const useDateNames = () => {
  const t = useT();
  const monthOf = (month: number) => t(MONTH_KEYS[month - 1]);
  const weekdayName = (day: number, long = false) => t(`${long ? 'weekday' : 'joWd'}${day}`);
  return {
    monthName: (period: string) => `${monthOf(Number(period.slice(5, 7)))} ${period.slice(0, 4)}`,
    weekdayName,
    dayName: (date: string) => {
      const [y, m, d] = date.split('-').map(Number);
      return `${weekdayName(new Date(y, m - 1, d).getDay(), true)} ${d} ${monthOf(m)}`;
    },
  };
};
