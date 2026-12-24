import { useState, type ReactNode } from 'react';
import { CheckPicker, DatePicker, Input, InputNumber, SelectPicker } from 'rsuite';
import moment from 'moment';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { toApiDate } from '../../account/setting/settingApi';
import { employeeLabel } from '../hrKit';
import { personName } from '../appraisal/appraisalApi';
import { TaskStatusPill } from '../task/TaskBits';
import { NOTE_OPINION, NOTE_RESOLUTION, day, type MeetingAction, type MeetingDetail, type MeetingNote, type MeetingOptions } from './meetingApi';
import { FaceStack } from './meetingKit';

/**
 * ຊິ້ນສ່ວນບົດບັນທຶກຂອງແຜ່ນປະຊຸມ: ຄວາມຄິດເຫັນ (ຜູ້ສະເໜີ), ມະຕິ (+ ຜົນລົງຄະແນນ), ວຽກທີ່ມອບໝາຍ — ແລະ ຟອມນ້ອຍທີ່ເພີ່ມ / ແກ້ໃນບ່ອນ
 */
export type NoteInput = {
  kind: number;
  body: string;
  employee_id: number | null;
  guest_id: number | null;
  vote_yes: number | null;
  vote_no: number | null;
  vote_abstain: number | null;
};
export type ActionInput = { title: string; assignee_ids: number[]; due_date: string };

const hasVotes = (n: Pick<MeetingNote, 'vote_yes' | 'vote_no' | 'vote_abstain'>) => [n.vote_yes, n.vote_no, n.vote_abstain].some((v) => v !== null);

const ComposerShell = ({ tone, icon, title, busy, saveLabel, onCancel, onSave, children }: {
  tone: string;
  icon: string;
  title: string;
  busy: boolean;
  saveLabel: string;
  onCancel: () => void;
  onSave: () => void;
  children: ReactNode;
}) => {
  const t = useT();
  return (
    <div className={`mtg-composer ${tone}`}>
      <header><i className={`fa-solid ${icon}`} /> {title}</header>
      {children}
      <footer>
        <button type="button" className="acc-rp-btn" onClick={onCancel}>{t('cancel')}</button>
        <button type="button" className="acc-class-add" disabled={busy} onClick={onSave}>
          <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-check'}`} /> {saveLabel}
        </button>
      </footer>
    </div>
  );
};

/** ຜູ້ສະເໜີ: ຄົນໃນປະຊຸມ ແລະ ແຂກ — ຄ່າ "p:<id>" / "g:<id>" */
const speakerData = (d: MeetingDetail, guestWord: string) => [
  ...d.people.map((p) => ({ value: `p:${p.employee_id}`, label: personName(p), employee: { ...p, department: p.department ? { depart_name: p.department } : null } })),
  ...d.guests.map((g) => ({ value: `g:${g._uuid}`, label: g.name, guest: `${g.organization ?? guestWord}` })),
];
const speakerLabel = (value: unknown, item: any) => (item?.guest !== undefined ? (
  <span className="hr-opt"><span className="mtg-guest-icon"><i className="fa-solid fa-user-tie" /></span><span>{item.label}<small>{item.guest}</small></span></span>
) : employeeLabel(value, item));

