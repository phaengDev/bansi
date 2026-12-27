import { useCallback, useEffect, useRef, useState } from 'react';
import moment from 'moment';
import { getApi, postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import type { EmployeeRef } from '../hrApi';
import type { PayCurrency } from '../payroll/payrollApi';
import { dataKindOf, useDataChanged } from '../../../utils/hook/useDataChanged';

/**
 * ການເຂົ້າ-ອອກວຽກ — api-bansi: /attendance/*, /holiday/*. ພະນັກງານສະແກນຜ່ານ app ມືຖື (POST /attendance/scan);
 * ໜ້ານີ້ສຳລັບ HR ຕິດຕາມ ແລະ ບັນທຶກແທນ. ສະຖານະແຕ່ລະມື້ຄິດຢູ່ backend (controllers/hr/workCalendar.ts)
 */

/** status ຂອງແຖວ — 1 ມາວຽກ, 2 ລາພັກ (ໄດ້ເງິນເດືອນ), 3 ລາພັກບໍ່ໄດ້ເງິນເດືອນ */
export const PRESENT = 1;
export const PAID_LEAVE = 2;
export const UNPAID_LEAVE = 3;

export type DayState = 'present' | 'late' | 'absent' | 'leave' | 'unpaid' | 'off' | 'offwork' | 'pending' | 'future' | 'none' | 'exempt';

/** ປ້າຍ (key ພາສາ), ຕົວຫຍໍ້ໃນຕາລາງເດືອນ, ໄອຄອນ — ສີຢູ່ CSS .att-state.is-{state} */
export const DAY_STATES: Record<DayState, { label: string; short: string; icon: string }> = {
  present: { label: 'attStatePresent', short: 'attShortPresent', icon: 'fa-circle-check' },
  late: { label: 'attStateLate', short: 'attShortLate', icon: 'fa-clock' },
  absent: { label: 'attStateAbsent', short: 'attShortAbsent', icon: 'fa-circle-xmark' },
  leave: { label: 'attStateLeave', short: 'attShortLeave', icon: 'fa-umbrella-beach' },
  unpaid: { label: 'attStateUnpaid', short: 'attShortUnpaid', icon: 'fa-money-bill-1-wave' },
  off: { label: 'attStateOff', short: '', icon: 'fa-mug-hot' },
  offwork: { label: 'attStateOffwork', short: 'attShortOffwork', icon: 'fa-briefcase' },
  pending: { label: 'attStatePending', short: '', icon: 'fa-hourglass-half' },
  future: { label: 'attStateFuture', short: '', icon: 'fa-ellipsis' },
  none: { label: 'attStateNone', short: '', icon: 'fa-minus' },
  /** ຄົນທີ່ບໍ່ຕ້ອງສະແກນ (ATT_NO_SCAN) — ມື້ເຮັດວຽກທີ່ບໍ່ໄດ້ສະແກນ ບໍ່ແມ່ນຂາດ */
  exempt: { label: 'attStateExempt', short: 'attShortExempt', icon: 'fa-user-tie' },
};

/**
 * ຮູບແບບການເຂົ້າວຽກຂອງແຕ່ລະຄົນ (tbl_employee.attendance_mode — HR ຕັ້ງ, ສ່ວນຫຼາຍ 1–2 ຄົນຕໍ່ບໍລິສັດ):
 * 0 ຕ້ອງສະແກນ (ປົກກະຕິ), 1 ບໍ່ຕ້ອງສະແກນ — ບໍ່ມີຂາດ/ຊ້າ ບໍ່ຫັກເງິນ, 2 ສະແກນຄືເກົ່າ ແຕ່ບໍ່ຫັກເງິນຂາດ/ຊ້າ. ລາບໍ່ໄດ້ເງິນຍັງຫັກທຸກແບບ
 */
export const ATT_NORMAL = 0;
export const ATT_NO_SCAN = 1;
export const ATT_NO_DEDUCT = 2;
export const ATT_MODES: Record<number, { label: string; hint: string; icon: string; tone: string }> = {
  [ATT_NORMAL]: { label: 'amNormal', hint: 'amNormalHint', icon: 'fa-fingerprint', tone: 'is-muted' },
  [ATT_NO_SCAN]: { label: 'amNoScan', hint: 'amNoScanHint', icon: 'fa-user-tie', tone: 'is-noscan' },
  [ATT_NO_DEDUCT]: { label: 'amNoDeduct', hint: 'amNoDeductHint', icon: 'fa-hand-holding-dollar', tone: 'is-nodeduct' },
};

/** ສະຖານະທີ່ HR ແກ້ໄດ້ (ມື້ທີ່ຍັງບໍ່ຮອດ / ບໍ່ໄດ້ເປັນພະນັກງານ ແກ້ບໍ່ໄດ້) */
export const editableState = (state: DayState) => state !== 'future' && state !== 'none';

export type AttendanceRecord = {
  _uuid: number;
  employee_id: number;
  work_date: string;
  check_in: string | null;
  check_out: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  in_distance: number | null;
  out_distance: number | null;
  in_accuracy: number | null;
  out_accuracy: number | null;
  late_minutes: number;
  early_minutes: number;
  status: number;
  source: number;
  note: string | null;
  updatedAt: string;
  /** ອອກວຽກມື້ຖັດໄປ (ກະຂ້າມທ່ຽງຄືນ) */
  check_out_next_day?: boolean;
  /** ລາເຄິ່ງມື້: 1 ເຄິ່ງເຊົ້າ, 2 ເຄິ່ງບ່າຍ (null = ບໍ່ແມ່ນ) — api ລຸ້ນເກົ່າ = ບໍ່ມີ */
  half_leave?: number | null;
  half_leave_status?: number | null;
  /** ສາຂາທີ່ສະແກນເຂົ້າ / ອອກ (null = ສຳນັກງານໃຫຍ່ ຫຼື HR ບັນທຶກ) ແລະ ກະຂອງມື້ */
  in_branch_id?: number | null;
  out_branch_id?: number | null;
  shift_id?: number | null;
  /** ມື້ທີ່ສະແກນຫຼາຍຊ່ວງ (ກະແບ່ງ 2 ຊ່ວງ / ກະເພີ່ມ) — null = 1 ຊ່ວງ; check_in / check_out ຂອງແຖວ = ສະຫຼຸບ */
  parts?: DayPart[] | null;
};

/** 1 ຊ່ວງຂອງມື້ (ແຜນ) — s / e = ນາທີນັບແຕ່ 00:00 ຂອງມື້ເຮັດວຽກ (ຫຼັງທ່ຽງຄືນ ≥ 1440), extra = ກະເພີ່ມ (ຈ່າຍຕ່າງຫາກ) */
export type DayBlock = {
  index: number;
  start: string;
  end: string;
  end_next_day: boolean;
  s: number;
  e: number;
  minutes: number;
  extra: boolean;
  shift_id: number | null;
  code: string | null;
};

/** 1 ຊ່ວງທີ່ບັນທຶກແລ້ວ — ເວລາເຂົ້າ-ອອກ ແລະ ຊ້າ / ກ່ອນ ຂອງຊ່ວງນັ້ນ */
export type DayPart = DayBlock & {
  check_in_time: string | null;
  check_out_time: string | null;
  check_out_next_day: boolean;
  late_minutes: number;
  early_minutes: number;
  in_distance: number | null;
  out_distance: number | null;
  in_branch_id: number | null;
  out_branch_id: number | null;
};

/** "ຊ່ວງ 2" / "ກະເພີ່ມ X" ຂອງຊ່ວງໃນລາຍການ — ກະປົກກະຕິ + ກະເພີ່ມ = "ກະຫຼັກ" (ຄືຂໍ້ຄວາມຂອງເຊີບເວີ ແລະ app) */
export const partName = (list: Pick<DayBlock, 'extra' | 'code'>[], index: number, t: (key: string) => string) => {
  const p = list[index];
  if (!p) return '';
  if (p.extra) return `${t('attExtraShift')}${p.code ? ` ${p.code}` : ''}`;
  if (list.filter((x) => !x.extra).length === 1) return t('attMainShift');
  return `${t('attPart')} ${list.slice(0, index + 1).filter((x) => !x.extra).length}`;
};

/** ລາເຄິ່ງມື້ (ຄຳຂໍລາພັກ half_day / ແຖວການເຂົ້າວຽກ half_leave): 1 ເຄິ່ງເຊົ້າ (ມາວຽກຕອນບ່າຍ), 2 ເຄິ່ງບ່າຍ (ມາວຽກຕອນເຊົ້າ) */
export const MORNING_OFF = 1;
export const AFTERNOON_OFF = 2;
export const HALF_LABELS: Record<number, string> = { [MORNING_OFF]: 'halfMorningOff', [AFTERNOON_OFF]: 'halfAfternoonOff' };

/** ລາເຄິ່ງມື້ຂອງມື້ນັ້ນ: ເຄິ່ງທີ່ລາ, ໄດ້ເງິນເດືອນບໍ, ເວລາທີ່ຕ້ອງມາວຽກ (ອີກເຄິ່ງ) */
export type HalfRef = { half: number; paid: boolean; start: string; end: string };

/** ເວລາຂອງມື້ນັ້ນຂອງຄົນ (ກະ / ສາຂາ / ບໍລິສັດ) */
export type DayPlanRef = {
  workday: boolean;
  shift: { _uuid: number; code: string; name: string; color: string | null; work_start: string; work_end: string; overnight: boolean; allowance: number; split?: boolean } | null;
  work_start: string;
  work_end: string;
  break_start: string | null;
  break_end: string | null;
  overnight: boolean;
  /** ກະເພີ່ມຂອງມື້ (ບໍ່ແມ່ນ OT — ຈ່າຍຕາມຊົ່ວໂມງ + ເງິນອຸດໜູນ) */
  extra?: DayPlanRef['shift'];
  /** ຊ່ວງທີ່ຕ້ອງສະແກນ (ຫຼາຍກວ່າ 1 = ສະແກນແຍກແຕ່ລະຊ່ວງ; 1 ຊ່ວງ = null) — api ລຸ້ນເກົ່າ = ບໍ່ມີ */
  blocks?: DayBlock[] | null;
};

/** ລາຍການກະ / ສາຂາ ທີ່ສົ່ງມາກັບໜ້າການເຂົ້າວຽກ (ບໍລິສັດບໍ່ເປີດ = ລາຍການວ່າງ) */
export type ScheduleLookups = {
  use_branches?: boolean;
  use_shifts?: boolean;
  shifts?: NonNullable<DayPlanRef['shift']>[];
  branches?: { _uuid: number; branch_code: string; name: string; status: number }[];
};

export type AttendanceEmployee = EmployeeRef & {
  department_id: number;
  position?: { _uuid: number; position_name: string } | null;
  start_date: string | null;
  end_date: string | null;
  branch_id?: number | null;
  shift_id?: number | null;
  /** ຮູບແບບການເຂົ້າວຽກ (ATT_*) — api ລຸ້ນເກົ່າ = ບໍ່ມີ (= ຕ້ອງສະແກນ) */
  attendance_mode?: number;
};

export type MonthStats = {
  workdays: number;
  employed_days: number;
  present_days: number;
  late_days: number;
  late_minutes: number;
  early_minutes: number;
  leave_days: number;
  unpaid_days: number;
  absent_days: number;
  /** ມື້ທີ່ບໍ່ໄດ້ສະແກນຂອງຄົນທີ່ບໍ່ຕ້ອງສະແກນ — api ລຸ້ນເກົ່າ = ບໍ່ມີ */
  exempt_days?: number;
  offday_work_days: number;
  pending_days: number;
  /** ມື້ທີ່ມາວຽກໃນກະທີ່ມີເງິນອຸດໜູນ ແລະ ຍອດ (ກີບ) */
  shift_days?: number;
  shift_allowance?: number;
  /** ກະເພີ່ມທີ່ເຮັດຄົບ (ເຂົ້າ-ອອກ) — ຈຳນວນ, ນາທີ ແລະ ເງິນອຸດໜູນຂອງກະເພີ່ມ */
  extra_shifts?: number;
  extra_minutes?: number;
  extra_allowance?: number;
};

export type DayInfo = { date: string; workday: boolean; holiday: string | null };

export type DailyRow = { employee: AttendanceEmployee; record: AttendanceRecord | null; state: DayState; plan?: DayPlanRef; half?: HalfRef | null };
export type DailyData = ScheduleLookups & {
  date: string;
  workday: boolean;
  holiday: string | null;
  work_start: string;
  work_end: string;
  /** ພັກທ່ຽງ — null = ບໍ່ມີ */
  break_start: string | null;
  break_end: string | null;
  grace: number;
  /** ເດືອນນີ້ຈ່າຍເງິນເດືອນແລ້ວ — ແກ້ບໍ່ໄດ້ */
  locked: boolean;
  data: DailyRow[];
  summary: Partial<Record<DayState, number>> & { total: number };
};

/** halves = ລາເຄິ່ງມື້ຂອງແຕ່ລະມື້ (1 | 2, 0 = ບໍ່ແມ່ນ) — ສົ່ງສະເພາະຄົນທີ່ມີ */
export type MonthlyRow = {
  employee: AttendanceEmployee; stats: MonthStats; states: DayState[]; shift_ids?: (number | null)[]; halves?: number[];
  /** ກະເພີ່ມຂອງແຕ່ລະມື້ (null = ບໍ່ມີ) */
  extra_ids?: (number | null)[];
};
export type MonthlyData = ScheduleLookups & {
  period: string;
  /** ຮອບເງິນເດືອນຂອງເດືອນ (ວັນຕັດຮອບ) — ມື້ຫຼັງວັນຕັດຮອບຢູ່ເດືອນຖັດໄປ */
  start?: string;
  end?: string;
  /** ມື້ທີ່ຢູ່ໃນຮອບເງິນເດືອນທີ່ສົ່ງ/ຈ່າຍແລ້ວ (ແກ້ບໍ່ໄດ້) */
  locked_dates?: string[];
  today: string;
  work_start: string;
  work_end: string;
  break_start: string | null;
  break_end: string | null;
  grace: number;
  locked: boolean;
  days: DayInfo[];
  data: MonthlyRow[];
};

export type EmployeeMonthData = ScheduleLookups & {
  period: string;
  start?: string;
  end?: string;
  /** ທຸກມື້ຢູ່ໃນຮອບເງິນເດືອນທີ່ສົ່ງ/ຈ່າຍແລ້ວ */
  locked: boolean;
  employee: AttendanceEmployee;
  work_start: string;
  work_end: string;
  break_start: string | null;
  break_end: string | null;
  grace: number;
  /** locked = ມື້ນີ້ຢູ່ໃນຮອບເງິນເດືອນທີ່ສົ່ງ/ຈ່າຍແລ້ວ */
  days: (DayInfo & { state: DayState; record: AttendanceRecord | null; plan?: DayPlanRef; locked?: boolean; half?: HalfRef | null })[];
  summary: MonthStats;
};

/** ປະເພດວັນພັກ (tbl_holiday.kind) — ທາງການ = ລັດຖະການກຳນົດ, ບໍ່ເປັນທາງການ = ບໍລິສັດປະກາດເອງ (ໄປທ່ຽວ, ພັກພິເສດ) */
export const HOLIDAY_OFFICIAL = 1;
export const HOLIDAY_COMPANY = 2;
export type Holiday = { _uuid: number; holiday_date: string; name: string; kind: number };

/**
 * ປະເພດການລາພັກ (tbl_leave_type) — paid 1 = ໄດ້ເງິນເດືອນ; max_per_year / max_per_request = ມື້ເຮັດວຽກສູງສຸດ,
 * null = ບໍ່ຈຳກັດ (backend ກວດຕອນພະນັກງານຂໍ ແລະ ຕອນອະນຸມັດ, ນັບຄຳຂໍທີ່ລໍຖ້າ + ອະນຸມັດແລ້ວ)
 */
export type LeaveType = {
  _uuid: number;
  name: string;
  paid: number;
  /** ໃຜລາໄດ້ — LEAVE_GENDERS: 0 ທຸກຄົນ, 1 ສະເພາະຊາຍ, 2 ສະເພາະຍິງ */
  gender: number;
  max_per_year: number | null;
  max_per_request: number | null;
  description: string | null;
  sort: number;
  status: number;
  /** ຈຳນວນຄຳຂໍທີ່ອ້າງອີງ — ມີ = ລຶບບໍ່ໄດ້ (ປິດໃຊ້ງານແທນ) */
  request_count?: number;
};

/** ໃຜລາໄດ້ (ລະຫັດດຽວກັບເພດຂອງພະນັກງານ: 1 ຊາຍ, 2 ຍິງ) — ພະນັກງານເຫັນ / ຂໍໄດ້ສະເພາະປະເພດທີ່ກົງກັບເພດຂອງຕົນ */
export const LEAVE_GENDERS: Record<number, { label: string; hint: string; icon: string }> = {
  0: { label: 'lvGenderAll', hint: 'lvGenderAllHint', icon: 'fa-venus-mars' },
  2: { label: 'lvGenderFemale', hint: 'lvGenderFemaleHint', icon: 'fa-venus' },
  1: { label: 'lvGenderMale', hint: 'lvGenderMaleHint', icon: 'fa-mars' },
};

/** ມື້ຂອງປະເພດໃນປີ: used ອະນຸມັດແລ້ວ, pending ລໍຖ້າ, remaining null = ບໍ່ຈຳກັດ */
export type LeaveBalance = Pick<LeaveType, '_uuid' | 'name' | 'paid' | 'description' | 'max_per_year' | 'max_per_request'> & {
  used: number;
  pending: number;
  remaining: number | null;
};

/** ສີ/ໄອຄອນຕາມ ໄດ້-ບໍ່ໄດ້ເງິນເດືອນ — ຄືສີ att-state (is-leave / is-unpaid) */
export const leaveTone = (paid: number | boolean) => (Number(paid) === 1
  ? { tone: 'is-leave', card: 'is-sky', icon: 'fa-umbrella-beach', label: 'leavePaid', hint: 'leavePaidHint' }
  : { tone: 'is-unpaid', card: 'is-violet', icon: 'fa-money-bill-transfer', label: 'leaveUnpaid', hint: 'leaveUnpaidHint' });

/**
 * ປະເພດ OT (tbl_overtime.kind) — ອັດຕາ % ຂອງຄ່າແຮງຕໍ່ຊົ່ວໂມງຕັ້ງຢູ່ ຕັ້ງຄ່າເງິນເດືອນ (ກົດໝາຍແຮງງານ: 150 / 200 / 250 / 300%).
 * ກາງຄືນ = 22:00–05:00; ວັນພັກ = ວັນພັກປະຈຳອາທິດ ຫຼື ວັນພັກ
 */
export const OT_KINDS: Record<number, { label: string; icon: string; tone: string }> = {
  1: { label: 'otKindNormal', icon: 'fa-sun', tone: 'is-normal' },
  2: { label: 'otKindNight', icon: 'fa-moon', tone: 'is-night' },
  3: { label: 'otKindDayoff', icon: 'fa-umbrella-beach', tone: 'is-dayoff' },
  4: { label: 'otKindDayoffNight', icon: 'fa-star-and-crescent', tone: 'is-dayoff-night' },
};

/** ວິທີຈ່າຍ OT (tbl_overtime.pay_type) — ຕາມອັດຕາ (ເງິນເດືອນ × %), ກຳນົດເງິນຕໍ່ຊົ່ວໂມງ, ເໝົາຈ່າຍ (ບໍ່ກ່ຽວກັບຊົ່ວໂມງ) */
export const OT_PAY_RATE = 1;
export const OT_PAY_HOURLY = 2;
export const OT_PAY_LUMP = 3;
export const OT_PAY_TYPES: Record<number, { label: string; hint: string; icon: string }> = {
  [OT_PAY_RATE]: { label: 'otPayRate', hint: 'otPayRateHint', icon: 'fa-percent' },
  [OT_PAY_HOURLY]: { label: 'otPayHourly', hint: 'otPayHourlyHint', icon: 'fa-clock' },
  [OT_PAY_LUMP]: { label: 'otPayLump', hint: 'otPayLumpHint', icon: 'fa-sack-dollar' },
};

/** ປະເພດທີ່ແນະນຳ ຈາກມື້ (ມື້ເຮັດວຽກ / ວັນພັກ) ແລະ ເວລາເລີ່ມ (ເລີ່ມ 22:00–05:00 = ກາງຄືນ) */
export const suggestOtKind = (workday: boolean, start: string) => {
  const night = !!start && (start >= '22:00' || start < '05:00');
  return workday ? (night ? 2 : 1) : (night ? 4 : 3);
};

export type Overtime = {
  _uuid: number;
  employee_id: number;
  work_date: string;
  start_time: string | null;
  end_time: string | null;
  hours: number;
  kind: number;
  pay_type: number;
  /** ຕໍ່ຊົ່ວໂມງ (pay_type 2) ຫຼື ຍອດເໝົາ (3); ຕາມອັດຕາ = 0 */
  amount: number;
  /** ເງິນຂອງລາຍການທີ່ກຳນົດເງິນເອງ — ຕາມອັດຕາ = 0 (ຄິດຕອນເຮັດເງິນເດືອນ) */
  fixed_amount: number;
  /** ເງິນຂອງລາຍການ (ຕາມອັດຕາ = ໂດຍປະມານຈາກເງິນເດືອນພື້ນຖານ) */
  pay: number;
  /** ສະກຸນເງິນເດືອນຂອງຄົນໃນຮອບນີ້ — ເງິນທັງໝົດຂອງແຖວເປັນສະກຸນນີ້ (api ລຸ້ນເກົ່າບໍ່ສົ່ງ) */
  currency?: PayCurrency;
  note: string | null;
  employee: EmployeeRef | null;
};

export type OvertimeSummary = {
  employee_id: number;
  employee: EmployeeRef | null;
  records: number;
  hours: number;
  /** Σ ຊົ່ວໂມງ × % ÷ 100 */
  weighted_hours: number;
  by_kind: Record<number, number>;
  /** ເງິນທີ່ກຳນົດເອງ (ຕໍ່ຊົ່ວໂມງ + ເໝົາຈ່າຍ) */
  fixed_amount: number;
  /** ຄ່າ OT ໂດຍປະມານ ຕາມເງິນເດືອນພື້ນຖານ ແລະ ຕັ້ງຄ່າປັດຈຸບັນ — ເປັນສະກຸນເງິນເດືອນຂອງຄົນ (currency) */
  estimate: number;
  currency?: PayCurrency;
};

export type OvertimeData = {
  period: string;
  /** ຮອບເງິນເດືອນຂອງເດືອນ (ວັນຕັດຮອບ) */
  start?: string;
  end?: string;
  /** ເດືອນນີ້ຈ່າຍເງິນເດືອນແລ້ວ — ບັນທຶກ/ແກ້ບໍ່ໄດ້ */
  paid: boolean;
  data: Overtime[];
  summary: OvertimeSummary[];
  days: DayInfo[];
  rates: Record<number, number>;
  hours_per_day: number;
};

/** ຊົ່ວໂມງ (ທົດສະນິຍົມ) → "3 ຊມ 30 ນທ" */
export const hoursText = (hours: number, t: (key: string) => string) => minutesText(Math.round((Number(hours) || 0) * 60), t);

/** POST ທີ່ຂຶ້ນກັບ body (ວັນທີ / ເດືອນ) — ປ່ຽນ body = ໂຫຼດໃໝ່; ຂໍ້ມູນເກົ່າຍັງສະແດງລະຫວ່າງໂຫຼດ */
export const usePostData = <T,>(path: string, body: Record<string, unknown> | null) => {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const key = body ? JSON.stringify(body) : null;

  const reload = useCallback(async () => {
    if (!key) return;
    try {
      setLoading(true);
      const res = await postApi(path, JSON.parse(key));
      setData(res.data);
    } catch (error) {
      console.error(error);
      Notific.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [path, key]);

  useEffect(() => {
    reload();
  }, [reload]);
  useDataChanged(dataKindOf(path), reload);

  return { data, loading, reload };
};

/**
 * GET ທີ່ຂຶ້ນກັບ query (ປີ / ເດືອນ) — ຄືກັບ usePostData: ປ່ຽນ params = ໂຫຼດໃໝ່, ຂໍ້ມູນເກົ່າຍັງສະແດງລະຫວ່າງໂຫຼດ.
 * params null = ຍັງບໍ່ໂຫຼດ. ໃຊ້ກັບ route ຂໍ້ມູນຂອງຕົນເອງ (/…/me)
 */
export const useGetData = <T,>(path: string, params: Record<string, unknown> | null = {}) => {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  /** ໂຫຼດຄັ້ງຫຼ້າສຸດບໍ່ສຳເລັດ (server ປິດ / ເນັດຂາດ) — data ຍັງເປັນຂອງເກົ່າ ຫຼື null */
  const [failed, setFailed] = useState(false);
  const key = params ? JSON.stringify(params) : null;
  // ຄຳຂໍລ່າສຸດ — ປ່ຽນຕົວກັ່ນໄວໆ ຄຳຕອບເກົ່າທີ່ມາຊ້າ ບໍ່ທັບຂໍ້ມູນໃໝ່
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!key) return;
    const request = ++latest.current;
    try {
      setLoading(true);
      const res = await getApi(path, { params: JSON.parse(key) });
      if (request !== latest.current) return;
      setData(res.data);
      setFailed(false);
    } catch (error) {
      if (request !== latest.current) return;
      console.error(error);
      setFailed(true);
      Notific.error(getErrorMessage(error));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [path, key]);

  useEffect(() => {
    reload();
  }, [reload]);
  useDataChanged(dataKindOf(path), reload);

  return { data, loading, failed, reload };
};

/** ນາທີ → "1 ຊມ 05 ນທ" / "25 ນທ" */
export const minutesText = (minutes: number, t: (key: string) => string) => {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} ${t('attMin')}`;
  return `${Math.floor(m / 60)} ${t('attHour')} ${String(m % 60).padStart(2, '0')} ${t('attMin')}`;
};

export const toApiDay = (value: Date | string) => moment(value).format('YYYY-MM-DD');
export const toPeriod = (value: Date | string) => moment(value).format('YYYY-MM');
export const dayLabel = (date: string) => moment(date, 'YYYY-MM-DD').format('DD/MM/YYYY');
export const periodLabel = (period: string) => moment(`${period}-01`, 'YYYY-MM-DD').format('MM/YYYY');
/** ຊື່ວັນ (key ພາສາ weekday0…6) */
export const weekdayKey = (date: string) => `weekday${moment(date, 'YYYY-MM-DD').day()}`;
