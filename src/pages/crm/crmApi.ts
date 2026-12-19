import { useEffect, useRef } from 'react';
import moment from 'moment';
import { formatNumber } from '../../utils/configApi';
import { useGetData } from '../hr/attendance/attendanceApi';

/**
 * CRM — ໃບສະເໜີລາຄາ ແລະ ການຕິດຕາມ. backend: api-bansi controllers/crm/crmController.ts (GET/POST /crm/…), ທີມ = crmTeamController.ts
 * ຜູ້ມີເມນູ CRM ເຫັນທຸກໃບຂອງບໍລິສັດ (shared) ແລະ ສ້າງທີມເອງໄດ້; ຄົນອື່ນເຫັນສະເພາະໃບຂອງຕົນ (ສ້າງ / ຮັບຜິດຊອບ) + ທີ່ເປັນຜູ້ຕິດຕາມ.
 * ທຸກການປ່ຽນສະຖານະ api ບັນທຶກເສັ້ນທາງ (stages) — ຢູ່ແຕ່ລະຂັ້ນດົນປານໃດ, ໃຜຍ້າຍ, ເພາະຫຍັງ.
 * ເນື້ອໃນຂອງເອກະສານ = ໄຟລ໌ Excel ທີ່ຂຽນໃນລະບົບ (ຮູບແບບອິດສະລະ) — ລະບົບເກັບແຕ່ຂໍ້ມູນຕິດຕາມ (ລູກຄ້າ, ວັນທີ, ມູນຄ່າ, ທີມ)
 */