/** ເພີ່ມ / ແກ້ ຄວາມຄິດເຫັນ ຫຼື ມະຕິ. onSave ຄືນ true = ສຳເລັດ */
export const NoteComposer = ({ detail, kind, note, onCancel, onSave }: {
  detail: MeetingDetail;
  kind: number;
  note?: MeetingNote;
  onCancel: () => void;
  onSave: (input: NoteInput) => Promise<boolean>;
}) => {
  const t = useT();
  const [body, setBody] = useState(note?.body ?? '');
  const [by, setBy] = useState<string | null>(note?.employee_id ? `p:${note.employee_id}` : note?.guest_id ? `g:${note.guest_id}` : null);
  const [voting, setVoting] = useState(!!note && hasVotes(note));
  const [votes, setVotes] = useState({ yes: note?.vote_yes ?? null, no: note?.vote_no ?? null, abstain: note?.vote_abstain ?? null } as Record<'yes' | 'no' | 'abstain', number | null>);
  const [busy, setBusy] = useState(false);
  const opinion = kind === NOTE_OPINION;

  const save = async () => {
    if (opinion && !by) return Notific.warning('mtgPickSpeaker');
    if (!body.trim()) return Notific.warning(opinion ? 'mtgOpinionRequired' : 'mtgResolutionRequired');
    const id = by ? Number(by.slice(2)) : null;
    setBusy(true);
    const ok = await onSave({
      kind, body: body.trim(), employee_id: by?.startsWith('p:') ? id : null, guest_id: by?.startsWith('g:') ? id : null,
      vote_yes: voting ? votes.yes : null, vote_no: voting ? votes.no : null, vote_abstain: voting ? votes.abstain : null,
    });
    setBusy(false);
    if (ok) onCancel();
  };
  const vote = (key: 'yes' | 'no' | 'abstain', label: string) => (
    <label className={`is-${key}`}>
      <span>{t(label)}</span>
      <InputNumber value={votes[key] ?? ''} min={0} max={1000} controls={false} onChange={(v) => setVotes({ ...votes, [key]: v === null || v === '' ? null : Number(v) })} />
    </label>
  );

  return (
    <ComposerShell tone={opinion ? 'is-opinion' : 'is-resolution'} icon={opinion ? 'fa-comment-dots' : 'fa-gavel'} busy={busy} saveLabel={t(note ? 'save' : 'mtgAdd')}
      title={t(opinion ? (note ? 'mtgEditOpinion' : 'mtgAddOpinion') : note ? 'mtgEditResolution' : 'mtgAddResolution')} onCancel={onCancel} onSave={save}
    >
      <SelectPicker block data={speakerData(detail, t('mtgGuest'))} value={by} onChange={setBy} placeholder={t(opinion ? 'mtgSpeaker' : 'mtgProposerOptional')}
        renderOption={speakerLabel} renderValue={speakerLabel} popupClassName="acc-book-menu" locale={{ searchPlaceholder: t('search') }} placement="autoVerticalStart"
      />
      <Input as="textarea" rows={2} value={body} onChange={setBody} maxLength={5000} autoFocus placeholder={t(opinion ? 'mtgOpinionPlaceholder' : 'mtgResolutionPlaceholder')} />
      {!opinion && (voting ? (
        <div className="mtg-votes-edit">
          {vote('yes', 'mtgVoteYes')}
          {vote('no', 'mtgVoteNo')}
          {vote('abstain', 'mtgVoteAbstain')}
          <button type="button" className="acc-gl-act" title={t('mtgVoteRemove')} aria-label={t('mtgVoteRemove')} onClick={() => setVoting(false)}><i className="fa-solid fa-xmark" /></button>
        </div>
      ) : (
        <button type="button" className="mtg-add-row" onClick={() => setVoting(true)}><i className="fa-solid fa-check-to-slot" /> {t('mtgVoteAdd')}</button>
      ))}
    </ComposerShell>
  );
};

/** ມອບໝາຍວຽກ: ຊື່ວຽກ, ຜູ້ຮັບຜິດຊອບ (ຄົນໃນປະຊຸມຢູ່ກ່ອນ; ຄົນທຳອິດ = ຫົວໜ້າວຽກ), ກຳນົດສົ່ງ → ກະດານ ມອບໝາຍວຽກ ທັນທີ */
export const ActionComposer = ({ detail, options, onCancel, onSave }: {
  detail: MeetingDetail;
  options: MeetingOptions | null;
  onCancel: () => void;
  onSave: (input: ActionInput) => Promise<boolean>;
}) => {
  const t = useT();
  const [title, setTitle] = useState('');
  const [ids, setIds] = useState<number[]>([]);
  const [due, setDue] = useState<Date | null>(moment().add(7, 'days').toDate());
  const [busy, setBusy] = useState(false);
  const inside = new Set(detail.people.map((p) => p.employee_id));
  const listed = options?.employees ?? [];
  // ຄົນໃນປະຊຸມຢູ່ກຸ່ມທຳອິດ — ລວມຄົນສາຂາອື່ນທີ່ຖືກເຊີນແລ້ວ (ລາຍຊື່ຂອງບັນຊີສາຂາມີແຕ່ຄົນຂອງຕົນ)
  const others = options ? detail.people.filter((p) => !listed.some((e) => e._uuid === p.employee_id)).map((p) => ({ ...p, _uuid: p.employee_id })) : [];
  const data = [...listed, ...others].sort((a, b) => Number(inside.has(b._uuid)) - Number(inside.has(a._uuid))).map((e) => ({
    value: e._uuid, label: `${e.emp_code} ${personName(e)}`, group: t(inside.has(e._uuid) ? 'mtgInMeeting' : 'mtgNotInMeeting'),
    employee: { ...e, department: e.department ? { depart_name: e.department } : null },
  }));
  const save = async () => {
    if (!title.trim()) return Notific.warning('mtgActionTitleRequired');
    if (!ids.length) return Notific.warning('mtgActionPeopleRequired');
    const dueDate = toApiDate(due);
    if (!dueDate) return Notific.warning('mtgActionDueRequired');
    setBusy(true);
    const ok = await onSave({ title: title.trim(), assignee_ids: ids, due_date: dueDate });
    setBusy(false);
    if (ok) onCancel();
  };
  return (
    <ComposerShell tone="is-action" icon="fa-list-check" busy={busy} title={t('mtgAddAction')} saveLabel={t('mtgAssign')} onCancel={onCancel} onSave={save}>
      <Input value={title} onChange={setTitle} maxLength={255} autoFocus placeholder={t('mtgActionPlaceholder')} />
      <div className="mtg-composer-pair">
        <CheckPicker block data={data} value={ids} onChange={setIds} groupBy="group" placeholder={t('mtgActionPeople')} renderOption={employeeLabel} countable
          loading={!options} popupClassName="acc-book-menu" locale={{ searchPlaceholder: t('search') }} placement="autoVerticalStart"
        />
        <DatePicker block oneTap format="dd/MM/yyyy" value={due} onChange={setDue} placeholder={t('taskDue')} placement="autoVerticalEnd" />
      </div>
      <small className="mtg-composer-note"><i className="fa-solid fa-circle-info" /> {t('mtgActionHint')}</small>
    </ComposerShell>
  );
};

