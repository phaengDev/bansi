import { useRef, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { deleteApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canDelete, canEdit } from '../../../utils/localStorage';
import { exportExcel, exportFromTemplate } from '../../../utils/exportHelpers';
import { printElementByFrame } from '../../../utils/Print';
import { useT } from '../../../context/LanguageContext';
import { minutesText } from '../attendance/attendanceApi';
import { AttModeTag } from '../attendance/attendanceKit';
import { lineAdditions, DRAFT, MODE_POLICY, SUBMITTED, accountText, cycleOfPeriod, cycleText, employeeDeductions, isKip, payrollLabel, payrollState, totalsOf, useCompany, usePayroll, type Payroll, type PayrollLine, usePayMoney } from './payrollApi';
import { useHrPays } from '../../account/accountMenus';
import { refreshAccountingPending } from '../../account/accountingPending';
import { PAYSLIP_PRINT_CSS, Payslip, PayslipModal } from './Payslip';
import PayrollLineForm from './PayrollLineForm';
import { usePayBreakdown, type PayBreakdown } from './payBreakdown';
import PayrollPayModal from './PayrollPayModal';
import PayrollHrPayModal from './PayrollHrPayModal';
import PayrollRateModal, { rateText } from './PayrollRateModal';
import { ReasonModal, SettingModal } from '../../account/setting/settingKit';
import { useBranchView } from '../branch/branchKit';

/** ແບບຟອມນຳເຂົ້າ BCEL i-Bank (ໂອນເງິນເດືອນເປັນຊຸດ) ແລະ ທະນາຄານທີ່ຮັບໄດ້ໃນໄຟລ໌ (ຕົວຫຍໍ້ຂອງທະນາຄານໃນຂໍ້ມູນພະນັກງານ) */
const IBANK_TEMPLATE = '/assets/PayrollTemplate.xlsx';
const IBANK_BANK = 'BCEL';

/** ຮ່າງ (HR ແກ້ໄດ້) / ລໍຖ້າບັນຊີຈ່າຍ / ຈ່າຍແລ້ວ */
export const PayrollStatusPill = ({ status }: { status: number }) => {
  const t = useT();
  const pill = payrollState(status, useHrPays());
  return (
    <span className={`acs-pill ${pill.tone}`}>
      <i className={`fa-solid ${pill.icon}`} /> {t(pill.label)}
    </span>
  );
};

/**
 * ໃບຮ່າງ → ໄຟລ໌ i-Bank: ເລືອກ ຄິດໄລ່ໃໝ່ກ່ອນ (ການເຂົ້າວຽກ, ໂອທີ, ເງິນເບີກ ລ່າສຸດ — ແນະນຳ) ຫຼື ໃຊ້ຍອດທີ່ຄິດໄລ່ໄວ້.
 * ບໍ່ມີສິດແກ້ໄຂ = ຄິດໄລ່ໃໝ່ບໍ່ໄດ້ (ໃຊ້ຍອດທີ່ມີ)
 */
/** ຫັກອື່ນ ຂອງແຖວ = ຫັກອື່ນທີ່ HR ປ້ອນ + ຄ່າຊັບສິນທີ່ເສຍຫາຍ / ເສຍ (ກົງກັບ total_other_deduction ຂອງໃບ) */
const otherOf = (l: PayrollLine) => l.other_deduction + (Number(l.asset_deduction) || 0);

const IBankChoice = ({ payroll, busy, onClose, onPick }: {
  payroll: Payroll;
  busy: boolean;
  onClose: () => void;
  onPick: (recalcFirst: boolean) => void;
}) => {
  const t = useT();
  const fx = usePayMoney(payroll.currency);
  const [choice, setChoice] = useState<'recalc' | 'current'>(canEdit ? 'recalc' : 'current');
  const options: { value: 'recalc' | 'current'; label: string; hint: string; icon: string; disabled?: boolean }[] = [
    { value: 'recalc', label: t('payIBankRecalc'), hint: canEdit ? t('payIBankRecalcHint') : t('payIBankNoEdit'), icon: 'fa-rotate', disabled: !canEdit },
    {
      value: 'current', label: t('payIBankCurrent'), icon: 'fa-calculator',
      hint: `${t('payIBankCurrentHint')} ${moment(payroll.updatedAt).format('DD/MM/YYYY HH:mm')} · ${t('payNet')} ${fx.money(payroll.total_net)}`,
    },
  ];
  return (
    <SettingModal title={t('payIBankDraftTitle')} hint={`${t('accountAppPayroll')} ${payrollLabel(payroll)} · ${t('payIBankNotPaid')}`}
      icon="fa-file-arrow-down" saving={busy} onClose={onClose} onSubmit={() => onPick(choice === 'recalc')}
      submit={{ label: t('payIBankMake'), icon: 'fa-file-arrow-down' }}
    >
      {/* 2 ທາງເລືອກ ລຽງລົງ ເຕັມຄວາມກວ້າງ (ຂໍ້ຄວາມຍາວ — ບໍ່ຕັດ) */}
      <div className="is-wide pay-ibank-opts" role="radiogroup" aria-label={t('payIBankAmounts')}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={choice === o.value}
            className={`pay-ibank-opt${choice === o.value ? ' is-on' : ''}`} disabled={o.disabled} onClick={() => setChoice(o.value)}
          >
            <i className={`fa-solid ${o.icon}`} />
            <span><b>{o.label}</b><small>{o.hint}</small></span>
            <em className={`fa-solid ${choice === o.value ? 'fa-circle-dot' : 'fa-circle'}`} aria-hidden="true" />
          </button>
        ))}
      </div>
      {!payroll.complete && (
        <p className="is-wide acc-bg-note is-warn"><i className="fa-solid fa-hourglass-half" /> {t('payIncompleteMonth')}</p>
      )}
    </SettingModal>
  );
};

