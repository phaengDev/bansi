import moment from 'moment';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { formatNumber, getApi, postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import type { SubRef } from '../../account/journal/journalKit';

/**
 * ເງິນເດືອນ — api-bansi: /payroll/*. ໃບເງິນເດືອນ 1 ໃບ ຕໍ່ ເດືອນ: ຮ່າງ (HR ແກ້ / ຄິດໄລ່ໃໝ່ໄດ້) → ສົ່ງໃຫ້ບັນຊີ (ລັອກ, ລໍຖ້າຈ່າຍ)
 * → ຈ່າຍແລ້ວ (ບັນຊີຢືນຢັນ: ເງິນອອກຈາກບັນຊີເງິນຄັງ + ລົງບັນຊີຄູ່). HR ບໍ່ແຕະເງິນ. ສູດຄິດຢູ່ backend (controllers/hr/payrollRules.ts) ບ່ອນດຽວ —
 * ຟອມແກ້ລາຍຄົນຂໍຜົນຈາກ POST /payroll/line/preview/:id
 */

export const DRAFT = 1;
export const PAID = 2;
/** ສົ່ງໃຫ້ບັນຊີແລ້ວ ລໍຖ້າບັນຊີຈ່າຍ */
export const SUBMITTED = 3;

/** ສະຖານະຂອງໃບເງິນເດືອນ — class (is-draft / is-submitted / is-paid), ສີປ້າຍ, ໄອຄອນ, ຊື່: ໃຊ້ຮ່ວມ ປຶ້ມ, ພາບລວມປີ, ລາຍລະອຽດ */
const PAYROLL_STATES: Record<number, { key: 'draft' | 'submitted' | 'paid'; tone: string; icon: string; label: string }> = {
  [DRAFT]: { key: 'draft', tone: 'is-gold', icon: 'fa-pen-ruler', label: 'payStatusDraft' },
  [SUBMITTED]: { key: 'submitted', tone: 'is-blue', icon: 'fa-paper-plane', label: 'payStatusSubmitted' },
  [PAID]: { key: 'paid', tone: 'is-green', icon: 'fa-circle-check', label: 'payStatusPaid' },
};
/** hrPays = ບໍລິສັດບໍ່ມີໂມດູນບັນຊີ (useHrPays): ໃບທີ່ເຄີຍສົ່ງໃຫ້ບັນຊີ ຂຶ້ນວ່າ "ລໍຖ້າຈ່າຍ" */
export const payrollState = (status: unknown, hrPays = false) => {
  const state = PAYROLL_STATES[Number(status)] ?? PAYROLL_STATES[DRAFT];
  return hrPays && state.key === 'submitted' ? { ...state, label: 'payStatusToPay' } : state;
};

/**
 * ນະໂຍບາຍສະເພາະຄົນຂອງແຕ່ລະກຸ່ມການຫັກ (deduction_mode, sso_mode, tax_mode) — ກົງກັບ MODE_* ຂອງ backend:
 * ຕາມບໍລິສັດ (ຄ່າເລີ່ມຕົ້ນ), ຫັກສະເໝີ, ບໍ່ຫັກ, ປ້ອນເອງ
 */
export const MODE_MANUAL = 0;
export const MODE_POLICY = 1;
export const MODE_NONE = 2;
export const MODE_ALWAYS = 3;
export type ModeKey = 'deduction_mode' | 'sso_mode' | 'tax_mode';

export type PayrollLine = {
  _uuid: number;
  payroll_id: number;
  employee_id: number;
  emp_code: string;
  employee_name: string;
  department_name: string | null;
  position_name: string | null;
  bank_name: string | null;
  bank_account_no: string | null;
  bank_account_name: string | null;
  basic_salary: number;
  workdays: number;
  employed_days: number;
  present_days: number;
  leave_days: number;
  unpaid_days: number;
  absent_days: number;
  late_days: number;
  late_minutes: number;
  /** ສຳເນົາຮູບແບບການເຂົ້າວຽກ (ATT_* ໃນ attendanceApi) — 1 / 2 = ສູດບໍ່ຫັກຂາດ ແລະ ຊ້າ; api ລຸ້ນເກົ່າ = ບໍ່ມີ */
  attendance_mode?: number;
  base_pay: number;
  absence_deduction: number;
  late_deduction: number;
  allowance: number;
  overtime: number;
  /** ຊົ່ວໂມງ OT ຂອງເດືອນ ແລະ ຊົ່ວໂມງຄູນອັດຕາ (ຕອນສ້າງ / ຄິດໄລ່ໃໝ່) */
  ot_hours: number;
  ot_weighted_hours: number;
  /** OT ທີ່ກຳນົດເງິນເອງ (ຕໍ່ຊົ່ວໂມງ + ເໝົາຈ່າຍ) */
  ot_fixed_amount: number;
  /** MODE_POLICY = ຄິດຈາກບັນທຶກ OT, MODE_MANUAL = ປ້ອນເອງ */
  overtime_mode: number;
  bonus: number;
  /** ເງິນອຸດໜູນກະ — ມື້ທີ່ມາວຽກໃນກະທີ່ມີເງິນອຸດໜູນ × ອັດຕາຂອງກະ (ຄິດເອງ, ບໍລິສັດທີ່ເປີດໃຊ້ກະ) */
  shift_days?: number;
  shift_allowance?: number;
  /** ເງິນອຸດໜູນຕາມປະເພດ (ຕຳແໜ່ງ / ລາຍຄົນ — ຄິດເອງ) + ລາຍການ; allowance = ເງິນອຸດໜູນອື່ນທີ່ປ້ອນເອງ */
  allowance_auto?: number;
  allowance_items?: { type_id: number; name: string; basis: number; amount: number; days: number; taxable: number; in_sso: number }[];
  /** ເງິນເດືອນປ່ຽນກາງເດືອນ — ເງິນເດືອນຕາມວັນທີ່ແບ່ງຕາມມື້ ແລະ ຊ່ວງ */
  prorated_base?: number | null;
  salary_segments?: { from: string; to: string; salary: number }[] | null;
  gross: number;
  sso_base: number;
  sso_employee: number;
  sso_employer: number;
  taxable: number;
  tax: number;
  other_deduction: number;
  /** ງວດເງິນເບີກທີ່ຕ້ອງຫັກເດືອນນີ້, ຍອດຄ້າງກ່ອນຫັກ, ຍອດທີ່ຫັກຈິງ */
  advance_due: number;
  advance_balance: number;
  advance_deduction: number;
  /** MODE_POLICY = ຕາມງວດ, MODE_MANUAL = ປ້ອນເອງ */
  advance_mode: number;
  net: number;
  deduction_mode: number;
  sso_mode: number;
  tax_mode: number;
  note: string | null;
};

export type PayrollAccount = {
  _uuid: number;
  acountName: string;
  acount_number?: string | null;
  banks?: { abbr?: string; name_la?: string } | null;
};

export type Payroll = {
  _uuid: number;
  period: string;
  /** ຮອບຂອງໃບ (ວັນຕັດຮອບ) — null = ໃບເກົ່າ = ເດືອນປະຕິທິນ */
  start_date?: string | null;
  end_date?: string | null;
  workdays: number;
  status: number;
  employees: number;
  total_base: number;
  total_attendance_deduction: number;
  total_additions: number;
  total_gross: number;
  total_sso_employee: number;
  total_sso_employer: number;
  total_tax: number;
  total_other_deduction: number;
  total_advance_deduction: number;
  total_net: number;
  number: string | null;
  pay_date: string | null;
  account_id: number | null;
  description: string | null;
  account?: PayrollAccount | null;
  /** ຜູ້ກົດຈ່າຍ (ສະເພາະລາຍການໃບ) ແລະ ເວລາ */
  paid_by?: string | null;
  paidAt?: string | null;
  /** ສົ່ງໃຫ້ບັນຊີເມື່ອ */
  submittedAt?: string | null;
  /** ບັນຊີສົ່ງຄືນພ້ອມເຫດຜົນ (ລ້າງເມື່ອສົ່ງໃໝ່) */
  return_note?: string | null;
  returnedAt?: string | null;
  /** ລາຍຈ່າຍທີ່ບັນທຶກຄູ່ຕອນຈ່າຍ (ຕິກ "ບັນທຶກເປັນລາຍຈ່າຍ") */
  expense?: { _uuid: number; number: string; sub?: SubRef | null } | null;
  /** ເດືອນສິ້ນສຸດແລ້ວ — ຍັງບໍ່ສິ້ນສຸດ ມື້ທີ່ຍັງບໍ່ຮອດບໍ່ນັບເປັນຂາດວຽກ */
  complete: boolean;
  lines?: PayrollLine[];
  updatedAt: string;
};

export type TaxBracket = { upto: number | null; rate: number };

/** ນະໂຍບາຍເປີດ/ປິດ (false = ລະບົບຄິດເປັນ 0) + ອັດຕາ — ຕັ້ງຢູ່ໜ້າຕັ້ງຄ່າເງິນເດືອນ */
export type PayrollSettings = {
  sso_enabled: boolean;
  sso_employee_rate: number;
  sso_employer_rate: number;
  sso_salary_cap: number;
  tax_enabled: boolean;
  tax_brackets: TaxBracket[];
  ot_tax_free_salary: number;
  late_grace_minutes: number;
  deduct_absent: boolean;
  deduct_late: boolean;
  /** ຊົ່ວໂມງເຮັດວຽກຕໍ່ມື້ (ຄ່າແຮງຕໍ່ຊົ່ວໂມງຂອງ OT) + % ຕາມປະເພດ OT */
  ot_hours_per_day: number;
  ot_rate_normal: number;
  ot_rate_night: number;
  ot_rate_dayoff: number;
  ot_rate_dayoff_night: number;
  /** ພະນັກງານຂໍເບີກຜ່ານ app ໄດ້ບໍ່, ເພດານ % ຂອງເງິນເດືອນ (0 = ບໍ່ຈຳກັດ), ຜ່ອນໄດ້ສູງສຸດ (ເດືອນ) */
  advance_enabled: boolean;
  advance_max_percent: number;
  advance_max_installments: number;
  /** ໝວດລາຍຈ່າຍທີ່ເງິນເດືອນນັບເຂົ້າງົບປະມານ (null = ບໍ່ນັບ) */
  budget_category_id: number | null;
  /** ວັນຕັດຮອບເງິນເດືອນ 1–30, 0 = ທ້າຍເດືອນ */
  cutoff_day: number;
  updatedAt: string | null;
};

/** ຜົນຈາກ POST /payroll/line/preview/:id */
export type LineResult = Pick<PayrollLine,
  'basic_salary' | 'base_pay' | 'absence_deduction' | 'late_deduction' | 'allowance' | 'allowance_auto' | 'overtime' | 'shift_allowance' | 'bonus' | 'gross'
  | 'sso_base' | 'sso_employee' | 'sso_employer' | 'taxable' | 'tax' | 'other_deduction' | 'advance_due' | 'advance_balance' | 'advance_deduction' | 'net'>;

export const kip = (value: number) => formatNumber(Math.round(Number(value) || 0));
/** formatter ຂອງ NumberInput ເງິນກີບ — ບໍ່ມີທົດສະນິຍົມ (backend ປັດເປັນກີບເຕັມ); ຊ່ອງຫວ່າງຍັງຫວ່າງ */
// ຂັ້ນດ້ວຍຈຸດ (,) ສະເໝີ ບໍ່ຂຶ້ນກັບຮູບແບບຕົວເລກຂອງບໍລິສັດ — InputNumber ອ່ານຄ່າທີ່ພິມກັບຄືນດ້ວຍການຕັດ "," ອອກ
export const kipFormatter = (value: unknown) =>
  value === '' || value === null || value === undefined
    ? ''
    : Math.round(Number(String(value).replace(/,/g, '')) || 0).toLocaleString('en-US');
export const accountText = (a?: PayrollAccount | null) =>
  a ? [a.banks?.abbr, a.acountName, a.acount_number].filter(Boolean).join(' · ') : '';

/** ເງິນເພີ່ມຂອງ 1 ຄົນ (ເງິນອຸດໜູນ + ລ່ວງເວລາ + ເງິນອຸດໜູນກະ + ໂບນັດ) — ຖັນ "ເພີ່ມ" ຂອງໃບເງິນເດືອນ ແລະ ເງິນເດືອນຂອງຂ້ອຍ */
export const lineAdditions = (l: Pick<PayrollLine, 'allowance' | 'overtime' | 'bonus' | 'shift_allowance' | 'allowance_auto'>) =>
  (Number(l.allowance) || 0) + (Number(l.allowance_auto) || 0) + (Number(l.overtime) || 0) + (Number(l.shift_allowance) || 0) + (Number(l.bonus) || 0);

/** "01–15/11 ₭ 3,000,000 · 16–30/11 ₭ 3,600,000" — ເງິນເດືອນປ່ຽນກາງເດືອນ */
export const segmentsText = (segments: { from: string; to: string; salary: number }[] | null | undefined) =>
  (segments ?? []).map((s) => `${s.from.slice(8)}–${s.to.slice(8)}/${s.to.slice(5, 7)} ₭ ${kip(s.salary)}`).join(' · ');

/** ຫັກຈາກພະນັກງານທັງໝົດ (ປກສ + ອາກອນ + ຫັກອື່ນ + ເງິນເບີກ) */
export const employeeDeductions = (p: Pick<Payroll, 'total_sso_employee' | 'total_tax' | 'total_other_deduction' | 'total_advance_deduction'>) =>
  p.total_sso_employee + p.total_tax + p.total_other_deduction + p.total_advance_deduction;

/** ຫັກຂອງພະນັກງານ 1 ຄົນ (ປກສ + ອາກອນ + ຫັກອື່ນ + ເງິນເບີກ) — ສະລິບ ແລະ ເງິນເດືອນຂອງຂ້ອຍ */
export const lineDeductions = (l: Pick<PayrollLine, 'sso_employee' | 'tax' | 'other_deduction' | 'advance_deduction'>) =>
  l.sso_employee + l.tax + l.other_deduction + l.advance_deduction;

export const usePayrolls = (year: number | null) => {
  const [rows, setRows] = useState<Payroll[]>([]);
  const [currentPeriod, setCurrentPeriod] = useState<string | null>(null);
  const [cutoffDay, setCutoffDay] = useState(0);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const res = await postApi('/payroll/fetch', year ? { year } : {});
      setRows(res.data?.data ?? []);
      setCurrentPeriod(res.data?.current_period ?? null);
      setCutoffDay(Number(res.data?.cutoff_day) || 0);
    } catch (error) {
      console.error(error);
      Notific.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { rows, currentPeriod, cutoffDay, loading, reload };
};

// ---- ຮອບເງິນເດືອນ (ສູດດຽວກັບ api hr/payCycle): ເງິນເດືອນເດືອນ M = ມື້ຖັດຈາກວັນຕັດຮອບຂອງ M-1 ຫາ ວັນຕັດຮອບຂອງ M ----
const DAY = 'YYYY-MM-DD';

/** ວັນສິ້ນຮອບຂອງເດືອນ — ວັນຕັດຮອບ 0 ຫຼື ເກີນຈຳນວນມື້ຂອງເດືອນ = ທ້າຍເດືອນ */
export const cycleEndOf = (period: string, cutoff: number) => {
  const first = moment(`${period}-01`, DAY);
  const days = first.daysInMonth();
  return first.date(cutoff > 0 && cutoff < days ? cutoff : days).format(DAY);
};

/**
 * ຮອບຂອງເດືອນ: ໃບທີ່ມີແລ້ວ = ວັນທີຂອງມັນ (ໃບເກົ່າບໍ່ມີ = ເດືອນປະຕິທິນ); ຍັງບໍ່ສ້າງ = ສູດ ແຕ່ເລີ່ມຖັດຈາກວັນສິ້ນຮອບຂອງໃບເດືອນກ່ອນ (ຖ້າມີ)
 */
export const cycleOfPeriod = (period: string, cutoff: number, run?: Pick<Payroll, 'start_date' | 'end_date'> | null, previous?: Pick<Payroll, 'period' | 'end_date'> | null) => {
  if (run) {
    return {
      start: run.start_date ?? `${period}-01`,
      end: run.end_date ?? moment(`${period}-01`, DAY).endOf('month').format(DAY),
    };
  }
  const before = moment(`${period}-01`, DAY).subtract(1, 'month').format('YYYY-MM');
  const previousEnd = previous ? previous.end_date ?? moment(`${previous.period}-01`, DAY).endOf('month').format(DAY) : cycleEndOf(before, cutoff);
  return { start: moment(previousEnd, DAY).add(1, 'day').format(DAY), end: cycleEndOf(period, cutoff) };
};

/** ຮອບເປັນເດືອນປະຕິທິນ (1 – ທ້າຍເດືອນ) ບໍ່ — ບໍ່ຕ້ອງບອກວັນທີ */
export const isCalendarCycle = ({ start, end }: { start: string; end: string }) =>
  start.endsWith('-01') && end === moment(start, DAY).endOf('month').format(DAY);

/** ເດືອນເງິນເດືອນປັດຈຸບັນ + ຮອບ (GET /payroll/cycle) — store ກາງ ໂຫຼດເທື່ອດຽວ; ປ່ຽນວັນຕັດຮອບ = refreshPayrollCycle() */
type CycleInfo = { current_period: string; cutoff_day: number; start: string; end: string };
let cycleInfo: CycleInfo | null = null;
let cycleRequest: Promise<void> | null = null;
const cycleListeners = new Set<() => void>();
const loadCycleInfo = () => {
  cycleRequest ??= getApi('/payroll/cycle')
    .then((res) => {
      cycleInfo = res.data ?? null;
      cycleListeners.forEach((notify) => notify());
    })
    .catch(() => {
      cycleRequest = null;
    });
  return cycleRequest;
};
const subscribeCycle = (notify: () => void) => {
  cycleListeners.add(notify);
  if (!cycleInfo) void loadCycleInfo();
  return () => {
    cycleListeners.delete(notify);
  };
};
export const usePayrollCycleInfo = () => useSyncExternalStore(subscribeCycle, () => cycleInfo);
export const refreshPayrollCycle = () => {
  cycleRequest = null;
  void loadCycleInfo();
};
/**
 * "ເດືອນນີ້" ຂອງໜ້າການເຂົ້າວຽກ / OT = ເງິນເດືອນເດືອນປັດຈຸບັນ (ຫຼັງວັນຕັດຮອບ = ເດືອນຖັດໄປ ເພາະມື້ນີ້ຢູ່ໃນຮອບນັ້ນ);
 * ກ່ອນໂຫຼດ = ເດືອນປະຕິທິນ
 */
export const usePayrollCurrentPeriod = () => usePayrollCycleInfo()?.current_period ?? moment().format('YYYY-MM');

/** "26/11 – 25/12/2026" (ຂ້າມປີ = ໃສ່ປີທັງສອງ) */
export const cycleText = ({ start, end }: { start: string; end: string }) =>
  `${moment(start, DAY).format(start.slice(0, 4) === end.slice(0, 4) ? 'DD/MM' : 'DD/MM/YYYY')} – ${moment(end, DAY).format('DD/MM/YYYY')}`;

/** accounting = ບັນຊີເປີດເບິ່ງ (GET /accounting/payroll/:id — ສະເພາະໃບທີ່ສົ່ງມາ / ຈ່າຍແລ້ວ) */
export const usePayroll = (id: number, accounting = false) => {
  const [data, setData] = useState<Payroll | null>(null);
  const [settings, setSettings] = useState<PayrollSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getApi(`${accounting ? '/accounting/payroll' : '/payroll'}/${btoa(String(id))}`);
      setData(res.data?.data ?? null);
      setSettings(res.data?.settings ?? null);
    } catch (error) {
      console.error(error);
      Notific.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [id, accounting]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, settings, loading, reload, setData };
};

/** ຂໍ້ມູນບໍລິສັດ (ຫົວສະລິບເງິນເດືອນ ແລະ ໃບພິມອື່ນ) — store ກາງ ໂຫຼດເທື່ອດຽວ */
export { useCompany } from '../../account/companyStore';