/** ຄວາມຄິດເຫັນ / ມະຕິ 1 ຂໍ້ */
export const NoteItem = ({ note, onEdit, onDelete }: { note: MeetingNote; onEdit?: () => void; onDelete?: () => void }) => {
  const t = useT();
  const resolution = note.kind === NOTE_RESOLUTION;
  return (
    <li className={`mtg-note ${resolution ? 'is-resolution' : 'is-opinion'}`}>
      <i className={`fa-solid ${resolution ? 'fa-gavel' : 'fa-comment-dots'}`} />
      <span>
        <small>{resolution ? t('mtgResolution') : t('mtgOpinion')}{note.by_name ? ` · ${note.by_name}` : ''}</small>
        <p>{note.body}</p>
        {resolution && hasVotes(note) && (
          <span className="mtg-votes">
            <em className="is-yes">{t('mtgVoteYes')} <b>{note.vote_yes ?? 0}</b></em>
            <em className="is-no">{t('mtgVoteNo')} <b>{note.vote_no ?? 0}</b></em>
            <em className="is-abstain">{t('mtgVoteAbstain')} <b>{note.vote_abstain ?? 0}</b></em>
          </span>
        )}
      </span>
      {(onEdit || onDelete) && (
        <span className="mtg-note-acts">
          {onEdit && <button type="button" className="acc-gl-act" title={t('edit')} aria-label={t('edit')} onClick={onEdit}><i className="fa-solid fa-pen" /></button>}
          {onDelete && <button type="button" className="acc-gl-act is-danger" title={t('delete')} aria-label={t('delete')} onClick={onDelete}><i className="fa-solid fa-trash" /></button>}
        </span>
      )}
    </li>
  );
};

/** ວຽກ 1 ອັນ + ສະຖານະຈິງຈາກກະດານວຽກ. from = ສະແດງວ່າມາຈາກປະຊຸມຄັ້ງໃດ (ວຽກຄ້າງຈາກຄັ້ງກ່ອນ) */
export const ActionItem = ({ action, from, onDelete }: { action: MeetingAction; from?: boolean; onDelete?: () => void }) => {
  const t = useT();
  return (
    <li className={`mtg-note is-action${action.overdue ? ' is-overdue' : ''}`}>
      <i className="fa-solid fa-list-check" />
      <span>
        <small>
          {from && action.meeting_date ? `${t('mtgFromMeeting')} ${day(action.meeting_date)} · ` : `${t('mtgAction')} · `}
          <span className="mtg-due"><i className="fa-regular fa-flag" /> {action.due_date ? day(action.due_date) : '—'}{action.overdue ? ` (${t('myPlanOverdue')})` : ''}</span>
        </small>
        <p>{action.title}</p>
        <span className="mtg-action-foot">
          <FaceStack faces={action.assignees} total={action.assignees.length} max={4} />
          <small>{action.assignees.map(personName).join(', ')}</small>
          {action.task_status ? <TaskStatusPill status={action.task_status} /> : <small>{t('mtgTaskGone')}</small>}
        </span>
      </span>
      {onDelete && (
        <span className="mtg-note-acts">
          <button type="button" className="acc-gl-act is-danger" title={t('delete')} aria-label={t('delete')} onClick={onDelete}><i className="fa-solid fa-trash" /></button>
        </span>
      )}
    </li>
  );
};
