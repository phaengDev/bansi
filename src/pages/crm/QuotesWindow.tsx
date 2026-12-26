import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { exportExcel } from '../../utils/exportHelpers';
import { canCreate, canEdit } from '../../utils/localStorage';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import ViewSwitch, { useSavedView, type ViewOption } from '../../components/Elements/ViewSwitch';
import {
  PROJECT_CLOSED, docTypeName, passesFilters, personName, quoteBranch, stageName, useCrmProjects, useCrmTeams, useQuoteRequests, useQuotes, type CrmProject, type Quote,
} from './crmApi';
import { DropMenu, LoadFailed } from './crmKit';
import { FollowUpModal } from './FollowUpComposer';
import PipelineKanban from './PipelineKanban';
import PipelineList from './PipelineList';
import PipelineSearch, { type PipelineQuery } from './PipelineSearch';
import { useHrFeatures } from '../account/accountSettings';
import { useBranchChoices, useBranchName } from '../hr/branch/branchKit';
import type { QuoteDraft } from './quoteDraft';

/** ຟອມ, ໂປຣເຈັກ, ທີມ, ລາຍງານ ແລະ ລູກຄ້າ ໂຫຼດເມື່ອເປີດເທື່ອທຳອິດ — ບໍ່ໃຫ້ທໍ່ການຂາຍຊ້າ */
const QuoteForm = lazy(() => import('./QuoteForm'));
const ProjectsView = lazy(() => import('./ProjectsView'));
const ProjectDialog = lazy(() => import('./ProjectDialog'));
const DocTypesDialog = lazy(() => import('./DocTypesDialog'));
const TeamsView = lazy(() => import('./TeamsView'));
const CrmOverview = lazy(() => import('./CrmOverview'));
const CustomersView = lazy(() => import('./CustomersView'));

type View = 'kanban' | 'list';
const VIEWS: ViewOption<View>[] = [
  { key: 'kanban', icon: 'fa-table-columns', label: 'crmViewBoard' },
  { key: 'list', icon: 'fa-list', label: 'crmViewList' },
];
type Tab = 'pipeline' | 'projects' | 'teams' | 'report' | 'customers';
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'pipeline', label: 'crmPipeline', icon: 'fa-bars-progress' },
  { key: 'projects', label: 'taskProject', icon: 'fa-diagram-project' },
  { key: 'teams', label: 'crmTeams', icon: 'fa-people-group' },
  { key: 'report', label: 'crmReport', icon: 'fa-chart-simple' },
  { key: 'customers', label: 'crmCustomersAll', icon: 'fa-building-user' },
];
const NO_BRANCHES: { value: number; label: string }[] = [];
const EMPTY_QUERY: PipelineQuery = { keyword: '', filters: [], teams: [], branches: [], groupBy: null };

/** ໂປຣເຈັກທີ່ເບິ່ງຄັ້ງຫຼ້າສຸດ ('all' = ທຸກໂປຣເຈັກ) */
const PROJECT_KEY = 'crmPipelineProject';
const readProject = (): number | 'all' | null => {
  const saved = localStorage.getItem(PROJECT_KEY);
  return saved === 'all' ? 'all' : Number(saved) || null;
};

const Waiting = () => {
  const t = useT();
  return <div className="crm-blank"><Loader size="md" content={t('loadingDots')} vertical /></div>;
};
const searchText = (r: Quote) =>
  `${r.quote_no} ${r.title} ${r.partner?.name ?? ''} ${r.partner?.partner_code ?? ''} ${r.contact_name ?? ''} ${r.contact_position ?? ''} ${r.contact_phone ?? ''} ${personName(r.owner)} ${r.team?.name ?? ''} ${r.project?.name ?? ''} ${r.stage?.name ?? ''} ${r.doc?.name ?? ''}`.toLowerCase();

