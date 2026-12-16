import { useEffect, useState } from 'react';
import { DatePicker, Form, Input } from 'rsuite';
import moment from 'moment';
import { getApi, putApi } from '../../../utils/configApi';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { FormSection, SettingModal, SwitchRow } from '../../account/setting/settingKit';
import type { SubRef } from '../../account/journal/journalKit';
import ExpenseSubPicker, { EMPTY_PICK, type SubPick } from '../../account/journal/ExpenseSubPicker';
import { runSave } from '../../account/setting/settingApi';
import { periodLabel } from '../attendance/attendanceApi';
import { PayAccountSelect, usePayAccounts } from './PayAccountSelect';
import { KIP, cycleOfPeriod, isKip, kipTotalOf, payAmount, payMoney, type Payroll, usePayMoney } from './payrollApi';

/**
 * ຈ່າຍເງິນເດືອນ — ເລືອກບັນຊີເງິນຄັງສະກຸນຂອງໃບ (ກີບ / ສະກຸນເງິນເດືອນ; ຍອດໃຊ້ໄດ້ຕ້ອງພໍ) ແລະ ວັນທີຈ່າຍ. ບັນທຶກແລ້ວ: ເງິນອອກຈາກບັນຊີ +
 * ລົງບັນຊີຄູ່ອັດຕະໂນມັດ (ຕາມການຜູກບັນຊີ ຜັງບັນຊີ → ຜູກບັນຊີ). ຕິກ "ບັນທຶກເປັນລາຍຈ່າຍ" = ສ້າງລາຍຈ່າຍຄູ່ (ປະເພດ → ລາຍການຍ່ອຍ)
 * ໃຫ້ເຫັນໃນໜ້າລາຍຈ່າຍ / ລາຍງານ — ບໍ່ຫັກເງິນ ຫຼື ລົງບັນຊີຊ້ຳ. ຄ່າຕັ້ງຕົ້ນ = ຕາມການຈ່າຍເທື່ອກ່ອນ
 */
/** ຍອດລວມທີ່ຟອມຈ່າຍໃຊ້ — ໃບເງິນເດືອນເຕັມ ຫຼື ລາຍການໃນໜ້າຈ່າຍເງິນເດືອນຂອງບັນຊີ */
export type PayrollTotals = Pick<Payroll, '_uuid' | 'period' | 'start_date' | 'end_date' | 'employees' | 'total_net' | 'total_gross' | 'total_tax'
  | 'total_sso_employee' | 'total_sso_employer' | 'total_other_deduction' | 'total_advance_deduction'
  | 'currency' | 'total_tax_lak' | 'total_sso_employee_lak' | 'total_sso_employer_lak'>;

