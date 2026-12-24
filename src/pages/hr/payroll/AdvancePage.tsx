import { useState } from 'react';
import { DatePicker, Form, Input, Loader, NumberInput, SelectPicker } from 'rsuite';
import moment from 'moment';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canEdit } from '../../../utils/localStorage';
import { useEmployees } from '../../../utils/selectOption';
import { refreshHrPending } from '../hrPending';
import { useT } from '../../../context/LanguageContext';
import { fullName } from '../hrApi';
import { HrAvatar } from '../hrKit';
import { periodLabel, usePostData } from '../attendance/attendanceApi';
import { FormSection, SearchBox, SettingModal, YearStepper } from '../../account/setting/settingKit';
import { runSave } from '../../account/setting/settingApi';
import { payAmount, payMoney, useCurrencyOf, usePayMoney } from './payrollApi';
import { AdvanceField, AdvancePayModal, AdvanceStatusPill, MoneyField, RepaidBar, monthlyOf, useAdvanceMoney, type AdvanceCurrency } from './advanceKit';
import {
  ADV_ACTIVE, ADV_APPROVED, ADV_PENDING, ADV_REJECTED, ADV_SETTLED, REPAY_PENDING, advanceApi, outstandingText,
  type AdvanceData, type SalaryAdvance,
} from './advanceApi';
import ViewSwitch, { type ViewOption } from '../../../components/Elements/ViewSwitch';
import { useHrPays } from '../../account/accountMenus';
import { refreshAccountingPending } from '../../account/accountingPending';
import { useBranchView } from '../branch/branchKit';
import AdvanceDetail from './AdvanceDetail';
import AdvanceRepayments from './AdvanceRepayments';

const MAX_INSTALLMENTS = 36;

type View = 'advances' | 'repayments';
const VIEWS: ViewOption<View>[] = [
  { key: 'advances', icon: 'fa-hand-holding-dollar', label: 'advViewList' },
  { key: 'repayments', icon: 'fa-clock-rotate-left', label: 'advRepayHistory' },
];

const toPeriod = (date: Date) => moment(date).format('YYYY-MM');
const toMonthDate = (period: string) => moment(`${period}-01`).toDate();

const Field = AdvanceField;

/** ຈຳນວນງວດ + ເດືອນເລີ່ມຫັກ + ຜົນຫັກຕໍ່ເດືອນ — ໃຊ້ໃນຟອມບັນທຶກແທນ, ອະນຸມັດ ແລະ ປ່ຽນແຜນ */
const ScheduleFields = ({ amount, installments, period, onInstallments, onPeriod, currency }: {
  amount: number;
  installments: number;
  period: string;
  onInstallments: (value: number) => void;
  onPeriod: (value: string) => void;
  /** ສະກຸນຂອງໃບເບີກ (ບໍ່ສົ່ງ = ໃບໃໝ່ = ສະກຸນເງິນເດືອນ) */
  currency?: AdvanceCurrency | null;
}) => {
  const t = useT();
  const fx = useAdvanceMoney(currency);
  const monthly = monthlyOf(amount, installments, fx.cur);
  return (
    <>
      <Field label={t('advInstallments')} required hint={amount > 0 ? `${t('advMonthly')} ${fx.money(monthly)}` : undefined}>
        <NumberInput value={installments} onChange={(v) => onInstallments(Math.min(MAX_INSTALLMENTS, Math.max(1, Math.round(Number(v) || 1))))}
          postfix={t('advMonths')} min={1} max={MAX_INSTALLMENTS}
        />
      </Field>
      <Field label={t('advStartPeriod')} required hint={t('advStartPeriodHint')}>
        <DatePicker value={toMonthDate(period)} onChange={(d) => d && onPeriod(toPeriod(d))} format="MM/yyyy" oneTap block cleanable={false}
          shouldDisableDate={(d) => moment(d).isBefore(moment(), 'month')}
        />
      </Field>
    </>
  );
};

/** ຫົວກ່ອງ: ພະນັກງານ + ສະຖານະ */
const Person = ({ row }: { row: SalaryAdvance }) => {
  const employee = row.employee;
  return (
    <div className="lv-review-person">
      <HrAvatar url={employee?.profile_url} name={employee?.first_name} />
      <span>
        <b>{fullName(employee) || '—'}</b>
        <small>{[employee?.emp_code, employee?.department?.depart_name, employee?.position?.position_name].filter(Boolean).join(' · ')}</small>
      </span>
      <AdvanceStatusPill status={row.status} />
    </div>
  );
};

