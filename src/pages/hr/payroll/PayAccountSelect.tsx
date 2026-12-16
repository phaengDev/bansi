import { useEffect, useState } from 'react';
import { SelectPicker } from 'rsuite';
import { getApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { KIP, type PayCurrency } from './payrollApi';

export type CashAccount = {
  _uuid: number;
  account_code?: string | null;
  acountName: string;
  acount_number?: string | null;
  balance_treasury: number;
  banks?: { abbr?: string; url?: string | null } | null;
  treasury?: { currency?: { name?: string } | null } | null;
};

/**
 * ບັນຊີເງິນຄັງສະກຸນຂອງເອກະສານ (ໃບເງິນເດືອນ / ເງິນເບີກ — ກີບ ຫຼື ສະກຸນເງິນເດືອນທີ່ບໍລິສັດຕັ້ງ): ຈ່າຍ / ຮັບໄດ້ສະເພາະສະກຸນນີ້
 * (backend ກວດຊ້ຳ); enabled = false ບໍ່ໂຫຼດ
 */
export const usePayAccounts = (currency: Pick<PayCurrency, 'code'> | null | undefined, enabled = true) => {
  const code = (currency?.code || KIP.code).toUpperCase();
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  useEffect(() => {
    if (!enabled) return;
    getApi('/treasury-account/option')
      .then((res) => setAccounts((res.data?.data ?? [])
        .filter((a: CashAccount) => String(a.treasury?.currency?.name ?? '').toUpperCase() === code)
        .map((a: CashAccount) => ({ ...a, balance_treasury: Number(a.balance_treasury) || 0 }))))
      .catch((error) => Notific.error(getErrorMessage(error)));
  }, [enabled, code]);
  return accounts;
};

/**
 * ເລືອກບັນຊີສະກຸນຂອງເອກະສານ — ບໍ່ສະແດງຍອດເງິນຂອງບັນຊີ (ຄືກັບຟອມລາຍຈ່າຍ); direction out = ເງິນອອກ: ເຕືອນເມື່ອຍອດບໍ່ພໍ
 * (backend ກວດຊ້ຳ), in = ເງິນເຂົ້າ
 */
export const PayAccountSelect = ({ accounts, value, onChange, amount, currency, direction = 'out' }: {
  accounts: CashAccount[];
  value: number | null;
  onChange: (id: number | null) => void;
  amount: number;
  currency?: Pick<PayCurrency, 'code'> | null;
  direction?: 'in' | 'out';
}) => {
  const t = useT();
  const options = accounts.map((a) => ({
    value: a._uuid,
    label: [a.account_code, a.banks?.abbr, a.acountName, a.acount_number].filter(Boolean).join(' · '),
  }));
  const account = accounts.find((a) => a._uuid === value);
  const short = direction === 'out' && !!account && account.balance_treasury < amount;
  return (
    <>
      <SelectPicker block data={options} value={value} onChange={onChange} searchable={options.length > 6} cleanable={false}
        placeholder={accounts.length ? t('select') : `${t('payNoAccountIn')} ${currency?.code || KIP.code}`} popupClassName="acc-book-menu"
      />
      {short && <small className="pay-field-hint is-bad"><i className="fa-solid fa-triangle-exclamation" /> {t('payNotEnough')}</small>}
    </>
  );
};
