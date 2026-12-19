import { useEffect, useState } from 'react';
import { Form, TimePicker } from 'rsuite';
import moment from 'moment';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { FormStep, SettingModal } from '../../account/setting/settingKit';
import { toHHmm, toTime } from '../workTimeKit';
import { HrAvatar } from '../hrKit';
import { personName } from '../appraisal/appraisalApi';
import {
  ATTEND_NONE, ATTEND_ON_TIME, NOTE_OPINION, NOTE_RESOLUTION, meetingUrl, minutesText, weekdayDate,
  type Meeting, type MeetingBase, type MeetingDetail, type MeetingOptions,
} from './meetingApi';
import { AttendanceControl, attendanceCounts } from './meetingKit';
import { ActionComposer, ActionItem, NoteComposer, NoteItem, type ActionInput, type NoteInput } from './MinutesKit';

/**
 * ເປີດ / ປິດ ປະຊຸມ — ໃຊ້ຮ່ວມ: ບັດໃນລາຍການ ແລະ ແຜ່ນປະຊຸມ.
 * ເປີດກ່ອນ ຫຼື ຊ້າກວ່າເວລານັດ ກໍ່ໄດ້; ເກີນເວລານັດ ປະຊຸມຍັງເປີດຢູ່ຈົນກົດປິດ; ຕອນປິດ ທວນ: ເວລາຈິງ, ການເຂົ້າ, ຄວາມຄິດເຫັນ / ມະຕິ / ວຽກ
 */

const at = (date: string, clock: string) => moment(`${date}T${clock}`);
/** ເປີດກ່ອນເວລານັດເກີນນີ້ (ນາທີ) = ຖາມກ່ອນ ກັນກົດຜິດ */
const EARLY_ASK = 15;

/** ກົດ "ເປີດປະຊຸມ" — ຖາມເມື່ອຍັງບໍ່ທັນຮອດເວລາດົນ ແລະ ເມື່ອຫ້ອງຍັງມີປະຊຸມອື່ນເປີດຢູ່ (409). onDone ໄດ້ລາຍລະອຽດໃໝ່ຂອງປະຊຸມ */
export const useStartMeeting = (base: MeetingBase, onDone: (detail: MeetingDetail) => void) => {
  const t = useT();
  const [starting, setStarting] = useState<number | null>(null);
  const send = async (id: number, force: boolean) => {
    try {
      setStarting(id);
      const res = await putApi(meetingUrl(base, id, 'start'), { force });
      Notific.success(res.data.message ?? 'saveSuccessDone');
      onDone(res.data.data);
    } catch (error: any) {
      if (error?.response?.status === 409 && !force) Notific.confirm(`${getErrorMessage(error)} — ${t('mtgOpenAnyway')}`, () => send(id, true));
      else Notific.error(getErrorMessage(error));
    } finally {
      setStarting(null);
    }
  };
  const start = (meeting: Pick<Meeting, '_uuid' | 'state' | 'meeting_date' | 'start_time'>) => {
    const early = meeting.state === 'upcoming' ? at(meeting.meeting_date, meeting.start_time).diff(moment(), 'minutes') : 0;
    if (early <= EARLY_ASK) return send(meeting._uuid, false);
    Notific.confirm(t('mtgStartEarly').replace('{time}', meeting.start_time).replace('{n}', minutesText(early, t)), () => send(meeting._uuid, false));
  };
  return { start, starting };
};

/** ເວລາຂອງ server ທີ່ເດີນໄປ — fetchedAt = ເວລາເຄື່ອງຕອນໄດ້ຮັບ server_time (ໂມງເຄື່ອງຜິດ ກໍ່ບໍ່ມີຜົນ) */
const useServerNow = (serverTime: string, fetchedAt: number) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15 * 1000);
    return () => window.clearInterval(timer);
  }, []);
  return moment(serverTime).add(Math.max(0, now - fetchedAt), 'ms');
};

/**
 * ແຖບເທິງສຸດຂອງແຜ່ນປະຊຸມ: ຮອດຂັ້ນໃດແລ້ວ + ປຸ່ມຂອງຂັ້ນນັ້ນ. ຍັງບໍ່ເປີດ → ເປີດປະຊຸມ; ກຳລັງປະຊຸມ → ປະຊຸມມາດົນປານໃດ, ເກີນເວລານັດຈັກນາທີ, ປິດປະຊຸມ;
 * ປິດແລ້ວ → ເວລາຈິງ (ແກ້ໄດ້, ປະຊຸມຕໍ່ໄດ້); ລືມກົດ → ໃສ່ເວລາຈິງຍ້ອນຫຼັງ. ບໍ່ມີຫຍັງບອກ = ບໍ່ສະແດງ
 */
