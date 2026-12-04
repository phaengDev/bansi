import { useState, type ReactNode } from 'react';
import { DatePicker, Form, NumberInput } from 'rsuite';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { Notific } from '../../../utils/Notification';
import { FormSection, SettingModal } from '../../account/setting/settingKit';
import { runSave } from '../../account/setting/settingApi';
import { kip, kipFormatter } from './payrollApi';
import { ADVANCE_STATUSES, ADV_PENDING, advanceApi, type SalaryAdvance } from './advanceApi';
import { LakAccountSelect, useLakAccounts } from './LakAccountSelect';
import { useHrPays } from '../../account/accountMenus';

/** ເງິນເບີກລ່ວງໜ້າ — ໃຊ້ຮ່ວມກັນລະຫວ່າງໜ້າ HR (AdvancePage) ແລະ ພື້ນທີ່ຂອງຂ້ອຍ (ພະນັກງານຂໍເອງ) */

export const AdvanceStatusPill = ({ status }: { status: number }) => {
  const t = useT();
  const state = ADVANCE_STATUSES[status] ?? ADVANCE_STATUSES[ADV_PENDING];
  return <span className={`att-state ${state.tone}`}><i className={`fa-solid ${state.icon}`} /> {t(state.label)}</span>;
};

/** ຊ່ອງໃນຟອມ: ປ້າຍ (+ *), ເນື້ອໃນ, ຄຳແນະນຳລຸ່ມຊ່ອງ */
export const AdvanceField = ({ label, required, hint, wide, children }: { label: string; required?: boolean; hint?: ReactNode; wide?: boolean; children: ReactNode }) => (
  <div className={`rs-form-group${wide ? ' is-wide' : ''}`}>
    <label className="form-label">{label}{required && <span className="text-danger">*</span>}</label>
    {children}
    {hint && <small className="pay-field-hint">{hint}</small>}
  </div>
);

export const MoneyField = ({ value, onChange, max }: { value: number; onChange: (value: number) => void; max?: number | null }) => (
  <NumberInput value={value} onChange={(v) => onChange(Math.max(0, Math.min(max ?? Infinity, Number(v) || 0)))} formatter={kipFormatter} controls={false} prefix="₭" min={0} />
);

const repaidPercent = (row: Pick<SalaryAdvance, 'amount' | 'repaid'>) => (row.amount > 0 ? Math.min(100, Math.round((row.repaid / row.amount) * 100)) : 0);

/** ແຖບນ້ອຍໃນຕາຕະລາງ: ຄືນແລ້ວເທົ່າໃດ */
export const RepaidBar = ({ row }: { row: Pick<SalaryAdvance, 'amount' | 'repaid'> }) => {
  const t = useT();
  return (
    <span className="adv-repaid">
      <small>{t('advRepaid')} {kip(row.repaid)}</small>
      <i><b style={{ width: `${repaidPercent(row)}%` }} /></i>
    </span>
  );
};

/** ຍອດເບີກ / ຄືນແລ້ວ / ຄ້າງ + ແຖບຄວາມຄືບໜ້າການຄືນ */
export const AdvanceProgress = ({ row }: { row: Pick<SalaryAdvance, 'amount' | 'repaid' | 'balance'> }) => {
  const t = useT();
  const percent = repaidPercent(row);
  return (
    <>
      <div className="adv-sum">
        <span><small>{t('advAmount')}</small><b>₭ {kip(row.amount)}</b></span>
        <span><small>{t('advRepaid')}</small><b>₭ {kip(row.repaid)}</b></span>
        <span className={row.balance > 0 ? 'is-due' : ''}><small>{t('advBalance')}</small><b>₭ {kip(row.balance)}</b></span>
      </div>
      <div className="adv-progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div>
    </>
  );
};

/**
 * ບັນຊີຈ່າຍເງິນເບີກ: ເລືອກບັນຊີສະກຸນກີບ + ວັນທີ — ເງິນອອກຈາກບັນຊີ + ລົງບັນຊີອັດຕະໂນມັດ.
 * ໃຊ້ຢູ່ ບັນທຶກບັນຊີປະຈຳວັນ → ເງິນເບີກ / ຮັບຄືນ; ບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ (hrPays) = ຢູ່ໜ້າເງິນເບີກຂອງ HR, ມີແຕ່ວັນທີ
 */