/**
 * ໃບເງິນເດືອນ 1 ເດືອນ — ຍອດລວມ, ລາຍຄົນ (ກົດ = ແກ້ໄຂ ເມື່ອເປັນຮ່າງ / ເບິ່ງສະລິບ), Excel (ລາຍລະອຽດ + ລາຍຊື່ໂອນເງິນເຂົ້າທະນາຄານ),
 * ໄຟລ໌ i-Bank, ພິມສະລິບທຸກຄົນ. HR (ຄ່າເລີ່ມຕົ້ນ): ຄິດໄລ່ໃໝ່, ສົ່ງໃຫ້ບັນຊີ / ດຶງຄືນ. ບັນຊີ (mode "accounting" — ເປີດຈາກ
 * ບັນທຶກບັນຊີປະຈຳວັນ → ຈ່າຍເງິນເດືອນ): ຢືນຢັນຈ່າຍ, ສົ່ງຄືນ HR, ຍົກເລີກການຈ່າຍ — ປຸ່ມເງິນບໍ່ຢູ່ໃນໜ້າ HR ເຖິງວ່າຜູ້ໃຊ້ເປັນທັງສອງ.
 * ບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ (hrPays): HR ຈ່າຍຈາກໃບຮ່າງຈົບເລີຍ ແລະ ຍົກເລີກການຈ່າຍເອງໄດ້
 */
