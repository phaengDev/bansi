import { useState } from 'react';
import { Loader, Toggle } from 'rsuite';
import { deleteApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import { PROJECT_ACTIVE, PROJECT_CLOSED, stageColor, stageName, type CrmProject } from './crmApi';
import { DropMenu, LoadFailed } from './crmKit';

const projectUrl = (p: CrmProject) => `/crm/project/${btoa(String(p._uuid))}`;

/**
 * ໂປຣເຈັກ (1 ໂປຣເຈັກ = 1 ແຖວຍາວເຕັມໜ້າ): ຊື່ | ຂັ້ນຕອນທັງໝົດ + ໃບໃນແຕ່ລະຂັ້ນ | ປຸ່ມເປີດກະດານ ແລະ ⋮. ຜູ້ມີເມນູ CRM ສ້າງ / ແກ້ / ປິດ-ເປີດ / ລຶບ ເອງໄດ້
 * (api: crmProjectController). ໂປຣເຈັກທີ່ມີໃບແລ້ວ ລຶບບໍ່ໄດ້ — ປິດແທນ; ໂປຣເຈັກທົ່ວໄປ ປິດ / ລຶບ ບໍ່ໄດ້
 */
const ProjectsView = ({ projects, loading, failed, canManage, onEdit, onPipeline, onChanged }: {
  /** ລວມທີ່ປິດ */
  projects: CrmProject[];
  loading: boolean;
  /** ໂຫຼດບໍ່ໄດ້ ແລະ ຍັງບໍ່ມີຂໍ້ມູນ */
  failed: boolean;
  canManage: boolean;
  /** null = ສ້າງໃໝ່ */
  onEdit: (project: CrmProject | null) => void;
  onPipeline: (project: CrmProject) => void;
  onChanged: () => void;
}) => {
  const t = useT();
  const [showClosed, setShowClosed] = useState(false);
  const closedCount = projects.filter((p) => p.status === PROJECT_CLOSED).length;
  const shown = projects.filter((p) => showClosed || p.status !== PROJECT_CLOSED);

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
    <div className="crm-teams">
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
              return (
                <article key={p._uuid} className={`crm-project-row${closed ? ' is-closed' : ''}`} style={{ '--team': p.color || '#5b6f80' } as React.CSSProperties}>
                  <div className="crm-project-info">
                    <h4>{p.name}{closed && <em>{t('crmTeamClosed')}</em>}</h4>
                    {p.note && <p title={p.note}>{p.note}</p>}
                    <small className="crm-muted">{t('crmByStatusSub').replace('{n}', String(p.quotes)).replace('{o}', String(p.open))}</small>
                  </div>
                  <ol className="crm-project-stages" aria-label={t('crmStages')}>
                    {p.stages.map((s) => {
                      const name = stageName(s, s.status, t);
                      return (
                        <li key={s._uuid} className={s.quotes ? '' : 'is-none'} style={{ '--stage': stageColor(s, s.status) } as React.CSSProperties} title={name}>
                          <span>{name}</span> <b>{s.quotes ?? 0}</b>
                        </li>
                      );
                    })}
                  </ol>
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
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectsView;