export const AdvancePayModal = ({ advance, who, onClose, onSaved }: {
  advance: { _uuid: number; amount: number };
  who: string;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const hrPays = useHrPays();
  const accounts = useLakAccounts(!hrPays);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [date, setDate] = useState(new Date());
  const [saving, setSaving] = useState(false);
  const account = accounts.find((a) => a._uuid === accountId);

  const submit = async () => {
    if (!hrPays && !accountId) return Notific.warning('payPickAccount');
    if (account && account.balance_treasury < advance.amount) return Notific.warning('payNotEnough');
    const ok = await runSave(() => advanceApi.pay(advance as SalaryAdvance, { ...(hrPays ? {} : { account_id: accountId }), pay_date: moment(date).format('YYYY-MM-DD') }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t('advPay')} hint={t(hrPays ? 'advPayHrHint' : 'advPayHint')} icon="fa-money-bill-transfer" saving={saving} onClose={onClose} onSubmit={submit}>
      <Form fluid>
        <div className="pay-pay-total">
          <span><small>{t('advAmount')}</small><b>₭ {kip(advance.amount)}</b></span>
          <em><i className="fa-solid fa-user" /> {who || '—'}</em>
        </div>
        <FormSection title={hrPays ? undefined : t('payFromAccount')}>
          {!hrPays && (
            <AdvanceField label={t('payAccount')} required wide>
              <LakAccountSelect accounts={accounts} value={accountId} onChange={setAccountId} amount={advance.amount} />
            </AdvanceField>
          )}
          <AdvanceField label={t('payDate')} required>
            <DatePicker value={date} onChange={(d) => d && setDate(d)} oneTap format="dd/MM/yyyy" block cleanable={false}
              shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day')}
            />
          </AdvanceField>
        </FormSection>
        {!hrPays && (
          <FormSection title={t('payPosting')}>
            <div className="is-wide pay-posting">
              <span><em className="is-dr">Dr</em> {t('advPostAccount')} <b>{kip(advance.amount)}</b></span>
              <span><em className="is-cr">Cr</em> {account?.acountName ?? t('payAccount')} <b>{kip(advance.amount)}</b></span>
            </div>
          </FormSection>
        )}
      </Form>
    </SettingModal>
  );
};

/**
 * ບັນຊີຢືນຢັນເງິນທີ່ພະນັກງານສົ່ງຄືນ (HR ບັນທຶກໄວ້): ເລືອກບັນຊີທີ່ເງິນເຂົ້າ + ວັນທີ — ເງິນເຂົ້າ + ລົງບັນຊີ
 * ໜີ້ ເງິນສົດ-ທະນາຄານ / ມີ ເງິນລ່ວງໜ້າພະນັກງານ
 */
export const ConfirmRepaymentModal = ({ repayment, who, onClose, onSaved }: {
  repayment: { _uuid: number; amount: number; repay_date: string; note?: string | null; number?: string | null };
  who: string;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const hrPays = useHrPays();
  const accounts = useLakAccounts(!hrPays);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [date, setDate] = useState(() => moment(repayment.repay_date).toDate());
  const [saving, setSaving] = useState(false);
  const account = accounts.find((a) => a._uuid === accountId);

  const submit = async () => {
    if (!hrPays && !accountId) return Notific.warning('payPickAccount');
    const ok = await runSave(() => advanceApi.confirmRepayment(repayment, { ...(hrPays ? {} : { account_id: accountId }), repay_date: moment(date).format('YYYY-MM-DD') }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t('advConfirmRepay')} hint={hrPays ? undefined : t('advConfirmRepayHint')} icon="fa-hand-holding-dollar" saving={saving} onClose={onClose} onSubmit={submit}
      submit={{ label: t('advConfirmRepay'), icon: 'fa-check' }}
    >
      <Form fluid>
        <div className="pay-pay-total">
          <span><small>{t('advRepayAmount')}</small><b>₭ {kip(repayment.amount)}</b></span>
          <em><i className="fa-solid fa-user" /> {who || '—'}{repayment.number ? ` · ${repayment.number}` : ''}</em>
        </div>
        {repayment.note && <p className="acc-bg-note"><i className="fa-solid fa-quote-left" /> {repayment.note}</p>}
        <FormSection title={hrPays ? undefined : t('advToAccount')}>
          {!hrPays && (
            <AdvanceField label={t('advToAccount')} required wide>
              <LakAccountSelect accounts={accounts} value={accountId} onChange={setAccountId} amount={repayment.amount} direction="in" />
            </AdvanceField>
          )}
          <AdvanceField label={t('advRepayDate')} required>
            <DatePicker value={date} onChange={(d) => d && setDate(d)} oneTap format="dd/MM/yyyy" block cleanable={false}
              shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day')}
            />
          </AdvanceField>
        </FormSection>
        {!hrPays && (
          <FormSection title={t('payPosting')}>
            <div className="is-wide pay-posting">
              <span><em className="is-dr">Dr</em> {account?.acountName ?? t('advToAccount')} <b>{kip(repayment.amount)}</b></span>
              <span><em className="is-cr">Cr</em> {t('advPostAccount')} <b>{kip(repayment.amount)}</b></span>
            </div>
          </FormSection>
        )}
      </Form>
    </SettingModal>
  );
};
