import { useCallback } from 'react';
import { useLangField, useT } from '../../../context/LanguageContext';
import { hoursText, minutesText } from '../attendance/attendanceApi';
import { payAmount, segmentsText, type PayCurrency, type PayrollLine } from './payrollApi';

/** 1 ແຖວຂອງລາຍລະອຽດເງິນເດືອນ — amount ຕິດລົບ = ຫັກ */
export type PayRow = {
  key: string;
  label: string;
  /** ລາຍລະອຽດນ້ອຍ (ມື້, ຊົ່ວໂມງ, ຊ່ວງເງິນເດືອນ …) */
  sub?: string;
  amount: number;
  /** ບໍ່ຄິດອາກອນ / ບໍ່ນັບ ປກສ (ເງິນອຸດໜູນ ແລະ ສະຫວັດດີການ) */
  flags?: string[];
  /** ຫົວຂໍ້ຂອງລາຍໄດ້ເພີ່ມ (ເຊັ່ນ ເງິນເຄສ) */
  grp?: string;
};

/**
 * ລາຍລະອຽດເງິນເດືອນຂອງ 1 ຄົນ ແບ່ງເປັນກຸ່ມ — ທຸກໜ້າທີ່ສະແດງເງິນເດືອນໃຊ້ອັນນີ້ (ຟອມແກ້ລາຍຄົນ, ສະລິບ, ເງິນເດືອນຂອງຂ້ອຍ, Excel)
 * ເພື່ອໃຫ້ເຫັນທຸກລາຍການທີ່ໄດ້ຮັບ ແລະ ຖືກຫັກ ແບບດຽວກັນ:
 * - base: ເງິນເດືອນພື້ນຖານ, ຫັກຂາດວຽກ, ຫັກມາຊ້າ
 * - allowances: ເງິນອຸດໜູນແຕ່ລະປະເພດ, ເງິນອຸດໜູນອື່ນ (HR ປ້ອນ), ເງິນອຸດໜູນກະ
 * - welfare: ສະຫວັດດີການແຕ່ລະລາຍການ
 * - extraPay: ລາຍໄດ້ເພີ່ມຂອງເດືອນ (ລາຍການທີ່ບໍລິສັດຕັ້ງເອງ, ລາຄາ × ຈຳນວນ) — ສະແດງຕາມຫົວຂໍ້ດ້ວຍ extraPayGroups
 * - extras: ຄ່າລ່ວງເວລາ, ກະເພີ່ມ (ເຮັດ 2 ກະໃນມື້ດຽວ — ບໍ່ແມ່ນ OT), ໂບນັດ
 * - exit: ຄົນທີ່ອອກໃນຮອບນີ້ — ເງິນຊົດເຊີຍ, ຈ່າຍຄືນມື້ລາພັກທີ່ເຫຼືອ
 * - deductions: ປກສ, ອາກອນ, ຫັກອື່ນ, ຫັກຄ່າຊັບສິນ (ເສຍຫາຍ / ເສຍ), ຫັກເງິນເບີກ
 * - employer: ປກສ ທີ່ບໍລິສັດຈ່າຍໃຫ້ (ບໍ່ຫັກຈາກພະນັກງານ)
 */
export type PayBreakdown = {
  base: PayRow[];
  allowances: PayRow[];
  welfare: PayRow[];
  extraPay: PayRow[];
  extras: PayRow[];
  exit: PayRow[];
  deductions: PayRow[];
  employer: PayRow[];
};

/** ຂໍ້ມູນທີ່ຕ້ອງໃຊ້ — ແຖວຂອງໃບເງິນເດືອນ ຫຼື ຜົນຄິດໄລ່ຂອງຟອມ (ລວມກັບແຖວເດີມ) */
export type BreakdownLine = Pick<PayrollLine,
  'base_pay' | 'basic_salary' | 'employed_days' | 'workdays' | 'absent_days' | 'unpaid_days' | 'late_minutes' | 'absence_deduction'
  | 'late_deduction' | 'allowance' | 'overtime' | 'ot_hours' | 'bonus' | 'sso_employee' | 'sso_employer' | 'tax' | 'other_deduction'
  | 'advance_deduction' | 'advance_balance'
> & Partial<Pick<PayrollLine,
  'allowance_items' | 'shift_allowance' | 'shift_days' | 'salary_segments' | 'extra_shifts' | 'extra_shift_minutes' | 'extra_shift_pay'
  | 'severance_pay' | 'leave_payout' | 'leave_payout_days' | 'asset_deduction' | 'asset_note'
