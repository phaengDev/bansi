import { useMemo, useState } from 'react';
import moment from 'moment';
import { deleteApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useEmployees } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import TaskAssigneePicker from '../hr/task/TaskAssigneePicker';
import type { TaskPerson } from '../hr/task/taskApi';
import {
  ACTIVITY_KINDS, OUTCOMES, QUOTE_FOLLOWING, QUOTE_ON_HOLD, QUOTE_STATUSES, USER_KINDS, activityStateOf, authorOf, dueText, durationText, isOpenQuote, quoteIdOf,
  stageAuthorOf, stageColor, stageName, type Quote, type QuoteActivity, type QuoteFile, type QuoteStage, type UserKind,
} from './crmApi';
import { refreshCrmDue } from './crmDue';
import { AvatarStack, StageBadge } from './crmKit';
import FollowUpComposer from './FollowUpComposer';
import { docIcon } from '../hr/hrApi';

/** ກົງກັບ MAX_FOLLOWERS ຂອງ api */
const MAX_FOLLOWERS = 30;
const isUserKind = (kind: string) => USER_KINDS.includes(kind as UserKind);

/** 1 ຂໍ້ຄວາມໃນ chatter: ການຕິດຕາມ / ໝາຍເຫດ ຂອງຄົນ (act), ໄຟລ໌ທີ່ອັບພ້ອມກັນ (files) ຫຼື ການຍ້າຍຂັ້ນທີ່ລະບົບບັນທຶກ (stage — before = ຂັ້ນກ່ອນໜ້າ) */
type Entry =
  | { key: string; at: string; order: number; act: QuoteActivity }
  | { key: string; at: string; order: number; files: QuoteFile[] }
  | { key: string; at: string; order: number; stage: QuoteStage; before: QuoteStage | null };

/** ແກ້ໄຂພາຍຫຼັງ — ຕອນບັນທຶກ createdAt = updatedAt */
const editedAt = (a: QuoteActivity) =>
  (a.createdAt && a.updatedAt && moment(a.updatedAt).isAfter(a.createdAt, 'second') ? moment(a.updatedAt) : null);

/** ໄຟລ໌ທີ່ຄົນດຽວກັນອັບເທື່ອດຽວກັນ = ຂໍ້ຄວາມດຽວ */
const uploadsOf = (files: QuoteFile[]) => {
  const groups = new Map<string, QuoteFile[]>();
  for (const file of files) {
    const key = `${file.createdAt}-${file.user_id}`;
    groups.set(key, [...(groups.get(key) ?? []), file]);
  }
  return [...groups.values()];
};

/** ລວມການຕິດຕາມ + ໄຟລ໌ + ເສັ້ນທາງ ເປັນແຖວເວລາດຽວ ໃໝ່ → ເກົ່າ. server ເກົ່າ (ບໍ່ມີ stages) = ໃຊ້ລາຍການ create / send / status ແທນ */
const entriesOf = (quote: Quote): Entry[] => {
  const stages = quote.stages ?? [];
  const acts = (quote.activities ?? []).filter((a) => isUserKind(a.kind) || !stages.length);
  return [
    ...acts.map((act) => ({ key: `a${act._uuid}`, at: act.happened_at, order: 1, act })),
    ...uploadsOf(quote.files ?? []).map((files) => ({ key: `f${files[0]._uuid}`, at: files[0].createdAt, order: 2, files })),
    ...stages.map((stage, i) => ({ key: `s${stage._uuid}`, at: stage.entered_at, order: 0, stage, before: i > 0 ? stages[i - 1] : null })),
  ].sort((a, b) => moment(b.at).valueOf() - moment(a.at).valueOf() || b.order - a.order || b.key.localeCompare(a.key));
};