/**
 * ໂປຣແກຣມ CRM (ແນວ Odoo ໃນແບບຂອງເຮົາ): ເມນູເທິງ ທໍ່ການຂາຍ / ໂປຣເຈັກ / ທີມຂາຍ / ລາຍງານ / ລູກຄ້າທັງໝົດ.
 * ທໍ່ການຂາຍ = ເລືອກໂປຣເຈັກ (ແຕ່ລະອັນມີຂັ້ນຕອນຂອງມັນ) → kanban ຕາມຂັ້ນ (ລາກຍ້າຍຂັ້ນ) ຫຼື ລາຍການ (ຈັດກຸ່ມ), ຄົ້ນຫາ + ຕົວກັ່ນໃນຊ່ອງດຽວ; ກົດໃບ = ຟອມຂອງໃບໃນໜ້າຕ່າງນີ້ (ເລື່ອນໃບກ່ອນ / ຕໍ່ໄປໄດ້).
 * ຫົວໜ້າເຫັນໃບຂອງລູກທີມ, ພະນັກງານເຫັນສະເພາະຂອງຕົນ, ຜູ້ດູແລລະບົບເຫັນທັງໝົດ; ກົດແຈ້ງເຕືອນ CRM = ເປີດໃບນັ້ນ (useQuoteRequests)
 */