>>;

export type BreakdownOptions = {
  /** ສະແດງແຖວຫຼັກເຖິງເປັນ 0 (ຟອມແກ້ລາຍຄົນ) — ສະລິບເຊື່ອງແຖວ 0 */
  keepZero?: boolean;
  /** ຊົ່ວໂມງ OT ທີ່ສະແດງ (ຟອມ: ຈາກບັນທຶກ OT ປັດຈຸບັນ); ບໍ່ສົ່ງ = ot_hours ຂອງແຖວ */
  otHours?: number | null;
};

export const breakdownRows = (b: PayBreakdown) => [...b.base, ...b.allowances, ...b.welfare, ...b.extraPay, ...b.extras, ...b.exit];

/** ລາຍໄດ້ເພີ່ມແຍກຕາມຫົວຂໍ້ທີ່ບໍລິສັດຕັ້ງ (ເງິນເຄສ …); ບໍ່ມີຫົວຂໍ້ = "ລາຍໄດ້ເພີ່ມ" */
export const extraPayGroups = (b: PayBreakdown, t: (key: string) => string) => {
  const titleOf = (r: PayRow) => r.grp || t('xpTitle');
  return [...new Set(b.extraPay.map(titleOf))].map((title) => ({ title, rows: b.extraPay.filter((r) => titleOf(r) === title) }));
};

/** "12 × 100,000" — ຈຳນວນ × ລາຄາ ຂອງລາຍໄດ້ເພີ່ມ; ຈຳນວນ 1 = ຍອດກ້ອນດຽວ ບໍ່ຕ້ອງບອກ */
export const unitText = (x: { price?: number; qty?: number }, cur?: PayCurrency | null) =>
  (x.qty && x.qty !== 1 ? `${x.qty.toLocaleString('en-US')}\u00a0×\u00a0${payAmount(x.price, cur)}` : undefined);

/** ຫົວຂໍ້ກຸ່ມ extras — ມີກະເພີ່ມ = "ລ່ວງເວລາ, ກະເພີ່ມ ແລະ ໂບນັດ" */
export const extrasTitle = (b: PayBreakdown, t: (key: string) => string) =>
  t(b.extras.some((r) => r.key === 'extra_shift') ? 'payOtExtraBonus' : 'payOtBonus');

/** ຍອດລວມຂອງແຖວ */
export const rowsTotal = (rows: PayRow[]) => rows.reduce((n, r) => n + r.amount, 0);

/**
 * (line, options) → PayBreakdown. cur = ສະກຸນຂອງໃບ (ຊ່ວງເງິນເດືອນປ່ຽນກາງເດືອນ)
 */