/** ຂໍ້ຄວາມຍ້າຍຂັ້ນ (tracking ແບບ Odoo): ຂັ້ນເກົ່າ → ຂັ້ນໃໝ່ + ຢູ່ຂັ້ນເກົ່າດົນປານໃດ + ເຫດຜົນ */
const StageEntry = ({ stage, before }: { stage: QuoteStage; before: QuoteStage | null }) => {
  const t = useT();
  const meta = QUOTE_STATUSES[stage.status] ?? QUOTE_STATUSES[1];
  return (
    <li className="crm-msg is-stage" style={{ '--stage': stageColor(stage.stage, stage.status) } as React.CSSProperties}>
      <span className="crm-msg-icon"><i className={`fa-solid ${stage.from_status ? meta.icon : 'fa-plus'}`} /></span>
      <div className="crm-msg-body">
        <header>
          <b>{stageAuthorOf(stage) || t('crmSystem')}</b>
          <time dateTime={stage.entered_at} title={moment(stage.entered_at).format('DD/MM/YYYY HH:mm')}>{moment(stage.entered_at).format('HH:mm')}</time>
        </header>
        {stage.from_status ? (
          <p className="crm-msg-track">
            <StageBadge status={stage.from_status} stage={stage.from_stage} /> <i className="fa-solid fa-arrow-right-long" /> <StageBadge status={stage.status} stage={stage.stage} solid />
          </p>
        ) : <p className="crm-msg-track">{t('crmMsgCreated')}</p>}
        {before && <small className="crm-muted">{t('crmStayedFor').replace('{s}', stageName(before.stage, before.status, t)).replace('{d}', durationText(before.seconds, t))}</small>}
        {stage.activity_id && <small className="crm-muted">{t('crmStageAuto')}</small>}
        {stage.note && <blockquote>{stage.note}</blockquote>}
      </div>
    </li>
  );
};

/** ອັບໂຫຼດໄຟລ໌ທີ່ສົ່ງໃຫ້ລູກຄ້າ — ກົດຊື່ = ເບິ່ງໄຟລ໌ນັ້ນໃນຟອມ */
const FilesEntry = ({ files, onOpen }: { files: QuoteFile[]; onOpen: (file: QuoteFile) => void }) => {
  const t = useT();
  const at = moment(files[0].createdAt);
  return (
    <li className="crm-msg is-file">
      <span className="crm-msg-icon"><i className="fa-solid fa-paperclip" /></span>
      <div className="crm-msg-body">
        <header>
          <b>{files[0].user?.user_name || t('crmSystem')}</b>
          <time dateTime={files[0].createdAt} title={at.format('DD/MM/YYYY HH:mm')}>{at.format('HH:mm')}</time>
        </header>
        <p className="crm-msg-track">{t('crmMsgFiles')}</p>
        <div className="crm-msg-files">
          {files.map((file) => (
            <button key={file._uuid} type="button" title={file.original_name} onClick={() => onOpen(file)}>
              <i className={`fa-solid ${docIcon(file)}`} /> <span>{file.original_name}</span>
            </button>
          ))}
        </div>
      </div>
    </li>
  );
};

/** ການຕິດຕາມ / ໝາຍເຫດ ຂອງຄົນ */
const ActivityEntry = ({ a, onEdit, onDelete }: { a: QuoteActivity; onEdit?: () => void; onDelete?: () => void }) => {
  const t = useT();
  const kind = ACTIVITY_KINDS[a.kind] ?? ACTIVITY_KINDS.note;
  const status = a.status ? QUOTE_STATUSES[a.status] : null;
  const outcome = a.outcome ? OUTCOMES[a.outcome] : null;
  const edited = editedAt(a);
  return (
    <li className={`crm-msg is-${a.kind}`}>
      <span className="crm-msg-icon"><i className={`fa-solid ${kind.icon}`} /></span>
      <div className="crm-msg-body">
        <header>
          <b>{authorOf(a) || t('crmSystem')}</b>
          <time dateTime={a.happened_at} title={moment(a.happened_at).format('DD/MM/YYYY HH:mm')}>{moment(a.happened_at).format('HH:mm')}</time>
          {edited && <small className="crm-muted" title={edited.format('DD/MM/YYYY HH:mm')}>{t('crmEdited')}</small>}
          {(onEdit || onDelete) && (
            <span className="crm-msg-tools">
              {onEdit && <button type="button" title={t('edit')} aria-label={t('edit')} onClick={onEdit}><i className="fa-solid fa-pen" /></button>}
              {onDelete && <button type="button" className="is-danger" title={t('delete')} aria-label={t('delete')} onClick={onDelete}><i className="fa-solid fa-trash-can" /></button>}
            </span>
          )}
        </header>
        <p className="crm-msg-kind">
          <span>{a.kind === 'status' && status ? t(status.label) : t(a.kind === 'note' ? 'crmInternalNote' : kind.label)}</span>
          {outcome && <span className={`crm-outcome ${outcome.tone}`}><i className={`fa-solid ${outcome.icon}`} /> {t(outcome.label)}</span>}
        </p>
        {a.note && <div className="crm-msg-note">{a.note}</div>}
        {a.next_follow_up && (
          <small className="crm-msg-next"><i className="fa-regular fa-calendar" /> {t('crmStepNext')}: {moment(a.next_follow_up).format('DD/MM/YYYY')}</small>
        )}
      </div>
    </li>
  );
};