export const QUOTE_DRAFT = 1;
export const QUOTE_FOLLOWING = 2;
export const QUOTE_WON = 3;
export const QUOTE_LOST = 4;
export const QUOTE_ON_HOLD = 5;
export const QUOTE_STATUS_ORDER = [QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD, QUOTE_WON, QUOTE_LOST];
/** ຍັງເປີດຢູ່ — ແກ້ໄຂ ແລະ ບັນທຶກການຕິດຕາມໄດ້ */
export const isOpenQuote = (status: number) => [QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(status);

export const QUOTE_STATUSES: Record<number, { label: string; tone: string; icon: string }> = {
  [QUOTE_DRAFT]: { label: 'crmStatusDraft', tone: 'is-slate', icon: 'fa-file-pen' },
  [QUOTE_FOLLOWING]: { label: 'crmStatusFollowing', tone: 'is-sky', icon: 'fa-phone-volume' },
  [QUOTE_ON_HOLD]: { label: 'crmStatusHold', tone: 'is-gold', icon: 'fa-circle-pause' },
  [QUOTE_WON]: { label: 'crmStatusWon', tone: 'is-emerald', icon: 'fa-handshake' },
  [QUOTE_LOST]: { label: 'crmStatusLost', tone: 'is-coral', icon: 'fa-circle-xmark' },
};

/** ປະເພດເອກະສານ (doc_type ຂອງ api) — ເນື້ອໃນເປັນ Excel ອິດສະລະ ຈຶ່ງໃຊ້ໄດ້ຫຼາຍແບບ */
export const DOC_TYPES: Record<number, { label: string; icon: string }> = {
  1: { label: 'crmDocQuote', icon: 'fa-file-invoice-dollar' },
  2: { label: 'crmDocBid', icon: 'fa-gavel' },
  3: { label: 'crmDocInvoice', icon: 'fa-receipt' },
  4: { label: 'crmDocOrder', icon: 'fa-cart-shopping' },
  9: { label: 'crmDocOther', icon: 'fa-file-lines' },
};
export const DOC_TYPE_ORDER = [1, 2, 3, 4, 9];

/** ການຕິດຕາມທີ່ຜູ້ໃຊ້ບັນທຶກ (ກົງກັບ USER_KINDS ຂອງ api) + ອັນທີ່ລະບົບບັນທຶກເອງ (create / send / status) */
export const ACTIVITY_KINDS: Record<string, { label: string; icon: string }> = {
  call: { label: 'crmKindCall', icon: 'fa-phone' },
  meeting: { label: 'crmKindMeeting', icon: 'fa-people-arrows' },
  visit: { label: 'crmKindVisit', icon: 'fa-car-side' },
  message: { label: 'crmKindMessage', icon: 'fa-comment-dots' },
  email: { label: 'crmKindEmail', icon: 'fa-envelope' },
  note: { label: 'crmKindNote', icon: 'fa-note-sticky' },
  create: { label: 'crmKindCreate', icon: 'fa-file-circle-plus' },
  send: { label: 'crmKindSend', icon: 'fa-paper-plane' },
  status: { label: 'crmKindStatus', icon: 'fa-flag' },
};
export const USER_KINDS = ['call', 'meeting', 'visit', 'message', 'email', 'note'] as const;
export type UserKind = (typeof USER_KINDS)[number];

/** ຜົນຂອງການຕິດຕາມ (outcome) */
export const OUTCOMES: Record<number, { label: string; icon: string; tone: string }> = {
  1: { label: 'crmOutcomeGood', icon: 'fa-face-smile', tone: 'is-good' },
  2: { label: 'crmOutcomeWait', icon: 'fa-hourglass-half', tone: 'is-wait' },
  3: { label: 'crmOutcomeBad', icon: 'fa-face-frown', tone: 'is-bad' },
  4: { label: 'crmOutcomeNoAnswer', icon: 'fa-phone-slash', tone: 'is-muted' },
};

export type CrmPerson = {
  employee_id: number;
  emp_code: string;
  first_name: string;
  last_name: string | null;
  profile_url: string | null;
  work_status?: number | null;
};

export type QuotePartner = {
  _uuid: number;
  partner_code: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  contact_person?: string | null;
  tax_number?: string | null;
};

export type QuoteActivity = {
  _uuid: number;
  kind: string;
  note: string | null;
  outcome: number | null;
  status: number | null;
  happened_at: string;
  next_follow_up: string | null;
  user_id: number | null;
  user?: { user_uuid: number; user_name: string; employee_id: number | null } | null;
  /** ພະນັກງານທີ່ບັນທຶກຈາກ app (ບໍ່ມີບັນຊີເວັບ = user ເປັນ null) */
  employee_id?: number | null;
  employee?: { _uuid: number; first_name: string; last_name: string | null } | null;
  createdAt?: string;
  /** ຕ່າງຈາກ createdAt = ຜູ້ບັນທຶກແກ້ໄຂພາຍຫຼັງ */
  updatedAt?: string;
};

/** ທີມຂອງໃບ (ສັ້ນ) */
export type QuoteTeam = { _uuid: number; name: string; color: string | null; status: number; leader_id: number | null };

/** 1 ຊ່ວງທີ່ໃບຢູ່ໃນສະຖານະໜຶ່ງ (tbl_crm_stage_log) — left_at null = ຢູ່ຂັ້ນນີ້ປັດຈຸບັນ */
export type QuoteStage = {
  _uuid: number;
  status: number;
  /** ສະຖານະກ່ອນໜ້າ — null = ສ້າງໃໝ່ */
  from_status: number | null;
  entered_at: string;
  left_at: string | null;
  /** ເຫດຜົນ / ໝາຍເຫດຕອນຍ້າຍ */
  note: string | null;
  /** ການຕິດຕາມທີ່ພາຍ້າຍເອງ (ຮ່າງ + ນັດມື້ = ກຳລັງຕິດຕາມ) */
  activity_id: number | null;
  user?: { user_uuid: number; user_name: string } | null;
  employee?: { _uuid: number; first_name: string; last_name: string | null } | null;
  /** ຢູ່ຂັ້ນນີ້ດົນປານໃດ (ວິນາທີ) — ຊ່ວງປັດຈຸບັນນັບຮອດຕອນໂຫຼດ */
  seconds: number;
  current: boolean;
};

export const TEAM_ACTIVE = 1;
export const TEAM_CLOSED = 2;
/** ສີຂອງທີມ (ກົງກັບຮູບແບບ #rrggbb ທີ່ api ຮັບ) */
export const TEAM_COLORS = ['#1d7fc4', '#12a06c', '#c9770a', '#d93a41', '#7a5af8', '#0f9fb5', '#d4489b', '#5b6f80'];

export type CrmTeam = QuoteTeam & {
  note: string | null;
  leader: CrmPerson | null;
  members: CrmPerson[];
  /** ຕົວເລກ (ສະເພາະຜູ້ມີເມນູ CRM): ໃບທັງໝົດ, ເປີດຢູ່, ປິດໄດ້ 12 ເດືອນ, ຍອດທີ່ເປີດຢູ່ແຍກສະກຸນ */
  stats: { quotes: number; open: number; won_12m: number; open_totals: Record<string, number> };
};

export type Quote = {
  _uuid: number;
  quote_no: string;
  partner_id: number;
  partner: QuotePartner | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  title: string;
  quote_date: string;
  valid_until: string | null;
  doc_type: number;
  currency_id: number | null;
  currency?: { _id: number; name: string } | null;
  /** ມູນຄ່າທີ່ປ້ອນເອງ (ລວມຍອດໃນພາບລວມ) */
  total: string | number;
  note: string | null;
  /** ໄຟລ໌ Excel ຂອງເນື້ອໃນ (null = ຍັງບໍ່ມີ) */
  file_name: string | null;
  file_size: number | null;
  file_at: string | null;
  status: number;
  status_reason: string | null;
  status_at: string | null;
  next_follow_up: string | null;
  sent_at: string | null;
  last_activity_at: string | null;
  owner_id: number | null;
  owner: CrmPerson | null;
  followers: CrmPerson[];
  team_id: number | null;
  team: QuoteTeam | null;
  createdbyid: number | null;
  creator?: { user_uuid: number; user_name: string } | null;
  createdAt: string;
  last_activity: Pick<QuoteActivity, '_uuid' | 'kind' | 'note' | 'outcome' | 'happened_at'> | null;
  activities?: QuoteActivity[];
  /** ເສັ້ນທາງ ເກົ່າ → ໃໝ່ (ສະເພາະລາຍລະອຽດ) */
  stages?: QuoteStage[];
  /** ຮອດ / ກາຍມື້ນັດຕິດຕາມແລ້ວ */
  due: boolean;
  overdue: boolean;
  /** ຂ້ອຍສ້າງ ຫຼື ຮັບຜິດຊອບ */
  mine: boolean;
  /** ຂ້ອຍເປັນຜູ້ຕິດຕາມ */
  following: boolean;
};

export type CrmSummary = {
  by_status: Record<string, { count: number; totals: Record<string, number> }>;
  win_rate: number | null;
  won_12m: number;
  /** ຍອດປິດໄດ້ 12 ເດືອນ ແຍກສະກຸນ (currency_id → ຍອດ) */
  won_totals_12m: Record<string, number>;
  lost_12m: number;
  due: Quote[];
  owners: { owner: CrmPerson | null; open: number; won: number; lost: number }[];
  /** ຕາມທີມ (team null = ບໍ່ມີທີມ) — open_totals ແຍກສະກຸນ */
  teams: { team: QuoteTeam | null; open: number; won: number; lost: number; open_totals: Record<string, number> }[];
  /** ເວລາສະເລ່ຍທີ່ໃບຢູ່ແຕ່ລະຂັ້ນ (ຊ່ວງທີ່ອອກແລ້ວ 12 ເດືອນ) */
  stage_seconds: Record<string, { avg_seconds: number; count: number }>;
  /** ສະເລ່ຍຈາກສ້າງ → ປິດໄດ້ (ວິນາທີ) */
  avg_won_seconds: number | null;
  top: boolean;
  shared: boolean;
};

export type Scope = 'mine' | 'all';
/** ກັ່ນຕາມທີມ: id, 'none' = ບໍ່ມີທີມ, null = ທຸກທີມ */
export type TeamFilter = number | 'none' | null;

export const quoteIdOf = (row: { _uuid: number }) => btoa(String(row._uuid));
export const personName = (p: Pick<CrmPerson, 'first_name' | 'last_name'> | null | undefined) =>
  p ? [p.first_name, p.last_name].filter(Boolean).join(' ') : '';

/** ຍອດ + ລະຫັດສະກຸນ (ກີບບໍ່ຕໍ່ທ້າຍ) */
export const quoteMoney = (value: unknown, currency?: string | null) => {
  const code = currency && currency.toUpperCase() !== 'LAK' ? ` ${currency}` : '';
  return `${formatNumber(Number(value) || 0)}${code}`;
};

/** ມື້ນັດ → ຂໍ້ຄວາມສັ້ນ (ມື້ນີ້ / ມື້ອື່ນ / ກາຍ n ມື້ / ອີກ n ມື້) + ໂທນ */
export const followUpTiming = (date: string | null | undefined) => {
  if (!date) return null;
  const days = moment(date).startOf('day').diff(moment().startOf('day'), 'days');
  if (days < 0) return { days, key: 'crmDueLate', tone: 'is-bad' } as const;
  if (days === 0) return { days, key: 'crmDueToday', tone: 'is-today' } as const;
  if (days === 1) return { days, key: 'crmDueTomorrow', tone: 'is-soon' } as const;
  return { days, key: 'crmDueIn', tone: days <= 3 ? 'is-soon' : '' } as const;
};

const teamParam = (team: TeamFilter) => (team === null ? {} : { team_id: team });
export const useQuotes = (scope: Scope, team: TeamFilter = null) =>
  useGetData<{ data: Quote[]; top: boolean; shared?: boolean }>('/crm/quote/fetch', { scope, ...teamParam(team) });
export const useCrmSummary = (scope: Scope, team: TeamFilter = null) => useGetData<{ data: CrmSummary }>('/crm/summary', { scope, ...teamParam(team) });
/** ທີມຂາຍ — all = ລວມທີມທີ່ປິດ; can_manage = ສ້າງ / ແກ້ທີມໄດ້ (ມີເມນູ CRM) */
export const useCrmTeams = (all = false) => useGetData<{ data: CrmTeam[]; can_manage: boolean }>('/crm/team/fetch', all ? { all: 1 } : {});

/** ໄລຍະເວລາ (ວິນາທີ) → "3 ມື້ 4 ຊມ" / "5 ຊມ 20 ນທ" / "12 ນທ" — t = ຄຳແປ (crmDurDay, crmDurHour, crmDurMin) */
export const durationText = (seconds: number, t: (key: string) => string) => {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days) return `${days} ${t('crmDurDay')}${hours ? ` ${hours} ${t('crmDurHour')}` : ''}`;
  if (hours) return `${hours} ${t('crmDurHour')}${mins ? ` ${mins} ${t('crmDurMin')}` : ''}`;
  return `${Math.max(1, mins)} ${t('crmDurMin')}`;
};

