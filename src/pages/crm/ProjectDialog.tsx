import { useState } from 'react';
import { Input, SelectPicker } from 'rsuite';
import { postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { SettingModal } from '../account/setting/settingKit';
import {
  QUOTE_FOLLOWING, QUOTE_STATUSES, QUOTE_STATUS_ORDER, REQUIRED_KINDS, STAGE_COLORS, TEAM_COLORS, freeStageColor, kindRank, stageColor, standardStageName,
  type CrmProject, type CrmStage,
} from './crmApi';
import { ColorPicks, StageBadge } from './crmKit';

/** ກົງກັບ MAX_STAGES ຂອງ api (crmProjectController) */
const MAX_STAGES = 20;
/** 1 ແຖວຂອງລາຍການຂັ້ນຕອນ — id null = ຂັ້ນໃໝ່; quotes = ໃບທີ່ຢູ່ຂັ້ນນີ້ (ມີແລ້ວ ລຶບ / ປ່ຽນປະເພດບໍ່ໄດ້) */
type StageRow = { key: string; id: number | null; name: string; status: number; color: string; quotes: number };

const standardRows = (): StageRow[] => QUOTE_STATUS_ORDER.map((status) => ({ key: `n${status}`, id: null, name: standardStageName(status), status, color: QUOTE_STATUSES[status].color, quotes: 0 }));
const rowsOf = (stages: CrmStage[], copy: boolean): StageRow[] => stages.map((s) => ({
  key: `${copy ? 'c' : 's'}${s._uuid}`, id: copy ? null : s._uuid, name: s.name, status: s.status, color: stageColor(s, s.status), quotes: copy ? 0 : s.quotes ?? 0,
}));
/** ຮ່າງ → ກຳລັງຕິດຕາມ / ພັກ → ປິດໄດ້ → ຍົກເລີກ (ໃນກຸ່ມດຽວກັນຮັກສາລຳດັບ) */
const inOrder = (rows: StageRow[]) => [...rows].sort((a, b) => kindRank(a.status) - kindRank(b.status));

/**
 * ສ້າງ / ແກ້ໂປຣເຈັກ: ຊື່, ສີ, ລາຍລະອຽດ ແລະ ຂັ້ນຕອນຂອງມັນ (ຈັກຂັ້ນກໍ່ໄດ້ ≤ 20) — ຊື່, ສີ, ລຳດັບ ຕັ້ງເອງ; ປະເພດບອກລະບົບວ່າຂັ້ນນັ້ນໝາຍເຖິງຫຍັງ.
 * ໂປຣເຈັກໃໝ່ເລີ່ມຈາກຂັ້ນມາດຕະຖານ ຫຼື ສຳເນົາຈາກໂປຣເຈັກອື່ນ. focusStage = ຂັ້ນທີ່ກົດແກ້ຈາກຖັນໃນກະດານ
 */
const ProjectDialog = ({ project, projects, focusStage, onClose, onSaved }: {
  project: CrmProject | null;
  projects: CrmProject[];
  focusStage?: number;
  onClose: () => void;
  onSaved: (projectId: number) => void;
}) => {
  const t = useT();
  const [name, setName] = useState(project?.name ?? '');
  const [color, setColor] = useState(() => project?.color ?? TEAM_COLORS.find((c) => !projects.some((p) => p.color === c)) ?? TEAM_COLORS[0]);
  const [note, setNote] = useState(project?.note ?? '');
  const [rows, setRows] = useState<StageRow[]>(() => (project ? rowsOf(project.stages, false) : standardRows()));
  const [source, setSource] = useState(0);
  /** ແຖວທີ່ເປີດແຖບສີຢູ່ */
  const [coloring, setColoring] = useState<string | null>(null);
  /** ແຖວທີ່ຫາກໍ່ເພີ່ມ — ໃຫ້ພິມຊື່ໄດ້ເລີຍ */
  const [fresh, setFresh] = useState<string | null>(focusStage ? `s${focusStage}` : null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  const patch = (key: string, next: Partial<StageRow>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...next } : r)));
  const swap = (i: number, j: number) => {
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };
  const canSwap = (i: number, j: number) => !!rows[i] && !!rows[j] && kindRank(rows[i].status) === kindRank(rows[j].status);
  const add = () => {
    const key = `a${Date.now()}`;
    const at = rows.map((r) => r.status).lastIndexOf(QUOTE_FOLLOWING) + 1;
    setRows([...rows.slice(0, at), { key, id: null, name: '', status: QUOTE_FOLLOWING, color: freeStageColor(rows.map((r) => r.color)), quotes: 0 }, ...rows.slice(at)]);
    setFresh(key);
  };
  /** ເຫດຜົນທີ່ລຶບ / ປ່ຽນປະເພດບໍ່ໄດ້ (null = ໄດ້) */
  const keepReason = (row: StageRow) => {
    if (row.quotes) return t('crmStageInUse').replace('{n}', String(row.quotes));
    if (REQUIRED_KINDS.includes(row.status) && rows.filter((r) => r.status === row.status).length === 1) return t('crmStageRequired').replace('{s}', t(QUOTE_STATUSES[row.status].label));
    return null;
  };
  const copyFrom = (id: number) => {
    setSource(id);
    const from = projects.find((p) => p._uuid === id);
    setRows(from ? rowsOf(from.stages, true) : standardRows());
  };

  const submit = async () => {
    setChecked(true);
    if (!name.trim()) return Notific.warning('taskProjectNameRequired');
    if (rows.some((r) => !r.name.trim())) return Notific.warning('crmStageNameRequired');
    const body = {
      name: name.trim(), color, note: note.trim() || null,
      stages: rows.map((r) => ({ ...(r.id ? { _uuid: r.id } : {}), name: r.name.trim(), status: r.status, color: r.color })),
    };
    try {
      setSaving(true);
      let id = project?._uuid;
      if (project) {
        const removed = project.stages.filter((s) => !rows.some((r) => r.id === s._uuid)).map((s) => s._uuid);
        await putApi(`/crm/project/${btoa(String(project._uuid))}`, { ...body, removed_stage_ids: removed });
      } else {
        id = Number((await postApi('/crm/project/create', body)).data?.data?._uuid);
      }
      Notific.success('saveSuccessDone');
      onSaved(id!);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const kindOptions = QUOTE_STATUS_ORDER.map((status) => ({ value: status, label: t(QUOTE_STATUSES[status].label) }));
  const sources = [{ value: 0, label: t('crmStagesStandard') }, ...projects.map((p) => ({ value: p._uuid, label: p.name }))];

  return (
    <SettingModal title={t(project ? 'crmProjectEdit' : 'crmProjectNew')} hint={t('crmProjectFormHint')} icon="fa-diagram-project" saving={saving}
      onClose={onClose} onSubmit={submit} keyboard={false} compact className="crm-project-dialog"
    >
      <div className="crm-field">
        <label htmlFor="crm-project-name">{t('taskProjectName')}<span className="text-danger"> *</span></label>
        <Input id="crm-project-name" value={name} onChange={setName} maxLength={100} placeholder={t('crmProjectNamePlaceholder')} autoFocus={!focusStage} className={checked && !name.trim() ? 'has-error' : ''} />
        <ColorPicks colors={TEAM_COLORS} value={color} onChange={setColor} />
      </div>

      <div className="crm-field">
        <div className="crm-stage-edit-head">
          <label>{t('crmStages')} <small className="crm-muted">({rows.length})</small></label>
          {!project && projects.length > 0 && (
            <SelectPicker size="sm" cleanable={false} searchable={sources.length > 8} data={sources} value={source} onChange={(v) => copyFrom(Number(v) || 0)} popupClassName="acc-book-menu"
              placement="bottomEnd" renderValue={(_value, item) => <>{t('crmStagesFrom')}: <b>{(item as { label?: string } | undefined)?.label}</b></>}
            />
          )}
        </div>
        <small className="crm-row-hint">{t('crmStageKindHint')}</small>
        <ol className="crm-stage-edit">
          {rows.map((r, i) => {
            const locked = keepReason(r);
            const label = r.name.trim() || `${t('crmStage')} ${i + 1}`;
            return (
              <li key={r.key} style={{ '--stage': r.color } as React.CSSProperties}>
                <button type="button" className="crm-stage-dot" title={t('crmTeamColor')} aria-label={`${t('crmTeamColor')} ${label}`} aria-expanded={coloring === r.key} onClick={() => setColoring(coloring === r.key ? null : r.key)} />
                <Input value={r.name} onChange={(v) => patch(r.key, { name: v })} maxLength={60} autoFocus={fresh === r.key} placeholder={t('crmStageNamePlaceholder')} aria-label={`${t('crmStageNameLabel')} ${i + 1}`}
                  className={checked && !r.name.trim() ? 'has-error' : ''} onPressEnter={add}
                />
                {locked ? <span className="crm-stage-kind" title={locked}><StageBadge status={r.status} /> <i className="fa-solid fa-lock" /></span> : (
                  <SelectPicker block cleanable={false} searchable={false} data={kindOptions} value={r.status} popupClassName="acc-book-menu" aria-label={`${t('crmStageKind')} ${label}`}
                    onChange={(v) => v && setRows(inOrder(rows.map((x) => (x.key === r.key ? { ...x, status: Number(v) } : x))))}
                    renderOption={(_label, item) => <StageBadge status={Number((item as { value?: number }).value)} />} renderValue={(value) => <StageBadge status={Number(value)} />}
                  />
                )}
                <span className="crm-stage-tools">
                  <button type="button" disabled={!canSwap(i, i - 1)} title={t('aprMoveUp')} aria-label={`${t('aprMoveUp')} ${label}`} onClick={() => swap(i, i - 1)}><i className="fa-solid fa-arrow-up" /></button>
                  <button type="button" disabled={!canSwap(i, i + 1)} title={t('aprMoveDown')} aria-label={`${t('aprMoveDown')} ${label}`} onClick={() => swap(i, i + 1)}><i className="fa-solid fa-arrow-down" /></button>
                  <button type="button" className="is-danger" disabled={!!locked} title={locked ?? t('delete')} aria-label={`${t('delete')} ${label}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><i className="fa-solid fa-trash-can" /></button>
                </span>
                {r.quotes > 0 && <small className="crm-stage-used">{t('crmRowCount').replace('{n}', String(r.quotes))}</small>}
                {coloring === r.key && <ColorPicks colors={STAGE_COLORS} value={r.color} onChange={(c) => { patch(r.key, { color: c }); setColoring(null); }} />}
              </li>
            );
          })}
        </ol>
        <button type="button" className="crm-btn is-small" disabled={rows.length >= MAX_STAGES} onClick={add}><i className="fa-solid fa-plus" /> {t('crmStageAdd')}</button>
      </div>

      <div className="crm-field">
        <label htmlFor="crm-project-note">{t('crmTeamNote')}</label>
        <Input id="crm-project-note" as="textarea" rows={2} value={note} onChange={setNote} maxLength={500} placeholder={t('crmProjectNotePlaceholder')} />
      </div>
      <p className="crm-stage-preview" aria-hidden="true">
        {rows.map((r) => <StageBadge key={r.key} status={r.status} stage={{ _uuid: 0, name: r.name.trim() || '…', status: r.status, color: r.color }} />)}
      </p>
    </SettingModal>
  );
};

export default ProjectDialog;