export const SessionBar = ({ detail: d, fetchedAt, busy, onStart, onResume, onClose, onTime }: {
  detail: MeetingDetail;
  fetchedAt: number;
  busy: boolean;
  onStart: () => void;
  onResume: () => void;
  onClose: () => void;
  onTime: () => void;
}) => {
  const t = useT();
  const now = useServerNow(d.server_time, fetchedAt);
  const sinceStart = now.diff(at(d.meeting_date, d.start_time), 'minutes');
  const real = d.actual_start && d.actual_end ? `${d.actual_start}–${d.actual_end}` : null;
  const planned = `${t('mtgPlannedTime')} ${d.start_time}–${d.end_time}`;
  const bar = (tone: string, icon: string, title: string, hint: React.ReactNode, actions?: React.ReactNode) => (
    <section className={`mtg-session ${tone}`}>
      <i className={`fa-solid ${icon}`} />
      <span><b>{title}</b><small>{hint}</small></span>
      {actions && <div>{actions}</div>}
    </section>
  );
  const link = (label: string, icon: string, onClick: () => void) => (
    <button type="button" className="mtg-session-link" disabled={busy} onClick={onClick}><i className={`fa-solid ${icon}`} /> {t(label)}</button>
  );

  if (d.state === 'live') {
    const elapsed = now.diff(at(d.meeting_date, d.actual_start!), 'minutes');
    const over = now.diff(at(d.meeting_date, d.end_time), 'minutes');
    return bar('is-live', 'fa-circle', t('mtgLive'), (
      <>
        {t('mtgOpenedAt')} <strong>{d.actual_start}</strong>{elapsed > 0 && <> · {t('mtgElapsed')} <strong>{minutesText(elapsed, t)}</strong></>} · {planned}
        {over > 0 && <em><i className="fa-solid fa-hourglass-end" /> {t('mtgOverBy')} {minutesText(over, t)}</em>}
      </>
    ), d.can.end && (
      <button type="button" className="mtg-session-btn is-end" disabled={busy} onClick={onClose}><i className="fa-solid fa-circle-stop" /> {t('mtgEndMeeting')}</button>
    ));
  }
  if (d.can.start) {
    const due = d.state === 'due';
    return bar(due ? 'is-due' : 'is-ready', due ? 'fa-bell' : 'fa-clock', t(due ? 'mtgDueTitle' : 'mtgReadyTitle'), (
      <>
        {planned}{due && sinceStart > 0 && <em><i className="fa-solid fa-person-running" /> {t('mtgLateBy')} {minutesText(sinceStart, t)}</em>} · {t(due ? 'mtgDueHint' : 'mtgReadyHint')}
      </>
    ), (
      <>
        {due && d.can.end && link('mtgAlreadyMet', 'fa-clock-rotate-left', onTime)}
        <button type="button" className="mtg-session-btn" disabled={busy} onClick={onStart}><i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-play'}`} /> {t('mtgStartMeeting')}</button>
      </>
    ));
  }
  if (d.state === 'due') return bar('is-wait', 'fa-hourglass-half', t('mtgDueTitle'), `${planned} · ${t('mtgWaitOpen')}`);
  if (d.state !== 'ended') return null;
  if (real) {
    return bar('is-done', 'fa-flag-checkered', `${t('mtgRealTime')} ${real}`, `${planned} · ${t('mtgLengthWord')} ${minutesText(minutesBetween(d.actual_start!, d.actual_end!), t)}`, (d.can.end || d.can.resume) && (
      <>
        {d.can.end && link('mtgEditTime', 'fa-pen', onTime)}
        {d.can.resume && link('mtgResume', 'fa-play', onResume)}
      </>
    ));
  }
  if (!d.can.end) return null;
  // ເປີດແລ້ວລືມປິດ = ຕ້ອງໃສ່ເວລາປິດກ່ອນສົ່ງ; ບໍ່ໄດ້ກົດເປີດເລີຍ = ໃສ່ໄດ້ ແຕ່ບໍ່ບັງຄັບ
  const open = !!d.actual_start;
  return bar(open ? 'is-due' : 'is-wait', open ? 'fa-triangle-exclamation' : 'fa-clock-rotate-left', t(open ? 'mtgNotClosed' : 'mtgNotOpened'), `${planned} · ${t(open ? 'mtgNotClosedHint' : 'mtgNotOpenedHint')}`, (
    <button type="button" className="mtg-session-btn is-soft" disabled={busy} onClick={onTime}><i className="fa-solid fa-clock" /> {t('mtgSetRealTime')}</button>
  ));
};

