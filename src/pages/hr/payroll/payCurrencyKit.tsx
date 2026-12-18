import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { isKip, usePayCurrency, type PayCurrency, type PayCurrencyInfo } from './payrollApi';

/**
 * ສະກຸນເງິນເດືອນລາຍຄົນ — ສ່ວນທີ່ໃຊ້ຮ່ວມ: ໃບເງິນເດືອນ (ເດືອນໜຶ່ງມີຫຼາຍໃບ — 1 ໃບ ຕໍ່ ສະກຸນ), ປະຫວັດການຈ່າຍ,
 * ລາຍລະອຽດພະນັກງານ, ໜ້າ / ຟອມ ເງິນອຸດໜູນ ແລະ ສະຫວັດດີການ
 */

/** ປ້າຍສະກຸນ (LAK / USD / THB) — ສະກຸນອື່ນທີ່ບໍ່ແມ່ນກີບ ເປັນສີຟ້າ */
export const CurrencyChip = ({ currency }: { currency?: Pick<PayCurrency, 'currency_id' | 'code' | 'name_la'> | null }) => (
  <span className={`pay-cur-chip${isKip(currency) ? '' : ' is-foreign'}`} title={currency?.name_la ?? 'ກີບ'}>{currency?.code ?? 'LAK'}</span>
);

/** ສະກຸນດຽວກັນບໍ (ວ່າງ = ກີບ) */
export const sameCurrency = (a?: Pick<PayCurrency, 'currency_id'> | null, b?: Pick<PayCurrency, 'currency_id'> | null) =>
  (a?.currency_id ?? null) === (b?.currency_id ?? null);

/**
 * ໝາຍເຫດໃນຟອມຍອດລາຍຄົນ: ຄົນທີ່ຮັບສະກຸນອື່ນ (ຍອດເປັນສະກຸນນັ້ນ, ບໍ່ໄດ້ເງິນອຸດໜູນຕາມຕຳແໜ່ງ / ກະ)
 * ແລະ ການປ່ຽນສະກຸນທີ່ລໍວັນມີຜົນ (ຍອດທີ່ເລີ່ມແຕ່ມື້ນັ້ນເປັນສະກຸນໃໝ່). ບໍ່ມີທັງສອງ = ບໍ່ສະແດງ
 */
export const PayCurrencyNote = ({ info, className = 'is-wide hr-note' }: { info?: PayCurrencyInfo | null; className?: string }) => {
  const t = useT();
  const company = usePayCurrency();
  const own = !!info?.currency && !sameCurrency(info.currency, company);
  const change = info?.currency_change;
  if (!own && !change) return null;
  return (
    <p className={className}>
      <i className="fa-solid fa-coins" />{' '}
      {own && t('payOwnCurrencyNote').replace('{n}', `${info!.currency!.code} · ${info!.currency!.name_la}`)}
      {own && change && ' '}
      {change && t('payCurrencyChangeNote')
        .replace('{date}', moment(change.effective_date).format('DD/MM/YYYY'))
        .replace(/\{n\}/g, change.currency.code)}
    </p>
  );
};
