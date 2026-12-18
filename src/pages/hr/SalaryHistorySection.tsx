import { useEffect, useState } from 'react';
import moment from 'moment';
import { getApi } from '../../utils/configApi';
import { useT } from '../../context/LanguageContext';
import type { Employee } from './hrApi';
import { payAmount, payMoney, usePayMoney, type PayCurrency } from './payroll/payrollApi';
import { sameCurrency } from './payroll/payCurrencyKit';

/** ທຸກຍອດມີສະກຸນຂອງມັນ (ເງິນເດືອນລາຍຄົນ — ປ່ຽນສະກຸນໄດ້); api ລຸ້ນເກົ່າບໍ່ສົ່ງ = ສະກຸນຂອງຄົນນີ້ */
type SalaryHistory = {
  current: number;
  currency?: PayCurrency;
  /** ຊ່ວງເດືອນທີ່ຈ່າຍເງິນເດືອນພື້ນຖານ (ແລະ ສະກຸນ) ເທົ່າກັນ (ໃໝ່ສຸດກ່ອນ) — ຈາກໃບເງິນເດືອນທີ່ຈ່າຍແລ້ວ */
  periods: { from: string; to: string; basic_salary: number; months: number; currency?: PayCurrency }[];
  /** ການປ່ຽນເງິນເດືອນ / ສະກຸນ ໃນຟອມພະນັກງານ (ປະຫວັດການແກ້ໄຂ) — from/to ວ່າງ = ປ່ຽນແຕ່ສະກຸນ */
  changes: { at: string; user_name: string | null; from: number | null; to: number | null; from_currency?: PayCurrency; to_currency?: PayCurrency }[];
};

const monthText = (period: string) => moment(period, 'YYYY-MM').format('MM/YYYY');

/**
 * ປະຫວັດເງິນເດືອນ (ລາຍລະອຽດພະນັກງານ) — ເງິນເດືອນພື້ນຖານແຕ່ລະຊ່ວງ ຈາກໃບເງິນເດືອນທີ່ຈ່າຍແລ້ວ + ໃຜປ່ຽນ ເມື່ອໃດ.
 * ບໍ່ມີທັງສອງ = ບໍ່ສະແດງ. ໃຊ້ສະເພາະຜູ້ມີສິດເມນູເງິນເດືອນ (ຜູ້ເອີ້ນກວດກ່ອນ — API ກໍ່ກວດ)
 */
const SalaryHistorySection = ({ employee }: { employee: Employee }) => {
  const t = useT();
  const fx = usePayMoney(employee.pay_currency);
  const [data, setData] = useState<SalaryHistory | null>(null);

  useEffect(() => {
    let alive = true;
    getApi(`/employee/salary-history/${btoa(String(employee._uuid))}`)
      .then((res) => alive && setData(res.data?.data ?? null))
      .catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [employee._uuid, employee.basic_salary, employee.currency_id]);

  if (!data || (!data.periods.length && !data.changes.length)) return null;
  const cur = (c?: PayCurrency) => c ?? data.currency ?? fx.cur;
  const same = (a?: PayCurrency, b?: PayCurrency) => sameCurrency(cur(a), cur(b));
  const latest = data.periods[0];
  const nextDiffers = !!latest && (latest.basic_salary !== data.current || !same(latest.currency, data.currency));
  return (
    <section className="hr-profile-block hr-salary-history">
      <header>
        <h6><i className="fa-solid fa-chart-line" /> {t('shTitle')}</h6>
        {nextDiffers && (
          <small className="hr-salary-next"><i className="fa-solid fa-circle-info" /> {t('shNextPay')} {payMoney(data.current, cur(data.currency))}</small>
        )}
      </header>
      {!!data.periods.length && (
        <ol className="hr-salary-periods">
          {data.periods.map((p, i) => {
            // ທຽບກັບຊ່ວງກ່ອນ ສະເພາະສະກຸນດຽວກັນ (ປ່ຽນສະກຸນ = ທຽບບໍ່ໄດ້)
            const before = data.periods[i + 1];
            const diff = before && same(before.currency, p.currency) ? p.basic_salary - before.basic_salary : 0;
            return (
              <li key={p.from}>
                <span className="hr-salary-range">
                  {monthText(p.from)}{p.to !== p.from ? ` – ${monthText(p.to)}` : ''}
                  <small>{p.months} {t('shMonths')}</small>
                </span>
                <b>{payMoney(p.basic_salary, cur(p.currency))}</b>
                {diff !== 0 && (
                  <em className={diff > 0 ? 'is-up' : 'is-down'}>
                    <i className={`fa-solid fa-arrow-${diff > 0 ? 'up' : 'down'}`} /> {payAmount(Math.abs(diff), cur(p.currency))}
                  </em>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {!!data.changes.length && (
        <ul className="hr-salary-changes">
          {data.changes.map((c) => (
            <li key={c.at}>
              <i className="fa-solid fa-pen" />
              <span>{moment(c.at).format('DD/MM/YYYY HH:mm')} · {c.user_name ?? '—'}</span>
              <span className="hr-salary-change">
                {c.from === null || c.to === null
                  ? <>{cur(c.from_currency).code} <i className="fa-solid fa-arrow-right" /> <b>{cur(c.to_currency).code}</b></>
                  : <>{payMoney(c.from, cur(c.from_currency))} <i className="fa-solid fa-arrow-right" /> <b>{payMoney(c.to, cur(c.to_currency))}</b></>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default SalaryHistorySection;
