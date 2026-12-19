import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { exportExcel } from '../../utils/exportHelpers';
import { canCreate } from '../../utils/localStorage';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import ViewSwitch, { useSavedView, type ViewOption } from '../../components/Elements/ViewSwitch';
import { FilterSelect, SearchBox } from '../account/setting/settingKit';
import {
  ACTIVITY_KINDS, DOC_TYPES, OUTCOMES, QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_LOST, QUOTE_ON_HOLD, QUOTE_STATUSES, QUOTE_STATUS_ORDER, QUOTE_WON,
  durationText, isOpenQuote, personName, quoteMoney, useCrmTeams, useQuoteRequests, useQuotes, type Quote, type Scope, type TeamFilter,
} from './crmApi';
import { FollowUpBadge, PeopleStack, QuoteStatusPill, TeamTag } from './crmKit';
import FollowUpForm from './FollowUpForm';
import CrmTeams from './CrmTeams';

/** ໜ້າເອກະສານ (Excel) ໂຫຼດເມື່ອເປີດເທື່ອທຳອິດ — ບໍ່ໃຫ້ລາຍການຊ້າ */
const QuotePage = lazy(() => import('./QuotePage'));

type View = 'list' | 'board';
const VIEWS: ViewOption<View>[] = [
  { key: 'list', icon: 'fa-list', label: 'crmViewList' },
  { key: 'board', icon: 'fa-table-columns', label: 'crmViewBoard' },
];
/** ແຖບກັ່ນ: ຕ້ອງຕິດຕາມ (ຮອດ / ກາຍມື້ນັດ), ກຳລັງເປີດ, ແຕ່ລະສະຖານະ, ທັງໝົດ */
type Filter = 'due' | 'open' | 'all' | `s${number}`;

const lastText = (q: Quote, t: (key: string) => string) => {
  const a = q.last_activity;
  if (!a) return null;
  const kind = ACTIVITY_KINDS[a.kind];
  const outcome = a.outcome ? OUTCOMES[a.outcome] : null;
  return { icon: kind?.icon ?? 'fa-note-sticky', text: [kind ? t(kind.label) : a.kind, outcome ? t(outcome.label) : null].filter(Boolean).join(' · '), note: a.note, at: a.happened_at };
};

/** ໄອຄອນປະເພດເອກະສານ + ຫົວຂໍ້ (+ ໄອຄອນ Excel ຖ້າມີເນື້ອໃນ) */
const DocTitle = ({ q }: { q: Quote }) => {
  const t = useT();
  const doc = DOC_TYPES[q.doc_type] ?? DOC_TYPES[1];
  return (
    <span className="crm-doc-title">
      <i className={`fa-solid ${doc.icon}`} title={t(doc.label)} aria-label={t(doc.label)} />
      <span>{q.title}</span>
      {q.file_name && <i className="fa-solid fa-file-excel crm-file-mark" title={t('crmHasSheet')} aria-label={t('crmHasSheet')} />}
    </span>
  );
};

/** ໃບທີ່ຍັງເປີດ: ຢູ່ຂັ້ນປັດຈຸບັນມາດົນປານໃດ (ຕັ້ງແຕ່ປ່ຽນສະຖານະລ່າສຸດ) */
const StageAge = ({ q }: { q: Quote }) => {
  const t = useT();
  if (!isOpenQuote(q.status)) return null;
  const since = q.status_at ?? q.createdAt;
  const seconds = moment().diff(moment(since), 'seconds');
  return (
    <small className={`crm-stage-age${seconds > 14 * 86400 ? ' is-old' : ''}`} title={`${t('crmInStageSince')} ${moment(since).format('DD/MM/YYYY HH:mm')}`}>
      <i className="fa-regular fa-clock" /> {durationText(seconds, t)}
    </small>
  );
};

