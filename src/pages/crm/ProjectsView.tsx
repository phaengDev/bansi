import { useCallback, useState } from 'react';
import { Loader, Toggle } from 'rsuite';
import { deleteApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import {
  ACTIVITY_STATES, PROJECT_ACTIVE, PROJECT_CLOSED, activityStateOf, isOpenQuote, stageName, sumByCurrency, type CrmProject, type CrmStage, type Quote,
} from './crmApi';
import { DropMenu, LoadFailed, MoneyLines } from './crmKit';
import { QuoteDrawer } from './CrmDrawer';
import ProjectStages from './ProjectStages';

const isLate = (q: Quote) => activityStateOf(q) === 'overdue';
const projectUrl = (p: CrmProject) => `/crm/project/${btoa(String(p._uuid))}`;

/**
 * ໂປຣເຈັກ (1 ໂປຣເຈັກ = 1 ກ່ອງຍາວເຕັມໜ້າ): ຊື່ + ຍອດທີ່ກຳລັງເປີດ + ປຸ່ມເປີດກະດານ ແລະ ⋮, ລຸ່ມ = ເສັ້ນທາງຂອງຂັ້ນຕອນ (ProjectStages). ຜູ້ມີເມນູ CRM ສ້າງ / ແກ້ / ປິດ-ເປີດ / ລຶບ ເອງໄດ້
 * (api: crmProjectController). ໂປຣເຈັກທີ່ມີໃບແລ້ວ ລຶບບໍ່ໄດ້ — ປິດແທນ; ໂປຣເຈັກທົ່ວໄປ ປິດ / ລຶບ ບໍ່ໄດ້
 */
const ProjectsView = ({ projects, quotes, loading, failed, canManage, onEdit, onPipeline, onOpen, onChanged }: {
  /** ລວມທີ່ປິດ */
  projects: CrmProject[];
  /** ໃບທັງໝົດທີ່ຜູ້ໃຊ້ເຫັນ */
  quotes: Quote[];
  loading: boolean;
  /** ໂຫຼດບໍ່ໄດ້ ແລະ ຍັງບໍ່ມີຂໍ້ມູນ */
  failed: boolean;
  canManage: boolean;
  /** null = ສ້າງໃໝ່ */
  onEdit: (project: CrmProject | null) => void;
  onPipeline: (project: CrmProject) => void;
  /** ເປີດໃບ (ids = ລາຍຊື່ທີ່ເລື່ອນໄປ-ມາໄດ້) */
  onOpen: (id: number, ids: number[]) => void;
  onChanged: () => void;
}) => {
  const t = useT();
  const [showClosed, setShowClosed] = useState(false);
  const closedCount = projects.filter((p) => p.status === PROJECT_CLOSED).length;
  const shown = projects.filter((p) => showClosed || p.status !== PROJECT_CLOSED);

  /** ແຖບຂ້າງ: ລາຍຊື່ໃບຂອງຂັ້ນທີ່ກົດ ຫຼື ໃບທີ່ກາຍມື້ນັດ */
  const [picked, setPicked] = useState<{ project: number; stage?: CrmStage; late?: boolean } | null>(null);
  const closeDrawer = useCallback(() => setPicked(null), []);
  const quotesOf = (projectId: number) => quotes.filter((q) => q.project_id === projectId);
  const pickedIds = picked ? quotesOf(picked.project).filter((q) => (picked.stage ? q.stage_id === picked.stage._uuid : isLate(q))).map((q) => q._uuid) : [];
  const pickedName = picked?.stage ? stageName(picked.stage, picked.stage.status, t) : t(ACTIVITY_STATES.overdue.label);

  const run = async (job: () => Promise<unknown>) => {
    try {
      await job();
      Notific.success('saveSuccessDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  };
  const toggle = (p: CrmProject) => run(() => putApi(projectUrl(p), { status: p.status === PROJECT_ACTIVE ? PROJECT_CLOSED : PROJECT_ACTIVE }));
  const remove = (p: CrmProject) => Notific.confirm(`${t('taskProjectDeleteConfirm')} ${p.name}?`, () => void run(() => deleteApi(projectUrl(p))));

  return (
    <div className="crm-teams crm-projects">
      <div className="crm-cp">
        {canManage && <button type="button" className="crm-btn is-primary" disabled={!canCreate} onClick={() => onEdit(null)}><i className="fa-solid fa-plus" /> {t('crmProjectNew')}</button>}
        <p className="crm-cp-hint">{t('crmProjectsHint')}</p>
        {closedCount > 0 && (
          <label className="crm-cp-right crm-switch"><Toggle size="sm" checked={showClosed} onChange={setShowClosed} /> {t('crmShowClosedProjects').replace('{n}', String(closedCount))}</label>
        )}
      </div>
      <div className="crm-teams-body">
        {loading && !projects.length ? <div className="crm-blank"><Loader size="md" content={t('loadingDots')} vertical /></div> : failed ? <LoadFailed onRetry={onChanged} /> : (
          <div className="crm-project-rows">
            {shown.map((p) => {
              const closed = p.status === PROJECT_CLOSED;
              const mine = quotesOf(p._uuid);
              const open = mine.filter((q) => isOpenQuote(q.status));
              const late = mine.filter(isLate);
              return (
                <article key={p._uuid} className={`crm-project-row${closed ? ' is-closed' : ''}`} style={{ '--team': p.color || '#5b6f80' } as React.CSSProperties}>
                  <div className="crm-project-info">
                    <h4>{p.name}{closed && <em>{t('crmTeamClosed')}</em>}</h4>
                    {p.note && <p>{p.note}</p>}
                  </div>
                  <dl className="crm-project-facts">
                    <div><dt>{t('crmFilterOpen')}</dt><dd>{p.open}</dd></div>
                    {open.length > 0 && <div><dt>{t('crmOpenValue')}</dt><dd><MoneyLines totals={sumByCurrency(open)} /></dd></div>}
                    {late.length > 0 && (
                      <div className="is-late"><dt>{t(ACTIVITY_STATES.overdue.label)}</dt><dd><button type="button" onClick={() => setPicked({ project: p._uuid, late: true })}><i className="fa-solid fa-clock" /> {late.length}</button></dd></div>
                    )}
                  </dl>
                  <div className="crm-project-tools">
                    <button type="button" className="crm-btn" onClick={() => onPipeline(p)}><i className="fa-solid fa-table-columns" /> {t('crmProjectBoard')}</button>
                    {canManage && (
                      <DropMenu label={t('crmMoreActions')} items={[
                        canEdit ? { key: 'edit', icon: 'fa-pen', label: t('crmProjectEdit'), onClick: () => onEdit(p) } : null,
                        canEdit && !p.is_default ? {
                          key: 'toggle', icon: closed ? 'fa-lock-open' : 'fa-lock', label: t(closed ? 'crmProjectOpenBtn' : 'crmProjectCloseBtn'), hint: closed ? undefined : t('crmProjectCloseHint'), onClick: () => void toggle(p),
                        } : null,
                        null,
                        canDelete && !p.is_default ? {
                          key: 'delete', icon: 'fa-trash-can', label: t('delete'), danger: true, disabled: p.quotes > 0, hint: p.quotes > 0 ? t('crmProjectInUse') : undefined, onClick: () => remove(p),
                        } : null,
                      ]} />
                    )}
                  </div>
                  <ProjectStages project={p} quotes={mine} onPick={(stage) => setPicked({ project: p._uuid, stage })} />
                </article>
              );
            })}
          </div>
        )}
      </div>

      {picked && (
        <QuoteDrawer state={{ title: pickedName, sections: [{ label: pickedName, ids: pickedIds }] }} quotes={quotes} onOpen={(id) => onOpen(id, pickedIds)} onClose={closeDrawer} />
      )}
    </div>
  );
};

export default ProjectsView;
