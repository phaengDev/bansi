import { useEffect, useMemo, useRef, useState } from 'react';
import { Input, NumberInput } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import PartnerLogo from '../account/arap/PartnerLogo';
import { amountFormatter } from '../account/gl/glKit';
import { AR, usePartners } from '../account/arap/arapApi';
import PartnerPicker from '../account/arap/PartnerPicker';
import { useMyEmployee } from '../account/accountMenus';
import {
  ACTIVITY_STATES, ACTIVITY_STATE_ORDER, PROJECT_CLOSED, QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_LOST, QUOTE_STATUSES, QUOTE_STATUS_ORDER, activityStateOf, durationText, firstStage, freeStageColor,
  isOpenQuote, isStandardStage, moveKind, moveQuote, quoteMoney, stageColor, stageName, sumByCurrency,
  type ActivityState, type CrmProject, type CrmStage, type Quote, type QuoteAction,
} from './crmApi';
import { refreshCrmDue } from './crmDue';
import { ActivityClock, DocIcon, DropMenu, FileCount, Money, PersonAvatar, ProjectBadge, StageBadge, TeamBadge, type MenuItem } from './crmKit';
import { draftOf, payloadOf, type QuoteDraft } from './quoteDraft';
import StageDialog from './StageDialog';

/** ບັດທີ່ສະແດງກ່ອນຕໍ່ຖັນ (ທີ່ເຫຼືອ = ປຸ່ມ "ເບິ່ງຕື່ມ") — ຖັນປິດໄດ້ / ຍົກເລີກ ສະສົມໄປເລື້ອຍໆ */
const PAGE = 40;
/** ຢູ່ຂັ້ນດຽວດົນກວ່ານີ້ (ວິນາທີ) = ເຕືອນດ້ວຍສີ */
const STALE_SECONDS = 14 * 86400;
const FOLD_KEY = 'crmFoldedColumns';
/** ຖັນທີ່ຜູ້ໃຊ້ພັບ / ເປີດເອງ (key ຖັນ → ພັບ?) — ບໍ່ເຄີຍແຕະ = ພັບສະເພາະຂັ້ນຍົກເລີກ */
const readFolded = (): Record<string, boolean> => {
  try {
    const saved = JSON.parse(localStorage.getItem(FOLD_KEY) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
};

/** 1 ຖັນ: ຂັ້ນຕອນຂອງໂປຣເຈັກ (stage) ຫຼື ສະຖານະຫຼັກ (ເບິ່ງທຸກໂປຣເຈັກລວມກັນ) */
type Column = { key: string; status: number; stage: CrmStage | null };
const columnsOf = (project: CrmProject | null): Column[] => (project
  ? project.stages.map((stage) => ({ key: `s${stage._uuid}`, status: stage.status, stage }))
  : QUOTE_STATUS_ORDER.map((status) => ({ key: `k${status}`, status, stage: null })));
/** ຖັນຂອງໃບ — ຂັ້ນທີ່ຍັງບໍ່ຢູ່ໃນລາຍການ (ຄົນອື່ນຫາກໍ່ເພີ່ມ) = ຖັນທຳອິດຂອງປະເພດດຽວກັນ, ບັດບໍ່ຫາຍ */
const columnOf = (columns: Column[], q: Pick<Quote, 'stage_id' | 'status'>) =>
  columns.find((c) => c.stage && c.stage._uuid === q.stage_id) ?? columns.find((c) => c.status === q.status) ?? columns[0];

/** ໃບທີ່ເປີດ: ນັດໃກ້ສຸດກ່ອນ; ໃບທີ່ປິດ: ປິດຫຼ້າສຸດກ່ອນ */
const sortCards = (status: number, cards: Quote[]) => [...cards].sort((a, b) => (isOpenQuote(status)
  ? String(a.next_follow_up ?? '9999').localeCompare(String(b.next_follow_up ?? '9999')) || b._uuid - a._uuid
  : moment(b.status_at ?? b.createdAt).valueOf() - moment(a.status_at ?? a.createdAt).valueOf() || b._uuid - a._uuid));

/** ສ້າງດ່ວນໃນຖັນຮ່າງ: ລູກຄ້າ + ຫົວຂໍ້ + ມູນຄ່າ — ເພີ່ມແລ້ວຄ້າງໄວ້ໃຫ້ເພີ່ມໃບຕໍ່ໄປ; "ຕື່ມລາຍລະອຽດ" = ເປີດຟອມເຕັມພ້ອມຄ່ານີ້ */
const QuickCreate = ({ start, onClose, onCreated, onMore }: {
  /** ໂປຣເຈັກ + ຂັ້ນຮ່າງຂອງຖັນນີ້ */
  start: Pick<QuoteDraft, 'projectId' | 'stageId'>;
  onClose: () => void;
  onCreated: () => void;
  onMore: (initial: Partial<QuoteDraft>) => void;
}) => {
  const t = useT();
  const me = useMyEmployee();
  const { rows: partners, reload } = usePartners();
  const [partnerId, setPartnerId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [total, setTotal] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  /** ຜູ້ຕິດຕໍ່ເອົາຈາກລູກຄ້າທີ່ເລືອກ (ຄືກັບຟອມເຕັມ) */
  const values = (): Partial<QuoteDraft> => {
    const p = partners.find((x) => x._uuid === partnerId);
    return { ...start, partnerId, title, total, contactName: p?.contact_person ?? '', contactPhone: p?.phone ?? '', contactEmail: p?.email ?? '' };
  };

  const create = async () => {
    setChecked(true);
    if (!partnerId) return Notific.warning('crmPickCustomer');
    if (!title.trim()) return Notific.warning('crmTitleRequired');
    try {
      setSaving(true);
      await postApi('/crm/quote/create', payloadOf({ ...draftOf(null), ...values() }, me?._uuid ?? null));
      Notific.success('saveSuccessDone');
      setPartnerId(null);
      setTitle('');
      setTotal(null);
      setChecked(false);
      onCreated();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="crm-quick" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <PartnerPicker kind={AR} partners={partners} reload={reload} value={partnerId} onChange={(id) => setPartnerId(id)} invalid={checked && !partnerId} placeholder={t('crmCustomer')} />
      <Input value={title} onChange={setTitle} maxLength={255} placeholder={t('crmQuoteTitle')} className={checked && !title.trim() ? 'has-error' : ''}
        onPressEnter={() => void create()}
      />
      <NumberInput value={total ?? ''} min={0} controls={false} formatter={amountFormatter} placeholder={t('crmAmount')} onChange={(v) => setTotal(v === '' || v === null ? null : Number(v))} />
      <div className="crm-quick-actions">
        <button type="button" className="crm-btn is-primary is-small" disabled={saving} onClick={() => void create()}>
          <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-plus'}`} /> {t('crmQuickAdd')}
        </button>
        <button type="button" className="crm-btn is-small" disabled={saving} onClick={() => onMore(values())}>{t('crmQuickMore')}</button>
        <button type="button" className="crm-btn is-small is-icon" title={t('close')} aria-label={t('close')} onClick={onClose}><i className="fa-solid fa-xmark" /></button>
      </div>
    </div>
  );
};

const Card = ({ q, project, withProject, dragging, onOpen, onLog, onMove, onDragStart, onDragEnd }: {
  q: Quote;
  /** ໂປຣເຈັກຂອງໃບ (ຂັ້ນທີ່ຍ້າຍໄປໄດ້) */
  project: CrmProject | null;
  /** ເບິ່ງທຸກໂປຣເຈັກລວມກັນ — ບັດບອກໂປຣເຈັກ ແລະ ຂັ້ນຂອງມັນ */
  withProject: boolean;
  dragging: boolean;
  onOpen: () => void;
  onLog: () => void;
  onMove: (stage: CrmStage) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) => {
  const t = useT();
  const open = isOpenQuote(q.status);
  const since = q.stage_at ?? q.status_at ?? q.createdAt;
  const age = moment().diff(moment(since), 'seconds');
  const moves: MenuItem[] = canEdit ? (project?.stages ?? []).filter((s) => s._uuid !== q.stage_id && moveKind(q.status, s.status)).map((s) => ({
    key: String(s._uuid), icon: QUOTE_STATUSES[s.status].icon, color: stageColor(s, s.status), label: stageName(s, s.status, t), onClick: () => onMove(s),
  })) : [];
  return (
    <article className={`crm-card${dragging ? ' is-dragging' : ''}`} role="button" tabIndex={0} draggable={canEdit}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        onOpen();
      }}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', q.quote_no);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
    >
      <header>
        <b>{q.title}</b>
        <DropMenu label={t('crmMoveTo')} items={moves} />
      </header>
      <p className="crm-card-customer">{q.partner?.logo_url && <PartnerLogo url={q.partner.logo_url} name={q.partner.name} size="xs" />}<span>{q.partner?.name}</span></p>
      <p className="crm-card-money"><Money value={q.total} currency={q.currency?.name} /></p>
      {withProject && q.project && (
        <div className="crm-card-tags is-project">
          <ProjectBadge project={q.project} />
          {q.stage && !isStandardStage(q.stage) && <StageBadge status={q.status} stage={q.stage} />}
        </div>
      )}
      <div className="crm-card-tags">
        <TeamBadge team={q.team} />
        <span className="crm-card-no"><DocIcon doc={q.doc} /> {q.quote_no}</span>
      </div>
      <footer>
        {open && <ActivityClock quote={q} withDate onClick={canCreate || canEdit ? onLog : undefined} />}
        <span className={`crm-card-age${open && age > STALE_SECONDS ? ' is-old' : ''}`} title={`${t('crmInStageSince')} ${moment(since).format('DD/MM/YYYY HH:mm')}`}>
          {open ? <><i className="fa-solid fa-hourglass-half" /> {durationText(age, t)}</> : moment(since).format('DD/MM/YYYY')}
        </span>
        <FileCount count={q.file_count} />
        <PersonAvatar person={q.owner} />
      </footer>
    </article>
  );
};

/** ທ້າຍກະດານ: ພິມຊື່ແລ້ວ Enter = ຂັ້ນໃໝ່ (ປະເພດ "ກຳລັງຕິດຕາມ", ຕໍ່ຈາກຂັ້ນຕິດຕາມສຸດທ້າຍ) — ຄ້າງໄວ້ໃຫ້ເພີ່ມອັນຕໍ່ໄປ */
const AddStage = ({ project, onAdded }: { project: CrmProject; onAdded: () => void }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const { stages } = project;
  /** ຂັ້ນທີ່ຈະຢູ່ຖັດຈາກຂັ້ນໃໝ່ (ພັກ ຫຼື ປິດໄດ້) */
  const before = stages[stages.map((s) => s.status).lastIndexOf(QUOTE_FOLLOWING) + 1];
  // ກະດານຍາວກວ່າຈໍ: ເປີດກ່ອງ / ເພີ່ມແລ້ວ ໃຫ້ກ່ອງຢູ່ໃນສາຍຕາ
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: 'nearest', inline: 'end' });
  }, [open, stages.length]);
  const add = async () => {
    if (!name.trim() || saving) return;
    try {
      setSaving(true);
      await postApi(`/crm/project/${btoa(String(project._uuid))}/stage`, { name: name.trim(), color: freeStageColor(stages.map((s) => s.color)) });
      setName('');
      onAdded();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  if (!open) return <button type="button" className="crm-col-add" onClick={() => setOpen(true)}><i className="fa-solid fa-plus" /> {t('crmStageAdd')}</button>;
  return (
    <div className="crm-col-add is-open" ref={ref} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <Input value={name} onChange={setName} maxLength={60} autoFocus readOnly={saving} placeholder={t('crmStageNamePlaceholder')} aria-label={t('crmStageNameLabel')} onPressEnter={() => void add()} />
      <div className="crm-quick-actions">
        <button type="button" className="crm-btn is-primary is-small" disabled={saving || !name.trim()} onClick={() => void add()}><i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-plus'}`} /> {t('crmStageAdd')}</button>
        <button type="button" className="crm-btn is-small is-icon" title={t('close')} aria-label={t('close')} onClick={() => setOpen(false)}><i className="fa-solid fa-xmark" /></button>
      </div>
      <small>{t('crmStageAddHint').replace('{s}', before ? stageName(before, before.status, t) : '')}</small>
    </div>
  );
};

/**
 * ທໍ່ການຂາຍແບບ kanban: ຖັນ = ຂັ້ນຕອນຂອງໂປຣເຈັກທີ່ເລືອກ (project null = ທຸກໂປຣເຈັກ, ຖັນເປັນສະຖານະຫຼັກ). ລາກບັດໄປຖັນອື່ນ (ຫຼື ⋮ ໃນບັດ) = ຍ້າຍຂັ້ນ:
 * ປະເພດດຽວກັນຍ້າຍເລີຍ; ນອກນັ້ນກ່ອງຖາມມື້ນັດ / ເຫດຜົນ (StageDialog), ຍົກເລີກກ່ອງ = ບັດກັບບ່ອນເກົ່າ.
 * ຫົວຖັນ: ຈຳນວນ, ຍອດລວມ ແລະ ແຖບສີຕາມສະຖານະການນັດ (ກົດສີ = ກັ່ນຖັນນັ້ນ). ພັບຖັນໄດ້ (ຈື່ໄວ້), ຖັນຮ່າງມີສ້າງດ່ວນ.
 * ຜູ້ມີສິດ (canManage): ⋮ ຂອງຖັນ = ແກ້ໄຂຂັ້ນຕອນ, ທ້າຍກະດານ = ເພີ່ມຂັ້ນຕອນ
 */
const PipelineKanban = ({ rows, project, projects, canManage, onOpen, onLog, onNew, onChanged, onEditStage, onStagesChanged }: {
  rows: Quote[];
  project: CrmProject | null;
  projects: CrmProject[];
  canManage: boolean;
  /** ids = ລຳດັບບັດທີ່ເຫັນ (ເລື່ອນໃບກ່ອນ / ຕໍ່ໄປ ໃນຟອມ) */
  onOpen: (id: number, ids: number[]) => void;
  onLog: (q: Quote) => void;
  /** ເປີດຟອມເຕັມຂອງໃບໃໝ່ພ້ອມຄ່າທີ່ປ້ອນໃນສ້າງດ່ວນ */
  onNew: (initial: Partial<QuoteDraft>) => void;
  onChanged: () => void;
  onEditStage: (stage: CrmStage) => void;
  onStagesChanged: () => void;
}) => {
  const t = useT();
  /** ໂປຣເຈັກທີ່ປິດແລ້ວ: ເບິ່ງ ແລະ ຍ້າຍໃບທີ່ຄ້າງໄດ້ ແຕ່ບໍ່ຮັບໃບໃໝ່ */
  const closed = project?.status === PROJECT_CLOSED;
  const [folded, setFoldedState] = useState<Record<string, boolean>>(readFolded);
  const [stateFilter, setStateFilter] = useState<Record<string, ActivityState | undefined>>({});
  const [limits, setLimits] = useState<Record<string, number>>({});
  /** ຖັນຮ່າງທີ່ເປີດສ້າງດ່ວນຢູ່ */
  const [quick, setQuick] = useState<string | null>(null);
  const [dragging, setDragging] = useState<Quote | null>(null);
  const [over, setOver] = useState<string | null>(null);
  /** ບັດທີ່ກຳລັງຍ້າຍ — ສະແດງຢູ່ຖັນໃໝ່ໄວ້ກ່ອນ ລະຫວ່າງກ່ອງຖາມເປີດຢູ່ / ກຳລັງບັນທຶກ */
  const [move, setMove] = useState<{ quote: Quote; stage: CrmStage; action: QuoteAction | 'direct' } | null>(null);
  /** ຍ້າຍສຳເລັດແລ້ວ ກຳລັງໂຫຼດຄືນ — ບັດຄ້າງຢູ່ຖັນໃໝ່ຈົນກວ່າ rows ໃໝ່ມາຮອດ (ບໍ່ດີດກັບ) */
  const [moved, setMoved] = useState<{ id: number; stage: CrmStage; rows: Quote[] } | null>(null);
  const placedId = move ? move.quote._uuid : moved?.rows === rows ? moved.id : null;
  const placedAt = move ? move.stage : moved?.stage;

  const isFolded = (col: Column) => folded[col.key] ?? col.status === QUOTE_LOST;
  const setFolded = (col: Column, fold: boolean) => {
    const next = { ...folded, [col.key]: fold };
    setFoldedState(next);
    try {
      localStorage.setItem(FOLD_KEY, JSON.stringify(next));
    } catch {
      // ບໍ່ມີ storage
    }
  };
  const columns = useMemo(() => {
    const list = columnsOf(project);
    const cards = new Map<string, Quote[]>(list.map((c) => [c.key, []]));
    for (const q of rows) {
      const at = placedId === q._uuid && placedAt ? { stage_id: placedAt._uuid, status: placedAt.status } : q;
      cards.get(columnOf(list, at).key)!.push(q);
    }
    return list.map((col) => ({ col, cards: sortCards(col.status, cards.get(col.key)!) }));
  }, [project, rows, placedId, placedAt]);
  const projectOf = (q: Quote) => (project && project._uuid === q.project_id ? project : projects.find((p) => p._uuid === q.project_id) ?? null);
  /** ວາງບັດ q ໃສ່ຖັນ col = ໄປຂັ້ນໃດ (null = ວາງບໍ່ໄດ້) */
  const targetOf = (q: Quote, col: Column) => {
    if (col.stage ? col.stage._uuid === q.stage_id : col.status === q.status) return null;
    const stage = col.stage ?? firstStage(projectOf(q), col.status);
    return stage && moveKind(q.status, stage.status) ? stage : null;
  };

  const startMove = async (quote: Quote, stage: CrmStage) => {
    const action = moveKind(quote.status, stage.status);
    if (!action || move) return;
    setMove({ quote, stage, action });
    if (action !== 'direct') return;
    try {
      await moveQuote(quote, stage);
      refreshCrmDue();
      setMoved({ id: quote._uuid, stage, rows });
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setMove(null);
    }
  };
  const drop = (col: Column) => {
    const quote = dragging;
    setDragging(null);
    setOver(null);
    if (!quote || columnOf(columns.map((c) => c.col), quote).key === col.key) return;
    const stage = targetOf(quote, col);
    if (stage) void startMove(quote, stage);
    else Notific.warning('crmCannotMove');
  };

  return (
    <div className={`crm-kanban${dragging ? ' is-dragging' : ''}`}>
      {columns.map(({ col, cards }) => {
        const { key, status, stage } = col;
        const name = stageName(stage, status, t);
        const style = { '--stage': stageColor(stage, status) } as React.CSSProperties;
        const home = !!dragging && columnOf(columns.map((c) => c.col), dragging).key === key;
        const canDrop = !!dragging && !home && !!targetOf(dragging, col);
        const dropProps = {
          onDragOver: (e: React.DragEvent) => {
            if (!dragging) return;
            if (canDrop) e.preventDefault();
            if (over !== key) setOver(key);
          },
          onDragLeave: (e: React.DragEvent) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            drop(col);
          },
        };
        const dropClass = dragging ? (canDrop ? (over === key ? ' is-over' : ' is-target') : home ? '' : ' is-blocked') : '';
        if (isFolded(col)) {
          return (
            <button key={key} type="button" className={`crm-col is-folded${dropClass}`} style={style} title={t('crmUnfold')} {...dropProps} onClick={() => setFolded(col, false)}>
              <i className="fa-solid fa-angles-right" />
              <b>{name}</b>
              <em>{cards.length}</em>
            </button>
          );
        }
        const timed = isOpenQuote(status) && status !== QUOTE_DRAFT;
        const counts = ACTIVITY_STATE_ORDER.map((state) => ({ state, count: cards.filter((c) => activityStateOf(c) === state).length }));
        const active = timed ? stateFilter[key] : undefined;
        const filtered = active ? cards.filter((c) => activityStateOf(c) === active) : cards;
        const limit = limits[key] ?? PAGE;
        const totals = sumByCurrency(filtered);
        const quickOpen = quick === key;
        return (
          <section key={key} className={`crm-col${dropClass}`} style={style} aria-label={name} {...dropProps}>
            <header>
              <div className="crm-col-title">
                <b title={name}>{name}</b> <em>{filtered.length}</em>
                <span>
                  {status === QUOTE_DRAFT && canCreate && !closed && (
                    <button type="button" className={quickOpen ? 'is-active' : ''} title={t('crmQuickCreate')} aria-label={t('crmQuickCreate')} aria-expanded={quickOpen} onClick={() => setQuick(quickOpen ? null : key)}><i className="fa-solid fa-plus" /></button>
                  )}
                  <DropMenu label={t('crmColMenu')} items={[
                    stage && canManage && canEdit ? { key: 'edit', icon: 'fa-pen', label: t('crmStageEdit'), onClick: () => onEditStage(stage) } : null,
                    { key: 'fold', icon: 'fa-angles-left', label: t('crmFold'), onClick: () => setFolded(col, true) },
                  ]} />
                </span>
              </div>
              <div className="crm-col-sum">
                {timed && cards.length > 0 ? (
                  <div className="crm-col-bar" role="group" aria-label={t('crmByActivity')}>
                    {counts.filter((c) => c.count).map(({ state, count }) => (
                      <button key={state} type="button" aria-pressed={active === state} className={active && active !== state ? 'is-dim' : ''}
                        style={{ flexGrow: count, background: ACTIVITY_STATES[state].color }} title={`${t(ACTIVITY_STATES[state].label)}: ${count}`} aria-label={`${t(ACTIVITY_STATES[state].label)}: ${count}`}
                        onClick={() => setStateFilter({ ...stateFilter, [key]: active === state ? undefined : state })}
                      />
                    ))}
                  </div>
                ) : <div className="crm-col-bar is-plain" />}
                <strong title={totals.map(([cur, sum]) => quoteMoney(sum, cur)).join(' · ')}>
                  {totals.length ? totals.slice(0, 2).map(([cur, sum]) => <span key={cur}>{quoteMoney(sum, cur)}</span>) : '0'}
                </strong>
              </div>
            </header>
            <div className="crm-col-body">
              {quickOpen && <QuickCreate start={{ projectId: project?._uuid ?? null, stageId: stage?._uuid ?? null }} onClose={() => setQuick(null)} onCreated={onChanged} onMore={onNew} />}
              {filtered.slice(0, limit).map((q) => (
                <Card key={q._uuid} q={q} project={projectOf(q)} withProject={!project && projects.length > 1} dragging={dragging?._uuid === q._uuid || move?.quote._uuid === q._uuid}
                  onOpen={() => onOpen(q._uuid, columns.flatMap((c) => c.cards.map((x) => x._uuid)))} onLog={() => onLog(q)} onMove={(to) => void startMove(q, to)}
                  onDragStart={() => setDragging(q)} onDragEnd={() => { setDragging(null); setOver(null); }}
                />
              ))}
              {filtered.length > limit && (
                <button type="button" className="crm-col-more" onClick={() => setLimits({ ...limits, [key]: limit + PAGE })}>{t('crmShowMore').replace('{n}', String(filtered.length - limit))}</button>
              )}
              {!filtered.length && !quickOpen && <p className="crm-col-empty">{t('crmColEmpty')}</p>}
            </div>
          </section>
        );
      })}
      {project && !closed && canManage && (canCreate || canEdit) && <AddStage key={project._uuid} project={project} onAdded={onStagesChanged} />}

      {move && move.action !== 'direct' && <StageDialog quote={move.quote} stage={move.stage} action={move.action} onClose={() => setMove(null)}
        onSaved={() => { setMoved({ id: move.quote._uuid, stage: move.stage, rows }); onChanged(); }}
      />}
    </div>
  );
};

export default PipelineKanban;
