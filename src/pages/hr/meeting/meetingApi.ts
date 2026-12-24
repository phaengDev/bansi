import moment from 'moment';
import type { PersonRef } from '../appraisal/appraisalApi';
import type { PersonBranch } from '../branch/branchKit';

/**
 * ການປະຊຸມ — api-bansi. ມີ 2 ທາງທີ່ຄືກັນທຸກຢ່າງ:
 * - /meeting      HR ທີ່ມີເມນູ "ການປະຊຸມ": ທຸກປະຊຸມຂອງບໍລິສັດ (ປະຊຸມລັບທີ່ບໍ່ກ່ຽວກັບຕົນ = ເຫັນແຕ່ເວລາ ແລະ ການເຂົ້າ)
 * - /meeting/me   ຂອງຂ້ອຍ: ສະເພາະປະຊຸມທີ່ຕົນເອງເປັນ ປະທານ, ເລຂາ, ຜູ້ນັດ ຫຼື ຜູ້ເຂົ້າຮ່ວມ
 * ໃຜກົດຫຍັງໄດ້ ມາຈາກ API (can.*, needs) — ໜ້າເວັບບໍ່ຄິດສິດເອງ
 */
export type MeetingBase = '/meeting' | '/meeting/me';
export const MY_MEETINGS: MeetingBase = '/meeting/me';
export const HR_MEETINGS: MeetingBase = '/meeting';

const b64 = (id: number) => btoa(String(id));
/** URL ຂອງປະຊຸມ 1 ນັດ: meetingUrl(base, 5, 'note', 8) → /meeting/NQ==/note/OA== */
export const meetingUrl = (base: MeetingBase, id: number, action = '', childId?: number) =>
  [`${base}/${b64(id)}`, action, childId ? b64(childId) : ''].filter(Boolean).join('/');
export const meetingFileUrl = (base: MeetingBase, fileId: number) => `${base}/file/${b64(fileId)}`;
/** ລາຍການ / ສ້າງ: HR = /meeting/fetch, /meeting/create; ຂອງຂ້ອຍ = /meeting/me */
export const meetingListUrl = (base: MeetingBase) => (base === HR_MEETINGS ? '/meeting/fetch' : base);
export const meetingCreateUrl = (base: MeetingBase) => (base === HR_MEETINGS ? '/meeting/create' : base);

// ===================== ຄ່າຄົງທີ່ (ກົງກັບ models/meeting.ts) — label = key ພາສາ =====================

export const FORMAT_ROOM = 1;
export const FORMAT_ONLINE = 2;
export const FORMAT_OUTSIDE = 3;
export const FORMATS = [
  { value: FORMAT_ROOM, label: 'mtgFormatRoom', hint: 'mtgFormatRoomHint', icon: 'fa-door-closed' },
  { value: FORMAT_ONLINE, label: 'mtgFormatOnline', hint: 'mtgFormatOnlineHint', icon: 'fa-video' },
  { value: FORMAT_OUTSIDE, label: 'mtgFormatOutside', hint: 'mtgFormatOutsideHint', icon: 'fa-location-dot' },
];

export const MEETING_KINDS = [
  { value: 'general', label: 'mtgKindGeneral', icon: 'fa-comments' },
  { value: 'team', label: 'mtgKindTeam', icon: 'fa-people-group' },
  { value: 'urgent', label: 'mtgKindUrgent', icon: 'fa-bolt' },
  { value: 'board', label: 'mtgKindBoard', icon: 'fa-landmark' },
  { value: 'training', label: 'mtgKindTraining', icon: 'fa-chalkboard-user' },
  { value: 'client', label: 'mtgKindClient', icon: 'fa-handshake' },
  { value: 'other', label: 'mtgKindOther', icon: 'fa-ellipsis' },
];
export const kindOfMeeting = (kind: string) => MEETING_KINDS.find((k) => k.value === kind) ?? MEETING_KINDS[6];