export type StagePeriod = { stage: QuoteStage; activities: QuoteActivity[] };

/**
 * ການຕິດຕາມ (ທີ່ຜູ້ໃຊ້ບັນທຶກ) ແບ່ງຕາມຊ່ວງທີ່ມັນເກີດ (entered_at ≤ ເວລາ < left_at) — ໃໝ່ → ເກົ່າ ທັງຊ່ວງ ແລະ ລາຍການ.
 * ອັນທີ່ລະບົບບັນທຶກ (create / send / status) ຄືການຍ້າຍຂັ້ນ ຈຶ່ງສະແດງເປັນຫົວຂອງຊ່ວງແທນ; ເກີດກ່ອນຊ່ວງທຳອິດ = ຢູ່ຊ່ວງທຳອິດ
 */
export const stagePeriods = (stages: QuoteStage[], activities: QuoteActivity[], systemKinds: string[]): StagePeriod[] => {
  const periods = stages.map((stage) => ({ stage, activities: [] as QuoteActivity[] }));
  if (!periods.length) return [];
  for (const a of activities) {
    if (systemKinds.includes(a.kind)) continue;
    const at = moment(a.happened_at).valueOf();
    let found = periods[0];
    for (const p of periods) if (moment(p.stage.entered_at).valueOf() <= at) found = p;
    found.activities.push(a);
  }
  for (const p of periods) p.activities.sort((a, b) => moment(b.happened_at).valueOf() - moment(a.happened_at).valueOf() || b._uuid - a._uuid);
  return periods.reverse();
};