/** ບັດໃນກະດານ (ຖັນຕາມສະຖານະ) */
const BoardCard = ({ q, onOpen, onLog }: { q: Quote; onOpen: () => void; onLog: () => void }) => {
  const t = useT();
  const last = lastText(q, t);
  return (
    <article className={`crm-card${q.overdue ? ' is-late' : q.due ? ' is-due' : ''}`} role="button" tabIndex={0} onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
    >
      <header>
        <span className="acc-gl-mono">{q.quote_no}</span>
        <PeopleStack owner={q.owner} followers={q.followers} max={2} />
      </header>
      <b>{q.partner?.name}</b>
      <p><DocTitle q={q} /></p>
      {(q.team || isOpenQuote(q.status)) && (
        <div className="crm-card-meta">
          <TeamTag team={q.team} />
          <StageAge q={q} />
        </div>
      )}
      <footer>
        <strong>{quoteMoney(q.total, q.currency?.name)}</strong>
        {[QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(q.status) && <FollowUpBadge date={q.next_follow_up} hold={q.status === QUOTE_ON_HOLD} />}
      </footer>
      {last && <small className="crm-card-last"><i className={`fa-solid ${last.icon}`} /> {last.text} · {moment(last.at).fromNow()}</small>}
      {isOpenQuote(q.status) && q.status !== QUOTE_DRAFT && (
        <button type="button" className="crm-card-log" title={t('crmLogFollowUp')} aria-label={t('crmLogFollowUp')} onClick={(e) => { e.stopPropagation(); onLog(); }}>
          <i className="fa-solid fa-phone-volume" />
        </button>
      )}
    </article>
  );
};

/**
 * ໃບສະເໜີລາຄາ / ເອກະສານ CRM — ລາຍການ ຫຼື ກະດານຕາມສະຖານະ (ຮ່າງ → ກຳລັງຕິດຕາມ → ພັກ → ປິດໄດ້ / ຍົກເລີກ). ແຖບ "ຕ້ອງຕິດຕາມ" = ໃບທີ່ຮອດ / ກາຍມື້ນັດ.
 * ຜູ້ມີເມນູ CRM ເຫັນທຸກໃບຂອງບໍລິສັດ (ເລືອກ "ຂອງຂ້ອຍ" / ກັ່ນຕາມທີມໄດ້) ແລະ ຈັດການທີມ (CrmTeams).
 * ກົດແຖວ / ສ້າງໃໝ່ = ເປີດໜ້າເອກະສານເຕັມໜ້າຕ່າງ (QuotePage — ບໍ່ແມ່ນ popup);
 * ກົດແຈ້ງເຕືອນ CRM / ພາບລວມ = ເປີດໜ້າຂອງໃບນັ້ນ (useQuoteRequests)
 */
const QuotesWindow = () => {
  const t = useT();
  const [scope, setScope] = useState<Scope>('all');
  const [team, setTeam] = useState<TeamFilter>(null);
  const { data, loading, reload } = useQuotes(scope, team);
  const rows = useMemo(() => data?.data ?? [], [data]);
  /** ເຫັນທຸກໃບ (ມີເມນູ CRM) — server ເກົ່າບໍ່ສົ່ງ shared = ລະດັບສູງສຸດ */
  const shared = data?.shared ?? !!data?.top;
  const { data: teamData, reload: reloadTeams } = useCrmTeams(true);
  const teamOptions = useMemo(() => [
    ...(teamData?.data ?? []).map((tm) => ({ value: tm._uuid as number | string, label: tm.status === 1 ? tm.name : `${tm.name} (${t('crmTeamClosed')})` })),
    { value: 'none', label: t('crmNoTeam') },
  ], [teamData, t]);
  const [teamsOpen, setTeamsOpen] = useState(false);
  const [view, setView] = useSavedView<View>('crmQuotesView', VIEWS, 'list');
  const [filter, setFilter] = useState<Filter>('open');
  const [keyword, setKeyword] = useState('');
  const [logging, setLogging] = useState<Quote | null>(null);
  /** ໜ້າເອກະສານທີ່ເປີດຢູ່ — null = ລາຍການ, id null = ເອກະສານໃໝ່ */
  const [page, setPage] = useState<{ id: number | null } | null>(null);
  const pageDirty = useRef(false);
  const openPage = (id: number | null) => {
    pageDirty.current = false;
    setPage({ id });
  };

  // ຂໍເປີດຈາກແຈ້ງເຕືອນ / ພາບລວມ — ກຳລັງແກ້ເອກະສານອື່ນຄ້າງ = ຖາມກ່ອນ ບໍ່ໃຫ້ສິ່ງທີ່ແກ້ຫາຍ
  useQuoteRequests((id) => {
    if (page?.id === id) return;
    if (page && pageDirty.current) Notific.confirm(t('crmLeaveUnsaved'), () => openPage(id));
    else openPage(id);
  });

  const q = keyword.trim().toLowerCase();
  const searched = rows.filter((r) => !q || `${r.quote_no} ${r.title} ${r.partner?.name ?? ''} ${r.partner?.partner_code ?? ''} ${r.contact_name ?? ''} ${personName(r.owner)} ${r.team?.name ?? ''}`.toLowerCase().includes(q));
  const dueCount = searched.filter((r) => r.due).length;
  const shown = searched.filter((r) => {
    if (filter === 'due') return r.due;
    if (filter === 'open') return isOpenQuote(r.status);
    if (filter === 'all') return true;
    return r.status === Number(filter.slice(1));
  }).sort((a, b) => (filter === 'due' || filter === 'open'
    ? String(a.next_follow_up ?? '9999').localeCompare(String(b.next_follow_up ?? '9999')) || b._uuid - a._uuid
    : 0));
  const openRows = searched.filter((r) => [QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(r.status));

  const filters: { key: Filter; label: string; count: number; tone?: string }[] = [
    { key: 'due', label: 'crmFilterDue', count: dueCount, tone: dueCount ? 'is-alert' : '' },
    { key: 'open', label: 'crmFilterOpen', count: searched.filter((r) => isOpenQuote(r.status)).length },
    ...QUOTE_STATUS_ORDER.map((s) => ({ key: `s${s}` as Filter, label: QUOTE_STATUSES[s].label, count: searched.filter((r) => r.status === s).length })),
    { key: 'all', label: 'all', count: searched.length },
  ];

  const exportRows = () => {
    const c = {
      no: t('crmQuoteNo'), date: t('crmQuoteDate'), customer: t('crmCustomer'), title: t('crmQuoteTitle'), total: t('total'), cur: t('accountTypeCurrency'),
      status: t('status'), next: t('crmNextFollowUp'), owner: t('crmOwner'), team: t('crmTeam'),
    };
    exportExcel(shown.map((r) => ({
      [c.no]: r.quote_no,
      [c.date]: moment(r.quote_date).format('DD/MM/YYYY'),
      [c.customer]: r.partner?.name ?? '',
      [c.title]: r.title,
      [c.total]: Number(r.total),
      [c.cur]: r.currency?.name ?? 'LAK',
      [c.status]: t(QUOTE_STATUSES[r.status]?.label ?? ''),
      [c.next]: r.next_follow_up ? moment(r.next_follow_up).format('DD/MM/YYYY') : '',
      [c.owner]: personName(r.owner),
      [c.team]: r.team?.name ?? '',
    })), `quotations_${moment().format('YYYY-MM-DD')}`, t('accountAppCrmQuotes'));
  };

  return (
    <>
    {page && (
      <Suspense fallback={<div className="crm-sheet-empty"><Loader size="md" content={t('loadingDots')} vertical /></div>}>
        <QuotePage key={page.id ?? 'new'} id={page.id} onBack={() => setPage(null)} onChanged={reload}
          onDirty={(dirty) => { pageDirty.current = dirty; }}
        />
      </Suspense>
    )}
    <div className="acs-page acc-gl crm-page" hidden={!!page}>
      <div className="acc-gl-journal-bar">
        <div className="acs-stats">
          <span><b>{openRows.length}</b> {t('crmStatFollowing')}</span>
          <span className={dueCount ? 'is-red' : ''}><b>{dueCount}</b> {t('crmStatDue')}</span>
        </div>
        {shared && (
          <div className="acc-type-segment" role="tablist" aria-label={t('crmScope')}>
            {(['all', 'mine'] as Scope[]).map((s) => (
              <button key={s} type="button" role="tab" aria-selected={scope === s} className={scope === s ? 'is-active' : ''} onClick={() => setScope(s)}>
                {t(s === 'all' ? 'crmScopeAll' : 'crmScopeMine')}
              </button>
            ))}
          </div>
        )}
        {teamOptions.length > 1 && (
          <FilterSelect data={teamOptions} value={team} onChange={(v) => setTeam(v === null ? null : v === 'none' ? 'none' : Number(v))}
            placeholder={t('crmAllTeams')} width={170}
          />
        )}
        {shared && (
          <button type="button" className="acc-rp-btn" onClick={() => setTeamsOpen(true)} title={t('crmTeamsHint')}>
            <i className="fa-solid fa-people-group" /> {t('crmTeams')}
          </button>
        )}
        <ViewSwitch views={VIEWS} value={view} onChange={setView} compact />
        <SearchBox value={keyword} onChange={setKeyword} placeholder={t('crmSearch')} />
        <button type="button" className="acc-rp-btn" onClick={exportRows} disabled={!shown.length}>
          <i className="fa-solid fa-file-excel" /> Excel
        </button>
        <button type="button" className="acc-class-add" disabled={!canCreate} onClick={() => openPage(null)}>
          <i className="fa-solid fa-plus" /> {t('crmNewQuote')}
        </button>
      </div>

      {view === 'list' && (
        <div className="acc-type-segment acc-gl-source-filter crm-filters" role="tablist">
          {filters.map((f) => (
            <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} className={`${filter === f.key ? 'is-active' : ''} ${f.tone ?? ''}`} onClick={() => setFilter(f.key)}>
              {t(f.label)} <em>{f.count}</em>
            </button>
          ))}
        </div>
      )}

      {loading && !data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !rows.length ? (
        <div className="acc-class-empty crm-empty">
          <i className="fa-solid fa-file-signature" />
          <p>{t('crmEmpty')}</p>
          <small>{t('crmEmptyHint')}</small>
          {canCreate && <button type="button" className="acc-class-add" onClick={() => openPage(null)}><i className="fa-solid fa-plus" /> {t('crmNewQuote')}</button>}
        </div>
      ) : view === 'board' ? (
        <div className="crm-board">
          {QUOTE_STATUS_ORDER.map((s) => {
            const cards = searched.filter((r) => r.status === s)
              .sort((a, b) => String(a.next_follow_up ?? '9999').localeCompare(String(b.next_follow_up ?? '9999')) || b._uuid - a._uuid);
            const meta = QUOTE_STATUSES[s];
            const totals = new Map<string, number>();
            cards.forEach((c) => totals.set(c.currency?.name ?? 'LAK', (totals.get(c.currency?.name ?? 'LAK') ?? 0) + Number(c.total)));
            return (
              <section key={s} className={`crm-col acc-tone ${meta.tone}`}>
                <header>
                  <span><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)} <em>{cards.length}</em></span>
                  <small>{[...totals].map(([cur, sum]) => quoteMoney(sum, cur)).join(' · ') || '—'}</small>
                </header>
                <div className="crm-col-body">
                  {cards.length
                    ? cards.map((c) => <BoardCard key={c._uuid} q={c} onOpen={() => openPage(c._uuid)} onLog={() => setLogging(c)} />)
                    : <p className="crm-col-empty">{t('crmColEmpty')}</p>}
                </div>
              </section>
            );
          })}
        </div>
      ) : !shown.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-mug-hot" /><p>{t(filter === 'due' ? 'crmNothingDue' : 'rpEmpty')}</p></div>
      ) : (
        <div className="acc-gl-group">
          <div className="acc-rp-scroll">
            <table className="acc-gl-table crm-table">
              <thead>
                <tr>
                  <th>{t('crmQuoteNo')}</th>
                  <th>{t('crmCustomer')}</th>
                  <th className="is-num">{t('total')}</th>
                  <th>{t('crmNextFollowUp')}</th>
                  <th>{t('crmLastFollowUp')}</th>
                  <th>{t('crmTeam')}</th>
                  <th>{t('status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const last = lastText(r, t);
                  return (
                    <tr key={r._uuid} className={`is-click${r.status === QUOTE_LOST ? ' is-reversed' : ''}${r.overdue ? ' is-late' : ''}`} onClick={() => openPage(r._uuid)}>
                      <td>
                        <b className="acc-gl-mono">{r.quote_no}</b>
                        <small className="acc-gl-ref">{moment(r.quote_date).format('DD/MM/YYYY')}</small>
                      </td>
                      <td className="crm-cell-customer">
                        <b>{r.partner?.name}</b>
                        <small className="acc-gl-ref"><DocTitle q={r} /></small>
                      </td>
                      <td className="is-num is-strong">{quoteMoney(r.total, r.currency?.name)}</td>
                      <td>{[QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(r.status) ? <FollowUpBadge date={r.next_follow_up} hold={r.status === QUOTE_ON_HOLD} /> : <span className="crm-due is-none">—</span>}</td>
                      <td className="crm-cell-last">
                        {last ? (
                          <>
                            <span><i className={`fa-solid ${last.icon}`} /> {last.text}</span>
                            <small className="acc-gl-ref">{moment(last.at).format('DD/MM HH:mm')}{last.note ? ` · ${last.note}` : ''}</small>
                          </>
                        ) : <span className="text-muted">—</span>}
                      </td>
                      <td className="crm-cell-team">
                        <PeopleStack owner={r.owner} followers={r.followers} />
                        <TeamTag team={r.team} />
                      </td>
                      <td><QuoteStatusPill status={r.status} /></td>
                      <td className="acc-gl-tree-actions" onClick={(e) => e.stopPropagation()}>
                        {isOpenQuote(r.status) && r.status !== QUOTE_DRAFT && (
                          <button type="button" className="acc-gl-act" title={t('crmLogFollowUp')} aria-label={t('crmLogFollowUp')} onClick={() => setLogging(r)}>
                            <i className="fa-solid fa-phone-volume" />
                          </button>
                        )}
                        {r.status === QUOTE_WON && <span className="crm-won-mark" title={t('crmStatusWon')}><i className="fa-solid fa-trophy" /></span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {logging && <FollowUpForm quote={logging} onClose={() => setLogging(null)} onSaved={reload} />}
      {teamsOpen && <CrmTeams onClose={() => setTeamsOpen(false)} onChanged={() => { reloadTeams(); reload(); }} />}
    </div>
    </>
  );
};

export default QuotesWindow;
