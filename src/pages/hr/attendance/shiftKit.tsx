import type { CSSProperties } from 'react';
import { useT } from '../../../context/LanguageContext';
import { useHrFeatures } from '../../account/accountSettings';
import type { ShiftOption } from '../../../utils/selectOption';

/**
 * ກະເຮັດວຽກ — ສີ, ປ້າຍລະຫັດ ແລະ ຂໍ້ຄວາມເວລາ ທີ່ໜ້າກະ, ຕາຕະລາງກະ ແລະ ໜ້າການເຂົ້າວຽກ ໃຊ້ຮ່ວມກັນ
 */

/** ສີທີ່ເລືອກໄດ້ຂອງກະ — ທຳອິດ = ຄ່າຕັ້ງຕົ້ນ */
export const SHIFT_COLORS = ['#2f80ed', '#0e9f6e', '#f2994a', '#9b51e0', '#eb5757', '#00a3bf', '#d4a20b', '#34495e'];
export const DEFAULT_SHIFT_COLOR = SHIFT_COLORS[0];

export type Shift = ShiftOption & { sort: number; staff?: number };

/** ສີຂອງກະ (ບໍ່ໄດ້ຕັ້ງ = ສີທຳອິດ) ເປັນ CSS variable ໃຫ້ .sh-chip */
export const shiftStyle = (shift: Pick<ShiftOption, 'color'> | null | undefined) =>
  ({ '--sh': shift?.color || DEFAULT_SHIFT_COLOR }) as CSSProperties;

/** "22:00–06:00 (+1)" — ກະຂ້າມທ່ຽງຄືນມີ +1 */
export const shiftTimeText = (shift: Pick<ShiftOption, 'work_start' | 'work_end'>) =>
  `${shift.work_start}–${shift.work_end}${shift.work_end <= shift.work_start ? ' (+1)' : ''}`;

/** ກະທີ່ບໍ່ຕັ້ງວັນພັກເອງ: "ຕາມສາຂາ / ບໍລິສັດ" — ບໍລິສັດບໍ່ເປີດໃຊ້ສາຂາ = "ຕາມບໍລິສັດ" */
export const useFollowDaysOffLabel = () => {
  const t = useT();
  return t(useHrFeatures().branches ? 'shDaysOffFollow' : 'shDaysOffFollowCompany');
};

/** ປ້າຍລະຫັດກະ ສີຕາມກະ — solid = ຈາກຕາຕະລາງກະ, ບໍ່ solid = ກະປະຈຳ */
export const ShiftChip = ({ shift, solid = true, title }: { shift: Pick<ShiftOption, 'code' | 'color'>; solid?: boolean; title?: string }) => (
  <span className={`sh-chip${solid ? ' is-solid' : ''}`} style={shiftStyle(shift)} title={title}>{shift.code}</span>
);

/** ປ້າຍກະເພີ່ມ "+B" (ມຸມຕາລາງໃນຕາຕະລາງກະ / ປຸ່ມແປງ) — ກະທີ 2 ຂອງມື້ ທີ່ບໍ່ແມ່ນ OT */
export const ExtraChip = ({ shift, title, corner = false }: { shift: Pick<ShiftOption, 'code' | 'color'>; title?: string; corner?: boolean }) => (
  <span className={corner ? 'sh-cell-extra' : 'sh-chip is-extra'} style={shiftStyle(shift)} title={title}>+{shift.code}</span>
);

/** POST /shift/roster — ຕາຕະລາງກະຂອງຊ່ວງ (ລຽງຕາມ days); shifts[].weekly_off = ເປົ້າໝາຍມື້ພັກຕໍ່ອາທິດຂອງກະພັກໝູນ */
export type RosterData = {
  start: string;
  end: string;
  use_shifts: boolean;
  shifts: (ShiftOption & { status: number })[];
  /** locked = ເດືອນທີ່ຈ່າຍເງິນເດືອນແລ້ວ (ແກ້ບໍ່ໄດ້) */
  days: { date: string; holiday: string | null; locked: boolean }[];
  data: {
    employee: {
      _uuid: number; emp_code: string; first_name: string; last_name: string | null; profile_url: string | null;
      department: { _uuid: number; depart_name: string } | null; position: { _uuid: number; position_name: string } | null;
      branch_id: number | null; shift_id: number | null;
      /** ເວລາປົກກະຕິ (ສາຂາ / ບໍລິສັດ) ຂອງມື້ທີ່ບໍ່ມີກະ — API ລຸ້ນເກົ່າບໍ່ສົ່ງ */
      hours?: { work_start: string; work_end: string };
    };
    /** ເປັນພະນັກງານໃນມື້ນັ້ນບໍ່ (ກ່ອນເຂົ້າວຽກ / ຫຼັງລາອອກ = false) */
    employed: boolean[];
    /** ກະຂອງມື້ (null = ບໍ່ມີກະ — ເວລາປົກກະຕິ ຫຼື ມື້ພັກ) */
    shift_ids: (number | null)[];
    workdays: boolean[];
    /** ມາຈາກຕາຕະລາງກະ (ບໍ່ແມ່ນກະປະຈຳ / ເວລາປົກກະຕິ) */
    rostered: boolean[];
    /** ເຮັດວຽກບໍ່ ຖ້າບໍ່ມີຕາຕະລາງ (ທາສີ "ຕາມປົກກະຕິ") — API ລຸ້ນເກົ່າບໍ່ສົ່ງ */
    base_workdays?: boolean[];
    /** ກະເພີ່ມຂອງມື້ (ກະທີ 2 — ບໍ່ແມ່ນ OT; null = ບໍ່ມີ) — API ລຸ້ນເກົ່າບໍ່ສົ່ງ */
    extra_ids?: (number | null)[];
  }[];
};

/** ຄ່າທີ່ທາສີໃສ່ຕາລາງ — ລະຫັດກະ, 'off' ມື້ພັກ, 'default' ລຶບອອກຈາກຕາຕະລາງ (ກັບໄປຕາມກະປະຈຳ/ເວລາປົກກະຕິ) */
export type RosterBrush = number | 'off' | 'default';
/** ແປງກະເພີ່ມ — ລະຫັດກະ ຫຼື 'none' ລຶບກະເພີ່ມອອກ */
export type ExtraBrush = number | 'none';
