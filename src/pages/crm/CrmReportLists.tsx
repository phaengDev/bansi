import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { CountUp } from '../account/journal/OverviewCharts';
import { ActivityClock, Money, PersonAvatar, StageBadge } from './crmKit';
import { amountIn } from './CrmReportCharts';
import {
  ACTIVITY_KINDS, USER_KINDS, personName, quoteMoney, sumByCurrency,
  type CrmSummary, type ExpiringQuote, type LeaderRow, type QuietQuote, type Quote,
} from './crmApi';

/** ລາຍຊື່ຂອງແທັບ ລາຍງານການຂາຍ: ອັນດັບນັກຂາຍ (ແທ່ນ 3 ອັນດັບ), ຕ້ອງເອົາໃຈໃສ່ (ນັດ / ງຽບ / ໃກ້ໝົດອາຍຸ), ແຖບຂ້າງ ລາຍຊື່ໃບ (ກົດຕົວເລກ) */

const order = (i: number): CSSProperties => ({ '--i': i } as CSSProperties);
export type DrawerSection = { label: string; ids: number[] };
export type DrawerState = { title: string; sections: DrawerSection[] };

const winRate = (won: number, lost: number) => (won + lost ? `${Math.round((won * 100) / (won + lost))}%` : '—');

/** ອັນດັບ: ມູນຄ່າປິດໄດ້ (ສະກຸນທີ່ເລືອກ) → ຈຳນວນປິດໄດ້ → ການຕິດຕາມ → ໃບທີ່ເປີດຢູ່ */
const rankLeaders = (rows: LeaderRow[], currency: string) => rows
  .filter((r) => r.owner && (r.won.count || r.open.count || r.lost.count || r.activity_total))
  .sort((a, b) => amountIn(b.won, currency) - amountIn(a.won, currency) || b.won.count - a.won.count
    || b.activity_total - a.activity_total || b.open.count - a.open.count);

const sectionsOf = (r: LeaderRow, t: (key: string) => string): DrawerSection[] => [
  { label: t('crmStatusWon'), ids: r.won.ids },
  { label: t('crmFilterOpen'), ids: r.open.ids },
  { label: t('crmStatusLost'), ids: r.lost.ids },
];

/** ການຕິດຕາມແຍກປະເພດ (ໄອຄອນ + ຈຳນວນ) */
const KindCounts = ({ kinds }: { kinds: Record<string, number> }) => {
  const t = useT();
  return (
    <span className="crm-kinds">
      {USER_KINDS.filter((k) => kinds[k]).map((k) => (
        <small key={k} title={t(ACTIVITY_KINDS[k].label)}><i className={`fa-solid ${ACTIVITY_KINDS[k].icon}`} /> {kinds[k]}</small>
      ))}
    </span>
  );
};

