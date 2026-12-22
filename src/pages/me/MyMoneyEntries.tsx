import { useEffect, useMemo, useState } from 'react';
import { Loader, SelectPicker } from 'rsuite';
import moment from 'moment';
import { getApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { toPeriod } from '../hr/attendance/attendanceApi';
import { MonthStepper } from '../hr/attendance/attendanceKit';
import type { MyIntent } from './meApi';
import {
  EntryRow, MoneyEmpty, MoneyTotalsStrip, dayText, groupByDay, useMoneyData,
  type MoneyAccount, type MoneyEntriesData, type MoneyEntry, type MoneyEntryKind,
} from './moneyKit';
import { useMoneyActions } from './moneyForms';

type KindFilter = 'all' | MoneyEntryKind;
const KINDS: { key: KindFilter; label: string }[] = [
  { key: 'all', label: 'all' },
  { key: 'expense', label: 'mnyExpense' },
  { key: 'income', label: 'mnyIncome' },
  { key: 'transfer', label: 'mnyTransfer' },
];

/**
 * ລາຍຮັບ-ລາຍຈ່າຍຂອງຂ້ອຍ → ລາຍການ: ເດືອນທີ່ເລືອກ, ກັ່ນຕາມປະເພດ / ບັນຊີ (ບັນຊີ = ລວມການໂອນເຂົ້າ), ຈັດກຸ່ມຕາມມື້;
 * ກົດລາຍການ = ລາຍລະອຽດ + ຮູບໃບບິນ (ແກ້ໄຂ / ລຶບ). ບັນທຶກລາຍການ = ໃຊ້ປະເພດ ແລະ ບັນຊີທີ່ກັ່ນຢູ່ເປັນຄ່າເລີ່ມຕົ້ນ.
 * intent { action: 'open', id } = ເປີດມາພ້ອມກັ່ນບັນຊີນັ້ນ (ຈາກພາບລວມ), { action: 'new' } = ເປີດຟອມບັນທຶກ
 */
const MyMoneyEntries = ({ intent, onIntentDone }: { intent: MyIntent | null; onIntentDone: () => void }) => {
  const t = useT();
  const [period, setPeriod] = useState(toPeriod(new Date()));
  const [kind, setKind] = useState<KindFilter>('all');
  const [accountId, setAccountId] = useState<number | null>(null);
  const [wantsNew, setWantsNew] = useState(false);
  const [more, setMore] = useState<{ rows: MoneyEntry[]; has_more: boolean } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (intent?.action === 'open') {
      setAccountId(intent.id);
      setKind('all');
    } else if (intent?.action === 'new') {
      setWantsNew(true);
    } else {
      return;
    }
    onIntentDone();
  }, [intent, onIntentDone]);

  const { data: accountData } = useMoneyData<{ data: MoneyAccount[] }>('/money/me/accounts');
  const money = useMoneyActions(accountData?.data);
  const add = () => money.addEntry(kind === 'all' ? 'expense' : kind, accountId);
  // ເປີດຟອມຈາກ intent ເມື່ອບັນຊີໂຫຼດແລ້ວ
  useEffect(() => {
    if (!wantsNew || !accountData) return;
    setWantsNew(false);
    add();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsNew, accountData]);
  const params = useMemo(() => {
    const start = moment(`${period}-01`);
    return {
      from: start.format('YYYY-MM-DD'),
      to: start.clone().endOf('month').format('YYYY-MM-DD'),
      kind,
      ...(accountId ? { account_id: accountId } : {}),
    };
  }, [period, kind, accountId]);
  const { data, loading, reload } = useMoneyData<MoneyEntriesData>('/money/me/entries', params);
  useEffect(() => setMore(null), [data]);

  const rows = useMemo(() => [...(data?.data ?? []), ...(more?.rows ?? [])], [data, more]);
  const hasMore = more ? more.has_more : !!data?.has_more;
  const days = useMemo(() => groupByDay(rows), [rows]);

  const loadMore = async () => {
    try {
      setLoadingMore(true);
      const res = await getApi('/money/me/entries', { params: { ...params, offset: rows.length } });
      const next = res.data as MoneyEntriesData;
      setMore((prev) => ({ rows: [...(prev?.rows ?? []), ...next.data], has_more: next.has_more }));
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  };

  // ບັນຊີທີ່ລຶບແລ້ວ ບໍ່ຢູ່ໃນລາຍຊື່ — ເປີດມາຈາກບັນຊີທີ່ບໍ່ມີແລ້ວ = ລ້າງການກັ່ນ
  const accounts = accountData?.data ?? [];
  const accountOptions = accounts.map((a) => ({ value: a._uuid, label: `${a.name} (${a.currency})` }));

  return (
    <div className="acc-rp att-page my-page my-money">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <MonthStepper period={period} onChange={setPeriod} />
          <div className="acc-type-segment" role="tablist">
            {KINDS.map((k) => (
              <button key={k.key} type="button" role="tab" aria-selected={kind === k.key} className={kind === k.key ? 'is-active' : ''} onClick={() => setKind(k.key)}>
                {t(k.label)}
              </button>
            ))}
          </div>
          <SelectPicker size="md" className="my-money-account-pick" data={accountOptions} value={accountId} onChange={(v) => setAccountId(v ?? null)}
            placeholder={t('mnyAllAccounts')} searchable={accountOptions.length > 8}
          />
          <div className="acc-rp-actions">
            <button type="button" className="acc-rp-btn" onClick={reload} disabled={loading} aria-label={t('reload')} title={t('reload')}><i className="fa-solid fa-rotate-right" /></button>
            <button type="button" className="acc-rp-btn is-primary" onClick={add} disabled={!accountData}><i className="fa-solid fa-plus" /> {t('mnyNewEntry')}</button>
          </div>
        </div>
      </div>

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <div className={loading ? 'is-refreshing' : ''}>
          <MoneyTotalsStrip totals={data.totals} />
          {!rows.length ? (
            <MoneyEmpty text={t('mnyNoEntries')} action={<button type="button" className="acc-rp-btn is-primary" onClick={add}><i className="fa-solid fa-plus" /> {t('mnyNewEntry')}</button>} />
          ) : (
            <div className="my-money-days">
              {days.map((d) => (
                <section key={d.date} className="my-money-day">
                  <header>
                    <b>{dayText(d.date, t)}</b>
                    {d.date === data.today && <span className="acs-chip is-emerald">{t('myToday')}</span>}
                    <small>{d.entries.length} {t('mnyEntriesUnit')}</small>
                  </header>
                  <div className="my-money-list">
                    {d.entries.map((e) => <EntryRow key={e._uuid} entry={e} onOpen={money.openEntry} />)}
                  </div>
                </section>
              ))}
              {hasMore && (
                <button type="button" className="acc-rp-btn my-money-load" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? <Loader size="xs" /> : <i className="fa-solid fa-angles-down" />} {t('mnyLoadMore')}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {money.forms}
    </div>
  );
};

export default MyMoneyEntries;
