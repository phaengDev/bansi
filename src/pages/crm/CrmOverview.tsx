import { useMemo, useState, type ReactNode } from 'react';
import { Loader } from 'rsuite';
import { useCurrency } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import { openWindowPage } from '../account/windowMemory';
import { FilterSelect } from '../account/setting/settingKit';
import {
  QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD, QUOTE_STATUS_ORDER, durationText, isOpenQuote, quoteMoney, requestQuote, useCrmProjects, useCrmSummary, useCrmTeams,
  type CrmStage, type Quote, type Scope, type TeamFilter,
} from './crmApi';
import { ActivityClock, Money, PersonAvatar, PersonChip, StageBadge, TeamBadge } from './crmKit';

/** ໜ້າຕ່າງຂອງໂປຣແກຣມ CRM (ShortcutId) — ກົດໃບໃນລາຍງານທີ່ເປີດແຍກ = ໄປເປີດຢູ່ບ່ອນນັ້ນ */
const QUOTES_WINDOW = 'crmQuotes';
/** ຂັ້ນທີ່ນັບເວລາສະເລ່ຍ (ຂັ້ນທີ່ປິດແລ້ວ ໃບຢູ່ຕະຫຼອດໄປ ບໍ່ນັບ) */
const TIMED = [QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD];

const Tile = ({ icon, label, value, sub, tone = '' }: { icon: string; label: string; value: ReactNode; sub?: ReactNode; tone?: string }) => (
  <div className={`crm-tile ${tone}`}>
    <small><i className={`fa-solid ${icon}`} /> {label}</small>
    <b>{value}</b>
    {sub && <em>{sub}</em>}
  </div>
);

/** ແຖວກຣາບແທ່ງນອນ: ຂັ້ນ + ແທ່ງ (ສີດຽວ — ຊື່ຂັ້ນບອກຢູ່ຂ້າງແລ້ວ) + ຄ່າ */
const BarRow = ({ status, stage, share, value, title }: { status: number; stage?: CrmStage | null; share: number; value: ReactNode; title: string }) => (
  <li title={title}>
    <StageBadge status={status} stage={stage} />
    <span className="crm-bar"><i style={{ width: `${share > 0 ? Math.max(1.5, share * 100) : 0}%` }} /></span>
    <b>{value}</b>
  </li>
);

const winRateText = (won: number, lost: number) => (won + lost ? `${Math.round((won * 100) / (won + lost))}%` : '—');

/**
 * ລາຍງານ CRM: ຍອດທີ່ກຳລັງຕິດຕາມ, ຕ້ອງຕິດຕາມ, ປິດໄດ້ + ອັດຕາປິດໄດ້ 12 ເດືອນ, ໃບໃນແຕ່ລະຂັ້ນ, ເວລາສະເລ່ຍໃນແຕ່ລະຂັ້ນ (ຈາກເສັ້ນທາງຂອງໃບ),
 * ນັດຕິດຕາມ 7 ມື້ຂ້າງໜ້າ, ຕາມທີມ ແລະ ຕາມຜູ້ຮັບຜິດຊອບ. ເປີດເປັນໜ້າຕ່າງຂອງມັນເອງ (ພາບລວມ CRM) ຫຼື ແທັບໃນໂປຣແກຣມ CRM (onOpen = ເປີດໃບໃນບ່ອນ)
 */
