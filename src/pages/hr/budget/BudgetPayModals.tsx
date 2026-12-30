import { useState } from 'react';
import { DatePicker, Form } from 'rsuite';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { getErrorMessage } from '../../../utils/useCRUD';
import { canCreate } from '../../../utils/localStorage';
import { Notific } from '../../../utils/Notification';
import { ChoiceTiles, FormSection, SettingModal } from '../../account/setting/settingKit';
import { useHrPays } from '../../account/accountMenus';
import ExpenseSubPicker, { type SubPick } from '../../account/journal/ExpenseSubPicker';
import { AdvanceField } from '../payroll/advanceKit';
import { PayAccountSelect, usePayAccounts } from '../payroll/PayAccountSelect';
import { payAmount } from '../payroll/payrollApi';
import { budgetMoney, day, staffStep, type BudgetRequestRow, type StaffStep } from './budgetRequestApi';
import { SettleSummary } from './budgetRequestKit';

type ModalProps = { row: BudgetRequestRow; onClose: () => void; onSaved: () => void };

const pickOf = (row: BudgetRequestRow): SubPick => ({ category_id: row.sub?.category_id ?? null, sub_category_id: row.sub?._uuid ?? null });

const useStep = ({ row, onClose, onSaved }: ModalProps) => {
  const [saving, setSaving] = useState(false);
  const run = async (step: StaffStep, body: object) => {
    try {
      setSaving(true);
      const res = await staffStep(step, row, body);
      Notific.success(res.message);
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return { saving, run };
};

const PayDate = ({ label, value, onChange, from }: { label: string; value: Date; onChange: (date: Date) => void; from?: string | null }) => (
  <AdvanceField label={label} required>
    <DatePicker value={value} onChange={(d) => d && onChange(d)} oneTap format="dd/MM/yyyy" block cleanable={false}
      shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day') || (!!from && moment(d).isBefore(from, 'day'))}
    />
  </AdvanceField>
);

type PayTo = 'requester' | 'shop';

/**
 * ຈ່າຍເງິນຕາມໃບທີ່ອະນຸມັດ — ມອບໃຫ້ຜູ້ສະເໜີ (ໃຊ້ແລ້ວຕ້ອງສະຫຼຸບ; ບັນຊີ: ໜີ້ ເງິນລ່ວງໜ້າພະນັກງານ, ຍັງບໍ່ແມ່ນລາຍຈ່າຍ)
 * ຫຼື ຈ່າຍໃຫ້ຮ້ານໂດຍກົງ (ບັນຊີ = ໄປຟອມບັນທຶກລາຍຈ່າຍ onShop; ບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ = HR ໝາຍວ່າຈ່າຍແລ້ວ, ຈົບເລີຍ)
 */
export const BudgetPayModal = ({ onShop, ...props }: ModalProps & { onShop: () => void }) => {
  const t = useT();
  const { row } = props;
  const hrPays = useHrPays();
  const { saving, run } = useStep(props);
  const [to, setTo] = useState<PayTo>('requester');
  const accounts = usePayAccounts(row.currency, !hrPays);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [sub, setSub] = useState<SubPick>(() => pickOf(row));
  const [date, setDate] = useState(new Date());
  const account = accounts.find((a) => a._uuid === accountId);
  /** ຕໍ່ໄປທີ່ຟອມບັນທຶກລາຍຈ່າຍ */
  const goExpense = to === 'shop' && !hrPays;

  const submit = () => {
    if (goExpense) {
      props.onClose();
      onShop();
      return undefined;
    }
    if (!hrPays && !accountId) return Notific.warning('payPickAccount');
    if (account && account.balance_treasury < row.amount) return Notific.warning('payNotEnough');
    return run('pay', {
      pay_date: moment(date).format('YYYY-MM-DD'),
      ...(hrPays ? { to_shop: to === 'shop' ? 1 : 0 } : { account_id: accountId, sub_category_id: sub.sub_category_id }),
    });
  };

  return (
    <SettingModal title={t('bgrPay')} hint={`${row.number ?? ''} · ${row.title}`} icon="fa-money-bill-transfer" saving={saving} onClose={props.onClose} onSubmit={submit} className="bgr-pay"
      submit={goExpense ? { label: t('bgrToExpense'), icon: 'fa-arrow-right' } : { label: t('bgrPay'), icon: 'fa-check' }}
    >
      <Form fluid>
        <div className="pay-pay-total">
          <span><small>{t('bgrApprovedAmount')}</small><b>{budgetMoney(row.amount, row)}</b></span>
          <em><i className="fa-solid fa-user" /> {row.employee?.name ?? '—'}</em>
        </div>
        <ChoiceTiles label={t('bgrPayTo')} value={to} onChange={setTo} className="is-wide"
          options={[
            { value: 'requester' as PayTo, label: t('bgrPayRequester'), hint: t('bgrPayRequesterHint'), icon: 'fa-user' },
            // ບັນຊີຈ່າຍໃຫ້ຮ້ານ = ບັນທຶກລາຍຈ່າຍໃໝ່ (ຕ້ອງມີສິດເພີ່ມ)
            ...(hrPays || canCreate ? [{ value: 'shop' as PayTo, label: t('bgrPayShop'), hint: t(hrPays ? 'bgrPayShopHrHint' : 'bgrPayShopHint'), icon: 'fa-store' }] : []),
          ]}
        />
        {!goExpense && (
          <FormSection title={hrPays ? undefined : t('payFromAccount')}>
            {!hrPays && (
              <AdvanceField label={`${t('payAccount')} (${row.currency.code})`} required wide>
                <PayAccountSelect accounts={accounts} value={accountId} onChange={setAccountId} amount={row.amount} currency={row.currency} />
              </AdvanceField>
            )}
            <PayDate label={t('payDate')} value={date} onChange={setDate} />
          </FormSection>
        )}
        {!goExpense && !hrPays && (
          <>
            <ExpenseSubPicker value={sub} onChange={setSub} label={t('bgrPayItem')} required={false} />
            <FormSection title={t('payPosting')}>
              <div className="is-wide pay-posting">
                <span><em className="is-dr">Dr</em> {t('advPostAccount')} <b>{payAmount(row.amount, { decimals: row.amount_decimals })}</b></span>
                <span><em className="is-cr">Cr</em> {account?.acountName ?? t('payAccount')} <b>{payAmount(row.amount, { decimals: row.amount_decimals })}</b></span>
              </div>
              <p className="is-wide bgr-tip"><i className="fa-solid fa-circle-info" /> {t('bgrNotExpenseYet')}</p>
            </FormSection>
          </>
        )}
      </Form>
    </SettingModal>
  );
};

/**
 * ຢືນຢັນການສະຫຼຸບ — ກວດໃບບິນແລ້ວ: ບັນທຶກລາຍຈ່າຍ = ໃຊ້ຈິງ, ຮັບເງິນເຫຼືອເຂົ້າບັນຊີ / ຈ່າຍເພີ່ມ, ລ້າງເງິນລ່ວງໜ້າ → ໃບຈົບ.
 * ໃບທີ່ຈ່າຍຕອນບໍລິສັດຍັງບໍ່ມີໂມດູນບັນຊີ (ບໍ່ມີ account_id) = ຢືນຢັນຢ່າງດຽວ ບໍ່ມີການລົງບັນຊີ
 */
export const BudgetConfirmModal = (props: ModalProps) => {
  const t = useT();
  const { row } = props;
  const { saving, run } = useStep(props);
  const inBooks = !!row.account_id;
  const left = row.left ?? 0;
  const actual = row.actual ?? 0;
  const accounts = usePayAccounts(row.currency, inBooks && !!left);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [sub, setSub] = useState<SubPick>(() => pickOf(row));
  const [date, setDate] = useState(new Date());
  const picked = accountId ?? (accounts.some((a) => a._uuid === row.account_id) ? row.account_id : null);
  const account = accounts.find((a) => a._uuid === picked);
  const amount = (value: number) => payAmount(value, { decimals: row.amount_decimals });

  const submit = () => {
    if (inBooks && actual > 0 && !sub.sub_category_id) return Notific.warning('bgrPickItem');
    if (inBooks && left && !picked) return Notific.warning('payPickAccount');
    if (account && left < 0 && account.balance_treasury < -left) return Notific.warning('payNotEnough');
    return run('settle/confirm', {
      confirm_date: moment(date).format('YYYY-MM-DD'),
      ...(inBooks ? { sub_category_id: sub.sub_category_id, account_id: left ? picked : null } : {}),
    });
  };

  return (
    <SettingModal title={t('bgrConfirm')} hint={`${row.number ?? ''} · ${row.title}`} icon="fa-clipboard-check" saving={saving} onClose={props.onClose} onSubmit={submit} className="bgr-pay"
      submit={{ label: t('bgrConfirm'), icon: 'fa-check' }}
    >
      <Form fluid>
        <SettleSummary row={row} />
        {inBooks && actual > 0 && <ExpenseSubPicker value={sub} onChange={setSub} label={t('bgrConfirmItem')} />}
        <FormSection title={inBooks && left ? t(left > 0 ? 'bgrBackInto' : 'bgrPayMoreFrom') : undefined}>
          {inBooks && !!left && (
            <AdvanceField label={`${t('payAccount')} (${row.currency.code})`} required wide>
              <PayAccountSelect accounts={accounts} value={picked} onChange={setAccountId} amount={Math.abs(left)} currency={row.currency} direction={left > 0 ? 'in' : 'out'} />
            </AdvanceField>
          )}
          <PayDate label={t('bgrConfirmDate')} value={date} onChange={setDate} from={row.pay_date} />
          {row.pay_date && <AdvanceField label={t('payDate')}><div className="my-readonly">{day(row.pay_date)}</div></AdvanceField>}
        </FormSection>
        {inBooks && (
          <FormSection title={t('payPosting')}>
            <div className="is-wide pay-posting">
              {actual > 0 && <span><em className="is-dr">Dr</em> {t('bgrPostExpense')} <b>{amount(actual)}</b></span>}
              {left > 0 && <span><em className="is-dr">Dr</em> {account?.acountName ?? t('payAccount')} <b>{amount(left)}</b></span>}
              <span><em className="is-cr">Cr</em> {t('advPostAccount')} <b>{amount(row.paid_amount ?? 0)}</b></span>
              {left < 0 && <span><em className="is-cr">Cr</em> {account?.acountName ?? t('payAccount')} <b>{amount(-left)}</b></span>}
            </div>
          </FormSection>
        )}
      </Form>
    </SettingModal>
  );
};
