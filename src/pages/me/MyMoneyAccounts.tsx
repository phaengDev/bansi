import { Loader } from 'rsuite';
import { useT } from '../../context/LanguageContext';
import type { MyOpen } from './meApi';
import { ACCOUNT_KIND_LABELS, AccountIcon, CURRENCY_LABEL, CURRENCY_ORDER, MoneyEmpty, moneyText, useMoneyData, type MoneyAccount } from './moneyKit';
import { useMoneyActions } from './moneyForms';

/**
 * ລາຍຮັບ-ລາຍຈ່າຍຂອງຂ້ອຍ → ບັນຊີ: ທຸກບັນຊີແຍກຕາມສະກຸນ (ຍອດລວມ + ແຕ່ລະບັນຊີ) — ເພີ່ມ / ແກ້ໄຂ / ລຶບ ບັນຊີ,
 * ລົງລາຍການຂອງບັນຊີນັ້ນ, ກົດຊື່ = ລາຍການຂອງບັນຊີ
 */
const MyMoneyAccounts = ({ onOpen }: { onOpen: MyOpen }) => {
  const t = useT();
  const { data, loading, reload } = useMoneyData<{ data: MoneyAccount[] }>('/money/me/accounts');
  const accounts = data?.data;
  const money = useMoneyActions(accounts);

  const groups = CURRENCY_ORDER.map((c) => ({ currency: c, rows: (accounts ?? []).filter((a) => a.currency === c) })).filter((g) => g.rows.length);

  return (
    <div className="acc-rp att-page my-page my-money">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <span className="my-money-count"><i className="fa-solid fa-building-columns" /> {accounts?.length ?? 0} {t('mnyAccountsUnit')}</span>
          <div className="acc-rp-actions">
            <button type="button" className="acc-rp-btn" onClick={reload} disabled={loading} aria-label={t('reload')} title={t('reload')}><i className="fa-solid fa-rotate-right" /></button>
            <button type="button" className="acc-rp-btn is-primary" onClick={money.addAccount}><i className="fa-solid fa-plus" /> {t('mnyNewAccount')}</button>
          </div>
        </div>
      </div>

      {!accounts ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !accounts.length ? (
        <MoneyEmpty text={t('mnyNoAccounts')} action={<button type="button" className="acc-rp-btn is-primary" onClick={money.addAccount}><i className="fa-solid fa-plus" /> {t('mnyNewAccount')}</button>} />
      ) : (
        <div className={`my-money-account-groups${loading ? ' is-refreshing' : ''}`}>
          {groups.map((g) => (
            <section key={g.currency} className="my-card">
              <header>
                <h3>{t(CURRENCY_LABEL[g.currency])} · {g.rows.length} {t('mnyAccountsUnit')}</h3>
                <b className="my-money-group-total">{moneyText(g.rows.reduce((s, a) => s + a.balance, 0), g.currency)}</b>
              </header>
              <div className="my-money-accounts is-manage">
                {g.rows.map((a) => (
                  <div key={a._uuid} className="my-money-account">
                    <button type="button" className="my-money-account-main" onClick={() => onOpen('moneyEntries', { action: 'open', id: a._uuid })} title={t('mnyAccountEntries')}>
                      <AccountIcon kind={a.kind} logo={a.bank?.logo} />
                      <span className="my-money-account-text">
                        <b>{a.name}</b>
                        <small>{[a.bank?.abbr ?? t(ACCOUNT_KIND_LABELS[a.kind]), a.account_no, `${t('mnyOpening')} ${moneyText(a.opening_balance, a.currency)}`].filter(Boolean).join(' · ')}</small>
                      </span>
                      <b className={a.balance < 0 ? 'is-expense' : ''}>{moneyText(a.balance, a.currency)}</b>
                    </button>
                    <span className="my-money-account-tools">
                      <button type="button" className="acc-rp-btn" onClick={() => money.addEntry('expense', a._uuid)} title={t('mnyNewEntry')} aria-label={t('mnyNewEntry')}><i className="fa-solid fa-plus" /></button>
                      <button type="button" className="acc-rp-btn" onClick={() => money.editAccount(a)} title={t('mnyEditAccount')} aria-label={t('mnyEditAccount')}><i className="fa-solid fa-pen" /></button>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {money.forms}
    </div>
  );
};

export default MyMoneyAccounts;