/** ຜູ້ຍ້າຍຂັ້ນ: ບັນຊີເວັບ ຫຼື ພະນັກງານຈາກ app */
export const stageAuthorOf = (s: Pick<QuoteStage, 'user' | 'employee'>) =>
  s.user?.user_name || [s.employee?.first_name, s.employee?.last_name].filter(Boolean).join(' ');

// ── ຂໍເປີດໃບສະເໜີລາຄາຈາກບ່ອນອື່ນ (ກົດແຈ້ງເຕືອນ / ພາບລວມ) ─────────────────────────────

/** ຄຳຂໍທີ່ຍັງບໍ່ມີໃຜຮັບ (ໜ້າຕ່າງຍັງບໍ່ເປີດ) — ຮັບແລ້ວລຶບ ບໍ່ໃຫ້ເປີດຊ້ຳຕອນເປີດໜ້າຕ່າງເທື່ອໜ້າ */
let pending: number | null = null;
const handlers: ((id: number) => void)[] = [];

/** ເປີດໃບນີ້ໃນໜ້າຕ່າງໃບສະເໜີລາຄາ (ຜູ້ເອີ້ນເປີດໜ້າຕ່າງເອງ — openWindowPage) */
export const requestQuote = (id: number) => {
  if (!(id > 0)) return;
  const handler = handlers[handlers.length - 1];
  if (handler) handler(id);
  else pending = id;
};

/** ຜູ້ຮັບຄຳຂໍ (ໜ້າຕ່າງໃບສະເໜີລາຄາ / ບ່ອນເປີດແທນສຳລັບຄົນທີ່ບໍ່ມີເມນູ) — ຮັບອັນທີ່ຄ້າງຢູ່ທັນທີທີ່ເປີດ */
export const useQuoteRequests = (onOpen: (id: number) => void) => {
  const ref = useRef(onOpen);
  useEffect(() => {
    ref.current = onOpen;
  });
  useEffect(() => {
    const handle = (id: number) => ref.current(id);
    handlers.push(handle);
    if (pending) {
      const id = pending;
      pending = null;
      handle(id);
    }
    return () => {
      handlers.splice(handlers.indexOf(handle), 1);
    };
  }, []);
};

/** ຜູ້ບັນທຶກການຕິດຕາມ: ບັນຊີເວັບ ຫຼື ພະນັກງານທີ່ບັນທຶກຈາກ app ພະນັກງານ */
export const authorOf = (a: Pick<QuoteActivity, 'user' | 'employee'>) =>
  a.user?.user_name || [a.employee?.first_name, a.employee?.last_name].filter(Boolean).join(' ');