const PayrollPayModal = ({ payroll, onClose, onPaid }: { payroll: PayrollTotals; onClose: () => void; onPaid: (payroll: Payroll) => void }) => {
  const t = useT();
  const [saving, setSaving] = useState(false);
  const fx = usePayMoney(payroll.currency);
  const accounts = usePayAccounts(fx.cur);
  const foreign = !isKip(fx.cur);
  // ອາກອນ / ປກສ ລົງບັນຊີເປັນກີບ (ນຳສົ່ງລັດ); ສ່ວນອື່ນເປັນສະກຸນຂອງໃບ
  const kip = (field: 'total_tax' | 'total_sso_employee' | 'total_sso_employer') => kipTotalOf(payroll, field);
  const line = (value: number, inKip = false) => (inKip ? payMoney(value, KIP) : foreign ? fx.money(value) : fx.amount(value));
  const [accountId, setAccountId] = useState<number | null>(null);
  // ຮອບຂອງໃບ (ວັນຕັດຮອບ) — ໃບເກົ່າບໍ່ມີວັນທີ = ເດືອນປະຕິທິນ
  const cycle = cycleOfPeriod(payroll.period, 0, payroll);
  const periodStart = moment(cycle.start);
  const periodEnd = moment(cycle.end);
  const [date, setDate] = useState<Date>(() => (moment().isBefore(periodStart) ? periodStart.toDate() : new Date()));
  const [description, setDescription] = useState(`${t('payPaySalary')} ${periodLabel(payroll.period)}`);
  const [record, setRecord] = useState(false);
  const [expense, setExpense] = useState<SubPick>(EMPTY_PICK);

  // ຄ່າຕັ້ງຕົ້ນ: ຕິກ + ລາຍການຍ່ອຍ ຕາມການຈ່າຍເງິນເດືອນເທື່ອກ່ອນ
  useEffect(() => {
    let alive = true;
    getApi('/payroll/expense-default')
      .then((res) => {
        if (!alive) return;
        const sub: SubRef | null = res.data?.sub ?? null;
        setRecord(!!res.data?.record);
        if (sub) setExpense({ category_id: sub.category_id, sub_category_id: sub._uuid });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // ເລືອກບັນຊີທຳອິດທີ່ຍອດພໍຈ່າຍໃຫ້ເອງ
  useEffect(() => {
    const enough = accounts.find((a) => a.balance_treasury >= payroll.total_net);
    if (enough) setAccountId((current) => current ?? enough._uuid);
  }, [accounts, payroll.total_net]);

  const account = accounts.find((a) => a._uuid === accountId);
  const after = account ? account.balance_treasury - payroll.total_net : null;
  /** ຈ່າຍໃນເດືອນຫຼັງວັນສິ້ນຮອບ → ລາຍຈ່າຍລົງວັນສິ້ນຮອບ (ເງິນເດືອນຄ້າງຈ່າຍ) ແລ້ວຈ່າຍລ້າງໃນວັນທີຈ່າຍ (api glPosting.postPayroll) */
  const accrued = moment(date).format('YYYY-MM') > periodEnd.format('YYYY-MM') && payroll.total_net > 0;

  const submit = async () => {
    if (!accountId) return Notific.warning('payPickAccount');
    if (after !== null && after < 0) return Notific.warning('payNotEnough');
    if (record && !expense.sub_category_id) return Notific.warning('payPickExpenseSub');
    await runSave(async () => {
      const res = await putApi(`/payroll/pay/${btoa(String(payroll._uuid))}`, {
        account_id: accountId,
        pay_date: moment(date).format('YYYY-MM-DD'),
        description,
        ...(record ? { expense_sub_id: expense.sub_category_id } : {}),
      });
      onPaid(res.data.data);
      onClose();
    }, setSaving);
  };

  return (
    <SettingModal title={`${t('payPaySalary')} ${periodLabel(payroll.period)}`} hint={t('payPayHint')} icon="fa-money-bill-transfer"
      saving={saving} onClose={onClose} onSubmit={submit} keyboard={false}
    >
      <Form fluid>
        <div className="pay-pay-total">
          <span>
            <small>{t('payNetTotal')}</small>
            <b>{fx.money(payroll.total_net)}</b>
          </span>
          <em><i className="fa-solid fa-users" /> {payroll.employees} {t('hrPeople')}</em>
        </div>
        <FormSection title={t('payFromAccount')}>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('payAccount')} ({fx.cur.code})<span className="text-danger">*</span></label>
            <PayAccountSelect accounts={accounts} value={accountId} onChange={setAccountId} amount={payroll.total_net} currency={fx.cur} />
          </div>
          <div className="rs-form-group">
            <label className="form-label">{t('payDate')}<span className="text-danger">*</span></label>
            <DatePicker value={date} onChange={(d) => d && setDate(d)} oneTap format="dd/MM/yyyy" block cleanable={false}
              shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day') || moment(d).isBefore(periodStart, 'day')}
            />
          </div>
          <div className="rs-form-group">
            <label className="form-label">{t('payDescription')}</label>
            <Input value={description} onChange={setDescription} maxLength={255} />
          </div>
        </FormSection>
        <FormSection title={t('payRecordExpense')}>
          <div className="is-wide">
            <SwitchRow checked={record} onChange={setRecord} className={`pay-record-toggle${record ? ' is-on' : ''}`} label={t('payRecordExpenseLabel')} end>
              <span className="pay-record-icon"><i className="fa-solid fa-receipt" /></span>
              <span className="pay-record-text">
                <b>{t('payRecordExpenseLabel')}</b>
                <small>{t('payRecordExpenseHint')} {fx.money(payroll.total_net)}</small>
              </span>
            </SwitchRow>
          </div>
          {record && <div className="is-wide"><ExpenseSubPicker value={expense} onChange={setExpense} /></div>}
        </FormSection>
        <FormSection title={t('payPosting')}>
          {/* ຫຼັກຄ້າງຮັບຄ້າງຈ່າຍ (api glPosting.postPayroll): ຈ່າຍຫຼັງສິ້ນເດືອນ = ລາຍຈ່າຍລົງວັນສິ້ນເດືອນ ຜ່ານ ເງິນເດືອນຄ້າງຈ່າຍ */}
          <div className="is-wide pay-posting">
            {accrued && <small className="pay-posting-head"><i className="fa-solid fa-calendar-check" /> {t('payAccrualOn')} {periodEnd.format('DD/MM/YYYY')}</small>}
            <span><em className="is-dr">Dr</em> {t('payPostSalary')} <b>{line(payroll.total_gross)}</b></span>
            {!!payroll.total_sso_employer && <span><em className="is-dr">Dr</em> {t('paySsoEmployer')} <b>{line(kip('total_sso_employer'), foreign)}</b></span>}
            <span><em className="is-cr">Cr</em> {accrued ? t('glRoleSalaryPayable') : account?.acountName ?? t('payAccount')} <b>{line(payroll.total_net)}</b></span>
            {!!(payroll.total_sso_employee + payroll.total_sso_employer) && (
              <span><em className="is-cr">Cr</em> {t('payPostSsoPayable')} <b>{line(kip('total_sso_employee') + kip('total_sso_employer'), foreign)}</b></span>
            )}
            {!!payroll.total_tax && <span><em className="is-cr">Cr</em> {t('payPostTaxPayable')} <b>{line(kip('total_tax'), foreign)}</b></span>}
            {!!payroll.total_other_deduction && <span><em className="is-cr">Cr</em> {t('payOtherDeduction')} <b>{line(payroll.total_other_deduction)}</b></span>}
            {!!payroll.total_advance_deduction && <span><em className="is-cr">Cr</em> {t('advPostAccount')} <b>{line(payroll.total_advance_deduction)}</b></span>}
            {accrued && (
              <>
                <small className="pay-posting-head"><i className="fa-solid fa-money-bill-transfer" /> {t('payPaidOn')} {moment(date).format('DD/MM/YYYY')}</small>
                <span><em className="is-dr">Dr</em> {t('glRoleSalaryPayable')} <b>{line(payroll.total_net)}</b></span>
                <span><em className="is-cr">Cr</em> {account?.acountName ?? t('payAccount')} <b>{line(payroll.total_net)}</b></span>
              </>
            )}
          </div>
          {foreign && (
            <p className="is-wide acc-bg-note pay-accrual-note">
              <i className="fa-solid fa-right-left" />{' '}
              <span>
                {t('payFxRate')} 1 {fx.cur.code} = {payAmount(fx.cur.rate, KIP)} {KIP.symbol} · {t('payFxPostHint')}
              </span>
            </p>
          )}
          {accrued && <p className="is-wide acc-bg-note pay-accrual-note"><i className="fa-solid fa-circle-info" /> <span>{t('payAccrualHint')}</span></p>}
        </FormSection>
      </Form>
    </SettingModal>
  );
};

export default PayrollPayModal;