/**
 * Chatter ຂອງໃບ (ຂ້າງຟອມ — ໜ້າຕ່າງແຄບຢູ່ລຸ່ມຟອມ): ປຸ່ມ ບັນທຶກການຕິດຕາມ / ໝາຍເຫດ + ຜູ້ຕິດຕາມ, ມື້ນັດເທື່ອໜ້າ,
 * ແລ້ວປະຫວັດທັງໝົດໃນແຖວເວລາດຽວ (ການຕິດຕາມຂອງຄົນ + ໄຟລ໌ທີ່ສົ່ງ + ການຍ້າຍຂັ້ນ) ແບ່ງຕາມມື້ ໃໝ່ → ເກົ່າ.
 * ແກ້ / ລຶບໄດ້ສະເພາະອັນທີ່ຕົນເອງບັນທຶກ (ລຶບ: ຜູ້ມີສິດລຶບນຳ)
 */
const QuoteChatter = ({ quote, onChanged, onOpenFile }: { quote: Quote; onChanged: () => void; onOpenFile: (file: QuoteFile) => void }) => {
  const t = useT();
  const employees = useEmployees();
  const [writing, setWriting] = useState<'log' | 'note' | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [picking, setPicking] = useState<number[] | null>(null);
  const open = isOpenQuote(quote.status);
  const canLog = open && (canCreate || canEdit);
  const myUser = Number(localStorage.getItem('userid')) || 0;
  /** ລາຍການສຸດທ້າຍ (ລວມການປ່ຽນຂັ້ນ) — ມື້ນັດຂອງໃບມາຈາກອັນນີ້ ຈຶ່ງແກ້ມື້ໄດ້ສະເພາະອັນນີ້ */
  const lastId = Math.max(0, ...(quote.activities ?? []).map((a) => a._uuid));

  const days = useMemo(() => {
    const groups: { day: string; entries: Entry[] }[] = [];
    for (const entry of entriesOf(quote)) {
      const day = moment(entry.at).format('YYYY-MM-DD');
      const last = groups[groups.length - 1];
      if (last?.day === day) last.entries.push(entry);
      else groups.push({ day, entries: [entry] });
    }
    return groups;
  }, [quote]);
  const dayName = (day: string) => {
    const ago = moment().startOf('day').diff(moment(day), 'days');
    return ago === 0 ? t('crmDueToday') : ago === 1 ? t('crmYesterday') : moment(day).format('DD/MM/YYYY');
  };

  const people = useMemo(() => {
    const list: TaskPerson[] = employees.map((e) => ({ employee_id: e._uuid, emp_code: e.emp_code, first_name: e.first_name, last_name: e.last_name, profile_url: e.profile_url ?? null, department: e.department }));
    // ຜູ້ຕິດຕາມທີ່ລາອອກແລ້ວ ຍັງສະແດງ
    for (const f of quote.followers) if (!list.some((p) => p.employee_id === f.employee_id)) list.push({ ...f, profile_url: f.profile_url ?? null });
    return list.filter((p) => p.employee_id !== quote.owner_id);
  }, [employees, quote]);
  const saveFollowers = async (ids: number[]) => {
    const key = (list: number[]) => [...list].sort((a, b) => a - b).join(',');
    if (key(ids) === key(quote.followers.map((f) => f.employee_id))) return;
    try {
      await putApi(`/crm/quote/${quoteIdOf(quote)}/followers`, { employee_ids: ids });
      Notific.success('saveSuccessDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  };
  const remove = (a: QuoteActivity) => Notific.confirm(t('crmDeleteActivityConfirm'), async () => {
    try {
      await deleteApi(`/crm/activity/${btoa(String(a._uuid))}`);
      refreshCrmDue();
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  const toggle = (mode: 'log' | 'note') => {
    setEditing(null);
    setWriting(writing === mode ? null : mode);
  };

  const state = activityStateOf(quote);
  const planned = [QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(quote.status) && quote.next_follow_up;

  return (
    <section className="crm-chatter" aria-label={t('crmHistory')}>
      <div className="crm-chatter-bar">
        <button type="button" className={`crm-btn${writing === 'log' ? ' is-on' : ' is-primary'}`} disabled={!canLog} onClick={() => toggle('log')}>
          <i className="fa-solid fa-phone-volume" /> {t('crmLogFollowUp')}
        </button>
        <button type="button" className={`crm-btn${writing === 'note' ? ' is-on' : ''}`} disabled={!canLog} onClick={() => toggle('note')}>
          <i className="fa-regular fa-note-sticky" /> {t('crmNoteBtn')}
        </button>
        <button type="button" className="crm-followers-btn" disabled={!canEdit} title={t('crmFollowersHint')} aria-label={`${t('crmFollowers')} ${quote.followers.length}`}
          onClick={() => setPicking(quote.followers.map((f) => f.employee_id))}
        >
          {quote.followers.length ? <AvatarStack people={quote.followers} max={3} /> : <><i className="fa-solid fa-user-plus" /> {t('crmFollowers')}</>}
        </button>
      </div>

      {writing && canLog && (
        <FollowUpComposer key={writing} quote={quote} mode={writing} onCancel={() => setWriting(null)} onSaved={() => { setWriting(null); onChanged(); }} />
      )}

      {open && (
        <div className={`crm-planned is-${planned ? state : 'none'}`}>
          <i className={`fa-${planned ? 'solid' : 'regular'} fa-clock`} />
          <span>
            <small>{t(quote.status === QUOTE_ON_HOLD ? 'crmResumeOn' : 'crmStepNext')}</small>
            {planned
              ? <b>{moment(quote.next_follow_up).format('DD/MM/YYYY')} <em>{dueText(quote.next_follow_up, t)}</em></b>
              : <b className="crm-muted">{t(quote.status === QUOTE_FOLLOWING ? 'crmNoFollowUp' : quote.status === QUOTE_ON_HOLD ? 'crmNoNextSet' : 'crmNotSentYet')}</b>}
          </span>
          {canLog && writing !== 'log' && (
            <button type="button" onClick={() => toggle('log')}>{t(planned ? 'crmMarkDone' : 'crmPlanNext')}</button>
          )}
        </div>
      )}

      <div className="crm-timeline">
        {days.map(({ day, entries }) => (
          <div key={day} className="crm-day">
            <h5><span>{dayName(day)}</span></h5>
            <ul>
              {entries.map((entry) => {
                if ('stage' in entry) return <StageEntry key={entry.key} stage={entry.stage} before={entry.before} />;
                if ('files' in entry) return <FilesEntry key={entry.key} files={entry.files} onOpen={onOpenFile} />;
                const { act } = entry;
                const own = isUserKind(act.kind) && act.user_id === myUser;
                if (editing === act._uuid) {
                  return (
                    <li key={entry.key} className="crm-msg is-editing">
                      <FollowUpComposer quote={quote} mode={act.kind === 'note' ? 'note' : 'log'} activity={act} nextEditable={open && act._uuid === lastId}
                        onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); }}
                      />
                    </li>
                  );
                }
                return (
                  <ActivityEntry key={entry.key} a={act}
                    onEdit={own && (canCreate || canEdit) ? () => { setWriting(null); setEditing(act._uuid); } : undefined}
                    onDelete={isUserKind(act.kind) && (own || canDelete) ? () => remove(act) : undefined}
                  />
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {picking && (
        <TaskAssigneePicker people={people} value={picking} onChange={setPicking}
          onClose={() => {
            void saveFollowers(picking);
            setPicking(null);
          }}
          title={t('crmFollowers')} hint={t('crmFollowersHint')} max={MAX_FOLLOWERS} maxWarning="crmFollowersMax"
        />
      )}
    </section>
  );
};

export default QuoteChatter;
