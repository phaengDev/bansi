import { useMemo, useState } from 'react';
import { Loader } from 'rsuite';
import { useCurrency } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import { openWindowPage } from '../account/windowMemory';
import { FilterSelect } from '../account/setting/settingKit';
import { HrAvatar } from '../hr/hrKit';
import {
  QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_LOST, QUOTE_ON_HOLD, QUOTE_STATUSES, QUOTE_STATUS_ORDER, QUOTE_WON, durationText, personName, quoteMoney,
  requestQuote, useCrmSummary, useCrmTeams, type Scope, type TeamFilter,
} from './crmApi';
import { FollowUpBadge, QuoteStatusPill, TeamTag } from './crmKit';

/** ຂັ້ນທີ່ນັບເວລາສະເລ່ຍ (ຂັ້ນທີ່ປິດແລ້ວ ໃບຢູ່ຕະຫຼອດໄປ ບໍ່ນັບ) */
const TIMED_STATUSES = [QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD];

/** ໜ້າຕ່າງໃບສະເໜີລາຄາ (ShortcutId) — ກົດໃບໃນພາບລວມ = ເປີດໜ້າເອກະສານຂອງໃບນັ້ນ */
const QUOTES_WINDOW = 'crmQuotes';

/**
 * ພາບລວມ CRM — ໃບທີ່ກຳລັງຕິດຕາມ (ຍອດແຍກສະກຸນ), ຕ້ອງຕິດຕາມມື້ນີ້ / ກາຍມື້ນັດ, ປິດໄດ້ / ຍົກເລີກ 12 ເດືອນ + ອັດຕາປິດໄດ້,
 * ລາຍການນັດຕິດຕາມ 7 ມື້ຂ້າງໜ້າ (ກົດ = ເປີດໃບນັ້ນ), ຈຳນວນໃບຕາມສະຖານະ, ຕາມພະນັກງານ ແລະ ຕາມທີມ,
 * ເວລາສະເລ່ຍທີ່ໃບຢູ່ແຕ່ລະຂັ້ນ (ຈາກເສັ້ນທາງຂອງໃບ). ຜູ້ມີເມນູ CRM ເລືອກ ທັງໝົດ / ຂອງຂ້ອຍ ແລະ ກັ່ນຕາມທີມໄດ້
 */