export const RSVP_NONE = 0;
export const RSVP_YES = 1;
export const RSVP_NO = 2;
export const RSVP_SUBSTITUTE = 3;
export const RSVPS: Record<number, { label: string; icon: string; tone: string }> = {
  [RSVP_NONE]: { label: 'mtgRsvpNone', icon: 'fa-hourglass-half', tone: 'is-wait' },
  [RSVP_YES]: { label: 'mtgRsvpYes', icon: 'fa-check', tone: 'is-yes' },
  [RSVP_NO]: { label: 'mtgRsvpNo', icon: 'fa-xmark', tone: 'is-no' },
  [RSVP_SUBSTITUTE]: { label: 'mtgRsvpSubstitute', icon: 'fa-people-arrows', tone: 'is-sub' },
};

export const ATTEND_NONE = 0;
export const ATTEND_ON_TIME = 1;
export const ATTEND_LATE = 2;
export const ATTEND_ABSENT = 3;
export const ATTEND_LEAVE = 4;
export const ATTENDANCES = [
  { value: ATTEND_ON_TIME, label: 'mtgAttendOnTime', icon: 'fa-check', tone: 'is-ok' },
  { value: ATTEND_LATE, label: 'mtgAttendLate', icon: 'fa-person-running', tone: 'is-late' },
  { value: ATTEND_ABSENT, label: 'mtgAttendAbsent', icon: 'fa-user-xmark', tone: 'is-absent' },
  { value: ATTEND_LEAVE, label: 'mtgAttendLeave', icon: 'fa-plane-departure', tone: 'is-leave' },
];

export const NOTE_OPINION = 1;
export const NOTE_RESOLUTION = 2;

export const MINUTES_DRAFT = 1;
export const MINUTES_SUBMITTED = 2;
export const MINUTES_APPROVED = 3;

export type RepeatRule = 'daily' | 'weekly' | 'monthly';
export const REPEATS: { value: RepeatRule; label: string; icon: string }[] = [
  { value: 'daily', label: 'mtgRepeatDaily', icon: 'fa-sun' },
  { value: 'weekly', label: 'mtgRepeatWeekly', icon: 'fa-calendar-week' },
  { value: 'monthly', label: 'mtgRepeatMonthly', icon: 'fa-calendar-days' },
];
export const repeatLabel = (rule: RepeatRule | null) => REPEATS.find((r) => r.value === rule)?.label ?? null;

export const MAX_MEETING_FILES = 20;
export const MAX_MEETING_PEOPLE = 200;

// ===================== ປະເພດຂໍ້ມູນ =====================

/** due = ຮອດເວລານັດແລ້ວ ແຕ່ຍັງບໍ່ໄດ້ກົດ ເປີດປະຊຸມ; live = ເປີດແລ້ວ ຍັງບໍ່ໄດ້ກົດ ປິດປະຊຸມ (ເກີນເວລານັດ ກໍ່ຍັງ live) */
export type MeetingState = 'cancelled' | 'upcoming' | 'due' | 'live' | 'ended';
export type MeetingRole = 'chair' | 'secretary' | 'member' | 'creator';
/** ສິ່ງທີ່ລໍຂ້ອຍເຮັດ: rsvp ຕອບຮັບ, start ເປີດປະຊຸມ, minutes ຂຽນບົດບັນທຶກ, approve ອະນຸມັດ, ack ຮັບຊາບ */
export type MeetingNeed = 'rsvp' | 'start' | 'minutes' | 'approve' | 'ack';

type MeetingHead = {
  _uuid: number;
  title: string;
  kind: string;
  format: number;
  room_id: number | null;
  room_name: string | null;
  place: string | null;
  link: string | null;
  meeting_date: string;
  start_time: string;
  end_time: string;
  /** ເວລາຈິງ "HH:mm" ທີ່ກົດ ເປີດ / ປິດ ປະຊຸມ — null = ຍັງບໍ່ໄດ້ກົດ */
  actual_start: string | null;
  actual_end: string | null;
  is_private: boolean;
  chair_id: number;
  secretary_id: number | null;
  series_id: number | null;
  repeat_rule: RepeatRule | null;
  status: number;
  state: MeetingState;
  minutes_status: number;
  /** ປະຊຸມລັບທີ່ບໍ່ໄດ້ຖືກເຊີນ — API ສົ່ງມາແຕ່ ເວລາ ແລະ ການເຂົ້າ */
  restricted: boolean;
};