const CrmOverview = ({ onOpen }: { onOpen?: (id: number) => void }) => {
  const t = useT();
  const [scope, setScope] = useState<Scope>('all');
  const [team, setTeam] = useState<TeamFilter>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  const { data, loading } = useCrmSummary(scope, team, projectId);
  const { data: projectData } = useCrmProjects();
  const projectOptions = useMemo(() => (projectData?.data ?? []).map((p) => ({ value: p._uuid as number | string, label: p.name })), [projectData]);
  const { data: teamData } = useCrmTeams(true);
  const currencies = useCurrency();
  const teamOptions = useMemo(() => [
    ...(teamData?.data ?? []).map((tm) => ({ value: tm._uuid as number | string, label: tm.name })),
    { value: 'none', label: t('crmNoTeam') },
  ], [teamData, t]);
  const summary = data?.data;
  if (!summary) return loading ? <div className="crm-blank"><Loader size="md" content={t('loadingDots')} vertical /></div> : <div className="crm-blank"><p>{t('rpEmpty')}</p></div>;

  const curName = (id: string) => (id ? String(currencies.find((c) => String(c.value) === id)?.label ?? 'LAK') : 'LAK');
  const totalsOf = (totals: Record<string, number> | undefined) =>
    Object.entries(totals ?? {}).filter(([, sum]) => sum > 0).sort((a, b) => b[1] - a[1]).map(([id, sum]) => quoteMoney(sum, curName(id)));
  const count = (status: number) => summary.by_status[status]?.count ?? 0;
  const pipeline: Record<string, number> = {};
  for (const s of [QUOTE_FOLLOWING, QUOTE_ON_HOLD]) {
    for (const [id, sum] of Object.entries(summary.by_status[s]?.totals ?? {})) pipeline[id] = (pipeline[id] ?? 0) + sum;
  }
  const [mainTotal = '0', ...otherTotals] = totalsOf(pipeline);
  const late = summary.due.filter((q) => q.overdue).length;
  const dueNow = summary.due.filter((q) => q.due).length;
  const total = QUOTE_STATUS_ORDER.reduce((n, s) => n + count(s), 0);
  const openCount = TIMED.reduce((n, s) => n + count(s), 0);
  /** ແຖວຂອງ 2 ກຣາບ: ຂັ້ນຕອນຂອງໂປຣເຈັກທີ່ເລືອກ ຫຼື ສະຖານະຫຼັກ (ທຸກໂປຣເຈັກ) */
  const bars = summary.stages
    ? summary.stages.map((x) => ({ key: x.stage._uuid, status: x.stage.status, stage: x.stage, count: x.count, totals: x.totals, avg: x.avg_seconds, passes: null }))
    : QUOTE_STATUS_ORDER.map((s) => ({
      key: s, status: s, stage: null, count: count(s), totals: summary.by_status[s]?.totals, avg: summary.stage_seconds?.[s]?.avg_seconds ?? null, passes: summary.stage_seconds?.[s]?.count ?? null,
    }));
  const maxCount = Math.max(1, ...bars.map((b) => b.count));
  const timed = bars.filter((b) => isOpenQuote(b.status));
  const maxAvg = Math.max(1, ...timed.map((b) => b.avg ?? 0));
  const closed = summary.won_12m + summary.lost_12m;
  const open = (q: Quote) => {
    if (onOpen) return onOpen(q._uuid);
    requestQuote(q._uuid);
    openWindowPage(QUOTES_WINDOW, '');
  };

  return (
    <div className={`crm-report${loading ? ' is-loading' : ''}`}>
      {(summary.shared ?? summary.top) && (
        <div className="crm-report-filters">
          <div className="acc-type-segment" role="tablist" aria-label={t('crmScope')}>
            {(['all', 'mine'] as Scope[]).map((s) => (
              <button key={s} type="button" role="tab" aria-selected={scope === s} className={scope === s ? 'is-active' : ''} onClick={() => setScope(s)}>
                {t(s === 'all' ? 'crmScopeAll' : 'crmScopeMine')}
              </button>
            ))}
          </div>
          {projectOptions.length > 1 && (
            <FilterSelect data={projectOptions} value={projectId} onChange={(v) => setProjectId(v === null ? null : Number(v))} placeholder={t('taskAllProjects')} width={210} />
          )}
          {teamOptions.length > 1 && (
            <FilterSelect data={teamOptions} value={team} onChange={(v) => setTeam(v === null ? null : v === 'none' ? 'none' : Number(v))} placeholder={t('crmAllTeams')} width={190} />
          )}
        </div>
      )}

      <div className="crm-tiles">
        <Tile tone="is-hero" icon="fa-bars-progress" label={t('crmOpenValue')} value={mainTotal}
          sub={[...otherTotals, t('crmKpiPipelineSub').replace('{n}', String(count(QUOTE_FOLLOWING) + count(QUOTE_ON_HOLD))).replace('{d}', String(count(QUOTE_DRAFT)))].join(' · ')}
        />
        <Tile tone={late ? 'is-bad' : ''} icon="fa-bell" label={t('crmKpiDue')} value={dueNow} sub={late ? t('crmKpiDueLate').replace('{n}', String(late)) : t('crmKpiDueNone')} />
        <Tile icon="fa-handshake" label={`${t('crmKpiWon')} · ${t('crmKpi12m')}`} value={summary.won_12m} sub={totalsOf(summary.won_totals_12m).join(' · ') || '—'} />
        <Tile icon="fa-trophy" label={t('crmTimeToWin')} value={summary.avg_won_seconds === null || summary.avg_won_seconds === undefined ? '—' : durationText(summary.avg_won_seconds, t)} sub={t('crmTimeToWinSub')} />
        <div className="crm-tile">
          <small><i className="fa-solid fa-bullseye" /> {t('crmKpiWinRate')}</small>
          <b>{summary.win_rate === null ? '—' : `${summary.win_rate}%`}</b>
          {closed > 0 && (
            <span className="crm-winbar" role="img" aria-label={`${t('crmStatusWon')} ${summary.won_12m}, ${t('crmStatusLost')} ${summary.lost_12m}`}>
              {summary.won_12m > 0 && <i className="is-won" style={{ flexGrow: summary.won_12m }} />}
              {summary.lost_12m > 0 && <i className="is-lost" style={{ flexGrow: summary.lost_12m }} />}
            </span>
          )}
          <em className="crm-winkey"><span className="is-won"><i className="fa-solid fa-handshake" /> {t('crmStatusWon')} {summary.won_12m}</span><span className="is-lost"><i className="fa-solid fa-circle-xmark" /> {t('crmStatusLost')} {summary.lost_12m}</span></em>
        </div>
      </div>

      <div className="crm-report-grid">
        <section className="crm-panel">
          <header><b>{t('crmByStatus')}</b><small>{t('crmByStatusSub').replace('{n}', String(total)).replace('{o}', String(openCount))}</small></header>
          <ul className="crm-bars">
            {bars.map((b) => <BarRow key={b.key} status={b.status} stage={b.stage} share={b.count / maxCount} value={b.count} title={totalsOf(b.totals).join(' · ') || '0'} />)}
          </ul>
        </section>
        <section className="crm-panel">
          <header><b>{t('crmStageTime')}</b><small>{t('crmStageTimeSub')}</small></header>
          <ul className="crm-bars">
            {timed.map((b) => (
              <BarRow key={b.key} status={b.status} stage={b.stage} share={(b.avg ?? 0) / maxAvg} value={b.avg === null ? '—' : durationText(b.avg, t)}
                title={b.passes ? t('crmTimesCount').replace('{n}', String(b.passes)) : b.avg === null ? '—' : durationText(b.avg, t)}
              />
            ))}
          </ul>
        </section>

        <section className="crm-panel is-tall">
          <header><b>{t('crmDueTitle')}</b><small>{t('crmDueHint')}</small></header>
          {summary.due.length ? (
            <ul className="crm-due-list">
              {summary.due.map((q) => (
                <li key={q._uuid}>
                  <button type="button" onClick={() => open(q)}>
                    <ActivityClock quote={q} withDate />
                    <span><b>{q.partner?.name}</b><small>{q.quote_no} · {q.title}</small></span>
                    <Money value={q.total} currency={q.currency?.name ?? curName(String(q.currency_id ?? ''))} />
                    <PersonAvatar person={q.owner} />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="crm-empty-line"><i className="fa-solid fa-mug-hot" /> {t('crmNothingDue')}</p>}
        </section>

        <section className="crm-panel">
          <header><b>{t('crmByTeam')}</b><small>{t('crmKpi12m')}</small></header>
          <table className="crm-mini-table">
            <thead><tr><th>{t('crmTeam')}</th><th>{t('crmFilterOpen')}</th><th>{t('crmOpenValue')}</th><th>{t('crmStatusWon')}</th><th>{t('crmStatusLost')}</th><th>{t('crmKpiWinRate')}</th></tr></thead>
            <tbody>
              {(summary.teams ?? []).map((x) => (
                <tr key={x.team?._uuid ?? 'none'}>
                  <td><TeamBadge team={x.team} showNone /></td>
                  <td>{x.open}</td>
                  <td>{totalsOf(x.open_totals).join(' · ') || '—'}</td>
                  <td>{x.won}</td>
                  <td>{x.lost}</td>
                  <td>{winRateText(x.won, x.lost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!(summary.teams ?? []).length && <p className="crm-empty-line">{t('rpEmpty')}</p>}
        </section>
        <section className="crm-panel">
          <header><b>{t('crmByOwner')}</b><small>{t('crmKpi12m')}</small></header>
          <table className="crm-mini-table">
            <thead><tr><th>{t('crmOwner')}</th><th>{t('crmFilterOpen')}</th><th>{t('crmStatusWon')}</th><th>{t('crmStatusLost')}</th><th>{t('crmKpiWinRate')}</th></tr></thead>
            <tbody>
              {summary.owners.map((o) => (
                <tr key={o.owner?.employee_id ?? 'none'}>
                  <td><PersonChip person={o.owner} empty={t('crmNoOwner')} /></td>
                  <td>{o.open}</td>
                  <td>{o.won}</td>
                  <td>{o.lost}</td>
                  <td>{winRateText(o.won, o.lost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!summary.owners.length && <p className="crm-empty-line">{t('rpEmpty')}</p>}
        </section>
      </div>
    </div>
  );
};

export default CrmOverview;
