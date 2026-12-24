import { useEffect, useState, type KeyboardEvent } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { deleteApi, getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { useMyBranches } from '../../account/accountMenus';
import { useEmployees } from '../../../utils/selectOption';
import { SearchBox } from '../../account/setting/settingKit';
import { useBranchView } from '../branch/branchKit';
import { refreshHrPending } from '../hrPending';
import TaskAssigneePicker from '../task/TaskAssigneePicker';
import { taskPersonOf, type TaskPerson } from '../task/taskApi';
import {
  AP_CONFIRMED, AP_SUBMITTED, AP_WAITING, GRADES, ROUND_CLOSED, ROUND_OPEN, day, isExcluded, personName, rangeText,
  type AppraisalRow, type Criterion, type Round,
} from './appraisalApi';
import { AppraisalStatus, ExcludeModal, ExcludedPill, GradeBadge, PersonCell, restoreAppraisal } from './appraisalKit';
import AppraisalSheet from './AppraisalSheet';
import RoundForm from './RoundForm';
import CriteriaModal from './CriteriaModal';

type RoundDetail = Round & { people: AppraisalRow[] };
type Tab = 'all' | 'waiting' | 'submitted' | 'confirmed' | 'excluded';
/** ແຖບ "ບໍ່ປະເມີນ" ແຍກອອກ — ແຖບອື່ນບໍ່ນັບຄົນທີ່ໝາຍບໍ່ປະເມີນ */
const TABS: { key: Tab; label: string; match: (r: AppraisalRow) => boolean }[] = [
  { key: 'all', label: 'all', match: (r) => !isExcluded(r) },
  { key: 'waiting', label: 'aprWaitingScore', match: (r) => !isExcluded(r) && r.status === AP_WAITING },
  { key: 'submitted', label: 'aprStatusSubmitted', match: (r) => !isExcluded(r) && r.status === AP_SUBMITTED },
  { key: 'confirmed', label: 'aprStatusConfirmed', match: (r) => !isExcluded(r) && r.status === AP_CONFIRMED },
  { key: 'excluded', label: 'aprExcluded', match: isExcluded },
];

/**
 * ເພີ່ມຄົນເຂົ້າຮອບທີ່ເປີດຢູ່ — ກ່ອງເລືອກຄົນອັນດຽວກັບວຽກ / ການປະຊຸມ (ຄົ້ນຫາ, ກັ່ນພະແນກ, ຕິກຫຼາຍຄົນ).
 * ຄົນທີ່ປະເມີນຢູ່ແລ້ວບໍ່ຂຶ້ນ; ຄົນທີ່ໝາຍ "ບໍ່ປະເມີນ" ຂຶ້ນພ້ອມປ້າຍ — ເລືອກ = ເອົາກັບມາປະເມີນ
 */
const AddPeopleModal = ({ round, onClose, onDone }: { round: RoundDetail; onClose: () => void; onDone: () => void }) => {
  const t = useT();
  const employees = useEmployees();
  const [ids, setIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const excludedIds = new Set(round.people.filter(isExcluded).map((p) => p.employee?._uuid));
  const activeIds = new Set(round.people.filter((p) => !isExcluded(p)).map((p) => p.employee?._uuid));
  const people: TaskPerson[] = employees.filter((e) => !activeIds.has(e._uuid)).map(taskPersonOf);
  const submit = async () => {
    if (!ids.length) return Notific.warning(t('aprPickPeople'));
    try {
      setSaving(true);
      const res = await postApi(`/appraisal/round/${btoa(String(round._uuid))}/people`, { employee_ids: ids });
      Notific.success(res.data.message ?? 'saveSuccessDone');
      onDone();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <TaskAssigneePicker people={people} value={ids} onChange={setIds} onClose={onClose} max={people.length || 1}
      title={t('aprAddPeople')} hint={round.name}
      note={<><i className="fa-solid fa-circle-info" /> {t('aprAddPeopleNote').replace('{n}', String(activeIds.size))}</>}
      tagOf={(p) => excludedIds.has(p.employee_id) && <span className="apr-pick-tag"><i className="fa-solid fa-user-slash" /> {t('aprExcludedBack')}</span>}
      submit={{ label: ids.length ? t('aprAddPeopleN').replace('{n}', String(ids.length)) : t('aprAddPeople'), icon: 'fa-user-plus', saving, onSubmit: submit }}
    />
  );
};

/** ບັດຮອບໃນແຖບຊ້າຍ — ຄວາມຄືບໜ້າ = ຢືນຢັນແລ້ວ / ທັງໝົດ */
const RoundItem = ({ round, active, onClick }: { round: Round; active: boolean; onClick: () => void }) => {
  const t = useT();
  const c = round.counts;
  const pct = c.total ? Math.round((c.confirmed / c.total) * 100) : 0;
  const overdue = round.status === ROUND_OPEN && !!round.due_date && round.due_date < moment().format('YYYY-MM-DD') && c.confirmed < c.total;
  return (
    <button type="button" className={`apr-round${active ? ' is-active' : ''}${round.status === ROUND_CLOSED ? ' is-closed' : ''}`} onClick={onClick}>
      <span className="apr-round-name">
        <b>{round.name}</b>
        {round.status === ROUND_CLOSED && <em><i className="fa-solid fa-lock" /> {t('aprClosed')}</em>}
      </span>
      <small>{rangeText(round.start_date, round.end_date)}</small>
      <span className="apr-progress"><span style={{ width: `${pct}%` }} /></span>
      <span className="apr-round-meta">
        <span>{c.confirmed}/{c.total} {t('aprConfirmedShort')}</span>
        {c.submitted > 0 && <span className="is-submitted"><i className="fa-solid fa-paper-plane" /> {c.submitted}</span>}
        {!!c.excluded && <span className="is-excluded" title={t('aprExcluded')}><i className="fa-solid fa-user-slash" /> {c.excluded}</span>}
        {overdue && <span className="is-overdue"><i className="fa-solid fa-clock" /> {t('aprOverdue')}</span>}
      </span>
    </button>
  );
};

/**
 * ການປະເມີນຜົນງານ (ໜ້າຕ່າງຂອງຕົນເອງເທິງ desktop) — ຊ້າຍ: ຮອບປະເມີນ (ເປີດຮອບໃໝ່, ເກນ); ຂວາ: ຄົນໃນຮອບ + ສະຖານະ + ຄະແນນ.
 * ກົດຄົນ = ແຜ່ນປະເມີນ (ຕົວເລກຈາກລະບົບ, AI ວິເຄາະ, ຄະແນນ, ຢືນຢັນ / ສົ່ງຄືນ)
 */
const AppraisalPage = () => {
  const t = useT();
  // ຮອບ ແລະ ເກນ ເປັນຂອງທັງບໍລິສັດ — ບັນຊີຂອງສາຂາ ເພີ່ມຄົນ / ໃຫ້ຄະແນນ / ຢືນຢັນ ໄດ້ສະເພາະຄົນຂອງສາຂາຕົນ
  const limited = !!useMyBranches();
  const [rounds, setRounds] = useState<Round[] | null>(null);
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [aiOn, setAiOn] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<RoundDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [tab, setTab] = useState<Tab>('all');
  const [keyword, setKeyword] = useState('');
  const branches = useBranchView();
  const [opening, setOpening] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingRound, setEditingRound] = useState(false);
  const [editingCriteria, setEditingCriteria] = useState(false);
  const [adding, setAdding] = useState(false);
  /** ແຖວທີ່ກຳລັງໝາຍ "ບໍ່ປະເມີນ" */
  const [excluding, setExcluding] = useState<AppraisalRow | null>(null);

  const loadRounds = async (pick?: number) => {
    try {
      const res = await getApi('/appraisal/round');
      const list: Round[] = res.data.data;
      setRounds(list);
      setAiOn(!!res.data.ai);
      setSelected((cur) => pick ?? (cur && list.some((r) => r._uuid === cur) ? cur : list[0]?._uuid ?? null));
    } catch (error) {
      setRounds([]);
      Notific.error(getErrorMessage(error));
    }
  };
  const loadCriteria = async () => {
    try {
      const res = await getApi('/appraisal/criteria');
      setCriteria(res.data.data);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  };
  const loadDetail = async (id = selected) => {
    if (!id) return setDetail(null);
    try {
      setLoadingDetail(true);
      const res = await getApi(`/appraisal/round/${btoa(String(id))}`);
      setDetail(res.data.data);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    loadRounds();
    loadCriteria();
  }, []);
  useEffect(() => {
    loadDetail(selected);
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const changed = () => {
    loadDetail();
    loadRounds();
    refreshHrPending();
  };

  const setRoundStatus = (round: RoundDetail, status: number) =>
    Notific.confirm(t(status === ROUND_CLOSED ? 'aprCloseConfirm' : 'aprReopenConfirm'), async () => {
      try {
        await putApi(`/appraisal/round/${btoa(String(round._uuid))}`, { status });
        Notific.success('saveSuccessDone');
        changed();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });
  const removeRound = (round: RoundDetail) =>
    Notific.confirm(`${t('aprDeleteConfirm')} ${round.name}`, async () => {
      try {
        await deleteApi(`/appraisal/round/${btoa(String(round._uuid))}`);
        Notific.success('acsDeleted');
        setSelected(null);
        loadRounds();
        refreshHrPending();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });

  const restore = async (row: AppraisalRow) => {
    if (await restoreAppraisal(row._uuid)) changed();
  };
  const open = (id: number) => setOpening(id);
  const openByKey = (event: KeyboardEvent<HTMLDivElement>, id: number) => {
    if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    open(id);
  };

  const people = (detail?.people ?? []).filter((r) => branches.keep(r.employee?.branch_id));
  const q = keyword.trim().toLowerCase();
  const current = TABS.find((x) => x.key === tab)!;
  const shown = people.filter((r) => current.match(r)
    && (!q || `${r.employee?.emp_code ?? ''} ${personName(r.employee)} ${r.employee?.department ?? ''} ${personName(r.reviewer)}`.toLowerCase().includes(q)));
  const grades = GRADES.map((g) => ({ ...g, count: people.filter((p) => !isExcluded(p) && p.status === AP_CONFIRMED && p.grade === g.grade).length }));
  /** ຄົນແຕ່ລະຂັ້ນ (ຕາມສາຂາທີ່ເລືອກ) */
  const countOf = (status: number) => people.filter((p) => !isExcluded(p) && p.status === status).length;
  const excludedCount = people.filter(isExcluded).length;
  const roundOpen = detail?.status === ROUND_OPEN;
  // ແຖບ "ບໍ່ປະເມີນ" ຂຶ້ນສະເພາະຕອນມີຄົນ (ຫຼື ກຳລັງເບິ່ງຢູ່)
  const tabs = TABS.filter((x) => x.key !== 'excluded' || excludedCount > 0 || tab === 'excluded');

  if (!rounds) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;

  return (
    <div className="acs-page apr-page">
      <aside className="apr-rounds">
        <div className="apr-rounds-head">
          <b>{t('aprRounds')}</b>
          {!limited && (
            <span>
              <button type="button" className="acc-rp-btn" title={t('aprCriteriaTitle')} onClick={() => setEditingCriteria(true)}>
                <i className="fa-solid fa-sliders" /> {t('aprCriteriaShort')}
              </button>
              <button type="button" className="acc-class-add" disabled={!canCreate} onClick={() => setCreating(true)}>
                <i className="fa-solid fa-plus" /> {t('aprNewRoundShort')}
              </button>
            </span>
          )}
        </div>
        {!rounds.length ? (
          <p className="apr-rounds-empty">{t('aprNoRounds')}</p>
        ) : (
          <div className="apr-round-list">
            {rounds.map((r) => <RoundItem key={r._uuid} round={r} active={r._uuid === selected} onClick={() => setSelected(r._uuid)} />)}
          </div>
        )}
      </aside>

      <section className="apr-main">
        {!rounds.length ? (
          <div className="acc-class-empty apr-start">
            <i className="fa-solid fa-ranking-star" />
            <p>{t(limited ? 'aprBranchNoRounds' : 'aprStartTitle')}</p>
            <small>{t(limited ? 'aprBranchNoRoundsHint' : 'aprStartHint')}</small>
            {!limited && (
              <button type="button" className="acc-class-add" disabled={!canCreate} onClick={() => setCreating(true)}>
                <i className="fa-solid fa-plus" /> {t('aprNewRound')}
              </button>
            )}
          </div>
        ) : !detail ? (
          <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
        ) : (
          <>
            <header className="apr-main-head">
              <div>
                <h3>
                  {detail.name}
                  {detail.status === ROUND_CLOSED && <span className="mv-status is-cancelled"><i className="fa-solid fa-lock" /> {t('aprClosed')}</span>}
                </h3>
                <p>
                  <span><i className="fa-regular fa-calendar" /> {rangeText(detail.start_date, detail.end_date)}</span>
                  {detail.due_date && <span><i className="fa-regular fa-flag" /> {t('aprDueDate')} {day(detail.due_date)}</span>}
                  <span><i className="fa-solid fa-list-ol" /> {detail.criteria.length} {t('aprCriteriaCount')}</span>
                </p>
                {detail.note && <p className="apr-main-note">{detail.note}</p>}
              </div>
              <span className="mv-actions">
                {detail.status === ROUND_OPEN && (
                  <>
                    {!limited && (
                      <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => setEditingRound(true)}>
                        <i className="fa-solid fa-pen" /> {t('edit')}
                      </button>
                    )}
                    <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => setAdding(true)}>
                      <i className="fa-solid fa-user-plus" /> {t('aprAddPeople')}
                    </button>
                  </>
                )}
                {!limited && (
                  <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => setRoundStatus(detail, detail.status === ROUND_OPEN ? ROUND_CLOSED : ROUND_OPEN)}>
                    <i className={`fa-solid ${detail.status === ROUND_OPEN ? 'fa-lock' : 'fa-lock-open'}`} /> {t(detail.status === ROUND_OPEN ? 'aprCloseRound' : 'aprReopenRound')}
                  </button>
                )}
                {!limited && !detail.counts.confirmed && (
                  <button type="button" className="acc-rp-btn is-danger" disabled={!canDelete} onClick={() => removeRound(detail)}>
                    <i className="fa-solid fa-trash-can" /> {t('delete')}
                  </button>
                )}
              </span>
            </header>

            <div className="apr-summary">
              <div className="apr-flow">
                <div className="apr-flow-step is-waiting"><b>{countOf(AP_WAITING)}</b><span>{t('aprWaitingScore')}</span></div>
                <i className="fa-solid fa-chevron-right" />
                <div className="apr-flow-step is-submitted"><b>{countOf(AP_SUBMITTED)}</b><span>{t('aprStatusSubmitted')}</span></div>
                <i className="fa-solid fa-chevron-right" />
                <div className="apr-flow-step is-confirmed"><b>{countOf(AP_CONFIRMED)}</b><span>{t('aprStatusConfirmed')}</span></div>
              </div>
              <div className="apr-grades">
                {grades.map((g) => (
                  <span key={g.grade} className={`apr-grade-count is-${g.grade.toLowerCase()}`} title={t(g.label)}>
                    <b>{g.grade}</b><em>{g.count}</em>
                  </span>
                ))}
              </div>
            </div>

            <div className="acs-toolbar">
              <div className="acc-type-segment" role="tablist">
                {tabs.map((x) => (
                  <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'is-active' : ''} onClick={() => setTab(x.key)}>
                    {t(x.label)} <em>{people.filter(x.match).length}</em>
                  </button>
                ))}
              </div>
              {branches.filter}
              <SearchBox value={keyword} onChange={setKeyword} placeholder={t('search')} />
            </div>

            {!shown.length ? (
              <div className="acc-class-empty"><i className="fa-solid fa-user-check" /><p>{t('noData')}</p></div>
            ) : (
              <div className={`apr-table${loadingDetail ? ' is-refreshing' : ''}`} role="table">
                <div className="apr-tr is-head" role="row">
                  <span>{t('hrEmployee')}</span>
                  <span>{t('aprReviewer')}</span>
                  <span>{t('status')}</span>
                  <span>{t('aprScoreCol')}</span>
                  <span />
                </div>
                {shown.map((r) => {
                  const excluded = isExcluded(r);
                  return (
                    // ແຖວເປັນ div (ບໍ່ແມ່ນ button) ເພາະມີປຸ່ມ ບໍ່ປະເມີນ / ເອົາກັບຄືນ ຢູ່ໃນ
                    <div key={r._uuid} className={`apr-tr is-click is-s${r.status}${excluded ? ' is-excluded' : ''}`} role="row" tabIndex={0}
                      onClick={() => open(r._uuid)} onKeyDown={(e) => openByKey(e, r._uuid)}
                    >
                      <PersonCell person={r.employee} sub={branches.lineOf(r.employee)} />
                      <span className="apr-reviewer">
                        {r.reviewer ? personName(r.reviewer) : <em><i className="fa-solid fa-user-tie" /> {t('aprByHr')}</em>}
                      </span>
                      {excluded ? (
                        <span className="apr-state is-excluded">
                          <ExcludedPill />
                          <small title={r.exclude_reason ?? ''}>{r.exclude_reason}</small>
                        </span>
                      ) : (
                        <span className="apr-state">
                          <AppraisalStatus status={r.status} byHr={!r.reviewer} />
                          {r.analyzed && <i className="fa-solid fa-wand-magic-sparkles apr-ai-dot" title={t('aprAnalyzed')} />}
                          {r.return_note && r.status === AP_WAITING && <i className="fa-solid fa-rotate-left apr-return-dot" title={r.return_note} />}
                          {r.acknowledged_at && <i className="fa-solid fa-check-double apr-ack-dot" title={t('aprAcknowledged')} />}
                        </span>
                      )}
                      <span className="apr-score-cell">
                        <GradeBadge grade={excluded ? null : r.grade} size="sm" />
                        <b>{excluded ? '—' : r.total ?? '—'}</b>
                      </span>
                      <span className="apr-open" onClick={(e) => e.stopPropagation()}>
                        {excluded && roundOpen && canEdit && (
                          <button type="button" className="acc-rp-btn apr-restore-btn" onClick={() => restore(r)}>
                            <i className="fa-solid fa-rotate-left" /> {t('aprInclude')}
                          </button>
                        )}
                        {!excluded && roundOpen && canEdit && r.status !== AP_CONFIRMED && (
                          <button type="button" className="acc-gl-act apr-exclude-btn" title={t('aprExclude')} aria-label={t('aprExclude')} onClick={() => setExcluding(r)}>
                            <i className="fa-solid fa-user-slash" />
                          </button>
                        )}
                        <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {opening && <AppraisalSheet id={opening} mode="hr" aiOn={aiOn} onClose={() => setOpening(null)} onChanged={changed} />}
      {creating && (
        <RoundForm criteria={criteria} onClose={() => setCreating(false)} onEditCriteria={() => setEditingCriteria(true)}
          onSaved={(round) => {
            loadRounds(round._uuid);
            refreshHrPending();
          }}
        />
      )}
      {editingRound && detail && (
        <RoundForm round={detail} criteria={criteria} onClose={() => setEditingRound(false)} onEditCriteria={() => setEditingCriteria(true)} onSaved={changed} />
      )}
      {editingCriteria && <CriteriaModal criteria={criteria} onClose={() => setEditingCriteria(false)} onSaved={setCriteria} />}
      {adding && detail && <AddPeopleModal round={detail} onClose={() => setAdding(false)} onDone={changed} />}
      {excluding && (
        <ExcludeModal id={excluding._uuid} person={excluding.employee} scored={excluding.total !== null}
          onClose={() => setExcluding(null)} onDone={changed}
        />
      )}
    </div>
  );
};

export default AppraisalPage;