const QuotesWindow = () => {
  const t = useT();
  const { data, loading, failed, reload } = useQuotes('all');
  const rows = useMemo(() => data?.data ?? [], [data]);
  /** ມີເມນູ CRM = ມີແທັບ ໂປຣເຈັກ / ທີມຂາຍ / ລາຍງານ / ລູກຄ້າ */
  const shared = !!data?.shared;
  // ສາຂາ (ຕົວກັ່ນ, ຈັດກຸ່ມ, ຖັນ Excel): ບໍລິສັດໃຊ້ສາຂາ ແລະ ບັນຊີເຫັນຫຼາຍກວ່າ 1 ແຫ່ງ
  const { branches: branchesOn } = useHrFeatures();
  const branchChoices = useBranchChoices();
  const branchName = useBranchName();
  const branches = data?.leads && branchesOn && branchChoices.length > 1 ? branchChoices : NO_BRANCHES;
  const { data: teamData, loading: teamsLoading, failed: teamsFailed, reload: reloadTeams } = useCrmTeams(true);
  const teams = useMemo(() => teamData?.data ?? [], [teamData]);
  const { data: projectData, loading: projectsLoading, failed: projectsFailed, reload: reloadProjects } = useCrmProjects();
  const projects = useMemo(() => projectData?.data ?? [], [projectData]);
  const canManage = !!projectData?.can_manage;
  const [tab, setTab] = useState<Tab>('pipeline');
  const [choice, setChoiceState] = useState(readProject);
  /** ເປີດເບິ່ງໂປຣເຈັກທີ່ປິດແລ້ວ (ຈາກແທັບໂປຣເຈັກ) — ບໍ່ຈື່ໄວ້, ເລືອກອັນອື່ນ ຫຼື ເປີດໃໝ່ = ກັບໄປອັນທີ່ໃຊ້ຢູ່ */
  const [peek, setPeek] = useState<number | null>(null);
  const isClosed = (id: number | 'all') => projects.find((p) => p._uuid === id)?.status === PROJECT_CLOSED;
  const setChoice = (next: number | 'all') => {
    if (next !== 'all' && isClosed(next)) {
      setPeek(next);
      return;
    }
    setPeek(null);
    setChoiceState(next);
    try {
      localStorage.setItem(PROJECT_KEY, String(next));
    } catch {
      // ບໍ່ມີ storage
    }
  };
  /** null = ທຸກໂປຣເຈັກລວມກັນ; ບໍ່ເຄີຍເລືອກ ຫຼື ອັນທີ່ເລືອກຖືກລຶບ / ປິດ = ໂປຣເຈັກທົ່ວໄປ */
  const project = projects.find((p) => p._uuid === peek)
    ?? (choice === 'all' ? null : projects.find((p) => p._uuid === choice && p.status !== PROJECT_CLOSED) ?? projects.find((p) => p.is_default) ?? null);
  const [dialog, setDialog] = useState<{ project: CrmProject | null; focusStage?: number } | null>(null);
  const [editingDocs, setEditingDocs] = useState(false);
  const [view, setView] = useSavedView<View>('crmPipelineView', VIEWS, 'kanban');
  const [query, setQueryState] = useState<PipelineQuery>(EMPTY_QUERY);
  const [logging, setLogging] = useState<Quote | null>(null);
  /** ຟອມທີ່ເປີດຢູ່ — id null = ໃບໃໝ່ (key ແຍກແຕ່ລະເທື່ອ); ids = ລຳດັບທີ່ເຫັນຕອນກົດ (pager) */
  const [page, setPage] = useState<{ id: number | null; key: string; ids: number[]; initial?: Partial<QuoteDraft> } | null>(null);
  const pageDirty = useRef(false);

  const openPage = (id: number, ids: number[] = []) => {
    pageDirty.current = false;
    setPage({ id, key: String(id), ids });
  };
  const openNew = (initial?: Partial<QuoteDraft>) => {
    pageDirty.current = false;
    setPage({ id: null, key: `new-${Date.now()}`, ids: [], initial: { projectId: project?.status === PROJECT_CLOSED ? null : project?._uuid ?? null, ...initial } });
  };
  /** ຈັດກຸ່ມມີສະເພາະລາຍການ — ເລືອກຈັດກຸ່ມ = ໄປໜ້າລາຍການ */
  const setQuery = (next: PipelineQuery) => {
    if (next.groupBy && next.groupBy !== query.groupBy) setView('list');
    setQueryState(next);
  };

  // ຂໍເປີດຈາກແຈ້ງເຕືອນ — ກຳລັງແກ້ໃບອື່ນຄ້າງ = ຖາມກ່ອນ ບໍ່ໃຫ້ສິ່ງທີ່ແກ້ຫາຍ
  useQuoteRequests((id) => {
    if (page?.id === id) return;
    if (page && pageDirty.current) Notific.confirm(t('crmLeaveUnsaved'), () => openPage(id));
    else openPage(id);
  });
  // ທໍ່ການຂາຍໃຊ້ຮ່ວມກັນຫຼາຍຄົນ — ກັບມາທີ່ແທັບນີ້ = ໂຫຼດຄືນ
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void reload();
      void reloadTeams();
      void reloadProjects();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload, reloadTeams, reloadProjects]);

  /** ໃບຂອງໂປຣເຈັກທີ່ເລືອກ */
  const projectId = project?._uuid;
  const pool = useMemo(() => (projectId ? rows.filter((r) => r.project_id === projectId) : rows), [rows, projectId]);
  const shown = useMemo(() => {
    const words = query.keyword.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return pool.filter((r) => passesFilters(r, query.filters)
      && (!query.teams.length || query.teams.includes(r.team_id ?? 'none'))
      && (!query.branches.length || query.branches.includes(quoteBranch(r) ?? -1))
      && (!words.length || words.every((w) => searchText(r).includes(w))));
  }, [pool, query]);
  /** ເປີດແທັບ = ໂຫຼດຂໍ້ມູນຂອງມັນຄືນ (ຄົນອື່ນຫາກໍ່ແກ້ ຫຼື ໂຫຼດຄັ້ງກ່ອນບໍ່ສຳເລັດ) */
  const openTab = (next: Tab) => {
    setTab(next);
    if (next === tab) return;
    if (next === 'teams') void reloadTeams();
    if (next === 'projects') void reloadProjects();
  };
  const reloadAll = () => {
    void reload();
    void reloadTeams();
    void reloadProjects();
  };

  const exportRows = () => {
    const c = {
      no: t('crmQuoteNo'), date: t('crmQuoteDate'), customer: t('crmCustomer'), title: t('crmQuoteTitle'), total: t('crmAmount'), cur: t('accountTypeCurrency'),
      status: t('crmStage'), next: t('crmNextFollowUp'), owner: t('crmOwner'), team: t('crmTeam'), project: t('taskProject'), doc: t('crmDocType'),
    };
    exportExcel(shown.map((r) => ({
      [c.no]: r.quote_no,
      [c.date]: moment(r.quote_date).format('DD/MM/YYYY'),
      [c.customer]: r.partner?.name ?? '',
      [c.doc]: docTypeName(r.doc, t),
      [c.title]: r.title,
      [c.total]: Number(r.total),
      [c.cur]: r.currency?.name ?? 'LAK',
      [c.project]: r.project?.name ?? '',
      [c.status]: stageName(r.stage, r.status, t),
      [c.next]: r.next_follow_up ? moment(r.next_follow_up).format('DD/MM/YYYY') : '',
      [c.owner]: personName(r.owner),
      [c.team]: r.team?.name ?? '',
      ...(branches.length ? { [t('hrBranch')]: r.owner ? branchName(r.owner.branch_id) ?? '' : '' } : {}),
    })), `quotations_${moment().format('YYYY-MM-DD')}`, t('accountAppCrmQuotes'));
  };

  const pageIndex = page?.id ? page.ids.indexOf(page.id) : -1;
  const filtering = !!(query.keyword.trim() || query.filters.length || query.teams.length || query.branches.length);
  const tabs = TABS.filter((x) => x.key === 'pipeline' || shared);

  return (
    <div className="crm-app">
      {page && (
        <Suspense fallback={<Waiting />}>
          <QuoteForm key={page.key} id={page.id} initial={page.initial} projects={projects} crumb={t(TABS.find((x) => x.key === tab)!.label)}
            pager={pageIndex >= 0 ? { index: pageIndex, total: page.ids.length, go: (step) => openPage(page.ids[pageIndex + step], page.ids) } : null}
            onBack={() => setPage(null)} onChanged={reloadAll} onDirty={(dirty) => { pageDirty.current = dirty; }}
          />
        </Suspense>
      )}
      <div className="crm-home" hidden={!!page}>
        {tabs.length > 1 && (
          <nav className="crm-nav" aria-label="CRM">
            <b><i className="fa-solid fa-handshake" /> CRM</b>
            {tabs.map((x) => (
              <button key={x.key} type="button" aria-current={tab === x.key ? 'page' : undefined} className={tab === x.key ? 'is-active' : ''} onClick={() => openTab(x.key)}>
                <i className={`fa-solid ${x.icon}`} /> {t(x.label)}
              </button>
            ))}
          </nav>
        )}

        {tab === 'projects' ? (
          <Suspense fallback={<Waiting />}>
            <ProjectsView projects={projects} quotes={rows} onOpen={openPage} loading={projectsLoading} failed={projectsFailed && !projectData} canManage={canManage} onEdit={(p) => setDialog({ project: p })}
              onPipeline={(p) => { setChoice(p._uuid); setQueryState(EMPTY_QUERY); setTab('pipeline'); }} onChanged={() => { void reloadProjects(); void reload(); }}
            />
          </Suspense>
        ) : tab === 'teams' ? (
          <Suspense fallback={<Waiting />}>
            <TeamsView teams={teams} loading={teamsLoading} failed={teamsFailed && !teamData} canManage={!!teamData?.can_manage} onChanged={() => { void reloadTeams(); void reload(); }}
              onPipeline={(team) => { setChoice('all'); setQueryState({ ...EMPTY_QUERY, teams: [team._uuid] }); setTab('pipeline'); }}
            />
          </Suspense>
        ) : tab === 'report' ? (
          <Suspense fallback={<Waiting />}><CrmOverview quotes={rows} onOpen={(id) => openPage(id)} onLog={setLogging} /></Suspense>
        ) : tab === 'customers' ? (
          <Suspense fallback={<Waiting />}><CustomersView quotes={rows} top={!!data?.top} shown={!page} onOpen={openPage} onNew={openNew} onLog={setLogging} /></Suspense>
        ) : (
          <>
            <div className="crm-cp">
              <button type="button" className="crm-btn is-primary" disabled={!canCreate} onClick={() => openNew()}><i className="fa-solid fa-plus" /> {t('crmNew')}</button>
              {projects.length > 0 && (
                <DropMenu label={t('crmProjectPick')} align="start" className="crm-project-switch" items={[
                  ...projects.filter((p) => p.status !== PROJECT_CLOSED || p._uuid === project?._uuid).map((p) => ({
                    key: String(p._uuid), icon: 'fa-diagram-project', color: p.color ?? undefined, label: p.name, count: p.open, active: p._uuid === project?._uuid, onClick: () => setChoice(p._uuid),
                  })),
                  projects.length > 1 ? { key: 'all', icon: 'fa-layer-group', label: t('taskAllProjects'), active: !project, onClick: () => setChoice('all') } : null,
                  null,
                  canManage && canCreate ? { key: 'new', icon: 'fa-plus', label: t('crmProjectNew'), onClick: () => setDialog({ project: null }) } : null,
                  canManage && canEdit && project ? { key: 'edit', icon: 'fa-sliders', label: t('crmStagesEdit'), onClick: () => setDialog({ project }) } : null,
                ]}
                >
                  <i className={`fa-solid ${project ? 'fa-diagram-project' : 'fa-layer-group'}`} style={{ color: project?.color ?? undefined }} /> <b>{project?.name ?? t('taskAllProjects')}</b> <i className="fa-solid fa-caret-down" />
                </DropMenu>
              )}
              <PipelineSearch query={query} onChange={setQuery} teams={teams} branches={branches} />
              <div className="crm-cp-right">
                <span className="crm-count" aria-live="polite">{filtering ? `${shown.length} / ${pool.length}` : pool.length}</span>
                <DropMenu icon="fa-gear" label={t('crmMoreActions')} items={[
                  { key: 'excel', icon: 'fa-file-excel', label: t('crmExportExcel'), disabled: !shown.length, onClick: exportRows },
                  { key: 'reload', icon: 'fa-rotate', label: t('crmReload'), onClick: reloadAll },
                  null,
                  canManage && canCreate && canEdit ? { key: 'docs', icon: 'fa-file-lines', label: t('crmDocTypesEdit'), onClick: () => setEditingDocs(true) } : null,
                ]} />
                <ViewSwitch views={VIEWS} value={view} onChange={setView} compact />
              </div>
            </div>
            {(loading && !data) || (projectsLoading && !projectData) ? <Waiting /> : (failed && !data) || (projectsFailed && !projectData) ? <LoadFailed onRetry={reloadAll} /> : !pool.length && view === 'list' ? (
              <div className="crm-blank">
                <i className="fa-solid fa-file-signature" />
                <p>{t('crmEmpty')}</p>
                <small>{t('crmEmptyHint')}</small>
                {canCreate && <button type="button" className="crm-btn is-primary" onClick={() => openNew()}><i className="fa-solid fa-plus" /> {t('crmNewQuote')}</button>}
              </div>
            ) : pool.length > 0 && !shown.length ? (
              <div className="crm-blank">
                <i className="fa-solid fa-filter-circle-xmark" />
                <p>{t('crmNoMatch')}</p>
                <button type="button" className="crm-btn" onClick={() => setQueryState({ ...EMPTY_QUERY, groupBy: query.groupBy })}>{t('crmClearFilters')}</button>
              </div>
            ) : view === 'kanban'
              ? (
                <PipelineKanban rows={shown} project={project} projects={projects} canManage={canManage} onOpen={openPage} onLog={setLogging} onNew={openNew}
                  onChanged={() => { void reload(); void reloadProjects(); }} onEditStage={(stage) => project && setDialog({ project, focusStage: stage._uuid })} onStagesChanged={reloadProjects}
                />
              )
              : <PipelineList rows={shown} groupBy={query.groupBy} withProject={!project && projects.length > 1} onOpen={openPage} onLog={setLogging} />}
          </>
        )}
      </div>
      {dialog && (
        <Suspense fallback={null}>
          <ProjectDialog project={dialog.project} projects={projects} focusStage={dialog.focusStage} onClose={() => setDialog(null)}
            onSaved={(id) => {
              void reloadProjects();
              void reload();
              // ໂປຣເຈັກໃໝ່ = ໄປກະດານຂອງມັນເລີຍ
              if (dialog.project) return;
              setChoice(id);
              setTab('pipeline');
            }}
          />
        </Suspense>
      )}
      {editingDocs && <Suspense fallback={null}><DocTypesDialog onClose={() => setEditingDocs(false)} onSaved={() => void reload()} /></Suspense>}
      {logging && <FollowUpModal quote={logging} onClose={() => setLogging(null)} onSaved={reload} />}
    </div>
  );
};

export default QuotesWindow;