/** ນາທີລະຫວ່າງ 2 ເວລາ — ເວລາປິດກ່ອນເວລາເປີດ = ຂ້າມທ່ຽງຄືນ */
const minutesBetween = (from: string, to: string) => (moment(to, 'HH:mm').diff(moment(from, 'HH:mm'), 'minutes') + 1440) % 1440;

export type RealTimes = { start_time?: string; end_time?: string };

/**
 * ປິດປະຊຸມ (timeOnly = ໃສ່ / ແກ້ເວລາຈິງ ຢ່າງດຽວ): 1 ເວລາຈິງ, 2 ຄົນທີ່ຍັງບໍ່ໄດ້ໝາຍ, 3 ທວນ ໃຜສະເໜີຫຍັງ, ມະຕິ, ວຽກ — ຂາດອັນໃດ ເພີ່ມໄດ້ໃນນີ້.
 * ສົ່ງໃຫ້ API ສະເພາະເວລາທີ່ປ່ຽນ — ບໍ່ປ່ຽນ = ເວລາທີ່ກົດເປີດ ແລະ ຕອນທີ່ກົດປິດ
 */
export const CloseMeeting = ({ detail: d, fetchedAt, options, timeOnly, busy, onMark, onNote, onAction, onNeedOptions, onSubmit, onClose }: {
  detail: MeetingDetail;
  fetchedAt: number;
  options: MeetingOptions | null;
  timeOnly: boolean;
  busy: boolean;
  onMark: (people: { employee_id: number; attendance: number }[]) => void;
  onNote: (input: NoteInput) => Promise<boolean>;
  onAction: (input: ActionInput) => Promise<boolean>;
  onNeedOptions: () => void;
  onSubmit: (times: RealTimes) => void;
  onClose: () => void;
}) => {
  const t = useT();
  const now = useServerNow(d.server_time, fetchedAt);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [adding, setAdding] = useState<'opinion' | 'resolution' | 'action' | null>(null);
  // ຄົນທີ່ຍັງບໍ່ໝາຍຕອນເປີດກ່ອງ ຢູ່ໃນລາຍການຈົນຈົບ — ໝາຍແລ້ວບໍ່ຫາຍ ປ່ຽນໃຈໄດ້
  const [asked] = useState(() => d.people.filter((p) => p.attendance === ATTEND_NONE).map((p) => p.employee_id));

  const live = d.state === 'live';
  const startText = start ?? d.actual_start ?? d.start_time;
  const endText = end ?? d.actual_end ?? (live ? now.format('HH:mm') : d.end_time);
  const length = minutesBetween(startText, endText);
  const counts = attendanceCounts(d);
  const opinions = d.notes.filter((n) => n.kind === NOTE_OPINION);
  const resolutions = d.notes.filter((n) => n.kind === NOTE_RESOLUTION);
  const people = d.people.filter((p) => asked.includes(p.employee_id));
  const left = people.filter((p) => p.attendance === ATTEND_NONE);

  const submit = () => onSubmit({
    ...(start || !d.actual_start ? { start_time: startText } : {}),
    ...(end || (!d.actual_end && !live) ? { end_time: endText } : {}),
  });
  const gap = (minutes: number, after: string, before: string) =>
    (Math.abs(minutes) < 1 ? t('mtgOnTimeExactly') : `${t(minutes > 0 ? after : before)} ${minutesText(Math.abs(minutes), t)}`);
  const overnight = endText < startText;
  const endGap = moment(endText, 'HH:mm').diff(moment(d.end_time, 'HH:mm'), 'minutes') + (overnight ? 1440 : 0);
  const add = (kind: 'opinion' | 'resolution' | 'action') => {
    if (kind === 'action') onNeedOptions();
    setAdding(kind);
  };

  const timeStep = (
    <FormStep no={1} done title={t('mtgCloseTime')} hint={`${t('mtgPlannedTime')} ${d.start_time}–${d.end_time}`}
      note={<><i className="fa-regular fa-clock" /> {minutesText(length, t) || `0 ${t('attMin')}`}</>}
    >
      <div className="rs-form-group">
        <label className="form-label">{t('mtgRealStart')}<span className="text-danger">*</span></label>
        <TimePicker block cleanable={false} format="HH:mm" value={toTime(startText, '09:00')} onChange={(v) => v && setStart(toHHmm(v))} />
        <small className="mtg-time-gap">{gap(moment(startText, 'HH:mm').diff(moment(d.start_time, 'HH:mm'), 'minutes'), 'mtgLateBy', 'mtgEarlyBy')}</small>
      </div>
      <div className="rs-form-group">
        <label className="form-label">{t('mtgRealEnd')}<span className="text-danger">*</span></label>
        <TimePicker block cleanable={false} format="HH:mm" value={toTime(endText, '10:00')} onChange={(v) => v && setEnd(toHHmm(v))} />
        <small className="mtg-time-gap">{overnight ? `${t('mtgNextDay')} · ` : ''}{gap(endGap, 'mtgOverBy', 'mtgEndedEarly')}</small>
      </div>
    </FormStep>
  );

  return (
    <SettingModal title={t(timeOnly ? 'mtgSetRealTime' : 'mtgEndMeeting')} hint={`${d.title} · ${weekdayDate(d.meeting_date, t)}`} icon={timeOnly ? 'fa-clock' : 'fa-circle-stop'}
      className="is-steps mtg-close" saving={busy} keyboard={false} closeLabel={t('back')} onClose={onClose} onSubmit={submit}
      submit={timeOnly ? undefined : { label: t('mtgEndMeeting'), icon: 'fa-circle-stop', disabled: !!adding }}
    >
      <Form fluid>
        {timeStep}
        {!timeOnly && (
          <>
            <FormStep no={2} done={!left.length} title={t('mtgAttendance')} hint={t(asked.length ? 'mtgClosePeopleHint' : 'mtgAllMarked')}
              note={<>{t('mtgAttended')} {counts.came}/{counts.total}{counts.late ? ` · ${t('mtgAttendLate')} ${counts.late}` : ''}{counts.absent ? ` · ${t('mtgAttendAbsent')} ${counts.absent}` : ''}</>}
            >
              {people.length > 0 && (
                <div className="is-wide">
                  <ul className="mtg-attendees">
                    {people.map((p) => (
                      <li key={p.employee_id}>
                        <HrAvatar url={p.profile_url} name={p.first_name} size="sm" />
                        <span className="mtg-people-name"><b>{personName(p)}</b><small>{[p.position, p.department].filter(Boolean).join(' · ') || p.emp_code}</small></span>
                        <AttendanceControl value={p.attendance} onChange={(attendance) => onMark([{ employee_id: p.employee_id, attendance }])} />
                      </li>
                    ))}
                  </ul>
                  {left.length > 1 && (
                    <button type="button" className="acc-rp-btn" onClick={() => onMark(left.map((p) => ({ employee_id: p.employee_id, attendance: ATTEND_ON_TIME })))}>
                      <i className="fa-solid fa-check-double" /> {t('mtgMarkAll')}
                    </button>
                  )}
                </div>
              )}
            </FormStep>
            <FormStep no={3} done={d.notes.length + d.actions.length > 0} title={t('mtgCloseResult')} hint={t('mtgCloseResultHint')}
              note={`${t('mtgOpinion')} ${opinions.length} · ${t('mtgResolution')} ${resolutions.length} · ${t('mtgAction')} ${d.actions.length}`}
            >
              <div className="is-wide mtg-close-result">
                {d.notes.length + d.actions.length > 0 ? (
                  <ul className="mtg-notes">
                    {[...opinions, ...resolutions].map((n) => <NoteItem key={n._uuid} note={n} />)}
                    {d.actions.map((a) => <ActionItem key={`a${a._uuid}`} action={a} />)}
                  </ul>
                ) : <p className="mtg-none">{t('mtgNothingRecorded')}</p>}
                {adding === 'action' ? <ActionComposer detail={d} options={options} onCancel={() => setAdding(null)} onSave={onAction} />
                  : adding ? <NoteComposer detail={d} kind={adding === 'opinion' ? NOTE_OPINION : NOTE_RESOLUTION} onCancel={() => setAdding(null)} onSave={onNote} />
                    : (
                      <div className="mtg-note-adds">
                        <button type="button" className="is-opinion" onClick={() => add('opinion')}><i className="fa-solid fa-comment-dots" /> {t('mtgOpinion')}</button>
                        <button type="button" className="is-resolution" onClick={() => add('resolution')}><i className="fa-solid fa-gavel" /> {t('mtgResolution')}</button>
                        <button type="button" className="is-action" onClick={() => add('action')}><i className="fa-solid fa-list-check" /> {t('mtgAssignTask')}</button>
                      </div>
                    )}
              </div>
            </FormStep>
          </>
        )}
      </Form>
    </SettingModal>
  );
};