/** HR ບັນທຶກເງິນເບີກແທນພະນັກງານ — ຖືວ່າອະນຸມັດແລ້ວ, ລໍຖ້າຈ່າຍເງິນ */
const CreateModal = ({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const employees = useEmployees();
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [amount, setAmount] = useState(0);
  const [installments, setInstallments] = useState(1);
  const [period, setPeriod] = useState(moment().format('YYYY-MM'));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  // ເງິນເບີກເປັນສະກຸນເງິນເດືອນຂອງຄົນທີ່ເລືອກ (backend ກຳນົດເອງ — ບ່ອນນີ້ສະແດງໃຫ້ຖືກ); ຍັງບໍ່ເລືອກ = ຂອງບໍລິສັດ
  const picked = employees.find((e) => e.value === employeeId)?.pay_currency;
  const currency = picked ? { currency: picked } : null;

  const submit = async () => {
    if (!employeeId) return Notific.warning('advPickEmployee');
    if (amount <= 0) return Notific.warning('advAmountRequired');
    if (!reason.trim()) return Notific.warning('advReasonRequired');
    const ok = await runSave(() => advanceApi.create({ employee_id: employeeId, amount, installments, start_period: period, reason: reason.trim() }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t('advCreate')} hint={t('advCreateHint')} icon="fa-hand-holding-dollar" saving={saving} onClose={onClose} onSubmit={submit}>
      <Form fluid>
        <FormSection title={t('advDetails')}>
          <Field label={t('hrEmployee')} required wide>
            <SelectPicker block data={employees} value={employeeId} onChange={setEmployeeId} placeholder={t('select')} popupClassName="acc-book-menu" />
          </Field>
          <Field label={t('advAmount')} required wide><MoneyField value={amount} onChange={setAmount} currency={currency} /></Field>
          <ScheduleFields amount={amount} installments={installments} period={period} onInstallments={setInstallments} onPeriod={setPeriod} currency={currency} />
          <Field label={t('advReason')} required wide><Input as="textarea" rows={2} value={reason} onChange={setReason} maxLength={255} /></Field>
        </FormSection>
      </Form>
    </SettingModal>
  );
};

/** ອະນຸມັດ (ປ່ຽນຍອດ / ງວດໄດ້) ຫຼື ປະຕິເສດ */
const ReviewModal = ({ row, mode, onClose, onSaved }: { row: SalaryAdvance; mode: 'approve' | 'reject'; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const approve = mode === 'approve';
  const [amount, setAmount] = useState(row.amount);
  const [installments, setInstallments] = useState(row.installments);
  const [period, setPeriod] = useState(row.start_period);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const fx = useAdvanceMoney(row);
  const salary = Number(row.employee?.basic_salary) || 0;

  const submit = async () => {
    if (approve && amount <= 0) return Notific.warning('advAmountRequired');
    const ok = await runSave(() => (approve
      ? advanceApi.approve(row, { amount, installments, start_period: period, note: note.trim() })
      : advanceApi.reject(row, note.trim())), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t(approve ? 'advApprove' : 'advReject')} hint={t(approve ? 'advApproveHint' : 'advRejectHint')}
      icon={approve ? 'fa-circle-check' : 'fa-circle-xmark'} saving={saving} onClose={onClose} onSubmit={submit}
      className={`lv-review-modal${approve ? '' : ' is-reject'}`}
      submit={{ label: t(approve ? 'advApprove' : 'advReject'), icon: approve ? 'fa-check' : 'fa-xmark', danger: !approve }}
    >
      <div className="lv-review">
        <Person row={row} />
        <div className="lv-review-facts is-two">
          <span><i className="fa-solid fa-sack-dollar" /><small>{t('advRequested')}</small><b>{fx.money(row.requested_amount)}</b></span>
          <span><i className="fa-regular fa-paper-plane" /><small>{t('leaveRequestedAt')}</small><b>{moment(row.createdAt).format('DD/MM/YYYY HH:mm')}</b></span>
        </div>
        <div className="lv-review-reason">
          <small><i className="fa-solid fa-quote-left" /> {t('advReason')}</small>
          <p>{row.reason || '—'}</p>
        </div>
        {approve && (
          <Form fluid>
            <FormSection title={t('advSchedule')}>
              <Field label={t('advAmount')} required wide hint={salary > 0 ? `${Math.round((amount / salary) * 100)}% ${t('advOfSalary')} ${fx.money(salary)}` : undefined}>
                <MoneyField value={amount} onChange={setAmount} currency={row} />
              </Field>
              <ScheduleFields amount={amount} installments={installments} period={period} onInstallments={setInstallments} onPeriod={setPeriod} currency={row} />
            </FormSection>
          </Form>
        )}
        <div className="lv-review-field">
          <label>{t('leaveReviewNote')}</label>
          <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={255} />
        </div>
      </div>
    </SettingModal>
  );
};

/**
 * HR ບັນທຶກວ່າພະນັກງານສົ່ງເງິນເບີກຄືນ (ເງິນສົດ / ໂອນ, ບໍ່ຜ່ານເງິນເດືອນ — ເຊັ່ນ ກ່ອນລາອອກ) — ຍັງບໍ່ເຂົ້າບັນຊີ:
 * ບັນຊີເປັນຜູ້ຢືນຢັນວ່າເງິນເຂົ້າບັນຊີໃດ (ບັນທຶກບັນຊີປະຈຳວັນ → ເງິນເບີກ / ຮັບຄືນ)
 */
const RepayModal = ({ row, onClose, onSaved }: { row: SalaryAdvance; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const hrPays = useHrPays();
  const pending = (row.repayments ?? []).filter((r) => r.status === REPAY_PENDING).reduce((n, r) => n + r.amount, 0);
  const left = Math.max(0, row.balance - pending);
  const [amount, setAmount] = useState(left);
  const [date, setDate] = useState(new Date());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const fx = useAdvanceMoney(row);

  const submit = async () => {
    if (amount <= 0) return Notific.warning('advAmountRequired');
    const ok = await runSave(() => advanceApi.repay(row, { amount, repay_date: moment(date).format('YYYY-MM-DD'), note: note.trim() }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t('advRepay')} hint={t(hrPays ? 'advRepayDirectHint' : 'advRepayHrHint')} icon="fa-hand-holding-dollar" saving={saving} onClose={onClose} onSubmit={submit}
      submit={hrPays ? { label: t('advConfirmRepay'), icon: 'fa-check' } : { label: t('advRepaySend'), icon: 'fa-paper-plane' }}
    >
      <Form fluid>
        <div className="pay-pay-total">
          <span><small>{t('advBalance')}</small><b>{fx.money(row.balance)}</b></span>
          <em><i className="fa-solid fa-user" /> {fullName(row.employee) || '—'}</em>
        </div>
        {pending > 0 && <p className="acc-bg-note is-warn"><i className="fa-solid fa-hourglass-half" /> {t('advRepayPendingNote').replace('{a}', fx.amount(pending))}</p>}
        <FormSection title={t('advDetails')}>
          <Field label={t('advRepayAmount')} required wide><MoneyField value={amount} onChange={setAmount} max={left} currency={row} /></Field>
          <Field label={t('advRepayDate')} required>
            <DatePicker value={date} onChange={(d) => d && setDate(d)} oneTap format="dd/MM/yyyy" block cleanable={false}
              shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day')}
            />
          </Field>
          <Field label={t('attNote')}><Input value={note} onChange={setNote} maxLength={255} /></Field>
        </FormSection>
        {!hrPays && <p className="acc-bg-note"><i className="fa-solid fa-building-columns" /> {t('advRepayAccountingNote')}</p>}
      </Form>
    </SettingModal>
  );
};

/** ປ່ຽນແຜນຫັກຄືນຂອງລາຍການທີ່ກຳລັງຫັກ (ແບ່ງຍອດຄ້າງເທົ່າກັນ) */
const ScheduleModal = ({ row, onClose, onSaved }: { row: SalaryAdvance; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const [installments, setInstallments] = useState(Math.max(1, Math.ceil(row.balance / Math.max(1, row.monthly_deduction))));
  const [period, setPeriod] = useState(row.start_period);
  const [saving, setSaving] = useState(false);
  const fx = useAdvanceMoney(row);

  const submit = async () => {
    const ok = await runSave(() => advanceApi.schedule(row, { installments, start_period: period }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t('advReschedule')} hint={t('advRescheduleHint')} icon="fa-calendar-days" saving={saving} onClose={onClose} onSubmit={submit}>
      <Form fluid>
        <div className="pay-pay-total">
          <span><small>{t('advBalance')}</small><b>{fx.money(row.balance)}</b></span>
          <em><i className="fa-solid fa-user" /> {fullName(row.employee) || '—'}</em>
        </div>
        <FormSection title={t('advSchedule')}>
          <ScheduleFields amount={row.balance} installments={installments} period={period} onInstallments={setInstallments} onPeriod={setPeriod} currency={row} />
        </FormSection>
      </Form>
    </SettingModal>
  );
};

type Dialog =
  | { kind: 'create' }
  | { kind: 'approve' | 'reject' | 'pay' | 'repay' | 'schedule' | 'detail'; row: SalaryAdvance };

/**
 * ເງິນເບີກລ່ວງໜ້າ (HR) — ພະນັກງານຂໍຜ່ານ app ຫຼື HR ບັນທຶກແທນ; ອະນຸມັດ → ບັນຊີຈ່າຍເງິນ (ບັນທຶກບັນຊີປະຈຳວັນ → ວຽກຈາກ HR) →
 * ຫັກຄືນອັດຕະໂນມັດຈາກໃບເງິນເດືອນທຸກເດືອນ ຫຼື ພະນັກງານສົ່ງຄືນເອງ. ກຳລັງຫັກຄືນ ສະແດງທຸກປີ; ແຖບ "ປະຫວັດການສົ່ງຄືນ" = ທຸກການຄືນຂອງປີ.
 * ບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ (hrPays): HR ຈ່າຍ / ຮັບຄືນ ຢູ່ໜ້ານີ້ຈົບເລີຍ
 */
const AdvancePage = () => {
  const t = useT();
  const hrPays = useHrPays();
  const [view, setView] = useState<View>('advances');
  const [year, setYear] = useState(moment().year());
  /** 0 = ທັງໝົດ */
  const [status, setStatus] = useState(ADV_PENDING);
  const [keyword, setKeyword] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const branches = useBranchView();
  const { data, loading, reload: reloadList } = usePostData<AdvanceData>('/advance/fetch', { year, status, ...branches.body });
  // ແຕ່ລະແຖວ = ສະກຸນຂອງໃບ (ສະກຸນເງິນເດືອນຂອງຄົນ); ຍອດຄ້າງລວມແຍກຕາມສະກຸນ; fx = ສະກຸນຫຼັກ (ບໍ່ມີຍອດ)
  const fx = usePayMoney();
  const currencyOf = useCurrencyOf();
  const rowMoney = (row: SalaryAdvance, value: number) => payMoney(value, currencyOf(row.currency_id));
  const rowAmount = (row: SalaryAdvance, value: number) => payAmount(value, currencyOf(row.currency_id));
  // ລາຍການປ່ຽນ (ອະນຸມັດ / ປະຕິເສດ / ຈ່າຍ) = ຕົວເລກລໍຖ້າຢູ່ເມນູຊ້າຍ ແລະ ໄອຄອນ desktop ອັບເດດນຳ
  const reload = () => {
    reloadList();
    refreshHrPending();
    refreshAccountingPending();
  };

  const rows = data?.data ?? [];
  const summary = data?.summary;
  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((r) => !q || `${r.number ?? ''} ${r.employee?.emp_code ?? ''} ${fullName(r.employee)} ${r.reason}`.toLowerCase().includes(q));
  const tabs = [
    { key: ADV_PENDING, label: 'advStatusPending', value: summary?.pending },
    { key: ADV_APPROVED, label: 'advStatusApproved', value: summary?.approved },
    { key: ADV_ACTIVE, label: 'advStatusActive', value: summary?.active },
    { key: ADV_SETTLED, label: 'advStatusSettled', value: summary?.settled },
    { key: ADV_REJECTED, label: 'advStatusRejected', value: summary?.rejected },
    { key: 0, label: 'all', value: summary ? summary.pending + summary.approved + summary.active + summary.settled + summary.rejected + summary.cancelled : undefined },
  ];

  const open = (kind: Exclude<Dialog['kind'], 'create'>, row: SalaryAdvance) => setDialog({ kind, row });
  const act = (task: () => Promise<unknown>) => async () => {
    try {
      await task();
      Notific.success('saveSuccessDone');
      reload();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  };
  const cancel = (row: SalaryAdvance) => Notific.confirm(`${t('advCancelConfirm')} ${rowMoney(row, row.amount)}`, act(() => advanceApi.cancel(row)));
  const unpay = (row: SalaryAdvance) => Notific.confirm(`${t(hrPays ? 'advUnpayHrConfirm' : 'advUnpayConfirm')} ${row.number ?? ''}`, act(() => advanceApi.unpay(row)));

  return (
    <div className="acc-rp att-page">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <div className="att-nav">
            <YearStepper year={year} onChange={setYear} max={moment().year()} />
            <ViewSwitch views={VIEWS} value={view} onChange={setView} label="payViewLabel" />
          </div>
          <div className="acc-rp-actions">
            <button type="button" className="acc-rp-btn" onClick={reload} disabled={loading}><i className="fa-solid fa-rotate-right" /></button>
            {canCreate && (
              <button type="button" className="acc-rp-btn is-primary" onClick={() => setDialog({ kind: 'create' })}>
                <i className="fa-solid fa-plus" /> {t('advCreate')}
              </button>
            )}
          </div>
        </div>
      </div>
      <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t(hrPays ? 'advNoteHr' : 'advNote')}</p>

      {view === 'repayments' ? <AdvanceRepayments year={year} handlesMoney={hrPays} onChanged={reload} /> : !data ? (
        <div className="text-center py-5">
          {loading ? <Loader size="md" content={t('loadingDots')} vertical /> : <p className="acc-gl-ref">{t('noData')}</p>}
        </div>
      ) : (
        <div className={`acc-rp-body${loading ? ' is-refreshing' : ''}`}>
          <div className="acc-rp-kpis">
            <div className="acc-rp-kpi is-main">
              <small>{t('advOutstanding')}</small>
              <b>{outstandingText(summary?.outstanding, fx.cur)}</b>
              <em>{summary?.active ?? 0} {t('advStatusActive')}</em>
            </div>
            <div className="acc-rp-kpi">
              <small>{t('advStatusPending')}</small>
              <b>{summary?.pending ?? 0}</b>
              <em className="is-flat">{t('advToReview')}</em>
            </div>
            <div className="acc-rp-kpi">
              <small>{t('advStatusApproved')}</small>
              <b>{summary?.approved ?? 0}</b>
              <em className="is-flat">{t('advToPay')}</em>
            </div>
          </div>

          <div className="att-toolbar">
            <div className="acc-type-segment" role="tablist">
              {tabs.map((tab) => (
                <button key={tab.key} type="button" role="tab" aria-selected={status === tab.key} className={status === tab.key ? 'is-active' : ''} onClick={() => setStatus(tab.key)}>
                  {t(tab.label)} <em>{tab.value ?? 0}</em>
                </button>
              ))}
            </div>
            <div className="att-toolbar-tools">
              {branches.filter}
              <SearchBox value={keyword} onChange={setKeyword} placeholder={t('search')} />
            </div>
          </div>

          {!shown.length ? (
            <div className="acc-class-empty"><i className="fa-solid fa-hand-holding-dollar" /><p>{t('noData')}</p></div>
          ) : (
            <div className="acc-gl-group">
              <div className="acc-rp-scroll">
                <table className="acc-gl-table hr-table att-table">
                  <thead>
                    <tr>
                      <th>{t('hrEmployee')}</th>
                      <th className="is-num">{t('advAmount')}</th>
                      <th>{t('advSchedule')}</th>
                      <th className="is-num">{t('advBalance')}</th>
                      <th>{t('advReason')}</th>
                      <th>{t('status')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r._uuid} className="is-click" onClick={() => open('detail', r)}>
                        <td>
                          <span className="hr-person">
                            <HrAvatar url={r.employee?.profile_url} name={r.employee?.first_name} />
                            <span>
                              <b>{fullName(r.employee) || '—'}</b>
                              <small className="acc-gl-ref">
                                {branches.lineOf(r.employee)}
                                {Number(r.employee?.work_status) === 2 && <> · <span className="adv-resigned">{t('hrResigned')}</span></>}
                              </small>
                            </span>
                          </span>
                        </td>
                        <td className="is-num">
                          <b>{rowMoney(r, r.amount)}</b>
                          {r.requested_amount !== r.amount && <small className="acc-gl-ref d-block">{t('advRequested')} {rowAmount(r, r.requested_amount)}</small>}
                        </td>
                        <td>
                          <b>{rowAmount(r, r.monthly_deduction)}</b> × {r.installments}
                          <small className="acc-gl-ref d-block">{t('advStartPeriod')} {periodLabel(r.start_period)}</small>
                        </td>
                        <td className={`is-num${r.status === ADV_ACTIVE ? ' pay-minus' : ''}`}>
                          {r.status === ADV_ACTIVE || r.status === ADV_SETTLED ? <>{r.balance > 0 ? rowAmount(r, r.balance) : '0'}<RepaidBar row={r} /></> : '—'}
                        </td>
                        <td className="att-note">{r.reason}</td>
                        <td>
                          <AdvanceStatusPill status={r.status} />
                          {r.number && <small className="acc-gl-ref d-block">{r.number}</small>}
                        </td>
                        <td className="lv-actions" onClick={(e) => e.stopPropagation()}>
                          {(r.status === ADV_ACTIVE || r.status === ADV_SETTLED) && (
                            <button type="button" className="lv-act" title={t('advRepayHistory')} onClick={() => open('detail', r)}><i className="fa-solid fa-clock-rotate-left" /> {t('advHistoryShort')}</button>
                          )}
                          {canEdit && r.status === ADV_PENDING && (
                            <>
                              <button type="button" className="lv-act is-approve" onClick={() => open('approve', r)}><i className="fa-solid fa-check" /> {t('advApprove')}</button>
                              <button type="button" className="lv-act is-reject" title={t('advReject')} aria-label={t('advReject')} onClick={() => open('reject', r)}><i className="fa-solid fa-xmark" /></button>
                            </>
                          )}
                          {canEdit && r.status === ADV_APPROVED && (
                            <>
                              {/* ຈ່າຍເງິນ = ບັນຊີ; HR ເຫັນວ່າລໍຖ້າບັນຊີ */}
                              {hrPays
                                ? <button type="button" className="lv-act is-approve" onClick={() => open('pay', r)}><i className="fa-solid fa-money-bill-transfer" /> {t('advPay')}</button>
                                : <span className="adv-waiting"><i className="fa-solid fa-building-columns" /> {t('advWaitAccounting')}</span>}
                              <button type="button" className="lv-act is-reject" title={t('cancel')} aria-label={t('cancel')} onClick={() => cancel(r)}><i className="fa-solid fa-xmark" /></button>
                            </>
                          )}
                          {canEdit && r.status === ADV_ACTIVE && (
                            <>
                              <button type="button" className="lv-act is-approve" onClick={() => open('repay', r)}><i className="fa-solid fa-hand-holding-dollar" /> {t('advRepay')}</button>
                              <button type="button" className="lv-act" title={t('advReschedule')} aria-label={t('advReschedule')} onClick={() => open('schedule', r)}><i className="fa-solid fa-calendar-days" /></button>
                              {hrPays && r.repaid === 0 && (
                                <button type="button" className="lv-act is-reject" title={t('advUnpay')} aria-label={t('advUnpay')} onClick={() => unpay(r)}><i className="fa-solid fa-rotate-left" /></button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {dialog?.kind === 'create' && <CreateModal onClose={() => setDialog(null)} onSaved={reload} />}
      {(dialog?.kind === 'approve' || dialog?.kind === 'reject') && <ReviewModal row={dialog.row} mode={dialog.kind} onClose={() => setDialog(null)} onSaved={reload} />}
      {dialog?.kind === 'pay' && <AdvancePayModal advance={dialog.row} who={fullName(dialog.row.employee)} onClose={() => setDialog(null)} onSaved={reload} />}
      {dialog?.kind === 'repay' && <RepayModal row={dialog.row} onClose={() => setDialog(null)} onSaved={reload} />}
      {dialog?.kind === 'schedule' && <ScheduleModal row={dialog.row} onClose={() => setDialog(null)} onSaved={reload} />}
      {dialog?.kind === 'detail' && (
        <AdvanceDetail id={dialog.row._uuid} initial={dialog.row} handlesMoney={hrPays} onClose={() => setDialog(null)} onChanged={reload} />
      )}
    </div>
  );
};

export default AdvancePage;