const PayrollDetail = ({ id, onBack, onChanged, mode = 'hr' }: { id: number; onBack: () => void; onChanged: () => void; mode?: 'hr' | 'accounting' }) => {
  const t = useT();
  const isAccountingView = mode === 'accounting';
  const hrPays = useHrPays();
  const { data, settings, loading, setData } = usePayroll(id, isAccountingView);
  const [returning, setReturning] = useState(false);
  const company = useCompany();
  const printRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<PayrollLine | null>(null);
  const [slip, setSlip] = useState<PayrollLine | null>(null);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  /** ໃບຮ່າງ: ເລືອກວິທີສ້າງໄຟລ໌ i-Bank */
  const [iBankOpen, setIBankOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const fx = usePayMoney(data?.currency);
  const breakdown = usePayBreakdown(data?.currency);
  const branches = useBranchView();

  if (!data) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;

  const draft = Number(data.status) === DRAFT;
  const submitted = Number(data.status) === SUBMITTED;
  /** ປຸ່ມເງິນ (ຈ່າຍ / ສົ່ງຄືນ / ຍົກເລີກການຈ່າຍ) — ສະເພາະໜ້າຂອງບັນຊີ (ບໍ່ມີໂມດູນບັນຊີ = ໜ້າ HR) */
  const canPay = canEdit && (isAccountingView || hrPays);
  /** ປຸ່ມຂອງ HR (ຄິດໄລ່ໃໝ່, ລຶບ, ສົ່ງ / ດຶງຄືນ) — ບໍ່ສະແດງເມື່ອບັນຊີເປີດຈາກໜ້າຂອງບັນຊີ */
  const hrView = !isAccountingView;
  /** ແຖວຂອງສາຂາທີ່ເລືອກ — ຕາຕະລາງ, ຍອດລວມ, Excel, ໄຟລ໌ທະນາຄານ ແລະ ສະລິບ ໃຊ້ຊຸດນີ້; ສົ່ງ / ຈ່າຍ = ທັງໃບສະເໝີ */
  const ofBranch = (list: PayrollLine[]) => list.filter((l) => branches.keep(l.branch_id));
  const lines = ofBranch(data.lines ?? []);
  const totals = branches.branch === null ? data : totalsOf(lines);
  // ໃບສະກຸນຕ່າງປະເທດ: ອາກອນ / ປກສ ຄິດເປັນກີບດ້ວຍອັດຕາຂອງໃບ — ບໍ່ມີອັດຕາ = ສົ່ງ / ຈ່າຍບໍ່ໄດ້ (backend ປະຕິເສດ)
  const foreign = !isKip(data.currency);
  const noRate = foreign && !(Number(data.fx_rate) > 0);
  const title = `${t('accountAppPayroll')} ${payrollLabel(data)}`;
  /** ຊື່ໄຟລ໌ / ຫົວຂໍ້ທີ່ສົ່ງອອກ ບອກສາຂາທີ່ກັ່ນ */
  const exportTitle = (text: string) => [text, branches.chosen].filter(Boolean).join(' · ');
  const fileOf = (name: string) => [name, branches.chosen?.replace(/[\\/:*?"<>|\s]+/g, '-')].filter(Boolean).join('_');

  const updated = (next: Payroll) => {
    setData(next);
    onChanged();
    refreshAccountingPending();
  };

  const run = async (task: () => Promise<Payroll | null>, message: string) => {
    try {
      setBusy(true);
      const next = await task();
      Notific.success(message);
      if (next) updated(next);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const recalc = () => run(async () => (await putApi(`/payroll/recalc/${btoa(String(id))}`)).data.data, 'payRecalculated');
  const submit = () => Notific.confirm(`${t('paySubmitConfirm')} ${payrollLabel(data)} · ${fx.money(data.total_net)}`, () =>
    run(async () => (await putApi(`/payroll/submit/${btoa(String(id))}`)).data.data, 'paySubmitted'));
  const recall = () => Notific.confirm(`${t('payRecallConfirm')} ${payrollLabel(data)}`, () =>
    run(async () => (await putApi(`/payroll/recall/${btoa(String(id))}`)).data.data, 'payRecalled'));
  const returnToHr = async (note: string) => {
    try {
      updated((await putApi(`/payroll/return/${btoa(String(id))}`, { note })).data.data);
      Notific.success('payReturned');
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    }
  };
  const unpay = () => Notific.confirm(`${t(hrPays ? 'payUnpayHrConfirm' : 'payUnpayConfirm')} ${payrollLabel(data)}`, () =>
    run(async () => (await putApi(`/payroll/unpay/${btoa(String(id))}`)).data.data, 'payUnpaid'));
  const removeRun = () => Notific.confirm(`${t('payDeleteConfirm')} ${payrollLabel(data)}`, async () => {
    try {
      await deleteApi(`/payroll/${btoa(String(id))}`);
      Notific.success('acsDeleted');
      onChanged();
      onBack();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  /** ຖັນ "ເງິນເພີ່ມ": ແຕ່ລະລາຍການທີ່ໄດ້ (ເງິນອຸດໜູນ, ສະຫວັດດີການ, ລາຍໄດ້ເພີ່ມ, OT, ໂບນັດ) — ຊີ້ເມົາເບິ່ງ */
  const additionsOf = (l: PayrollLine) => {
    const b = breakdown(l);
    return [...b.allowances, ...b.welfare, ...b.extraPay, ...b.extras, ...b.exit];
  };
  const additionsCount = (l: PayrollLine) => additionsOf(l).length;
  const additionsTitle = (l: PayrollLine) =>
    additionsOf(l).map((r) => `${r.label}${r.sub ? ` (${r.sub})` : ''}: ${fx.amount(r.amount)}`).join('\n') || undefined;
  const removeLine = (line: PayrollLine) => Notific.confirm(`${t('payLineDeleteConfirm')} ${line.employee_name}`, () =>
    run(async () => (await deleteApi(`/payroll/line/${btoa(String(line._uuid))}`)).data.data, 'acsDeleted'));

  /**
   * Excel ລາຍລະອຽດ: ເງິນອຸດໜູນແຕ່ລະປະເພດ ແລະ ສະຫວັດດີການແຕ່ລະລາຍການ = 1 ຖັນ (ບໍ່ລວມເປັນກ້ອນດຽວ) ເພື່ອໃຫ້ເຫັນວ່າແຕ່ລະຄົນໄດ້ຫຍັງແດ່.
   * ຖັນລາຍການລຽງຕາມທີ່ພົບໃນໃບ; ຊື່ຊ້ຳກັບຖັນອື່ນ = ຕໍ່ທ້າຍດ້ວຍຊື່ກຸ່ມ
   */
  const exportDetail = () => {
    type Col = { head: string; value: (l: PayrollLine, b: PayBreakdown) => string | number; group?: string };
    const rows = lines.map((l) => ({ l, b: breakdown(l) }));
    const itemCols = (pick: (b: PayBreakdown) => { key: string; label: string; amount: number }[], group: string): Col[] => {
      const found = new Map<string, string>();
      rows.forEach(({ b }) => pick(b).forEach((r) => { if (!found.has(r.key)) found.set(r.key, r.label); }));
      return [...found].map(([key, head]) => ({ head, group, value: (_l, b) => pick(b).find((r) => r.key === key)?.amount ?? 0 }));
    };
    const typedOf = (b: PayBreakdown) => b.allowances.filter((r) => /^t\d/.test(r.key));
    const typedCols = itemCols(typedOf, t('alTitle'));
    const welfareCols = itemCols((b) => b.welfare, t('wfTitle'));
    const extraPayCols = itemCols((b) => b.extraPay.map((r) => ({ ...r, label: r.grp ? `${r.grp}: ${r.label}` : r.label })), t('xpTitle'));
    const cols: Col[] = [
      { head: t('hrEmployeeCode'), value: (l) => l.emp_code },
      { head: t('hrEmployee'), value: (l) => l.employee_name },
      { head: t('hrDepartment'), value: (l) => l.department_name ?? '' },
      { head: t('hrPosition'), value: (l) => l.position_name ?? '' },
      ...Object.keys(branches.column(null)).map((head): Col => ({ head, value: (l) => branches.column(l.branch_id)[head] })),
      { head: t('hrBasicSalary'), value: (l) => l.basic_salary },
      { head: t('attWorkdays'), value: (l) => `${l.employed_days}/${l.workdays}` },
      { head: t('attPresentDays'), value: (l) => l.present_days },
      { head: t('attAbsentDays'), value: (l) => l.absent_days },
      { head: t('attUnpaidDays'), value: (l) => l.unpaid_days },
      { head: t('attLateMinutes'), value: (l) => l.late_minutes },
      { head: t('payBasePay'), value: (l) => l.base_pay },
      { head: t('payAbsenceDeduction'), value: (l) => l.absence_deduction },
      { head: t('payLateDeduction'), value: (l) => l.late_deduction },
      ...typedCols,
      { head: typedCols.length ? t('payAllowanceOther') : t('payAllowance'), value: (l) => l.allowance },
      { head: t('payShiftAllowance'), value: (l) => l.shift_allowance ?? 0 },
      ...(lines.some((l) => Number(l.extra_shift_pay) > 0)
        ? [{ head: t('payExtraShiftHours'), value: (l: PayrollLine) => Math.round(((l.extra_shift_minutes ?? 0) / 60) * 100) / 100 },
          { head: t('payExtraShift'), value: (l: PayrollLine) => l.extra_shift_pay ?? 0 }]
        : []),
      ...welfareCols,
      ...extraPayCols,
      { head: t('otHours'), value: (l) => l.ot_hours },
      { head: t('payOvertime'), value: (l) => l.overtime },
      { head: t('payBonus'), value: (l) => l.bonus },
      // ຄົນທີ່ອອກໃນຮອບ — ສະເພາະເມື່ອມີ
      ...(lines.some((l) => Number(l.severance_pay) > 0 || Number(l.leave_payout) > 0)
        ? [{ head: t('rsSeverance'), value: (l: PayrollLine) => l.severance_pay ?? 0 },
          { head: t('rsLeavePayoutDays'), value: (l: PayrollLine) => l.leave_payout_days ?? 0 },
          { head: t('rsLeavePayout'), value: (l: PayrollLine) => l.leave_payout ?? 0 }]
        : []),
      { head: t('payGross'), value: (l) => l.gross },
      { head: t('paySsoEmployee'), value: (l) => l.sso_employee },
      { head: t('paySsoEmployer'), value: (l) => l.sso_employer },
      { head: t('payTaxable'), value: (l) => l.taxable },
      { head: t('payTax'), value: (l) => l.tax },
      { head: t('payOtherDeduction'), value: (l) => l.other_deduction },
      { head: t('payAssetDeduction'), value: (l) => l.asset_deduction ?? 0 },
      { head: t('payAdvanceDeduction'), value: (l) => l.advance_deduction },
      { head: t('payNet'), value: (l) => l.net },
      { head: t('attNote'), value: (l) => l.note ?? '' },
    ];
    // ຊື່ຖັນຕ້ອງບໍ່ຊ້ຳ (ຊ້ຳ = ຂໍ້ມູນທັບກັນ)
    const seen = new Set(cols.filter((c) => !c.group).map((c) => c.head));
    cols.forEach((c) => {
      if (!c.group) return;
      let head = seen.has(c.head) ? `${c.head} (${c.group})` : c.head;
      for (let n = 2; seen.has(head); n++) head = `${c.head} (${c.group} ${n})`;
      seen.add(head);
      c.head = head;
    });
    exportExcel(rows.map(({ l, b }) => Object.fromEntries(cols.map((c) => [c.head, c.value(l, b)]))), fileOf(`payroll_${data.period}`), exportTitle(title));
  };

  const exportBank = () => exportExcel(lines.map((l, i) => ({
    '#': i + 1,
    [t('hrEmployeeCode')]: l.emp_code,
    [t('hrEmployee')]: l.employee_name,
    ...branches.column(l.branch_id),
    [t('hrBank')]: l.bank_name ?? '',
    [t('hrBankAccountNo')]: l.bank_account_no ?? '',
    [t('hrBankAccountName')]: l.bank_account_name ?? '',
    [t('payNet')]: l.net,
  })), fileOf(`payroll-bank_${data.period}${isKip(data.currency) ? '' : `_${data.currency!.code}`}`), exportTitle(`${t('payBankList')} ${payrollLabel(data)}`));

  const noBank = lines.filter((l) => !l.bank_account_no).length;

  /**
   * ໄຟລ໌ນຳເຂົ້າ BCEL i-Bank (ໂອນເງິນເດືອນເປັນຊຸດ) — ແບບຟອມ public/assets/PayrollTemplate.xlsx: ບໍ່ມີຫົວຕາຕະລາງ,
   * ແຖວລະຄົນ A ເລກບັນຊີ (ຂໍ້ຄວາມ, ຕົວເລກລ້ວນ) · B ຈຳນວນເງິນ (ກີບເຕັມ) · C ຊື່ບັນຊີ · D ລາຍລະອຽດ.
   * ສະເພາະຄົນທີ່ມີບັນຊີ BCEL ແລະ ສຸດທິ > 0 — ຄົນອື່ນ (ບໍ່ມີບັນຊີ / ທະນາຄານອື່ນ) ແຈ້ງໃຫ້ໂອນແຍກ.
   * source = ແຖວທີ່ໃຊ້: ຈ່າຍແລ້ວ = ຍອດທີ່ຈ່າຍແທ້, ຮ່າງ = ຍອດທີ່ຄິດໄລ່ໄວ້ ຫຼື ຫາກໍ່ຄິດໄລ່ໃໝ່ (IBankChoice)
   */
  const exportIBank = async (source: PayrollLine[], basis: string) => {
    const isBcel = (l: PayrollLine) => String(l.bank_name ?? '').trim().toUpperCase() === IBANK_BANK;
    const ready = source.filter((l) => isBcel(l) && String(l.bank_account_no ?? '').replace(/\D/g, '') && Number(l.net) > 0);
    const skipped = source.length - ready.length;
    if (!ready.length) return Notific.warning('payIBankNone');
    const description = `Salary ${moment(`${data.period}-01`).format('MM/YYYY')}`;
    // ທະນາຄານໂອນຕາມໄຟລ໌ນີ້ເລີຍ: ຍອດ = ເງິນເດືອນສຸດທິ, ເລກບັນຊີ ແລະ ຊື່ບັນຊີ ຕາມຂໍ້ມູນພະນັກງານ
    const rows = ready.map((l) => [
      String(l.bank_account_no).replace(/\D/g, ''),
      Math.round(Number(l.net) || 0),
      String(l.bank_account_name || l.employee_name).trim(),
      description,
    ]);
    const total = rows.reduce((n, r) => n + Number(r[1]), 0);
    const noName = ready.filter((l) => !String(l.bank_account_name ?? '').trim()).length;
    try {
      await exportFromTemplate(IBANK_TEMPLATE, rows, fileOf(`BCEL-iBank_payroll_${data.period}`), { textCols: [0] });
      // ສະຫຼຸບໃຫ້ທຽບກັບຍອດທີ່ i-Bank ສະແດງຫຼັງອັບໂຫຼດ
      Notific.success(`${t('payIBankDone')} ${rows.length} ${t('hrPeople')} · ${fx.money(total)} (${exportTitle(basis)})`);
      if (noName) Notific.warning(`${noName} ${t('payIBankNoName')}`);
      if (skipped) Notific.warning(`${skipped} ${t('payIBankSkipped')}`);
    } catch (error) {
      console.error(error);
      Notific.error(getErrorMessage(error));
    }
  };

  /** ກົດປຸ່ມ i-Bank: ຈ່າຍແລ້ວ = ຍອດທີ່ຈ່າຍໄປແທ້ (ສ້າງເລີຍ), ຍັງບໍ່ຈ່າຍ = ໃຫ້ເລືອກ ຄິດໄລ່ໃໝ່ກ່ອນ ຫຼື ໃຊ້ຍອດທີ່ຄິດໄລ່ໄວ້ */
  const startIBank = () => {
    // ສົ່ງໃຫ້ບັນຊີແລ້ວ = ຍອດລັອກໄວ້ (ບັນຊີໃຊ້ໂອນ); ຈ່າຍແລ້ວ = ຍອດທີ່ຈ່າຍ
    if (submitted) return exportIBank(lines, t('payIBankBasisSubmitted'));
    if (!draft) return exportIBank(lines, `${t('payIBankBasisPaid')} ${data.pay_date ? moment(data.pay_date).format('DD/MM/YYYY') : ''}`.trim());
    setIBankOpen(true);
  };

  /** ຮ່າງ: recalc = ຄິດໄລ່ໃໝ່ (ການເຂົ້າວຽກ, ໂອທີ, ເງິນເບີກ ລ່າສຸດ) ແລ້ວສ້າງໄຟລ໌ຈາກຍອດໃໝ່; ບໍ່ = ຍອດທີ່ຄິດໄລ່ໄວ້ */
  const draftIBank = async (recalcFirst: boolean) => {
    if (!recalcFirst) {
      setIBankOpen(false);
      return exportIBank(lines, t('payIBankBasisDraft'));
    }
    try {
      setBusy(true);
      const next: Payroll = (await putApi(`/payroll/recalc/${btoa(String(id))}`)).data.data;
      updated(next);
      setIBankOpen(false);
      await exportIBank(ofBranch(next.lines ?? []), t('payIBankBasisRecalc'));
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const printAll = () => {
    if (printRef.current) printElementByFrame(printRef.current, PAYSLIP_PRINT_CSS);
  };

  return (
    <div className="acc-rp pay-page">
      <div className="acc-rp-head">
        <button type="button" className="acc-rp-btn" onClick={onBack} aria-label={t('back')}><i className="fa-solid fa-arrow-left" /></button>
        <span className="acc-rp-icon"><i className="fa-solid fa-money-check-dollar" /></span>
        <span className="acc-rp-title">
          <h3>{title} <PayrollStatusPill status={data.status} /></h3>
          <small>
            {data.employees} {t('hrPeople')} · {data.workdays} {t('attWorkdays')}
            {` · ${t('payCycle')} ${cycleText(cycleOfPeriod(data.period, 0, data))}`}
            {data.number && ` · ${data.number}`}
          </small>
        </span>
        <div className="acc-rp-actions">
          {hrView && draft && (
            <>
              <button type="button" className="acc-rp-btn" disabled={!canEdit || busy} onClick={recalc} title={t('payRecalcHint')}>
                <i className={`fa-solid fa-rotate${busy ? ' fa-spin' : ''}`} /> {t('payRecalc')}
              </button>
              <button type="button" className="acc-rp-btn is-danger" disabled={!canDelete || busy} onClick={removeRun}>
                <i className="fa-solid fa-trash" /> {t('delete')}
              </button>
            </>
          )}
          <button type="button" className="acc-rp-btn" onClick={exportDetail} disabled={!lines.length}><i className="fa-solid fa-file-excel" /> Excel</button>
          <button type="button" className="acc-rp-btn" onClick={exportBank} disabled={!lines.length} title={t('payBankListHint')}>
            <i className="fa-solid fa-building-columns" /> {t('payBankList')}
          </button>
          <button type="button" className="acc-rp-btn" onClick={startIBank} disabled={!lines.length || busy} title={t('payIBankHint')}>
            <i className="fa-solid fa-file-arrow-down" /> {t('payIBank')}
          </button>
          <button type="button" className="acc-rp-btn" onClick={printAll} disabled={!lines.length}><i className="fa-solid fa-print" /> {t('paySlips')}</button>
          {/* HR: ສົ່ງໃຫ້ບັນຊີ / ດຶງຄືນ — ບໍ່ແຕະເງິນ */}
          {hrView && draft && hrPays && (
            <button type="button" className="acc-rp-btn is-primary" disabled={!canPay || busy || data.total_net <= 0 || noRate} onClick={() => setPaying(true)}>
              <i className="fa-solid fa-money-bill-transfer" /> {t('payPaySalary')}
            </button>
          )}
          {hrView && draft && !hrPays && (
            <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit || busy || data.total_net <= 0 || noRate} onClick={submit}>
              <i className="fa-solid fa-paper-plane" /> {t('paySubmit')}
            </button>
          )}
          {hrView && submitted && (
            <button type="button" className="acc-rp-btn" disabled={!canEdit || busy} onClick={recall}>
              <i className="fa-solid fa-arrow-rotate-left" /> {t('payRecall')}
            </button>
          )}
          {/* ບັນຊີ: ສົ່ງຄືນ HR / ຢືນຢັນຈ່າຍ / ຍົກເລີກການຈ່າຍ */}
          {canPay && submitted && isAccountingView && (
            <button type="button" className="acc-rp-btn is-danger" disabled={busy} onClick={() => setReturning(true)}>
              <i className="fa-solid fa-reply" /> {t('payReturnToHr')}
            </button>
          )}
          {canPay && submitted && (
            <button type="button" className="acc-rp-btn is-primary" disabled={busy || data.total_net <= 0} onClick={() => setPaying(true)}>
              <i className="fa-solid fa-money-bill-transfer" /> {t('payConfirmPay')}
            </button>
          )}
          {canPay && !draft && !submitted && (
            <button type="button" className="acc-rp-btn is-danger" disabled={busy} onClick={unpay}>
              <i className="fa-solid fa-rotate-left" /> {t('payUnpay')}
            </button>
          )}
        </div>
      </div>

      {draft && !data.complete && <p className="acc-bg-note is-warn"><i className="fa-solid fa-hourglass-half" /> {t('payIncompleteMonth')}</p>}
      {draft && data.return_note && (
        <p className="acc-bg-note is-warn">
          <i className="fa-solid fa-reply" /> {t('payReturnedNote')} {data.returnedAt && moment(data.returnedAt).format('DD/MM/YYYY HH:mm')}: <b>{data.return_note}</b>
        </p>
      )}
      {submitted && (
        <p className="acc-bg-note pay-submitted-note">
          <i className="fa-solid fa-paper-plane" /> {t('paySubmittedNote')} {data.submittedAt && moment(data.submittedAt).format('DD/MM/YYYY HH:mm')}
          {hrView && !hrPays && <> — {t('paySubmittedHrHint')}</>}
        </p>
      )}
      {!draft && !submitted && (
        <p className="acc-bg-note pay-paid-note">
          <i className="fa-solid fa-circle-check" /> {t('payPaidOn')} {data.pay_date && moment(data.pay_date).format('DD/MM/YYYY')}
          {data.account && <> · {accountText(data.account)}</>}
          {data.description && <> · {data.description}</>}
          {data.expense && (
            <span className="pay-paid-expense">
              <i className="fa-solid fa-receipt" /> {t('payRecordedAs')} {data.expense.number}
              {data.expense.sub && <> · {data.expense.sub.category?.type_name} → {data.expense.sub.name}</>}
            </span>
          )}
        </p>
      )}
      {foreign && (
        <p className={`acc-bg-note pay-fx-note${noRate ? ' is-warn' : ''}`}>
          <i className="fa-solid fa-coins" /> <b>{fx.cur.code}</b>
          {noRate ? <> · {t('payFxMissing')}</> : (
            <> · {t('payFxRate')} 1 {fx.cur.code} = <b>{rateText(data.fx_rate)}</b> {t('payFxPer')} ({t(Number(data.fx_rate_manual) === 1 ? 'payFxManual' : 'payFxAuto')}) · {t('payFxNote')}</>
          )}
          {hrView && draft && canEdit && (
            <button type="button" className="pay-fx-edit" disabled={busy} onClick={() => setRateOpen(true)}>
              <i className="fa-solid fa-pen" /> {t('payFxEdit')}
            </button>
          )}
        </p>
      )}
      {!!noBank && <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {noBank} {t('payNoBankAccount')}</p>}

      {branches.filter && (
        <div className="pay-branch">
          {branches.filter}
          {branches.chosen && <span><i className="fa-solid fa-circle-info" /> {t('payBranchNote').replace('{b}', branches.chosen)}</span>}
        </div>
      )}

      <div className={`acc-rp-body${loading || busy ? ' is-refreshing' : ''}`}>
        <div className="acc-rp-kpis">
          <div className="acc-rp-kpi is-main">
            <small>{t('payNetTotal')}</small>
            <b>{fx.money(totals.total_net)}</b>
            <em>{totals.employees} {t('hrPeople')}</em>
          </div>
          <div className="acc-rp-kpi">
            <small>{t('payGross')}</small>
            <b>{fx.amount(totals.total_gross)}</b>
            <em className="is-flat">
              {totals.total_attendance_deduction ? `−${fx.amount(totals.total_attendance_deduction)} ${t('payAttendanceShort')}` : ''}
              {totals.total_additions ? ` +${fx.amount(totals.total_additions)} ${t('payAdditionsShort')}` : ''}
            </em>
          </div>
          <div className="acc-rp-kpi">
            <small>{t('payDeductionTotal')}</small>
            <b>{fx.amount(employeeDeductions(totals))}</b>
            <em className="is-flat">
              {t('paySso')} {fx.amount(totals.total_sso_employee)} · {t('payTax')} {fx.amount(totals.total_tax)}
              {!!totals.total_advance_deduction && <> · {t('payAdvanceShort')} {fx.amount(totals.total_advance_deduction)}</>}
            </em>
          </div>
          <div className="acc-rp-kpi">
            <small>{t('payCompanyCost')}</small>
            <b>{fx.amount(totals.total_gross + totals.total_sso_employer)}</b>
            <em className="is-flat">{t('paySsoEmployer')} {fx.amount(totals.total_sso_employer)}</em>
          </div>
        </div>

        {!lines.length ? (
          <div className="acc-class-empty"><i className="fa-solid fa-users" /><p>{t('payNoLines')}</p></div>
        ) : (
          <div className="acc-gl-group">
            <div className="acc-rp-scroll">
              <table className="acc-gl-table hr-table pay-table">
                <thead>
                  <tr>
                    <th>{t('hrEmployee')}</th>
                    <th>{t('payAttendance')}</th>
                    <th className="is-num">{t('payBasePay')}</th>
                    <th className="is-num">{t('payAttendanceShort')}</th>
                    <th className="is-num">{t('payAdditionsShort')}</th>
                    <th className="is-num">{t('payGross')}</th>
                    <th className="is-num">{t('paySso')}</th>
                    <th className="is-num">{t('payTax')}</th>
                    <th className="is-num">{t('payOtherShort')}</th>
                    <th className="is-num">{t('payAdvanceShort')}</th>
                    <th className="is-num">{t('payNet')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const manual = [l.deduction_mode, l.sso_mode, l.tax_mode].some((mode) => mode !== MODE_POLICY);
                    return (
                      <tr key={l._uuid} className="is-click" onClick={() => (draft && canEdit ? setEditing(l) : setSlip(l))}>
                        <td>
                          <b>{l.employee_name}<AttModeTag mode={l.attendance_mode} compact /></b>
                          <small className="acc-gl-ref">
                            {branches.lineOf({ emp_code: l.emp_code, department: l.department_name, branch_id: l.branch_id })}
                            {manual && <> · <i className="fa-solid fa-hand" title={t('payHasManual')} /></>}
                            {l.note && <> · <i className="fa-regular fa-note-sticky" title={l.note} /></>}
                          </small>
                        </td>
                        <td>
                          <span className="pay-days">
                            <b>{l.present_days}/{l.employed_days}</b>
                            {!!(l.absent_days + l.unpaid_days) && <em className="is-absent">{t('attShortAbsent')} {l.absent_days + l.unpaid_days}</em>}
                            {!!l.late_minutes && <em className="is-late" title={minutesText(l.late_minutes, t)}>{t('attShortLate')} {l.late_days}</em>}
                            {Number(l.late_leave_days) > 0 && <em className="is-leave" title={t('payLateLeaveHint')}>{t('payLateLeaveDays')} {l.late_leave_days}</em>}
                          </span>
                        </td>
                        <td className="is-num">
                          {fx.amount(l.base_pay)}
                          {l.base_pay !== l.basic_salary && <small className="acc-gl-ref">/ {fx.amount(l.basic_salary)}</small>}
                        </td>
                        <td className="is-num pay-minus">{l.absence_deduction + l.late_deduction ? `−${fx.amount(l.absence_deduction + l.late_deduction)}` : '—'}</td>
                        <td className="is-num pay-plus" title={additionsTitle(l)}>
                          {lineAdditions(l) ? `+${fx.amount(lineAdditions(l))}` : '—'}
                          {additionsCount(l) > 0 && <small className="acc-gl-ref">{additionsCount(l)} {t('wfItemsCount')}</small>}
                        </td>
                        <td className="is-num"><b>{fx.amount(l.gross)}</b></td>
                        <td className="is-num">{fx.amount(l.sso_employee)}</td>
                        <td className="is-num">{fx.amount(l.tax)}</td>
                        {/* ຫັກອື່ນ + ຄ່າຊັບສິນ (ລາຍລະອຽດຢູ່ສະລິບ) */}
                        <td className="is-num" title={l.asset_deduction ? `${t('payAssetDeduction')} ${fx.amount(l.asset_deduction)}` : undefined}>
                          {otherOf(l) ? fx.amount(otherOf(l)) : '—'}
                        </td>
                        <td className="is-num">{l.advance_deduction ? fx.amount(l.advance_deduction) : '—'}</td>
                        <td className={`is-num pay-net${l.net < 0 ? ' is-bad' : ''}`}><b>{fx.amount(l.net)}</b></td>
                        <td className="acc-gl-tree-actions" onClick={(e) => e.stopPropagation()}>
                          <button type="button" className="acc-gl-act" title={t('paySlip')} onClick={() => setSlip(l)}><i className="fa-solid fa-receipt" /></button>
                          {draft && (
                            <button type="button" className="acc-gl-act is-danger" disabled={!canDelete || busy} title={t('delete')} onClick={() => removeLine(l)}>
                              <i className="fa-solid fa-user-minus" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}><b>{t('total')}</b></td>
                    <td className="is-num">{fx.amount(totals.total_base)}</td>
                    <td className="is-num pay-minus">{totals.total_attendance_deduction ? `−${fx.amount(totals.total_attendance_deduction)}` : '—'}</td>
                    <td className="is-num pay-plus">{totals.total_additions ? `+${fx.amount(totals.total_additions)}` : '—'}</td>
                    <td className="is-num"><b>{fx.amount(totals.total_gross)}</b></td>
                    <td className="is-num">{fx.amount(totals.total_sso_employee)}</td>
                    <td className="is-num">{fx.amount(totals.total_tax)}</td>
                    <td className="is-num">{fx.amount(totals.total_other_deduction)}</td>
                    <td className="is-num">{fx.amount(totals.total_advance_deduction)}</td>
                    <td className="is-num pay-net"><b>{fx.amount(totals.total_net)}</b></td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ສະລິບທຸກຄົນສຳລັບພິມ (ເຊື່ອງ) */}
      <div className="pay-print-area" ref={printRef} aria-hidden="true">
        {lines.map((l) => <Payslip key={l._uuid} payroll={data} line={l} company={company} />)}
      </div>

      {rateOpen && <PayrollRateModal payroll={data} onClose={() => setRateOpen(false)} onSaved={updated} />}
      {editing && <PayrollLineForm line={editing} period={data.period} currency={data.currency} settings={settings} onClose={() => setEditing(null)} onSaved={updated} />}
      {paying && (hrPays
        ? <PayrollHrPayModal payroll={data} onClose={() => setPaying(false)} onPaid={updated} />
        : <PayrollPayModal payroll={data} onClose={() => setPaying(false)} onPaid={updated} />)}
      {returning && (
        <ReasonModal title={`${t('payReturnToHr')} · ${payrollLabel(data)}`} hint={t('payReturnHint')} icon="fa-reply"
          label={t('payReturnReason')} submitLabel={t('payReturnToHr')} onClose={() => setReturning(false)} onSubmit={returnToHr}
          summary={<div className="pay-pay-total"><span><small>{t('payNetTotal')}</small><b>{fx.money(data.total_net)}</b></span><em><i className="fa-solid fa-users" /> {data.employees} {t('hrPeople')}</em></div>}
        />
      )}
      {iBankOpen && <IBankChoice payroll={data} busy={busy} onClose={() => setIBankOpen(false)} onPick={draftIBank} />}
      {slip && <PayslipModal payroll={data} line={slip} company={company} onClose={() => setSlip(null)} />}
    </div>
  );
};

export default PayrollDetail;
