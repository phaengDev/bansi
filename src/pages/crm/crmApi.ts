import { useEffect, useRef } from 'react';
import moment from 'moment';
import { formatNumber } from '../../utils/configApi';
import { useGetData } from '../hr/attendance/attendanceApi';

/**
 * CRM — ໃບສະເໜີລາຄາ ແລະ ການຕິດຕາມ. backend: api-bansi controllers/crm/crmController.ts (GET/POST /crm/…)
 * ເຫັນສະເພາະໃບຂອງຕົນ (ສ້າງ / ຮັບຜິດຊອບ) + ທີ່ເປັນຜູ້ຕິດຕາມ; ລະດັບຜູ້ໃຊ້ "ສູງສຸດ" ເຫັນທັງໝົດ.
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
  createdbyid: number | null;
  creator?: { user_uuid: number; user_name: string } | null;
  createdAt: string;
  last_activity: Pick<QuoteActivity, '_uuid' | 'kind' | 'note' | 'outcome' | 'happened_at'> | null;
  activities?: QuoteActivity[];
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
  top: boolean;
};

export type Scope = 'mine' | 'all';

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

export const useQuotes = (scope: Scope) => useGetData<{ data: Quote[]; top: boolean }>('/crm/quote/fetch', { scope });
export const useCrmSummary = (scope: Scope) => useGetData<{ data: CrmSummary }>('/crm/summary', { scope });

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
