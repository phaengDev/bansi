import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DateRangePicker, Loader } from 'rsuite';
import moment from 'moment';
import { formatNumber } from '../../utils/configApi';
import { useCurrency } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import { FilterSelect } from '../account/setting/settingKit';
import { useBranchView } from '../hr/branch/branchKit';
import { CountUp, Sparkline } from '../account/journal/OverviewCharts';
import { DeltaPill } from '../account/journal/OverviewCards';
import { previousRange, rangeOf, type Range } from '../account/journal/reportData';
import {
  QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD, QUOTE_STATUS_ORDER, durationText, byCurrency, isOpenQuote, namedTotals, stageName, useCrmProjects, useCrmSummary, useCrmTeams,
  type CrmStage, type Quote, type Scope, type SummaryBucket, type TeamFilter,
} from './crmApi';
import { MoneyLines, StageBadge, TeamBadge } from './crmKit';
import { ActivityHeat, Funnel, TrendChart, WinRing, amountIn } from './CrmReportCharts';
import { QuoteDrawer, type DrawerSection, type DrawerState } from './CrmDrawer';
import { Attention, Leaders } from './CrmReportLists';

/** ຂັ້ນທີ່ນັບເວລາສະເລ່ຍ (ຂັ້ນທີ່ປິດແລ້ວ ໃບຢູ່ຕະຫຼອດໄປ ບໍ່ນັບ) */
const TIMED = [QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD];
const order = (i: number): CSSProperties => ({ '--i': i } as CSSProperties);

type ReportPeriod = 'month' | 'quarter' | 'year' | '12m' | 'custom';
const PERIODS: { key: Exclude<ReportPeriod, 'custom'>; label: string }[] = [
  { key: 'month', label: 'mvThisMonth' },
  { key: 'quarter', label: 'rpThisQuarter' },
  { key: 'year', label: 'mvThisYear' },
  { key: '12m', label: 'crmKpi12m' },
];
const PERIOD_KEY = 'crmReportPeriod';
const readPeriod = (): Exclude<ReportPeriod, 'custom'> => {
  try {
    const saved = localStorage.getItem(PERIOD_KEY);
    return PERIODS.some((p) => p.key === saved) ? (saved as Exclude<ReportPeriod, 'custom'>) : '12m';
  } catch {
    return '12m';
  }
};
/** 12 ເດືອນ = ຮອດມື້ນີ້; ອື່ນໆ ໃຊ້ຊ່ວງດຽວກັບ ພາບລວມ ລາຍຮັບ-ລາຍຈ່າຍ */
const rangeFor = (period: Exclude<ReportPeriod, 'custom'>): Range =>
  (period === '12m' ? { start: moment().subtract(12, 'months').add(1, 'day').startOf('day'), end: moment().endOf('day') } : rangeOf(period));
const previousFor = (period: ReportPeriod, range: Range): Range =>
  (period === '12m' ? { start: range.start.clone().subtract(12, 'months'), end: range.start.clone().subtract(1, 'day').endOf('day') } : previousRange(period, range));
const day = (m: moment.Moment) => m.format('YYYY-MM-DD');

/** ບັດຕົວເລກ — ກົດໄດ້ = ເປີດລາຍຊື່ໃບ */
const Tile = ({ index, icon, label, value, sub, tone = '', onClick, children }: {
  index: number; icon: string; label: string; value: ReactNode; sub?: ReactNode; tone?: string; onClick?: () => void; children?: ReactNode;
}) => {
  const body = (
    <>
      <small><i className={`fa-solid ${icon}`} /> {label}</small>
      <b>{value}</b>
      {sub && <em>{sub}</em>}
      {children}
    </>
  );
  return onClick
    ? <button type="button" className={`crm-tile is-click ${tone}`} style={order(index)} onClick={onClick}>{body}</button>
    : <div className={`crm-tile ${tone}`} style={order(index)}>{body}</div>;
};