export type Meeting = MeetingHead & {
  chair: PersonRef | null;
  faces: Pick<PersonRef, '_uuid' | 'first_name' | 'last_name' | 'profile_url'>[];
  people_total: number;
  /** ສາຂາຂອງຄົນໃນປະຊຸມ (0 = ສຳນັກງານໃຫຍ່) */
  branch_ids?: number[];
  guests_total: number;
  rsvp_yes: number;
  rsvp_no: number;
  rsvp_waiting: number;
  attended: number;
  late: number;
  absent: number;
  on_leave: number;
  unmarked: number;
  my_role: MeetingRole | null;
  my_rsvp: number | null;
  can_manage: boolean;
  can_start: boolean;
  needs: MeetingNeed[];
};
export type MeetingList = { data: Meeting[]; from: string; to: string; today: string; can_create: boolean };

export type MeetingPerson = Omit<PersonRef, '_uuid'> & {
  employee_id: number;
  /** ມີຊື່ສະເພາະບໍລິສັດທີ່ໃຊ້ສາຂາ */
  branch?: PersonBranch;
  required: boolean;
  rsvp: number;
  rsvp_note: string | null;
  rsvp_at: string | null;
  substitute: string | null;
  substitute_for: string | null;
  substitute_for_id: number | null;
  attendance: number;
  check_in: string | null;
  acknowledged_at: string | null;
};
export type MeetingGuest = { _uuid: number; name: string; organization: string | null; phone: string | null; attended: boolean | null };
export type AgendaItem = { _uuid: number; title: string; presenter_id: number | null; presenter_name: string | null; minutes: number | null; notes: string | null };
export type MeetingNote = {
  _uuid: number;
  agenda_id: number | null;
  kind: number;
  body: string;
  employee_id: number | null;
  guest_id: number | null;
  by_name: string | null;
  vote_yes: number | null;
  vote_no: number | null;
  vote_abstain: number | null;
};
export type MeetingAction = {
  _uuid: number;
  meeting_id: number;
  agenda_id: number | null;
  task_id: number | null;
  title: string;
  due_date: string | null;
  assignees: PersonRef[];
  /** ສະຖານະໃນກະດານວຽກ (1 ລໍຖ້າ, 2 ກຳລັງເຮັດ, 3 ສຳເລັດ); null = ວຽກຖືກລຶບແລ້ວ */
  task_status: number | null;
  overdue: boolean;
  meeting_title: string | null;
  meeting_date: string | null;
};
export type MeetingFile = { _uuid: number; original_name: string; mime_type: string | null; file_size: number; createdAt: string };
export type MeetingEvent = { _uuid: number; action: string; note: string | null; createdAt: string; by: string };

export type MeetingDetail = MeetingHead & {
  detail: string | null;
  cancel_note: string | null;
  summary: string | null;
  return_note: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  approved_at: string | null;
  approved_by: string | null;
  chair: PersonRef | null;
  secretary: PersonRef | null;
  series: { position: number; total: number } | null;
  late_minutes: number;
  /** ມາຫຼັງເວລານີ້ = ຊ້າ; null = ຍັງບໍ່ໄດ້ເປີດປະຊຸມ */
  late_after: string | null;
  people: MeetingPerson[];
  guests: MeetingGuest[];
  agenda: AgendaItem[];
  notes: MeetingNote[];
  actions: MeetingAction[];
  previous_actions: MeetingAction[];
  files: MeetingFile[];
  timeline: MeetingEvent[];
  my: {
    role: MeetingRole | null;
    employee_id: number | null;
    rsvp: number | null;
    rsvp_note: string | null;
    can_answer: boolean;
    acknowledged: boolean;
    is_substitute: boolean;
    needs: MeetingNeed[];
  };
  can: { manage: boolean; edit: boolean; attendance: boolean; start: boolean; end: boolean; resume: boolean; submit: boolean; approve: boolean; reopen: boolean; minutes: boolean };
  server_time: string;
};

