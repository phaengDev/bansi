import type { ReactNode } from 'react';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { HrAvatar } from '../hrKit';
import { personName } from '../appraisal/appraisalApi';
import {
  ATTENDANCES, FORMAT_ONLINE, MINUTES_APPROVED, MINUTES_SUBMITTED, RSVPS, RSVP_NONE, RSVP_YES, durationText, formatIcon, kindOfMeeting, placeText,
  repeatLabel, type Meeting, type MeetingDetail, type MeetingNeed, type MeetingRole,
} from './meetingApi';

/** ສະຖານະລວມຂອງນັດ: ຈະມາເຖິງ → ລໍເປີດປະຊຸມ → ກຳລັງປະຊຸມ → ລໍບົດບັນທຶກ → ລໍປະທານອະນຸມັດ → ບົດບັນທຶກອອກແລ້ວ; ຍົກເລີກ */
export const MeetingStatus = ({ meeting }: { meeting: Pick<Meeting, 'state' | 'minutes_status'> }) => {
  const t = useT();
  const { state, minutes_status: minutes } = meeting;
  const meta = state === 'cancelled' ? { label: 'mtgCancelled', tone: 'is-cancelled', icon: 'fa-ban' }
    : minutes === MINUTES_APPROVED ? { label: 'mtgMinutesApproved', tone: 'is-applied', icon: 'fa-circle-check' }
      : minutes === MINUTES_SUBMITTED ? { label: 'mtgMinutesSubmitted', tone: 'is-scheduled', icon: 'fa-paper-plane' }
        : state === 'due' ? { label: 'mtgDue', tone: 'is-pending', icon: 'fa-bell' }
        : state === 'live' ? { label: 'mtgLive', tone: 'is-live', icon: 'fa-circle' }
          : state === 'ended' ? { label: 'mtgMinutesWaiting', tone: 'is-pending', icon: 'fa-pen-to-square' }
            : { label: 'mtgUpcoming', tone: 'is-scheduled', icon: 'fa-clock' };
  return <span className={`mv-status mtg-status ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

const ROLES: Record<MeetingRole, { label: string; icon: string }> = {
  chair: { label: 'mtgChair', icon: 'fa-gavel' },
  secretary: { label: 'mtgSecretary', icon: 'fa-pen-nib' },
  creator: { label: 'mtgCreator', icon: 'fa-calendar-plus' },
  member: { label: 'mtgMember', icon: 'fa-user' },
};
/** ໜ້າທີ່ຂອງຂ້ອຍ (ຜູ້ເຂົ້າຮ່ວມທຳມະດາ = ບໍ່ສະແດງ) */
export const RoleChip = ({ role }: { role: MeetingRole | null }) => {
  const t = useT();
  if (!role || role === 'member') return null;
  return <span className={`mtg-chip is-${role}`}><i className={`fa-solid ${ROLES[role].icon}`} /> {t(ROLES[role].label)}</span>;
};

export const NEEDS: Record<MeetingNeed, { label: string; icon: string }> = {
  rsvp: { label: 'mtgNeedRsvp', icon: 'fa-reply' },
  start: { label: 'mtgNeedStart', icon: 'fa-play' },
  minutes: { label: 'mtgNeedMinutes', icon: 'fa-pen-to-square' },
  approve: { label: 'mtgNeedApprove', icon: 'fa-stamp' },
  ack: { label: 'mtgNeedAck', icon: 'fa-check-double' },
};

/** ຮູບຄົນຊ້ອນກັນ (ປະທານຢູ່ໜ້າສຸດ) + ຈຳນວນທີ່ເຫຼືອ */
export const FaceStack = ({ faces, total, max = 4 }: { faces: Meeting['faces']; total: number; max?: number }) => {
  const shown = faces.slice(0, max);
  return (
    <span className="mtg-faces" title={faces.map(personName).join('\n')}>
      {shown.map((f) => <HrAvatar key={f._uuid} url={f.profile_url} name={f.first_name} size="sm" />)}
      {total > shown.length && <em>+{total - shown.length}</em>}
    </span>
  );
};

/** ຄຳຕອບຮັບ: ເຂົ້າ / ບໍ່ໄດ້ / ສົ່ງຄົນແທນ / ຍັງບໍ່ຕອບ */
export const RsvpTag = ({ rsvp }: { rsvp: number }) => {
  const t = useT();
  const meta = RSVPS[rsvp] ?? RSVPS[RSVP_NONE];
  return <span className={`mtg-rsvp ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ຕົວເລກຂອງການເຂົ້າ — ສະເພາະທີ່ມີ */
const Counts = ({ meeting: m }: { meeting: Meeting }) => {
  const t = useT();
  const marked = m.attended + m.absent + m.on_leave > 0;
  if (m.state === 'cancelled') return null;
  if (marked && m.state !== 'upcoming') {
    return (
      <span className="mtg-counts">
        <span className="is-ok" title={t('mtgAttended')}><i className="fa-solid fa-user-check" /> {m.attended}/{m.people_total}</span>
        {m.late > 0 && <span className="is-late" title={t('mtgAttendLate')}><i className="fa-solid fa-person-running" /> {m.late}</span>}
        {m.absent > 0 && <span className="is-absent" title={t('mtgAttendAbsent')}><i className="fa-solid fa-user-xmark" /> {m.absent}</span>}
      </span>
    );
  }
  return (
    <span className="mtg-counts">
      <span className="is-ok" title={t('mtgRsvpYes')}><i className="fa-solid fa-check" /> {m.rsvp_yes}</span>
      {m.rsvp_no > 0 && <span className="is-absent" title={t('mtgRsvpNo')}><i className="fa-solid fa-xmark" /> {m.rsvp_no}</span>}
      {m.rsvp_waiting > 0 && <span className="is-wait" title={t('mtgRsvpNone')}><i className="fa-solid fa-hourglass-half" /> {m.rsvp_waiting}</span>}
    </span>
  );
};

/**
 * ບັດປະຊຸມໃນລາຍການ: ເວລາ | ຫົວຂໍ້ + ບ່ອນ + ປະທານ + ສິ່ງທີ່ລໍຂ້ອຍ | ຄົນ + ສະຖານະ. ກົດ = ເປີດແຜ່ນປະຊຸມ.
 * ປຸ່ມໃນບັດ: onAccept ເຂົ້າຮ່ວມ, onStart ເປີດປະຊຸມ (ນັດມື້ນີ້), onEnd ປິດປະຊຸມ (ກຳລັງປະຊຸມ)
 */
export const MeetingCard = ({ meeting: m, onOpen, onAccept, accepting, onStart, starting, onEnd }: {
  meeting: Meeting;
  onOpen: () => void;
  onAccept?: () => void;
  accepting?: boolean;
  onStart?: () => void;
  starting?: boolean;
  onEnd?: () => void;
}) => {
  const t = useT();
  const kind = kindOfMeeting(m.kind);
  const repeat = repeatLabel(m.repeat_rule);
  const canStart = !!onStart && m.can_start;
  const canEnd = !!onEnd && m.state === 'live' && m.can_manage;
  return (
    <article className={`mtg-card is-${m.state}${m.needs.length ? ' is-needed' : ''}`}>
      <button type="button" className="mtg-card-open" onClick={onOpen} aria-label={m.title} />
      <div className="mtg-time">
        <b>{m.start_time}</b>
        <span>{m.end_time}</span>
        <small>{durationText(m.start_time, m.end_time, t)}</small>
      </div>
      <div className="mtg-card-body">
        <h4>
          {m.is_private && <i className="fa-solid fa-lock" title={t('mtgPrivate')} />}
          <span>{m.restricted ? t('mtgPrivateTitle') : m.title}</span>
          <RoleChip role={m.my_role} />
        </h4>
        <p>
          <span><i className={`fa-solid ${formatIcon(m.format)}`} /> {placeText(m, t)}</span>
          {!m.restricted && <span><i className={`fa-solid ${kind.icon}`} /> {t(kind.label)}</span>}
          {m.chair && <span><i className="fa-solid fa-gavel" /> {personName(m.chair)}</span>}
          {repeat && <span><i className="fa-solid fa-repeat" /> {t(repeat)}</span>}
          {m.actual_start && <span className="is-real"><i className="fa-solid fa-stopwatch" /> {m.actual_end ? `${t('mtgRealTime')} ${m.actual_start}–${m.actual_end}` : `${t('mtgOpenedAt')} ${m.actual_start}`}</span>}
        </p>
        {(m.needs.length > 0 || canStart || canEnd) && (
          <div className="mtg-needs">
            {m.needs.filter((need) => need !== 'start' || !canStart).map((need) => (
              <span key={need} className={`mtg-need is-${need}`}><i className={`fa-solid ${NEEDS[need].icon}`} /> {t(NEEDS[need].label)}</span>
            ))}
            {onAccept && m.needs.includes('rsvp') && (
              <button type="button" className="mtg-accept" disabled={accepting} onClick={onAccept}>
                <i className={`fa-solid ${accepting ? 'fa-spinner fa-spin' : 'fa-check'}`} /> {t('mtgAccept')}
              </button>
            )}
            {canStart && (
              <button type="button" className={`mtg-accept${m.state === 'due' ? '' : ' is-soft'}`} disabled={starting} onClick={onStart}>
                <i className={`fa-solid ${starting ? 'fa-spinner fa-spin' : 'fa-play'}`} /> {t('mtgStartMeeting')}
              </button>
            )}
            {canEnd && (
              <button type="button" className="mtg-accept is-end" onClick={onEnd}><i className="fa-solid fa-circle-stop" /> {t('mtgEndMeeting')}</button>
            )}
          </div>
        )}
      </div>
      <div className="mtg-card-side">
        <MeetingStatus meeting={m} />
        <span className="mtg-card-people">
          <FaceStack faces={m.faces} total={m.people_total + m.guests_total} />
          <Counts meeting={m} />
        </span>
      </div>
    </article>
  );
};

/** ບລັອກວັນທີ: ວັນ, ເລກ, ເດືອນ — ມື້ນີ້ = ສີເດັ່ນ */
export const DateBlock = ({ date, today }: { date: string; today?: string }) => {
  const t = useT();
  const m = moment(date);
  return (
    <span className={`mtg-date${date === today ? ' is-today' : ''}`}>
      <small>{date === today ? t('today') : t(`weekday${m.day()}`)}</small>
      <b>{m.format('DD')}</b>
      <em>{m.format('MM/YYYY')}</em>
    </span>
  );
};

/** ປຸ່ມ 4 ທາງຂອງການເຂົ້າປະຊຸມ: ມາ / ຊ້າ / ຂາດ / ລາ — ກົດອັນທີ່ເລືອກຢູ່ຊ້ຳ = ລ້າງ. readOnly = ປ້າຍດຽວ */
export const AttendanceControl = ({ value, onChange, readOnly }: { value: number; onChange: (value: number) => void; readOnly?: boolean }) => {
  const t = useT();
  if (readOnly) {
    const meta = ATTENDANCES.find((a) => a.value === value);
    return meta
      ? <span className={`mtg-attend-tag ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>
      : <span className="mtg-attend-tag">—</span>;
  }
  return (
    <span className="mtg-attend" role="radiogroup" aria-label={t('mtgAttendance')}>
      {ATTENDANCES.map((a) => (
        <button key={a.value} type="button" role="radio" aria-checked={value === a.value} title={t(a.label)}
          className={`${a.tone}${value === a.value ? ' is-on' : ''}`} onClick={() => onChange(value === a.value ? 0 : a.value)}
        >
          <i className={`fa-solid ${a.icon}`} /> <span>{t(a.label)}</span>
        </button>
      ))}
    </span>
  );
};

/** ຫົວຂໍ້ສ່ວນໃນແຜ່ນປະຊຸມ: ໄອຄອນ + ຊື່ + ຈຳນວນ + ປຸ່ມຂວາ */
export const SheetSection = ({ icon, title, count, aside, className = '', children }: {
  icon: string;
  title: string;
  count?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) => (
  <section className={`mtg-section ${className}`}>
    <header>
      <h4><i className={`fa-solid ${icon}`} /> {title}{count !== undefined && count !== null && <em>{count}</em>}</h4>
      {aside}
    </header>
    {children}
  </section>
);

/** ຈຳນວນຄົນທີ່ນັບເປັນ "ມາ" — ໃຊ້ໃນແຜ່ນ ແລະ ໃບພິມ */
export const attendanceCounts = (d: Pick<MeetingDetail, 'people' | 'guests'>) => ({
  came: d.people.filter((p) => p.attendance === 1 || p.attendance === 2).length,
  late: d.people.filter((p) => p.attendance === 2).length,
  absent: d.people.filter((p) => p.attendance === 3).length,
  leave: d.people.filter((p) => p.attendance === 4).length,
  unmarked: d.people.filter((p) => p.attendance === 0).length,
  guests: d.guests.filter((g) => g.attended).length,
  total: d.people.length,
  yes: d.people.filter((p) => p.rsvp === RSVP_YES).length,
});

/** ລິ້ງປະຊຸມອອນລາຍ — ເປີດແທັບໃໝ່ */
export const JoinLink = ({ meeting }: { meeting: Pick<MeetingDetail, 'format' | 'link' | 'state'> }) => {
  const t = useT();
  if (meeting.format !== FORMAT_ONLINE || !meeting.link || meeting.state === 'cancelled') return null;
  return (
    <a className={`acc-rp-btn mtg-join${meeting.state === 'live' ? ' is-live' : ''}`} href={meeting.link} target="_blank" rel="noopener noreferrer">
      <i className="fa-solid fa-video" /> {t('mtgJoin')}
    </a>
  );
};