/** ແຖວກຣາບແທ່ງນອນ: ຂັ້ນ + ແທ່ງ (ສີດຽວ — ຊື່ຂັ້ນບອກຢູ່ຂ້າງແລ້ວ) + ຄ່າ; ກົດ = ລາຍຊື່ໃບ */
const BarRow = ({ index, status, stage, share, value, title, onClick }: {
  index: number; status: number; stage?: CrmStage | null; share: number; value: ReactNode; title: string; onClick?: () => void;
}) => (
  <li title={title} style={order(index)}>
    <button type="button" disabled={!onClick} onClick={onClick}>
      <StageBadge status={status} stage={stage} />
      <span className="crm-bar"><i style={{ width: `${share > 0 ? Math.max(1.5, share * 100) : 0}%` }} /></span>
      <b>{value}</b>
    </button>
  </li>
);

/** ອັດຕາປິດໄດ້ ທຽບໄລຍະກ່ອນ (ເປັນຈຸດ %) */
const PointsPill = ({ now, before }: { now: number | null; before: number | null }) => {
  const t = useT();
  if (now === null || before === null) return null;
  const diff = now - before;
  if (!diff) return <span className="acc-jo-delta is-flat">—</span>;
  return (
    <span className={`acc-jo-delta ${diff > 0 ? 'is-good' : 'is-bad'}`}>
      <i className={`fa-solid ${diff > 0 ? 'fa-caret-up' : 'fa-caret-down'}`} />{Math.abs(diff)} {t('crmPoints')}
    </span>
  );
};

const winRateText = (won: number, lost: number) => (won + lost ? `${Math.round((won * 100) / (won + lost))}%` : '—');

/**
 * ແທັບ ລາຍງານການຂາຍ ຂອງໂປຣແກຣມ CRM — ເລືອກໄລຍະ (ທຽບໄລຍະກ່ອນ), ສະກຸນ, ຂອງຂ້ອຍ / ທັງໝົດ, ສາຂາ, ໂປຣເຈັກ, ທີມ.
 * ບັດ (ນັບຂຶ້ນ + ທຽບໄລຍະກ່ອນ), ແນວໂນ້ມ 12 ເດືອນ, ກວຍການຂາຍ, ອັນດັບນັກຂາຍ (ແທ່ນ), ຕ້ອງເອົາໃຈໃສ່ (ນັດ / ງຽບ / ໃກ້ໝົດອາຍຸ),
 * ຕາມຂັ້ນ + ເວລາໃນແຕ່ລະຂັ້ນ, ການຕິດຕາມລາຍອາທິດ, ຕາມທີມ. ກົດຕົວເລກ / ແທ່ງ = ລາຍຊື່ໃບ (QuoteDrawer, ຈາກ quotes ທີ່ໜ້າຕ່າງໂຫຼດແລ້ວ).
 * ເປີດແທັບ = ບັດ ແລະ ກຣາບ ຄ່ອຍໆຂຶ້ນ (ປິດ animation ຂອງເຄື່ອງ = ຂຶ້ນທັນທີ). api: controllers/crm/crmReport.ts
 */