const CrmOverview = () => {
  const t = useT();
  const [scope, setScope] = useState<Scope>('all');
  const [team, setTeam] = useState<TeamFilter>(null);
  const { data, loading } = useCrmSummary(scope, team);
  const { data: teamData } = useCrmTeams(true);
  const teamOptions = useMemo(() => [
    ...(teamData?.data ?? []).map((tm) => ({ value: tm._uuid as number | string, label: tm.name })),
    { value: 'none', label: t('crmNoTeam') },
  ], [teamData, t]);
  const currencies = useCurrency();
  const summary = data?.data;
  const curName = (id: string) => (id ? String(currencies.find((c) => String(c.value) === id)?.label ?? 'LAK') : 'LAK');
  const totalsText = (totals: Record<string, number> | undefined) =>
    Object.entries(totals ?? {}).filter(([, sum]) => sum > 0).map(([id, sum]) => quoteMoney(sum, curName(id))).join(' · ') || '0';
  const count = (status: number) => summary?.by_status[status]?.count ?? 0;
  const openCount = count(QUOTE_DRAFT) + count(QUOTE_FOLLOWING) + count(QUOTE_ON_HOLD);
  const pipeline: Record<string, number> = {};
  for (const s of [QUOTE_FOLLOWING, QUOTE_ON_HOLD]) {
    for (const [id, sum] of Object.entries(summary?.by_status[s]?.totals ?? {})) pipeline[id] = (pipeline[id] ?? 0) + sum;
  }
  const due = summary?.due ?? [];
  const late = due.filter((q) => q.overdue).length;
  const today = due.filter((q) => q.due && !q.overdue).length;
  const total = QUOTE_STATUS_ORDER.reduce((n, s) => n + count(s), 0);

  const open = (id: number) => {
    requestQuote(id);
    openWindowPage(QUOTES_WINDOW, '');
  };

  if (!summary) {
    return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  }

  return (
    <div className={`cr-overview crm-overview${loading ? ' is-loading' : ''}`}>
      {(summary.shared ?? summary.top) && (
        <div className="cr-filters">
          <div className="acc-type-segment" role="tablist" aria-label={t('crmScope')}>
            {(['all', 'mine'] as Scope[]).map((s) => (
              <button key={s} type="button" role="tab" aria-selected={scope === s} className={scope === s ? 'is-active' : ''} onClick={() => setScope(s)}>
                {t(s === 'all' ? 'crmScopeAll' : 'crmScopeMine')}
              </button>
            ))}
          </div>
          {teamOptions.length > 1 && (
            <FilterSelect data={teamOptions} value={team} onChange={(v) => setTeam(v === null ? null : v === 'none' ? 'none' : Number(v))}
              placeholder={t('crmAllTeams')} width={190}
            />
          )}
        </div>
      )}

      <div className="cr-kpis">
        <div className="cr-kpi is-hero">
          <small><i className="fa-solid fa-phone-volume" /> {t('crmKpiPipeline')}</small>
          <b>{totalsText(pipeline)}</b>
          <em>{t('crmKpiPipelineSub').replace('{n}', String(count(QUOTE_FOLLOWING) + count(QUOTE_ON_HOLD))).replace('{d}', String(count(QUOTE_DRAFT)))}</em>
        </div>
        <div className={`cr-kpi${late ? ' is-bad' : ''}`}>
          <small><i className="fa-solid fa-bell" /> {t('crmKpiDue')}</small>
          <b>{today + late}</b>
          <em>{late ? t('crmKpiDueLate').replace('{n}', String(late)) : t('crmKpiDueNone')}</em>
        </div>
        <div className="cr-kpi is-good">
          <small><i className="fa-solid fa-handshake" /> {t('crmKpiWon')}</small>
          <b>{summary.won_12m}</b>
          <em>{t('crmKpi12m')} · {totalsText(summary.won_totals_12m)}</em>
        </div>
        <div className="cr-kpi">
          <small><i className="fa-solid fa-circle-xmark" /> {t('crmKpiLost')}</small>
          <b>{summary.lost_12m}</b>
          <em>{t('crmKpi12m')}</em>
        </div>
        <div className="cr-kpi">
          <small><i className="fa-solid fa-bullseye" /> {t('crmKpiWinRate')}</small>
          <b>{summary.win_rate === null ? '—' : `${summary.win_rate}%`}</b>
          <em>{t('crmKpiWinRateSub')}</em>
        </div>
      </div>

      <div className="cr-grid crm-overview-grid">
        <section className="cr-card crm-due-card">
          <header><b>{t('crmDueTitle')}</b><small>{t('crmDueHint')}</small></header>
          {due.length ? (
            <ul className="crm-due-list">
              {due.map((q) => (
                <li key={q._uuid}>
                  <button type="button" onClick={() => open(q._uuid)}>
                    <FollowUpBadge date={q.next_follow_up} hold={q.status === QUOTE_ON_HOLD} />
                    <span>
                      <b>{q.partner?.name}</b>
                      <small>{q.quote_no} · {q.title}</small>
                    </span>
                    <em>{quoteMoney(q.total, q.currency?.name)}</em>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="acc-class-empty"><i className="fa-solid fa-mug-hot" /><p>{t('crmNothingDue')}</p></div>
          )}
        </section>

        <div className="crm-overview-side">
          <section className="cr-card">
            <header><b>{t('crmByStatus')}</b><small>{t('crmByStatusSub').replace('{n}', String(total)).replace('{o}', String(openCount))}</small></header>
            <div className="crm-status-bar" role="img" aria-label={t('crmByStatus')}>
              {QUOTE_STATUS_ORDER.filter((s) => count(s)).map((s) => (
                <span key={s} className={`acc-tone ${QUOTE_STATUSES[s].tone}`} style={{ flexGrow: count(s) }} title={`${t(QUOTE_STATUSES[s].label)} ${count(s)}`} />
              ))}
            </div>
            <ul className="crm-status-list">
              {QUOTE_STATUS_ORDER.map((s) => (
                <li key={s}>
                  <QuoteStatusPill status={s} />
                  <b>{count(s)}</b>
                  <small>{totalsText(summary.by_status[s]?.totals)}</small>
                </li>
              ))}
            </ul>
          </section>

          <section className="cr-card">
            <header><b>{t('crmStageTime')}</b><small>{t('crmStageTimeSub')}</small></header>
            <ul className="crm-stage-time">
              {TIMED_STATUSES.map((s) => {
                const avg = summary.stage_seconds?.[s];
                const max = Math.max(1, ...TIMED_STATUSES.map((x) => summary.stage_seconds?.[x]?.avg_seconds ?? 0));
                return (
                  <li key={s}>
                    <QuoteStatusPill status={s} />
                    <span className="crm-stage-time-bar"><i className={`acc-tone ${QUOTE_STATUSES[s].tone}`} style={{ width: `${avg ? Math.max(4, (avg.avg_seconds * 100) / max) : 0}%` }} /></span>
                    <b>{avg ? durationText(avg.avg_seconds, t) : '—'}</b>
                  </li>
                );
              })}
            </ul>
            {summary.avg_won_seconds !== null && summary.avg_won_seconds !== undefined && (
              <p className="crm-stage-time-won"><i className="fa-solid fa-trophy" /> {t('crmAvgToWin').replace('{d}', durationText(summary.avg_won_seconds, t))}</p>
            )}
          </section>

          {(summary.teams ?? []).some((x) => x.team) && (
            <section className="cr-card">
              <header><b>{t('crmByTeam')}</b><small>{t('crmKpi12m')}</small></header>
              <table className="acc-gl-table crm-owner-table">
                <thead>
                  <tr><th>{t('crmTeam')}</th><th className="is-num">{t('crmFilterOpen')}</th><th className="is-num">{t('crmStatusWon')}</th><th className="is-num">{t('crmStatusLost')}</th></tr>
                </thead>
                <tbody>
                  {summary.teams.map((x, i) => (
                    <tr key={x.team?._uuid ?? `none-${i}`}>
                      <td>
                        <TeamTag team={x.team} showNone />
                        {Object.keys(x.open_totals).length > 0 && <small className="acc-gl-ref">{totalsText(x.open_totals)}</small>}
                      </td>
                      <td className="is-num">{x.open}</td>
                      <td className="is-num is-good">{x.won}</td>
                      <td className="is-num">{x.lost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="cr-card">
            <header><b>{t('crmByOwner')}</b><small>{t('crmKpi12m')}</small></header>
            {summary.owners.length ? (
              <table className="acc-gl-table crm-owner-table">
                <thead>
                  <tr><th>{t('crmOwner')}</th><th className="is-num">{t('crmFilterOpen')}</th><th className="is-num">{t('crmStatusWon')}</th><th className="is-num">{t('crmStatusLost')}</th></tr>
                </thead>
                <tbody>
                  {summary.owners.map((o, i) => (
                    <tr key={o.owner?.employee_id ?? `none-${i}`}>
                      <td>
                        {o.owner
                          ? <span className="crm-person"><HrAvatar url={o.owner.profile_url} name={o.owner.first_name} size="sm" /> {personName(o.owner)}</span>
                          : <span className="text-muted">{t('crmNoOwner')}</span>}
                      </td>
                      <td className="is-num">{o.open}</td>
                      <td className="is-num is-good">{o.won}</td>
                      <td className="is-num">{o.lost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-muted">{t('rpEmpty')}</p>}
          </section>
        </div>
      </div>
      {count(QUOTE_LOST) + count(QUOTE_WON) + openCount === 0 && (
        <p className="crm-overview-empty"><i className="fa-solid fa-circle-info" /> {t('crmEmptyHint')}</p>
      )}
    </div>
  );
};

export default CrmOverview;
