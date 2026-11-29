import { useMemo, useState } from 'react';
import { Form, Schema } from 'rsuite';
import { useT } from '../../context/LanguageContext';
import { putApi } from '../../utils/configApi';
import { Notific } from '../../utils/Notification';
import { useBanks } from '../../utils/selectOption';
import { ChoiceTiles, FormStep, SettingModal } from '../account/setting/settingKit';
import { runSave } from '../account/setting/settingApi';
import { BANK_ACCOUNT_NO, BankAccountFields, withBankCleared } from '../hr/hrKit';
import { REPAY_AUTO_DEBIT, REPAY_BANK, REPAY_MODES, REPAY_SELF, type Repayment } from './creditApi';

const { StringType } = Schema.Types;

type RepayBank = { _uuid: number; abbr: string; name_la: string } | null | undefined;

/** ຄ່າເລີ່ມຕົ້ນຂອງຟອມ (ສັນຍາໃໝ່ = ລູກຄ້າຈ່າຍເອງ ບໍ່ມີບັນຊີ) */
export const repaymentInputs = (r?: Partial<Repayment> | null) => ({
  repay_mode: Number(r?.repay_mode) || REPAY_SELF,
  repay_bank_id: r?.repay_bank_id ?? null,
  repay_account_no: r?.repay_account_no ?? '',
  repay_account_name: r?.repay_account_name ?? '',
});

/** ກົດລະບຽບຂອງ Schema (ລວມກັບ model ຂອງຟອມແມ່) */
export const repaymentRules = (t: (key: string) => string) => ({
  repay_account_no: StringType().pattern(BANK_ACCOUNT_NO, t('hrBankAccountNoInvalid')),
});

/** ກວດກ່ອນສົ່ງ: ຕັດບັນຊີອັດຕະໂນມັດຕ້ອງມີບັນຊີ, ເລືອກທະນາຄານແລ້ວຕ້ອງມີເລກບັນຊີ — ຄືນ key ຂອງຂໍ້ຄວາມ ຫຼື null */
export const repaymentProblem = (r: Repayment) => {
  const no = String(r.repay_account_no ?? '').trim();
  if (Number(r.repay_mode) === REPAY_AUTO_DEBIT && !r.repay_bank_id) return 'crRepayNeedAccount';
  if (r.repay_bank_id && !no) return 'hrBankAccountNoRequired';
  if (no && !BANK_ACCOUNT_NO.test(no)) return 'hrBankAccountNoInvalid';
  return null;
};

/** ສິ່ງທີ່ສົ່ງໃຫ້ API (ບໍ່ມີທະນາຄານ = ລ້າງເລກ / ຊື່) */
export const repaymentBody = (r: Repayment) => ({
  repay_mode: r.repay_mode,
  repay_bank_id: r.repay_bank_id || null,
  repay_account_no: r.repay_bank_id ? String(r.repay_account_no ?? '').trim() : '',
  repay_account_name: r.repay_bank_id ? String(r.repay_account_name ?? '').trim() : '',
});

/** ຂໍ້ຄວາມສັ້ນ: ວິທີຊຳລະ · ທະນາຄານ ເລກບັນຊີ · ຊື່ບັນຊີ */
export const repaymentText = (r: Repayment & { repay_bank?: RepayBank }, t: (key: string) => string) =>
  [
    t(Number(r.repay_mode) === REPAY_AUTO_DEBIT ? 'crRepayAutoDebit' : 'crRepaySelf'),
    r.repay_account_no ? [r.repay_bank?.abbr, r.repay_account_no].filter(Boolean).join(' ') : null,
    r.repay_account_name,
  ].filter(Boolean).join(' · ');

/**
 * ວິທີຊຳລະ (ໂອນເອງ / ທະນາຄານຕັດອັດຕະໂນມັດ) + ບັນຊີທະນາຄານຂອງລູກຄ້າ — ຢູ່ໃນ <Form> ຂອງຟອມແມ່ (ປ່ອຍກູ້ / ແກ້ໄຂ).
 * current = ທະນາຄານທີ່ບັນທຶກໄວ້ (ອາດປິດໃຊ້ແລ້ວ ຈຶ່ງບໍ່ຢູ່ໃນລາຍການ)
 */
export const RepaymentFields = ({ value, onMode, current }: { value: Repayment; onMode: (mode: number) => void; current?: RepayBank }) => {
  const t = useT();
  const banks = useBanks();
  const options = useMemo(() => (
    current && !banks.some((b) => b.value === current._uuid)
      ? [{ ...current, value: current._uuid, label: `${current.abbr} ${current.name_la}` }, ...banks]
      : banks
  ), [banks, current]);
  const auto = Number(value.repay_mode) === REPAY_AUTO_DEBIT;
  return (
    <>
      <ChoiceTiles<number> className="is-wide" label={t('crRepayHow')} value={Number(value.repay_mode) || REPAY_SELF} onChange={onMode}
        options={REPAY_MODES.map((m) => ({ value: m.value, label: t(m.label), hint: t(m.hint), icon: m.icon }))}
      />
      <BankAccountFields names={REPAY_BANK} banks={options} bankId={value.repay_bank_id} required={auto}
        placeholder={auto ? t('select') : t('crRepayNoAccount')}
      />
      <p className="is-wide acc-gl-hint">
        <i className={`fa-solid ${auto ? 'fa-building-columns' : 'fa-circle-info'}`} /> {t(auto ? 'crRepayAutoDebitNote' : 'crRepaySelfNote')}
      </p>
    </>
  );
};

/** ແກ້ໄຂວິທີຊຳລະ / ບັນຊີຂອງລູກຄ້າ ໃນສັນຍາ (ບໍ່ກະທົບບັນຊີ) — PUT /credit/contract/:id/repayment */
export const RepaymentForm = ({ contract, onClose, onSaved }: {
  contract: Repayment & { _uuid: number; loan_code: string; repay_bank?: RepayBank; customer?: { full_name?: string | null } | null };
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const [inputs, setInputs] = useState<Repayment>(() => repaymentInputs(contract));
  const [saving, setSaving] = useState(false);
  const model = useMemo(() => Schema.Model<any>(repaymentRules(t)), [t]);
  const submit = async () => {
    const problem = repaymentProblem(inputs);
    if (problem) {
      Notific.warning(t(problem));
      return;
    }
    if (await runSave(() => putApi(`/credit/contract/${contract._uuid}/repayment`, repaymentBody(inputs)), setSaving)) {
      onSaved();
      onClose();
    }
  };
  return (
    <SettingModal title={t('crRepayTitle')} hint={[contract.loan_code, contract.customer?.full_name].filter(Boolean).join(' · ')} icon="fa-building-columns"
      saving={saving} onClose={onClose} onSubmit={submit} className="is-steps" keyboard={false}
    >
      <Form fluid model={model} formValue={inputs} onChange={(next) => setInputs(withBankCleared(next as Repayment, inputs, REPAY_BANK))}>
        <FormStep no={1} done={!repaymentProblem(inputs)} title={t('crRepayTitle')} hint={t('crRepayHint')}>
          <RepaymentFields value={inputs} onMode={(mode) => setInputs({ ...inputs, repay_mode: mode })} current={contract.repay_bank} />
        </FormStep>
      </Form>
    </SettingModal>
  );
};