export const usePayBreakdown = (cur?: PayCurrency | null) => {
  const t = useT();
  const lf = useLangField();
  return useCallback((line: BreakdownLine, { keepZero = false, otHours }: BreakdownOptions = {}): PayBreakdown => {
    const keep = (rows: (PayRow | false | null | undefined)[], always = false) =>
      rows.filter((r): r is PayRow => !!r && (always || r.amount !== 0));
    const days = (n: number) => `${n} ${t('payDays')}`;
    const flagsOf = (a: { taxable: number; in_sso: number }) =>
      [!Number(a.taxable) && t('alUntaxedShort'), !Number(a.in_sso) && t('alNoSsoShort')].filter(Boolean) as string[];
    const items = line.allowance_items ?? [];
    const typed = items.filter((a) => !a.welfare_id && !a.extra_id);
    const welfare = items.filter((a) => !!a.welfare_id);
    const extraPay = items.filter((a) => !!a.extra_id);
    const prorated = line.employed_days < line.workdays;
    const hours = otHours ?? line.ot_hours;
    const absentDays = line.absent_days + line.unpaid_days;

    return {
      base: [
        {
          key: 'base',
          label: t('hrBasicSalary'),
          sub: line.salary_segments?.length ? segmentsText(line.salary_segments, cur) : prorated ? `${line.employed_days}/${line.workdays} ${t('payDays')}` : undefined,
          amount: line.base_pay,
        },
        ...keep([
          { key: 'absence', label: t('payAbsenceDeduction'), sub: absentDays ? days(absentDays) : undefined, amount: -line.absence_deduction },
          { key: 'late', label: t('payLateDeduction'), sub: line.late_minutes ? minutesText(line.late_minutes, t) : undefined, amount: -line.late_deduction },
        ], keepZero),
      ],
      allowances: [
        ...keep(typed.map((a) => ({
          key: `t${a.type_id}`,
          label: lf(a as Record<string, unknown>, 'name') || a.name,
          sub: a.basis === 2 ? days(a.days) : undefined,
          amount: a.amount,
          flags: flagsOf(a),
        }))),
        // ເງິນອຸດໜູນທີ່ HR ປ້ອນເອງໃນໃບ — ຟອມແກ້ສະແດງສະເໝີ (ແກ້ໄດ້)
        ...keep([{ key: 'allowance', label: typed.length ? t('payAllowanceOther') : t('payAllowance'), amount: line.allowance }], keepZero),
        ...keep([{ key: 'shift', label: t('payShiftAllowance'), sub: line.shift_days ? days(line.shift_days) : undefined, amount: line.shift_allowance ?? 0 }]),
      ],
      welfare: keep(welfare.map((a) => ({
        key: `w${a.welfare_id}`,
        label: lf(a as Record<string, unknown>, 'name') || a.name,
        // ໄດ້ບໍ່ເຕັມເດືອນ (ເລີ່ມ / ຢຸດ / ເຂົ້າວຽກກາງເດືອນ) — ບອກຈຳນວນມື້
        sub: a.days && a.days < line.workdays ? `${a.days}/${line.workdays} ${t('payDays')}` : undefined,
        amount: a.amount,
        flags: flagsOf(a),
      }))),
      extraPay: keep(extraPay.map((a) => ({ key: `x${a.extra_id}`, label: a.name, sub: unitText(a, cur), amount: a.amount, flags: flagsOf(a), grp: a.grp }))),
      extras: [
        ...keep([{ key: 'ot', label: t('payOvertime'), sub: hours > 0 ? hoursText(hours, t) : undefined, amount: line.overtime }], keepZero),
        // ກະເພີ່ມ: ຄ່າແຮງຕໍ່ຊົ່ວໂມງ × ຊົ່ວໂມງ (ອັດຕາປົກກະຕິ) + ເງິນອຸດໜູນຂອງກະ — ສະແດງສະເພາະເມື່ອມີ
        ...keep([{
          key: 'extra_shift',
          label: t('payExtraShift'),
          sub: line.extra_shifts ? `${line.extra_shifts} ${t('payShifts')} · ${minutesText(line.extra_shift_minutes ?? 0, t)}` : undefined,
          amount: line.extra_shift_pay ?? 0,
        }]),
        ...keep([{ key: 'bonus', label: t('payBonus'), amount: line.bonus }], keepZero),
      ],
      // ອອກວຽກໃນຮອບນີ້ — ສະແດງສະເພາະເມື່ອມີ (ຈຳນວນແກ້ໄດ້ຢູ່ ການລາອອກ, ບໍ່ແມ່ນໃນໃບເງິນເດືອນ)
      exit: keep([
        { key: 'severance', label: t('rsSeverance'), amount: line.severance_pay ?? 0 },
        { key: 'leave_payout', label: t('rsLeavePayout'), sub: line.leave_payout_days ? days(line.leave_payout_days) : undefined, amount: line.leave_payout ?? 0 },
      ]),
      deductions: [
        ...keep([
          { key: 'sso', label: t('paySsoEmployee'), amount: line.sso_employee },
          { key: 'tax', label: t('payTax'), amount: line.tax },
          { key: 'other', label: t('payOtherDeduction'), amount: line.other_deduction },
        ], keepZero),
        // ຊັບສິນທີ່ເສຍຫາຍ / ເສຍ (HR ໃສ່ຕອນຮັບຄືນ — ແກ້ຢູ່ໜ້າຕ່າງ ຊັບສິນ) — ສະແດງສະເພາະເມື່ອມີ
        ...keep([{ key: 'asset', label: t('payAssetDeduction'), sub: line.asset_note ?? undefined, amount: line.asset_deduction ?? 0 }]),
        ...keep([{
          key: 'advance',
          label: t('payAdvanceDeduction'),
          sub: line.advance_balance > line.advance_deduction ? `${t('advBalance')} ${payAmount(line.advance_balance - line.advance_deduction, cur)}` : undefined,
          amount: line.advance_deduction,
        }], keepZero),
      ],
      employer: keep([{ key: 'sso_employer', label: t('paySsoEmployer'), amount: line.sso_employer }]),
    };
  }, [t, lf, cur]);
};