const CrmOverview = ({ quotes, onOpen, onLog }: { quotes: Quote[]; onOpen: (id: number) => void; onLog: (quote: Quote) => void }) => {
  const t = useT();
  const [scope, setScope] = useState<Scope>('all');
  const [team, setTeam] = useState<TeamFilter>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [period, setPeriod] = useState<ReportPeriod>(readPeriod);
  const [range, setRange] = useState<Range>(() => rangeFor(readPeriod()));
  const [currency, setCurrency] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const closeDrawer = useCallback(() => setDrawer(null), []);
  const prev = previousFor(period, range);
  const [start, end, prevStart, prevEnd] = [day(range.start), day(range.end), day(prev.start), day(prev.end)];
  const span = useMemo(() => ({ start, end, prev_start: prevStart, prev_end: prevEnd }), [start, end, prevStart, prevEnd]);
  const branches = useBranchView();
  const { data, loading, reload } = useCrmSummary(scope, team, projectId, branches.body, span);
  const { data: projectData } = useCrmProjects();
  const projectOptions = useMemo(() => (projectData?.data ?? []).map((p) => ({ value: p._uuid as number | string, label: p.name })), [projectData]);
  const { data: teamData } = useCrmTeams(true);
  const currencies = useCurrency();
  const teamOptions = useMemo(() => [
    ...(teamData?.data ?? []).map((tm) => ({ value: tm._uuid as number | string, label: tm.name })),
    { value: 'none', label: t('crmNoTeam') },
  ], [teamData, t]);
  // ລາຍການໃບໂຫຼດຄືນ (ບັນທຶກການຕິດຕາມ, ຍ້າຍຂັ້ນ…) = ລາຍງານໂຫຼດຄືນນຳ
  const seen = useRef(quotes);
  useEffect(() => {
    if (seen.current === quotes) return;
    seen.current = quotes;
    void reload();
  }, [quotes, reload]);

  const summary = data?.data;
  const curName = (id: string) => (id ? String(currencies.find((c) => String(c.value) === id)?.label ?? 'LAK') : 'LAK');
  /** ສະກຸນທີ່ມີໃນລາຍງານ — ກີບກ່ອນ, ແລ້ວຕາມຊື່ */
  const present = useMemo(() => {
    if (!summary) return [] as string[];
    const sums = new Map<string, number>();
    const add = (totals: Record<string, number>) => Object.entries(totals).forEach(([id, v]) => sums.set(id, (sums.get(id) ?? 0) + v));
    Object.values(summary.by_status).forEach((b) => add(b.totals));
    summary.trend.forEach((m) => { add(m.created.totals); add(m.won.totals); });
    return [...sums].filter(([, v]) => v > 0).map(([id]) => id).sort((a, b) => byCurrency(curName(a), curName(b)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, currencies]);

  if (!summary) return loading || !data ? <div className="crm-blank"><Loader size="md" content={t('loadingDots')} vertical /></div> : <div className="crm-blank"><p>{t('rpEmpty')}</p></div>;

  const cur = currency && present.includes(currency) ? currency : present[0] ?? '';
  const curLabel = curName(cur);
  const pick = (title: string, ids: number[]) => setDrawer({ title, sections: [{ label: title, ids }] });
  const pickMany = (title: string, sections: DrawerSection[]) => setDrawer({ title, sections });
  const count = (status: number) => summary.by_status[status]?.count ?? 0;
  const idsOf = (...statuses: number[]) => statuses.flatMap((s) => summary.by_status[s]?.ids ?? []);
  const openBuckets = [QUOTE_FOLLOWING, QUOTE_ON_HOLD].map((s) => summary.by_status[s]).filter((b): b is SummaryBucket => !!b);
  const pipeline = openBuckets.reduce((n, b) => n + amountIn(b, cur), 0);
  const totalsOf = (totals: Record<string, number> | undefined) => namedTotals(totals, curName);
  /** ສະກຸນອື່ນ (ນອກຈາກທີ່ເລືອກ) — ແຖວຂອງມັນເອງ ບໍ່ບວກກັບສະກຸນທີ່ເລືອກ */
  const others = (totals: Record<string, number> | undefined) => <MoneyLines totals={totalsOf(totals).filter(([name]) => name !== curLabel)} empty={null} />;
  const openTotals = Object.fromEntries(present.map((id) => [id, openBuckets.reduce((n, b) => n + amountIn(b, id), 0)]));
  const { now, prev: before } = summary.kpi;
  const dueNow = summary.due.filter((q) => q.due);
  const late = summary.due.filter((q) => q.overdue).length;
  const total = QUOTE_STATUS_ORDER.reduce((n, s) => n + count(s), 0);
  const openCount = TIMED.reduce((n, s) => n + count(s), 0);
  /** ແຖວຂອງ 2 ກຣາບ: ຂັ້ນຕອນຂອງໂປຣເຈັກທີ່ເລືອກ ຫຼື ສະຖານະຫຼັກ (ທຸກໂປຣເຈັກ) */
  const bars = summary.stages
    ? summary.stages.map((x) => ({ key: x.stage._uuid, status: x.stage.status, stage: x.stage, count: x.count, totals: x.totals, ids: x.ids, avg: x.avg_seconds, passes: null }))
    : QUOTE_STATUS_ORDER.map((s) => ({
      key: s, status: s, stage: null, count: count(s), totals: summary.by_status[s]?.totals, ids: summary.by_status[s]?.ids ?? [],
      avg: summary.stage_seconds?.[s]?.avg_seconds ?? null, passes: summary.stage_seconds?.[s]?.count ?? null,
    }));
  const maxCount = Math.max(1, ...bars.map((b) => b.count));
  const timed = bars.filter((b) => isOpenQuote(b.status));
  const maxAvg = Math.max(1, ...timed.map((b) => b.avg ?? 0));
  const totalsText = (totals: Record<string, number> | undefined) => totalsOf(totals).map(([name, sum]) => `${formatNumber(sum)} ${name}`).join('\n');
  const periodLabel = period === 'custom'
    ? `${range.start.format('DD/MM/YYYY')} – ${range.end.format('DD/MM/YYYY')}`
    : t(PERIODS.find((p) => p.key === period)!.label);
  const pickPeriod = (next: Exclude<ReportPeriod, 'custom'>) => {
    setPeriod(next);
    setRange(rangeFor(next));
    try {
      localStorage.setItem(PERIOD_KEY, next);
    } catch {
      // ບໍ່ມີ storage
    }
  };
  const avgWon = now.avg_won_seconds;
  /** ເສັ້ນໃນບັດຫຼັກ: ມູນຄ່າສະເໜີໃໝ່ 12 ເດືອນ (ມີຂໍ້ມູນໜ້ອຍກວ່າ 3 ເດືອນ = ບໍ່ສະແດງ — ເສັ້ນດຽວຂຶ້ນທ້າຍ ເບິ່ງບໍ່ອອກ) */
  const spark = summary.trend.map((m) => amountIn(m.created, cur));

  return (
    <div className="crm-report-shell">
      <div className={`crm-report${loading ? ' is-loading' : ''}`}>
        <div className="crm-report-filters">
          <div className="acc-type-segment" role="tablist" aria-label={t('crmPeriod')}>
            {PERIODS.map((p) => (
              <button key={p.key} type="button" role="tab" aria-selected={period === p.key} className={period === p.key ? 'is-active' : ''} onClick={() => pickPeriod(p.key)}>
                {t(p.label)}
              </button>
            ))}
          </div>
          <DateRangePicker className="crm-range" format="dd/MM/yyyy" character=" – " cleanable={false} placement="bottomStart" size="sm"
            value={[range.start.toDate(), range.end.toDate()]}
            onChange={(value) => {
              if (!value) return;
              setPeriod('custom');
              setRange({ start: moment(value[0]).startOf('day'), end: moment(value[1]).endOf('day') });
            }}
          />
          {summary.leads && (
            <div className="acc-type-segment" role="tablist" aria-label={t('crmScope')}>
              {(['all', 'mine'] as Scope[]).map((s) => (
                <button key={s} type="button" role="tab" aria-selected={scope === s} className={scope === s ? 'is-active' : ''} onClick={() => setScope(s)}>
                  {t(s === 'all' ? 'crmScopeAll' : 'crmScopeMine')}
                </button>
              ))}
            </div>
          )}
          {summary.leads && branches.filter}
          {projectOptions.length > 1 && (
            <FilterSelect data={projectOptions} value={projectId} onChange={(v) => setProjectId(v === null ? null : Number(v))} placeholder={t('taskAllProjects')} width={190} />
          )}
          {teamOptions.length > 1 && (
            <FilterSelect data={teamOptions} value={team} onChange={(v) => setTeam(v === null ? null : v === 'none' ? 'none' : Number(v))} placeholder={t('crmAllTeams')} width={170} />
          )}
          <span className="crm-report-filters-end">
            {present.length > 1 && (
              <span className="acc-type-segment" role="tablist" aria-label={t('accountTypeCurrency')}>
                {present.map((id) => (
                  <button key={id} type="button" role="tab" aria-selected={cur === id} className={cur === id ? 'is-active' : ''} onClick={() => setCurrency(id)}>{curName(id)}</button>
                ))}
              </span>
            )}
            <button type="button" className="crm-btn crm-report-refresh" onClick={() => void reload()} title={t('glanceRefresh')} aria-label={t('glanceRefresh')}>
              <i className={`fa-solid fa-rotate${loading ? ' fa-spin' : ''}`} />
            </button>
          </span>
        </div>

        <div className="crm-tiles">
          <Tile index={0} tone="is-hero" icon="fa-bars-progress" label={t('crmOpenValue')}
            value={<><CountUp value={pipeline} /><small className="crm-tile-cur"> {curLabel}</small></>}
            sub={<>{others(openTotals)}<span>{t('crmKpiPipelineSub').replace('{n}', String(count(QUOTE_FOLLOWING) + count(QUOTE_ON_HOLD))).replace('{d}', String(count(QUOTE_DRAFT)))}</span></>}
            onClick={() => pickMany(t('crmOpenValue'), [{ label: t('crmStatusFollowing'), ids: idsOf(QUOTE_FOLLOWING) }, { label: t('crmStatusHold'), ids: idsOf(QUOTE_ON_HOLD) }])}
          >
            {spark.filter(Boolean).length >= 3 && <Sparkline values={spark} tone="in" />}
          </Tile>
          <Tile index={1} icon="fa-file-circle-plus" label={`${t('crmKpiNew')} · ${periodLabel}`}
            value={<><CountUp value={now.created.count} /> <small className="crm-tile-unit">{t('crmQuotesUnit')}</small></>}
            sub={<><MoneyLines totals={totalsOf(now.created.totals)} empty="0" /> <DeltaPill current={now.created.count} previous={before.created.count} good /></>}
            onClick={() => pick(`${t('crmKpiNew')} · ${periodLabel}`, now.created.ids)}
          />
          <Tile index={2} tone="is-won" icon="fa-handshake" label={`${t('crmKpiWon')} · ${periodLabel}`}
            value={<><CountUp value={amountIn(now.won, cur)} /><small className="crm-tile-cur"> {curLabel}</small></>}
            sub={<>{others(now.won.totals)}{now.won.count} {t('crmQuotesUnit')} <DeltaPill current={amountIn(now.won, cur)} previous={amountIn(before.won, cur)} good /></>}
            onClick={() => pick(`${t('crmKpiWon')} · ${periodLabel}`, now.won.ids)}
          />
          <Tile index={3} icon="fa-bullseye" label={t('crmKpiWinRate')}
            value={<WinRing rate={now.win_rate} won={now.won.count} lost={now.lost.count} />}
            sub={<><span className="crm-winkey"><span className="is-won"><i className="fa-solid fa-handshake" /> {now.won.count}</span><span className="is-lost"><i className="fa-solid fa-circle-xmark" /> {now.lost.count}</span></span> <PointsPill now={now.win_rate} before={before.win_rate} /></>}
            onClick={() => pickMany(t('crmKpiWinRate'), [{ label: t('crmStatusWon'), ids: now.won.ids }, { label: t('crmStatusLost'), ids: now.lost.ids }])}
          />
          <Tile index={4} tone={late ? 'is-bad' : ''} icon="fa-bell" label={t('crmKpiDue')} value={<CountUp value={dueNow.length} />}
            sub={late ? t('crmKpiDueLate').replace('{n}', String(late)) : t('crmKpiDueNone')}
            onClick={() => pick(t('crmKpiDue'), dueNow.map((q) => q._uuid))}
          />
        </div>

        <div className="crm-report-grid">
          <section className="crm-panel is-8" style={order(5)}>
            <TrendChart trend={summary.trend} currency={cur} curLabel={curLabel} onPick={pick} />
          </section>
          <section className="crm-panel is-4" style={order(6)}>
            <header><b><i className="fa-solid fa-filter" /> {t('crmFunnelTitle')}</b><small>{t('crmFunnelSub').replace('{p}', periodLabel)}</small></header>
            <Funnel steps={summary.funnel} onPick={pick} />
          </section>

          <section className="crm-panel is-7" style={order(7)}>
            <header><b><i className="fa-solid fa-trophy" /> {t('crmLeadersTitle')}</b><small>{t('crmLeadersSub').replace('{p}', periodLabel)}</small></header>
            <Leaders rows={summary.leaders} currency={cur} curLabel={curLabel} totalsOf={totalsOf} onPick={setDrawer} />
          </section>
          <section className="crm-panel is-5 crm-att" style={order(8)}>
            <Attention summary={summary} onOpen={onOpen} onLog={onLog} currencyName={curName} />
          </section>

          <section className="crm-panel is-6" style={order(9)}>
            <header><b><i className="fa-solid fa-layer-group" /> {t('crmByStatus')}</b><small>{t('crmByStatusSub').replace('{n}', String(total)).replace('{o}', String(openCount))}</small></header>
            <ul className="crm-bars">
              {bars.map((b, i) => (
                <BarRow key={b.key} index={i} status={b.status} stage={b.stage} share={b.count / maxCount} value={b.count} title={totalsText(b.totals) || '0'}
                  onClick={b.count ? () => pick(stageName(b.stage, b.status, t), b.ids) : undefined}
                />
              ))}
            </ul>
          </section>
          <section className="crm-panel is-6" style={order(10)}>
            <header>
              <b><i className="fa-solid fa-stopwatch" /> {t('crmStageTime')}</b><small>{t('crmStageTimeSub')}</small>
              {avgWon !== null && <span className="crm-chip-stat"><i className="fa-solid fa-trophy" /> {t('crmTimeToWin')}: <b>{durationText(avgWon, t)}</b></span>}
            </header>
            <ul className="crm-bars">
              {timed.map((b, i) => (
                <BarRow key={b.key} index={i} status={b.status} stage={b.stage} share={(b.avg ?? 0) / maxAvg} value={b.avg === null ? '—' : durationText(b.avg, t)}
                  title={b.passes ? t('crmTimesCount').replace('{n}', String(b.passes)) : b.avg === null ? '—' : durationText(b.avg, t)}
                />
              ))}
            </ul>
          </section>

          <section className="crm-panel is-7" style={order(11)}>
            <header><b><i className="fa-solid fa-calendar-week" /> {t('crmHeatTitle')}</b><small>{t('crmHeatSub')}</small></header>
            <ActivityHeat heat={summary.heat} />
          </section>
          <section className="crm-panel is-5" style={order(12)}>
            <header><b><i className="fa-solid fa-people-group" /> {t('crmByTeam')}</b><small>{periodLabel}</small></header>
            <table className="crm-mini-table">
              <thead><tr><th>{t('crmTeam')}</th><th>{t('crmFilterOpen')}</th><th>{t('crmOpenValue')}</th><th>{t('crmStatusWon')}</th><th>{t('crmStatusLost')}</th><th>{t('crmKpiWinRate')}</th></tr></thead>
              <tbody>
                {summary.teams.map((x) => {
                  const name = x.team?.name ?? t('crmNoTeam');
                  const open = () => pickMany(name, [{ label: t('crmFilterOpen'), ids: x.open_ids }, { label: t('crmStatusWon'), ids: x.won_ids }, { label: t('crmStatusLost'), ids: x.lost_ids }]);
                  return (
                    <tr key={x.team?._uuid ?? 'none'} tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()}>
                      <td><TeamBadge team={x.team} showNone /></td>
                      <td>{x.open}</td>
                      <td><MoneyLines totals={totalsOf(x.open_totals)} /></td>
                      <td>{x.won}</td>
                      <td>{x.lost}</td>
                      <td>{winRateText(x.won, x.lost)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!summary.teams.length && <p className="crm-empty-line">{t('rpEmpty')}</p>}
          </section>
        </div>
      </div>
      {drawer && <QuoteDrawer state={drawer} quotes={quotes} onOpen={onOpen} onClose={closeDrawer} />}
    </div>
  );
};

export default CrmOverview;