/** ອັນດັບນັກຂາຍ — 3 ອັນດັບທຳອິດຢືນເທິງແທ່ນ (ທີ 1 ຢູ່ກາງ ສູງສຸດ + ມົງກຸດ), ຄົນອື່ນເປັນລາຍການລຸ່ມ */
export const Leaders = ({ rows, currency, curLabel, onPick }: {
  rows: LeaderRow[];
  currency: string;
  curLabel: string;
  onPick: (state: DrawerState) => void;
}) => {
  const t = useT();
  const ranked = rankLeaders(rows, currency);
  if (!ranked.length) return <p className="crm-empty-line"><i className="fa-solid fa-trophy" /> {t('crmLeadersEmpty')}</p>;
  const podium = ranked.slice(0, 3);
  // ລຽງເທິງແທ່ນ: ທີ 2 · ທີ 1 · ທີ 3
  const stand = podium.length === 1 ? [0] : podium.length === 2 ? [1, 0] : [1, 0, 2];
  const pick = (r: LeaderRow) => onPick({ title: personName(r.owner), sections: sectionsOf(r, t) });
  return (
    <div className="crm-leaders">
      <ol className="crm-podium">
        {stand.map((rank) => {
          const r = podium[rank];
          const won = amountIn(r.won, currency);
          return (
            <li key={r.owner?.employee_id ?? rank} className={`is-${rank + 1}`} style={order(2 - rank)}>
              <button type="button" onClick={() => pick(r)} aria-label={`${rank + 1}. ${personName(r.owner)}`}>
                <span className="crm-podium-face">
                  {rank === 0 && <i className="fa-solid fa-crown crm-podium-crown" aria-hidden />}
                  <PersonAvatar person={r.owner} size="md" />
                </span>
                <b className="crm-podium-name" title={personName(r.owner)}>{personName(r.owner)}</b>
                {won > 0 && <span className="crm-podium-value"><CountUp value={won} /> <small>{curLabel}</small></span>}
                <small className="crm-podium-sub">{t('crmStatusWon')} {r.won.count} · {t('crmActivitiesN').replace('{n}', String(r.activity_total))}</small>
                <span className="crm-podium-block"><span>{rank + 1}</span></span>
              </button>
            </li>
          );
        })}
      </ol>
      <table className="crm-mini-table crm-leader-table">
        <thead>
          <tr><th>#</th><th>{t('crmOwner')}</th><th>{t('crmStatusWon')}</th><th>{t('crmFilterOpen')}</th><th>{t('crmKpiWinRate')}</th><th>{t('crmFollowUps')}</th></tr>
        </thead>
        <tbody>
          {ranked.map((r, i) => (
            <tr key={r.owner?.employee_id ?? i} tabIndex={0} onClick={() => pick(r)} onKeyDown={(e) => e.key === 'Enter' && pick(r)}>
              <td><span className={`crm-rank is-${i + 1}`}>{i < 3 ? <i className="fa-solid fa-medal" /> : i + 1}</span></td>
              <td><span className="crm-leader-who"><PersonAvatar person={r.owner} /> {personName(r.owner)}</span></td>
              <td>{r.won.count ? <>{amountIn(r.won, currency) ? quoteMoney(amountIn(r.won, currency)) : '—'} <small>({r.won.count})</small></> : '—'}</td>
              <td>{r.open.count}</td>
              <td>{winRate(r.won.count, r.lost.count)}</td>
              <td><b>{r.activity_total}</b> <KindCounts kinds={r.activities} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

type AttentionTab = 'due' | 'silent' | 'expiring';

/** ແຖວຂອງໃບ (ກົດ = ເປີດໃບ, ປຸ່ມໂທ = ບັນທຶກການຕິດຕາມ) */
const QuoteLine = ({ q, badge, onOpen, onLog, currencyName }: {
  q: Quote;
  badge: ReactNode;
  onOpen: (id: number) => void;
  onLog?: (q: Quote) => void;
  currencyName: string;
}) => {
  const t = useT();
  return (
    <li>
      <button type="button" className="crm-att-open" onClick={() => onOpen(q._uuid)}>
        {badge}
        <span><b>{q.partner?.name}</b><small>{q.quote_no} · {q.title}</small></span>
        <Money value={q.total} currency={q.currency?.name ?? currencyName} />
        <PersonAvatar person={q.owner} />
      </button>
      {onLog && (
        <button type="button" className="crm-att-log" onClick={() => onLog(q)} title={t('crmLogFollowUp')} aria-label={`${t('crmLogFollowUp')} · ${q.quote_no}`}>
          <i className="fa-solid fa-phone-volume" />
        </button>
      )}
    </li>
  );
};

const expiryText = (q: ExpiringQuote, t: (key: string) => string) =>
  (q.days_left < 0 ? t('crmExpired').replace('{n}', String(-q.days_left)) : q.days_left === 0 ? t('crmExpiresToday') : t('crmExpiresIn').replace('{n}', String(q.days_left)));

/** ຕ້ອງເອົາໃຈໃສ່: ນັດຕິດຕາມ 7 ມື້ / ໃບທີ່ງຽບ / ໃກ້ໝົດອາຍຸ — ເປີດແທັບທຳອິດທີ່ມີໃບ */
export const Attention = ({ summary, onOpen, onLog, currencyName }: {
  summary: Pick<CrmSummary, 'due' | 'silent' | 'expiring'>;
  onOpen: (id: number) => void;
  onLog: (q: Quote) => void;
  currencyName: (id: string) => string;
}) => {
  const t = useT();
  const lists: Record<AttentionTab, Quote[]> = { due: summary.due, silent: summary.silent, expiring: summary.expiring };
  const tabs: { key: AttentionTab; label: string; icon: string; hint: string; empty: string }[] = [
    { key: 'due', label: 'crmTabDue', icon: 'fa-bell', hint: 'crmDueHint', empty: 'crmNothingDue' },
    { key: 'silent', label: 'crmTabSilent', icon: 'fa-volume-xmark', hint: 'crmSilentHint', empty: 'crmNothingSilent' },
    { key: 'expiring', label: 'crmTabExpiring', icon: 'fa-hourglass-half', hint: 'crmExpiringHint', empty: 'crmNothingExpiring' },
  ];
  const [tab, setTab] = useState<AttentionTab | null>(null);
  const current = tab ?? tabs.find((x) => lists[x.key].length)?.key ?? 'due';
  const info = tabs.find((x) => x.key === current)!;
  const list = lists[current];
  const cur = (q: Quote) => currencyName(String(q.currency_id ?? ''));
  return (
    <>
      <header>
        <b><i className="fa-solid fa-triangle-exclamation" /> {t('crmAttention')}</b>
        <span className="acc-type-segment crm-mini-switch crm-att-tabs" role="tablist" aria-label={t('crmAttention')}>
          {tabs.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={current === x.key} className={current === x.key ? 'is-active' : ''} onClick={() => setTab(x.key)}>
              <i className={`fa-solid ${x.icon}`} /> {t(x.label)} {lists[x.key].length > 0 && <em className={`crm-att-count is-${x.key}`}>{lists[x.key].length}</em>}
            </button>
          ))}
        </span>
      </header>
      <p className="crm-att-hint">{t(info.hint)}</p>
      {list.length ? (
        <ul className="crm-att-list" key={current}>
          {current === 'due' && summary.due.map((q) => (
            <QuoteLine key={q._uuid} q={q} onOpen={onOpen} onLog={onLog} currencyName={cur(q)} badge={<ActivityClock quote={q} withDate />} />
          ))}
          {current === 'silent' && summary.silent.map((q: QuietQuote) => (
            <QuoteLine key={q._uuid} q={q} onOpen={onOpen} onLog={onLog} currencyName={cur(q)}
              badge={<span className={`crm-att-badge ${q.silent_days >= 30 ? 'is-bad' : 'is-warn'}`}><i className="fa-solid fa-volume-xmark" /> {t('crmSilentDays').replace('{n}', String(q.silent_days))}</span>}
            />
          ))}
          {current === 'expiring' && summary.expiring.map((q: ExpiringQuote) => (
            <QuoteLine key={q._uuid} q={q} onOpen={onOpen} onLog={onLog} currencyName={cur(q)}
              badge={<span className={`crm-att-badge ${q.days_left < 0 ? 'is-bad' : 'is-warn'}`}><i className="fa-solid fa-hourglass-half" /> {expiryText(q, t)}</span>}
            />
          ))}
        </ul>
      ) : <p className="crm-empty-line crm-att-empty"><i className="fa-solid fa-mug-hot" /> {t(info.empty)}</p>}
    </>
  );
};

/** ແຖບຂ້າງ: ລາຍຊື່ໃບຂອງຕົວເລກທີ່ກົດ (ຈາກລາຍການທີ່ໜ້າຕ່າງໂຫຼດໄວ້ແລ້ວ) — ກົດໃບ = ເປີດ, Esc / ກົດນອກ = ປິດ */
export const QuoteDrawer = ({ state, quotes, onOpen, onClose }: {
  state: DrawerState;
  quotes: Quote[];
  onOpen: (id: number) => void;
  onClose: () => void;
}) => {
  const t = useT();
  const byId = useMemo(() => new Map(quotes.map((q) => [q._uuid, q])), [quotes]);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // ບໍ່ເລື່ອນໜ້າ — ແຖບຍັງເລື່ອນເຂົ້າຢູ່ (ຢູ່ນອກຂອບ) ຕອນ focus
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const sections = state.sections
    .map((s) => ({ ...s, rows: s.ids.map((id) => byId.get(id)).filter((q): q is Quote => !!q) }))
    .filter((s) => s.rows.length);
  const all = sections.flatMap((s) => s.rows);
  return (
    <div className="crm-drawer-layer">
      <button type="button" className="crm-drawer-backdrop" aria-label={t('close')} tabIndex={-1} onClick={onClose} />
      <aside className="crm-drawer" role="dialog" aria-modal="true" aria-label={state.title}>
        <header>
          <span>
            <b>{state.title}</b>
            <small>{all.length} {t('crmQuotesUnit')}{all.length > 0 && ` · ${sumByCurrency(all).map(([cur, sum]) => quoteMoney(sum, cur)).join(' · ')}`}</small>
          </span>
          <button ref={closeRef} type="button" className="crm-icon-btn" onClick={onClose} aria-label={t('close')}><i className="fa-solid fa-xmark" /></button>
        </header>
        <div className="crm-drawer-body">
          {sections.length ? sections.map((s) => (
            <section key={s.label}>
              {sections.length > 1 && <h5>{s.label} <small>{s.rows.length}</small></h5>}
              <ul>
                {s.rows.map((q, i) => (
                  <li key={q._uuid} style={order(i)}>
                    <button type="button" onClick={() => onOpen(q._uuid)}>
                      <span className="crm-drawer-top">
                        <b>{q.partner?.name ?? '—'}</b>
                        <Money value={q.total} currency={q.currency?.name ?? 'LAK'} />
                      </span>
                      <small>{q.quote_no} · {q.title}</small>
                      <span className="crm-drawer-meta">
                        <StageBadge status={q.status} stage={q.stage} />
                        <small>{moment(q.quote_date).format('DD/MM/YYYY')}</small>
                        <PersonAvatar person={q.owner} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )) : <p className="crm-empty-line">{t('crmDrawerEmpty')}</p>}
        </div>
      </aside>
    </div>
  );
};