export type MeetingRoom = { _uuid: number; name: string; branch_id: number | null; seats: number | null; note: string | null };
export type MeetingRoomRow = MeetingRoom & { branch: { _uuid: number; name: string } | null; status: number; upcoming: number };
/** ພະນັກງານໃນຟອມນັດ — ຊື່, ຮູບ, ຕຳແໜ່ງ ເທົ່ານັ້ນ */
export type MeetingEmployee = PersonRef & { department_id: number | null; branch_id: number | null; branch?: PersonBranch };

/** ໃຕ້ຊື່ຄົນໃນປະຊຸມ: "ຕຳແໜ່ງ · ພະແນກ · ສາຂາ" */
export const workOf = (p: MeetingPerson) => [p.position, p.department, p.branch?.name].filter(Boolean).join(' · ') || p.emp_code;

export type MeetingOptions = {
  can_create: boolean;
  me: number | null;
  rooms: MeetingRoom[];
  employees: MeetingEmployee[];
  departments: { _uuid: number; depart_name: string }[];
  branches: { _uuid: number; name: string }[];
  late_minutes: number;
};

export type ConflictReason = { type: 'meeting' | 'leave' | 'off' | 'hours'; text: string };
export type MeetingCheck = {
  holiday: string | null;
  busy_rooms: { room_id: number; start_time: string; end_time: string }[];
  room_dates: { meeting_date: string; start_time: string; end_time: string }[];
  people: { employee_id: number; name: string; reasons: ConflictReason[] }[];
  dates: string[];
  skipped: string[];
};

// ===================== ຂໍ້ຄວາມ =====================

type Translate = (key: string) => string;

export const day = (date: string) => moment(date).format('DD/MM/YYYY');
/** "ຈັນ 21/12/2026" */
export const weekdayDate = (date: string, t: Translate) => `${t(`weekday${moment(date).day()}`)} ${day(date)}`;

/** "1 ຊມ 30 ນທ" */
export const durationText = (start: string, end: string, t: Translate) => {
  const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  return minutesText(toMinutes(end) - toMinutes(start), t);
};
/** 90 → "1 ຊມ 30 ນທ"; 0 = "" */
export const minutesText = (total: number, t: Translate) => {
  if (!(total > 0)) return '';
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return [hours ? `${hours} ${t('attHour')}` : '', rest ? `${rest} ${t('attMin')}` : ''].filter(Boolean).join(' ');
};

/** ບ່ອນປະຊຸມ: ຊື່ຫ້ອງ / ສະຖານທີ່ / ອອນລາຍ */
export const placeText = (m: Pick<MeetingHead, 'format' | 'room_name' | 'place'>, t: Translate) =>
  (m.format === FORMAT_ONLINE ? t('mtgFormatOnline') : m.room_name ?? m.place ?? t(m.format === FORMAT_ROOM ? 'mtgFormatRoom' : 'mtgFormatOutside'));
export const formatIcon = (format: number) => FORMATS.find((f) => f.value === format)?.icon ?? 'fa-location-dot';

/** ຂໍ້ 1 / ຂໍ້ 2 … ຂອງວາລະ (ບໍ່ມີ = ທົ່ວໄປ) */
export const agendaLabel = (agenda: AgendaItem[], id: number | null, t: Translate) => {
  const index = agenda.findIndex((a) => a._uuid === id);
  return index < 0 ? t('mtgGeneral') : `${t('mtgAgendaNo')} ${index + 1}`;
};
