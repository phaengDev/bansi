import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Form, Input, Loader, Modal, SelectPicker } from 'rsuite';
import moment from 'moment';
import { deleteApi, getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { ChoiceTiles, ReasonModal } from '../../account/setting/settingKit';
import { HrAvatar, employeeLabel } from '../hrKit';
import { downloadWithAuth } from '../hrApi';
import { personName } from '../appraisal/appraisalApi';
import FileDropField, { useFileDrop, type SavedFile } from '../FileDrop';
import {
  ATTEND_LEAVE, ATTEND_NONE, ATTEND_ON_TIME, MAX_MEETING_FILES, MINUTES_APPROVED, MINUTES_DRAFT, MY_MEETINGS, NOTE_OPINION, NOTE_RESOLUTION, RSVP_NO, RSVP_NONE, RSVP_SUBSTITUTE,
  RSVP_YES, day, durationText, formatIcon, kindOfMeeting, meetingFileUrl, meetingUrl, placeText, weekdayDate,
  type MeetingBase, type MeetingDetail, type MeetingNote, type MeetingOptions,
} from './meetingApi';
import { AttendanceControl, DateBlock, JoinLink, MeetingStatus, RoleChip, RsvpTag, SheetSection, attendanceCounts } from './meetingKit';
import { ActionComposer, ActionItem, NoteComposer, NoteItem, type ActionInput, type NoteInput } from './MinutesKit';
import MeetingForm from './MeetingForm';
import MeetingPrint from './MeetingPrint';
import { CloseMeeting, SessionBar, useStartMeeting, type RealTimes } from './MeetingSession';

type Texts = Record<string, string>;
const SUMMARY = 'summary';
const textsOf = (d: MeetingDetail): Texts => ({ [SUMMARY]: d.summary ?? '', ...Object.fromEntries(d.agenda.map((a) => [String(a._uuid), a.notes ?? ''])) });
/** ຟອມນ້ອຍທີ່ເປີດຢູ່ — agenda null = ທົ່ວໄປ (ບໍ່ຂຶ້ນກັບວາລະ) */
type Composing = { agenda: number | null; kind: 'opinion' | 'resolution' | 'action'; note?: MeetingNote };

const EVENTS: Record<string, { label: string; icon: string }> = {
  create: { label: 'mtgLogCreate', icon: 'fa-calendar-plus' },
  update: { label: 'mtgLogUpdate', icon: 'fa-pen' },
  cancel: { label: 'mtgLogCancel', icon: 'fa-ban' },
  start: { label: 'mtgLogStart', icon: 'fa-play' },
  resume: { label: 'mtgLogResume', icon: 'fa-forward-step' },
  end: { label: 'mtgLogEnd', icon: 'fa-circle-stop' },
  time: { label: 'mtgLogTime', icon: 'fa-clock' },
  submit: { label: 'mtgLogSubmit', icon: 'fa-paper-plane' },
  approve: { label: 'mtgLogApprove', icon: 'fa-circle-check' },
  return: { label: 'mtgLogReturn', icon: 'fa-rotate-left' },
  reopen: { label: 'mtgLogReopen', icon: 'fa-lock-open' },
  file_add: { label: 'mtgLogFileAdd', icon: 'fa-paperclip' },
  file_del: { label: 'mtgLogFileDel', icon: 'fa-trash' },
};

/** ຕອບວ່າໄປບໍ່ໄດ້ (ເຫດຜົນ) ຫຼື ສົ່ງຄົນແທນ (+ ເລືອກຄົນ) */
const AnswerModal = ({ detail, options, substitute, onClose, onSubmit }: {
  detail: MeetingDetail;
  options: MeetingOptions | null;
  substitute: boolean;
  onClose: () => void;
  onSubmit: (body: { answer: number; note: string; substitute_id?: number | null }) => Promise<boolean>;
}) => {
  const t = useT();
  const [substituteId, setSubstituteId] = useState<number | null>(null);
  const invited = new Set(detail.people.map((p) => p.employee_id));
  const data = (options?.employees ?? []).filter((e) => !invited.has(e._uuid)).map((e) => ({
    value: e._uuid, label: `${e.emp_code} ${personName(e)}`, employee: { ...e, department: e.department ? { depart_name: e.department } : null },
  }));
  return (
    <ReasonModal title={t(substitute ? 'mtgSendSubstitute' : 'mtgCannotGo')} hint={detail.title} icon={substitute ? 'fa-people-arrows' : 'fa-xmark'} danger={!substitute}
      label={t('mtgReason')} submitLabel={t('mtgSendAnswer')} onClose={onClose}
      summary={substitute ? (
        <Form.Group className="is-wide">
          <Form.ControlLabel>{t('mtgSubstitute')}<span className="text-danger">*</span></Form.ControlLabel>
          <SelectPicker block data={data} value={substituteId} onChange={setSubstituteId} loading={!options} placeholder={t('select')} renderOption={employeeLabel}
            renderValue={employeeLabel} popupClassName="acc-book-menu" locale={{ searchPlaceholder: t('search') }}
          />
        </Form.Group>
      ) : undefined}
      onSubmit={async (note) => {
        if (substitute && !substituteId) {
          Notific.warning('mtgPickSubstitute');
          return false;
        }
        return onSubmit({ answer: substitute ? RSVP_SUBSTITUTE : RSVP_NO, note, substitute_id: substituteId });
      }}
    />
  );
};

/**
 * ແຜ່ນປະຊຸມ 1 ນັດ — ເທິງ: ຂັ້ນຂອງປະຊຸມ + ປຸ່ມ ເປີດ / ປິດ ປະຊຸມ (MeetingSession); ຊ້າຍ: ນັດ (ເວລາ, ບ່ອນ, ຄຳຕອບຮັບຂອງຂ້ອຍ), ການເຂົ້າປະຊຸມ, ແຂກ, ເອກະສານ; ຂວາ: ວຽກຄ້າງຈາກຄັ້ງກ່ອນ, ບົດບັນທຶກຕາມວາລະ
 * (ຄວາມຄິດເຫັນ, ມະຕິ, ມອບໝາຍວຽກ), ສະຫຼຸບ, ປະຫວັດ. ຂໍ້ຄວາມບັນທຶກເອງຂະນະພິມ. ເລຂາສົ່ງ → ປະທານອະນຸມັດ → ລັອກ → ຜູ້ເຂົ້າຮ່ວມຮັບຊາບ.
 * ໃຊ້ຮ່ວມ: HR (base /meeting) ແລະ ຂອງຂ້ອຍ (base /meeting/me). ປຸ່ມທີ່ກົດໄດ້ມາຈາກ API (can.*, my.*)
 */
const MeetingSheet = ({ id, base, closing = false, onClose, onChanged }: {
  id: number;
  base: MeetingBase;
  /** ເປີດມາເພື່ອປິດປະຊຸມ (ປຸ່ມໃນບັດ) */
  closing?: boolean;
  onClose: () => void;
  onChanged: () => void;
}) => {
  const t = useT();
  const [data, setData] = useState<MeetingDetail | null>(null);
  const [options, setOptions] = useState<MeetingOptions | null>(null);
  const [texts, setTexts] = useState<Texts>({});
  const saved = useRef<Texts>({});
  const [textState, setTextState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [composing, setComposing] = useState<Composing | null>(null);
  const [busy, setBusy] = useState('');
  const [answering, setAnswering] = useState<'no' | 'substitute' | null>(null);
  const [asking, setAsking] = useState<'cancel' | 'return' | 'reopen' | null>(null);
  const [cancelScope, setCancelScope] = useState<'one' | 'following'>('one');
  const [editing, setEditing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(0);
  /** ກ່ອງປິດປະຊຸມ: close = ທວນທັງໝົດ, time = ໃສ່ / ແກ້ເວລາຈິງ */
  const [ending, setEnding] = useState<'close' | 'time' | null>(closing ? 'close' : null);

  /** ຂໍ້ມູນໃໝ່ຈາກ API — ຂໍ້ຄວາມທີ່ກຳລັງພິມ (ຍັງບໍ່ບັນທຶກ) ບໍ່ຫາຍ */
  const apply = useCallback((d: MeetingDetail) => {
    const before = saved.current;
    const fresh = textsOf(d);
    saved.current = fresh;
    setTexts((cur) => Object.fromEntries(Object.entries(fresh).map(([key, value]) => [key, key in cur && cur[key] !== (before[key] ?? '') ? cur[key] : value])));
    setData(d);
    setFetchedAt(Date.now());
  }, []);

  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const load = useCallback(async () => {
    try {
      const res = await getApi(meetingUrl(base, id));
      apply(res.data.data);
    } catch (error) {
      Notific.error(getErrorMessage(error));
      closeRef.current();
    }
  }, [base, id, apply]);
  useEffect(() => {
    load();
  }, [load]);

  // ຄົນອື່ນ ເປີດ / ປິດ ປະຊຸມ ຫຼື ໝາຍການເຂົ້າ ຢູ່ເຄື່ອງອື່ນ — ໂຫຼດຄືນເອງຂະນະຮອດເວລາ ແລະ ກຳລັງປະຊຸມ (ບໍ່ສຳເລັດ = ລອງຮອບໜ້າ)
  const waiting = !busy && !ending && (data?.state === 'live' || data?.state === 'due' || (data?.state === 'upcoming' && data.meeting_date === data.server_time.slice(0, 10)));
  useEffect(() => {
    if (!waiting) return undefined;
    let alive = true;
    const timer = window.setInterval(() => {
      if (!document.hidden) getApi(meetingUrl(base, id)).then((res) => alive && apply(res.data.data)).catch(() => undefined);
    }, 45 * 1000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [waiting, base, id, apply]);

  // ລາຍຊື່ພະນັກງານ (ມອບໝາຍວຽກ, ສົ່ງຄົນແທນ) — ໂຫຼດຕອນຕ້ອງໃຊ້
  const [assigning, setAssigning] = useState(false);
  const needOptions = composing?.kind === 'action' || answering === 'substitute' || assigning;
  useEffect(() => {
    if (!needOptions || options) return;
    getApi(`${base}/options`).then((res) => setOptions(res.data.data)).catch((error) => Notific.error(getErrorMessage(error)));
  }, [needOptions, options, base]);

  /** ຄຳສັ່ງທີ່ API ຄືນລາຍລະອຽດໃໝ່ — true = ສຳເລັດ */
  const run = async (key: string, request: () => Promise<any>, quiet = false) => {
    try {
      setBusy(key);
      const res = await request();
      if (res.data?.data) apply(res.data.data);
      if (!quiet) Notific.success(res.data?.message ?? 'saveSuccessDone');
      onChanged();
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    } finally {
      setBusy('');
    }
  };
  const url = (action = '', child?: number) => meetingUrl(base, id, action, child);
  const { start, starting } = useStartMeeting(base, (d) => {
    apply(d);
    onChanged();
  });
  const endMeeting = async (times: RealTimes) => {
    if (await run('end', () => putApi(url('end'), times))) setEnding(null);
  };

  // ===== ບົດບັນທຶກ: ບັນທຶກເອງ 1.5 ວິນາທີ ຫຼັງຢຸດພິມ ແລະ ກ່ອນປິດ / ສົ່ງ =====
  const editable = !!data?.can.edit;
  const textsRef = useRef(texts);
  useEffect(() => {
    textsRef.current = texts;
  });
  const saveTexts = useCallback(async () => {
    const current = textsRef.current;
    const dirty = Object.keys(current).filter((key) => current[key].trim() !== (saved.current[key] ?? '').trim());
    if (!dirty.length) return true;
    try {
      setTextState('saving');
      await putApi(meetingUrl(base, id, 'minutes'), {
        ...(dirty.includes(SUMMARY) ? { summary: current[SUMMARY] } : {}),
        agenda: dirty.filter((key) => key !== SUMMARY).map((key) => ({ _uuid: Number(key), notes: current[key] })),
      });
      saved.current = { ...saved.current, ...Object.fromEntries(dirty.map((key) => [key, current[key]])) };
      setTextState('saved');
      return true;
    } catch (error) {
      setTextState('failed');
      Notific.error(getErrorMessage(error));
      return false;
    }
  }, [base, id]);
  useEffect(() => {
    if (!editable) return undefined;
    const timer = window.setTimeout(saveTexts, 1500);
    return () => window.clearTimeout(timer);
  }, [texts, editable, saveTexts]);

  const close = async () => {
    if (editable && !(await saveTexts())) return Notific.confirm(t('mtgDiscardConfirm'), onClose);
    onClose();
  };

  const drop = useFileDrop({
    saved: data?.files.length ?? 0, pending: [], max: MAX_MEETING_FILES, maxWarning: 'mtgFileMax', disabled: !editable || uploading,
    onAdd: async (files) => {
      setUploading(true);
      for (const file of files) {
        const form = new FormData();
        form.append('files', file);
        if (!(await run('file', () => postApi(url('file'), form), true))) break;
      }
      setUploading(false);
    },
  });

  if (!data) {
    return (
      <Modal open onClose={onClose} size="lg" className="acc-book-modal acs-modal mtg-sheet">
        <Modal.Body><div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div></Modal.Body>
      </Modal>
    );
  }

  const d = data;
  const counts = attendanceCounts(d);
  const kind = kindOfMeeting(d.kind);
  const cancelled = d.state === 'cancelled';
  const approved = d.minutes_status === MINUTES_APPROVED;
  const started = d.state === 'live' || d.state === 'ended';
  const canCancel = d.can.edit && d.minutes_status === MINUTES_DRAFT && !cancelled;
  const isChair = d.my.role === 'chair';
  const moreInSeries = !!d.series && d.series.position < d.series.total;
  // ໝາຍການເຂົ້າປະຊຸມໃຫ້ແລ້ວ = ບໍ່ຕ້ອງຖາມອີກ (ລາ ຈາກຄຳຕອບ "ໄປບໍ່ໄດ້" ຍັງປ່ຽນໃຈໄດ້)
  const myMark = d.people.find((p) => p.employee_id === d.my.employee_id)?.attendance ?? ATTEND_NONE;
  const showRsvp = d.my.rsvp !== null && d.my.can_answer && [ATTEND_NONE, ATTEND_LEAVE].includes(myMark);

  const mark = (people: { employee_id: number; attendance: number }[]) => {
    // ປ່ຽນໃນຈໍທັນທີ; ບັນທຶກບໍ່ໄດ້ = ໂຫຼດຄືນ
    const next = new Map(people.map((p) => [p.employee_id, p.attendance]));
    setData({ ...d, people: d.people.map((p) => (next.has(p.employee_id) ? { ...p, attendance: next.get(p.employee_id)! } : p)) });
    run('attendance', () => putApi(url('attendance'), { people }), true).then((ok) => {
      if (!ok) load();
    });
  };
  const markGuest = (guestId: number, attended: boolean | null) => run('attendance', () => putApi(url('attendance'), { guests: [{ _uuid: guestId, attended }] }), true);
  const unmarked = d.people.filter((p) => p.attendance === ATTEND_NONE);

  const answer = async (body: { answer: number; note?: string; substitute_id?: number | null }) => {
    const ok = await run('rsvp', () => putApi(meetingUrl(MY_MEETINGS, id, 'rsvp'), body));
    // ຕອບຜ່ານທາງ "ຂອງຂ້ອຍ" ສະເໝີ — HR ໂຫຼດຄືນ ໃຫ້ສິດໃນແຜ່ນຄືເກົ່າ
    if (ok && base !== MY_MEETINGS) load();
    return ok;
  };
  const acknowledge = async () => {
    const ok = await run('ack', () => putApi(meetingUrl(MY_MEETINGS, id, 'ack'), {}));
    if (ok && base !== MY_MEETINGS) load();
  };

  const decide = async (action: 'submit' | 'approve') => {
    if (!(await saveTexts())) return;
    const direct = action === 'approve' || isChair;
    if (counts.unmarked && d.people.some((p) => p.required && p.attendance === ATTEND_NONE)) return Notific.warning('mtgMarkFirst');
    Notific.confirm(t(direct ? 'mtgApproveConfirm' : 'mtgSubmitConfirm'), () => run(action, () => putApi(url(action), {})));
  };
  const withNote = (action: 'return' | 'reopen') => (note: string) => run(action, () => putApi(url(action), { note }));
  const cancelMeeting = (reason: string) => run('cancel', () => putApi(url('cancel'), { reason, scope: cancelScope }));

  const saveNote = (agenda: number | null, note?: MeetingNote) => (input: NoteInput) =>
    run('note', () => (note ? putApi(url('note', note._uuid), { ...input, agenda_id: agenda }) : postApi(url('note'), { ...input, agenda_id: agenda })), true);
  const saveAction = (agenda: number | null) => (input: ActionInput) => run('action', () => postApi(url('action'), { ...input, agenda_id: agenda }));
  const deleteNote = (note: MeetingNote) => Notific.confirm(t('mtgDeleteNoteConfirm'), () => run('note', () => deleteApi(url('note', note._uuid)), true));
  const deleteAction = (actionId: number) => Notific.confirm(t('mtgDeleteActionConfirm'), () => run('action', () => deleteApi(url('action', actionId))));
  const removeFile = (file: SavedFile) => Notific.confirm(`${t('hrDocumentDeleteConfirm')} ${file.original_name}`, () => run('file', () => deleteApi(meetingFileUrl(base, file._uuid))));

  /** ບັນທຶກຂອງວາລະ 1 ຂໍ້ (ຫຼື ທົ່ວໄປ): ຂໍ້ຄວາມ, ຄວາມຄິດເຫັນ, ມະຕິ, ວຽກ, ປຸ່ມເພີ່ມ */
  const minutesOf = (agenda: number | null) => {
    const notes = d.notes.filter((n) => (n.agenda_id ?? null) === agenda);
    const actions = d.actions.filter((a) => (a.agenda_id ?? null) === agenda);
    const here = composing && composing.agenda === agenda ? composing : null;
    return (
      <>
        {!!(notes.length || actions.length) && (
          <ul className="mtg-notes">
            {notes.map((note) => (here?.note?._uuid === note._uuid ? (
              <li key={note._uuid} className="mtg-note is-editing">
                <NoteComposer detail={d} kind={note.kind} note={note} onCancel={() => setComposing(null)} onSave={saveNote(agenda, note)} />
              </li>
            ) : (
              <NoteItem key={note._uuid} note={note} onDelete={editable ? () => deleteNote(note) : undefined}
                onEdit={editable ? () => setComposing({ agenda, kind: note.kind === NOTE_OPINION ? 'opinion' : 'resolution', note }) : undefined}
              />
            )))}
            {actions.map((action) => <ActionItem key={action._uuid} action={action} onDelete={editable ? () => deleteAction(action._uuid) : undefined} />)}
          </ul>
        )}
        {here && !here.note && (here.kind === 'action'
          ? <ActionComposer detail={d} options={options} onCancel={() => setComposing(null)} onSave={saveAction(agenda)} />
          : <NoteComposer detail={d} kind={here.kind === 'opinion' ? NOTE_OPINION : NOTE_RESOLUTION} onCancel={() => setComposing(null)} onSave={saveNote(agenda)} />
        )}
        {editable && started && !here && (
          <div className="mtg-note-adds">
            <button type="button" className="is-opinion" onClick={() => setComposing({ agenda, kind: 'opinion' })}><i className="fa-solid fa-comment-dots" /> {t('mtgOpinion')}</button>
            <button type="button" className="is-resolution" onClick={() => setComposing({ agenda, kind: 'resolution' })}><i className="fa-solid fa-gavel" /> {t('mtgResolution')}</button>
            <button type="button" className="is-action" onClick={() => setComposing({ agenda, kind: 'action' })}><i className="fa-solid fa-list-check" /> {t('mtgAssignTask')}</button>
          </div>
        )}
      </>
    );
  };
  const textArea = (key: string, placeholder: string, rows = 2) => (editable && started ? (
    <Input as="textarea" rows={rows} value={texts[key] ?? ''} maxLength={20000} placeholder={t(placeholder)} className="mtg-text"
      onChange={(value) => setTexts((cur) => ({ ...cur, [key]: value }))} onBlur={saveTexts}
    />
  ) : texts[key] ? <p className="mtg-text-view">{texts[key]}</p> : null);

  const general = d.notes.some((n) => !n.agenda_id) || d.actions.some((a) => !a.agenda_id);

  return (
    <Modal open onClose={close} size="lg" className="acc-book-modal acs-modal mtg-sheet" keyboard={false}>
      <Modal.Header>
        <div className="acc-book-modal-head mtg-sheet-head">
          <span className="acc-book-modal-icon"><i className={`fa-solid ${kind.icon}`} /></span>
          <span>
            <Modal.Title>{d.is_private && <i className="fa-solid fa-lock" title={t('mtgPrivate')} />} {d.restricted ? t('mtgPrivateTitle') : d.title}</Modal.Title>
            <small>{weekdayDate(d.meeting_date, t)} · {d.start_time}–{d.end_time} · {placeText(d, t)}</small>
          </span>
          <MeetingStatus meeting={d} />
        </div>
      </Modal.Header>
      <Modal.Body>
        <SessionBar detail={d} fetchedAt={fetchedAt} busy={!!busy || !!starting} onStart={() => start(d)} onTime={() => setEnding('time')}
          onResume={() => Notific.confirm(t('mtgResumeConfirm'), () => run('start', () => putApi(url('start'), {})))}
          onClose={async () => { if (await saveTexts()) setEnding('close'); }}
        />
        <div className="mtg-sheet-body" {...drop.dropProps}>
          <div className="mtg-sheet-side">
            {cancelled && (
              <p className="hr-note is-warn"><i className="fa-solid fa-ban" /> {t('mtgCancelled')}{d.cancel_note ? `: ${d.cancel_note}` : ''}</p>
            )}
            <section className="mtg-info">
              <DateBlock date={d.meeting_date} today={d.server_time.slice(0, 10)} />
              <div>
                <p><i className="fa-regular fa-clock" /> <b>{d.start_time}–{d.end_time}</b> · {durationText(d.start_time, d.end_time, t)}</p>
                <p><i className={`fa-solid ${formatIcon(d.format)}`} /> {placeText(d, t)}</p>
                {d.chair && <p><i className="fa-solid fa-gavel" /> {t('mtgChair')}: <b>{personName(d.chair)}</b></p>}
                {d.secretary && <p><i className="fa-solid fa-pen-nib" /> {t('mtgSecretary')}: <b>{personName(d.secretary)}</b></p>}
                {d.series && <p><i className="fa-solid fa-repeat" /> {t('mtgSeriesNo')} {d.series.position}/{d.series.total}</p>}
                {!d.restricted && <p><i className={`fa-solid ${kind.icon}`} /> {t(kind.label)} <RoleChip role={d.my.role} /></p>}
              </div>
              {(d.format === 2 || canCancel || (d.can.edit && !cancelled)) && (
                <footer>
                  <JoinLink meeting={d} />
                  {d.can.edit && !cancelled && <button type="button" className="acc-rp-btn" onClick={() => setEditing(true)}><i className="fa-solid fa-pen" /> {t('mtgEdit')}</button>}
                  {canCancel && <button type="button" className="acc-rp-btn is-danger" onClick={() => { setCancelScope('one'); setAsking('cancel'); }}><i className="fa-solid fa-ban" /> {t('mtgCancel')}</button>}
                </footer>
              )}
            </section>
            {d.detail && <p className="mtg-detail">{d.detail}</p>}
            {d.restricted && <p className="hr-note is-warn"><i className="fa-solid fa-lock" /> {t('mtgRestrictedNote')}</p>}

            {showRsvp && (
              <section className={`mtg-answer${d.my.rsvp === RSVP_NONE ? ' is-waiting' : ''}`}>
                <header>
                  <b>{t(d.my.rsvp === RSVP_NONE ? 'mtgAnswerAsk' : 'mtgAnswerMine')}</b>
                  {d.my.rsvp !== RSVP_NONE && <RsvpTag rsvp={d.my.rsvp!} />}
                </header>
                {d.my.rsvp_note && <small>{d.my.rsvp_note}</small>}
                {d.my.rsvp !== RSVP_YES && d.series && d.series.total > 1 && <small>{t('mtgAnswerSeries')}</small>}
                <div>
                  {d.my.rsvp !== RSVP_YES && (
                    <button type="button" className="is-yes" disabled={!!busy} onClick={() => answer({ answer: RSVP_YES })}><i className="fa-solid fa-check" /> {t('mtgAccept')}</button>
                  )}
                  {d.my.rsvp !== RSVP_NO && (
                    <button type="button" className="is-no" disabled={!!busy} onClick={() => setAnswering('no')}><i className="fa-solid fa-xmark" /> {t('mtgCannotGo')}</button>
                  )}
                  {!isChair && !d.my.is_substitute && d.my.rsvp !== RSVP_SUBSTITUTE && (
                    <button type="button" disabled={!!busy} onClick={() => setAnswering('substitute')}><i className="fa-solid fa-people-arrows" /> {t('mtgSendSubstitute')}</button>
                  )}
                </div>
              </section>
            )}

            <SheetSection icon="fa-user-check" title={t(started ? 'mtgAttendance' : 'mtgParticipants')} count={started ? `${counts.came}/${counts.total}` : counts.total}
              aside={d.can.attendance && !!unmarked.length ? (
                <button type="button" className="acc-rp-btn" disabled={busy === 'attendance'} onClick={() => mark(unmarked.map((p) => ({ employee_id: p.employee_id, attendance: ATTEND_ON_TIME })))}>
                  <i className="fa-solid fa-check-double" /> {t('mtgMarkAll')}
                </button>
              ) : undefined}
            >
              {started && counts.came + counts.absent + counts.leave > 0 && (
                <p className="mtg-attend-sum">
                  <span className="is-ok">{t('mtgAttendOnTime')} <b>{counts.came - counts.late}</b></span>
                  <span className="is-late">{t('mtgAttendLate')} <b>{counts.late}</b></span>
                  <span className="is-absent">{t('mtgAttendAbsent')} <b>{counts.absent}</b></span>
                  <span className="is-leave">{t('mtgAttendLeave')} <b>{counts.leave}</b></span>
                </p>
              )}
              {d.can.attendance && d.state !== 'ended' && d.state !== 'due' && (
                <small className="mtg-hint"><i className="fa-solid fa-circle-info" /> {d.late_after ? t('mtgLateAfter').replace('{time}', d.late_after) : t('mtgLateHint').replace('{n}', String(d.late_minutes))}</small>
              )}
              <ul className="mtg-attendees">
                {d.people.map((p) => (
                  <li key={p.employee_id}>
                    <HrAvatar url={p.profile_url} name={p.first_name} size="sm" />
                    <span className="mtg-people-name">
                      <b>
                        {personName(p)}
                        {p.employee_id === d.chair_id && <em className="is-chair">{t('mtgChair')}</em>}
                        {p.employee_id === d.secretary_id && <em>{t('mtgSecretary')}</em>}
                        {!p.required && <em className="is-soft">{t('mtgOptional')}</em>}
                      </b>
                      <small>
                        {p.substitute_for ? `${t('mtgInsteadOf')} ${p.substitute_for}` : p.substitute ? `${t('mtgReplacedBy')} ${p.substitute}` : [p.position, p.department].filter(Boolean).join(' · ') || p.emp_code}
                        {p.check_in && ` · ${t('mtgCameAt')} ${p.check_in}`}
                      </small>
                      {p.rsvp_note && <small className="mtg-rsvp-note">“{p.rsvp_note}”</small>}
                    </span>
                    {(!started || p.attendance === ATTEND_NONE) && !cancelled && !d.can.attendance && <RsvpTag rsvp={p.rsvp} />}
                    {d.can.attendance && !started && <RsvpTag rsvp={p.rsvp} />}
                    {d.can.attendance
                      ? <AttendanceControl value={p.attendance} onChange={(attendance) => mark([{ employee_id: p.employee_id, attendance }])} />
                      : started && p.attendance !== ATTEND_NONE && <AttendanceControl value={p.attendance} onChange={() => undefined} readOnly />}
                    {approved && <i className={`fa-solid fa-check-double mtg-ack${p.acknowledged_at ? ' is-on' : ''}`} title={p.acknowledged_at ? `${t('mtgAcknowledged')} ${moment(p.acknowledged_at).format('DD/MM/YYYY HH:mm')}` : t('mtgNotAcknowledged')} />}
                  </li>
                ))}
                {d.guests.map((g) => (
                  <li key={`g${g._uuid}`} className="is-guest">
                    <span className="mtg-guest-icon"><i className="fa-solid fa-user-tie" /></span>
                    <span className="mtg-people-name">
                      <b>{g.name}<em className="is-soft">{t('mtgGuest')}</em></b>
                      <small>{[g.organization, g.phone].filter(Boolean).join(' · ') || '—'}</small>
                    </span>
                    {d.can.attendance ? (
                      <span className="mtg-attend is-guest">
                        <button type="button" className={`is-ok${g.attended === true ? ' is-on' : ''}`} onClick={() => markGuest(g._uuid, g.attended === true ? null : true)}><i className="fa-solid fa-check" /> <span>{t('mtgCame')}</span></button>
                        <button type="button" className={`is-absent${g.attended === false ? ' is-on' : ''}`} onClick={() => markGuest(g._uuid, g.attended === false ? null : false)}><i className="fa-solid fa-user-xmark" /> <span>{t('mtgNotCame')}</span></button>
                      </span>
                    ) : g.attended !== null && <span className={`mtg-attend-tag ${g.attended ? 'is-ok' : 'is-absent'}`}>{t(g.attended ? 'mtgCame' : 'mtgNotCame')}</span>}
                  </li>
                ))}
              </ul>
            </SheetSection>

            {!d.restricted && (editable || !!d.files.length) && (
              <SheetSection icon="fa-paperclip" title={t('hrDocuments')} count={d.files.length || null}>
                <FileDropField files={d.files} dragging={drop.dragging} busy={uploading} note={t('mtgFileNote')}
                  onPick={editable ? drop.add : undefined} onRemove={editable ? removeFile : undefined}
                  onDownload={(file) => downloadWithAuth(meetingFileUrl(base, file._uuid), file.original_name)}
                />
              </SheetSection>
            )}
          </div>

          <div className="mtg-sheet-main">
            {d.my.needs.includes('ack') && (
              <section className="mtg-ask is-ack">
                <i className="fa-solid fa-file-circle-check" />
                <span><b>{t('mtgAckAsk')}</b><small>{t('mtgAckAskHint')}</small></span>
                <button type="button" className="acc-class-add" disabled={!!busy} onClick={acknowledge}><i className="fa-solid fa-check-double" /> {t('mtgAck')}</button>
              </section>
            )}
            {d.return_note && d.minutes_status === MINUTES_DRAFT && (
              <p className="hr-note is-warn"><i className="fa-solid fa-rotate-left" /> {t('mtgReturned')}: {d.return_note}</p>
            )}
            {approved && (
              <p className="mtg-approved"><i className="fa-solid fa-circle-check" /> {t('mtgApprovedBy')} <b>{d.approved_by}</b> · {moment(d.approved_at).format('DD/MM/YYYY HH:mm')}
                {d.can.minutes && ` · ${t('mtgAcknowledged')} ${d.people.filter((p) => p.acknowledged_at).length}/${d.people.length}`}
              </p>
            )}

            {!!d.previous_actions.length && (
              <SheetSection icon="fa-clock-rotate-left" title={t('mtgPreviousActions')} count={d.previous_actions.length} className="is-previous">
                <ul className="mtg-notes">{d.previous_actions.map((a) => <ActionItem key={a._uuid} action={a} from />)}</ul>
              </SheetSection>
            )}

            {d.restricted ? (
              <div className="acc-class-empty"><i className="fa-solid fa-lock" /><p>{t('mtgRestrictedNote')}</p></div>
            ) : (
              <>
                <SheetSection icon="fa-list-ol" title={t(d.can.minutes && started ? 'mtgMinutes' : 'mtgAgenda')} count={d.agenda.length || null}
                  aside={editable && started ? (
                    <small className={`mtg-save-state is-${textState}`}>
                      {textState === 'saving' ? <><i className="fa-solid fa-spinner fa-spin" /> {t('mtgSaving')}</>
                        : textState === 'failed' ? <><i className="fa-solid fa-triangle-exclamation" /> {t('mtgSaveFailed')}</>
                          : textState === 'saved' ? <><i className="fa-solid fa-check" /> {t('mtgSaved')}</> : t('mtgAutosave')}
                    </small>
                  ) : undefined}
                >
                  {!d.agenda.length && !started && <p className="mtg-none">{t('mtgNoAgenda')}</p>}
                  {!started && d.can.manage && !cancelled && <p className="mtg-hint"><i className="fa-solid fa-circle-info" /> {t('mtgMinutesLater')}</p>}
                  {started && !d.can.minutes && !cancelled && <p className="mtg-hint"><i className="fa-solid fa-hourglass-half" /> {t('mtgMinutesNotOut')}</p>}
                  <ol className="mtg-agenda">
                    {d.agenda.map((a, i) => (
                      <li key={a._uuid}>
                        <header>
                          <span className="mtg-agenda-no">{i + 1}</span>
                          <b>{a.title}</b>
                          <small>{[a.presenter_name, a.minutes ? `${a.minutes} ${t('attMin')}` : null].filter(Boolean).join(' · ')}</small>
                        </header>
                        {d.can.minutes && (
                          <div className="mtg-agenda-body">
                            {textArea(String(a._uuid), 'mtgMinutesPlaceholder')}
                            {minutesOf(a._uuid)}
                          </div>
                        )}
                      </li>
                    ))}
                    {d.can.minutes && (general || (editable && started)) && (
                      <li className="is-general">
                        <header>
                          <span className="mtg-agenda-no"><i className="fa-solid fa-ellipsis" /></span>
                          <b>{t('mtgGeneral')}</b>
                        </header>
                        <div className="mtg-agenda-body">{minutesOf(null)}</div>
                      </li>
                    )}
                  </ol>
                </SheetSection>

                {d.can.minutes && started && (editable || d.summary) && (
                  <SheetSection icon="fa-align-left" title={t('mtgSummary')}>{textArea(SUMMARY, 'mtgSummaryPlaceholder', 3)}</SheetSection>
                )}
              </>
            )}

            {!!d.timeline.length && (
              <details className="mtg-timeline">
                <summary><i className="fa-solid fa-clock-rotate-left" /> {t('mtgTimeline')} <em>{d.timeline.length}</em></summary>
                <ul>
                  {d.timeline.map((e) => {
                    const meta = EVENTS[e.action] ?? { label: e.action, icon: 'fa-circle' };
                    return (
                      <li key={e._uuid}>
                        <i className={`fa-solid ${meta.icon}`} />
                        <span><b>{t(meta.label)}</b> · {e.by}{e.note && <small>{e.note}</small>}</span>
                        <time>{moment(e.createdAt).format('DD/MM/YYYY HH:mm')}</time>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </div>
        </div>
      </Modal.Body>
      <Modal.Footer>
        <span className="acc-book-footnote">
          {d.submitted_at && !approved && <>{t('mtgSubmittedBy')} {d.submitted_by} · {moment(d.submitted_at).format('DD/MM/YYYY HH:mm')}</>}
        </span>
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={close}>{t('close')}</Button>
        {d.can.minutes && started && !cancelled && (
          <Button appearance="default" className="acc-book-btn is-cancel" onClick={async () => { if (await saveTexts()) { await load(); setPrinting(true); } }}>
            <i className="fa-solid fa-print" /> {t('print')}
          </Button>
        )}
        {d.can.reopen && (
          <Button appearance="default" className="acc-book-btn is-cancel" onClick={() => setAsking('reopen')}><i className="fa-solid fa-lock-open" /> {t('mtgReopen')}</Button>
        )}
        {d.can.approve && (
          <Button appearance="default" className="acc-book-btn is-cancel" onClick={() => setAsking('return')}><i className="fa-solid fa-rotate-left" /> {t('mtgReturn')}</Button>
        )}
        {d.can.submit && (
          <Button appearance="primary" className="acc-book-btn is-save" loading={busy === 'submit'} onClick={() => decide('submit')}>
            <i className={`fa-solid ${isChair ? 'fa-stamp' : 'fa-paper-plane'}`} /> {t(isChair ? 'mtgApprove' : 'mtgSubmit')}
          </Button>
        )}
        {d.can.approve && (
          <Button appearance="primary" className="acc-book-btn is-save" loading={busy === 'approve'} onClick={() => decide('approve')}><i className="fa-solid fa-stamp" /> {t('mtgApprove')}</Button>
        )}
      </Modal.Footer>

      {answering && <AnswerModal detail={d} options={options} substitute={answering === 'substitute'} onClose={() => setAnswering(null)} onSubmit={answer} />}
      {asking === 'cancel' && (
        <ReasonModal title={t('mtgCancel')} hint={d.title} icon="fa-ban" label={t('mtgCancelReason')} submitLabel={t('mtgCancel')} closeLabel={t('back')} onClose={() => setAsking(null)} onSubmit={cancelMeeting}
          summary={moreInSeries ? (
            <ChoiceTiles label={t('mtgCancelScope')} value={cancelScope} onChange={setCancelScope} options={[
              { value: 'one' as const, label: t('mtgScopeOne'), icon: 'fa-calendar-day', hint: day(d.meeting_date) },
              { value: 'following' as const, label: t('mtgScopeFollowing'), icon: 'fa-forward', hint: t('mtgScopeFollowingHint') },
            ]} />
          ) : undefined}
        />
      )}
      {ending && d.can.end && (
        <CloseMeeting detail={d} fetchedAt={fetchedAt} options={options} timeOnly={ending === 'time'} busy={busy === 'end'} onMark={mark} onNote={saveNote(null)} onAction={saveAction(null)}
          onNeedOptions={() => setAssigning(true)} onSubmit={endMeeting} onClose={() => setEnding(null)}
        />
      )}
      {asking === 'return' && <ReasonModal title={t('mtgReturn')} hint={d.title} label={t('mtgReason')} submitLabel={t('mtgReturn')} onClose={() => setAsking(null)} onSubmit={withNote('return')} />}
      {asking === 'reopen' && (
        <ReasonModal title={t('mtgReopen')} hint={t('mtgReopenHint')} icon="fa-lock-open" danger={false} label={t('mtgReason')} submitLabel={t('mtgReopen')} onClose={() => setAsking(null)} onSubmit={withNote('reopen')} />
      )}
      {editing && <MeetingForm base={base} meeting={d} onClose={() => setEditing(false)} onSaved={() => { load(); onChanged(); }} />}
      {printing && <MeetingPrint meeting={d} onClose={() => setPrinting(false)} />}
    </Modal>
  );
};

export default MeetingSheet;
