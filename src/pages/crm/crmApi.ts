import { useEffect, useRef } from 'react';
import moment from 'moment';
import { laoDict, type LaoDictKey } from '../../i18n/lao-dict';
import { formatNumber, postApi, putApi } from '../../utils/configApi';
import { useGetData } from '../hr/attendance/attendanceApi';
import { celebrate } from '../../utils/celebrate';

/**
 * CRM — ໃບສະເໜີລາຄາ ແລະ ການຕິດຕາມ. backend: api-bansi controllers/crm/crmController.ts (GET/POST /crm/…), ທີມ = crmTeamController.ts, ໂປຣເຈັກ + ຂັ້ນຕອນ = crmProjectController.ts
 * ເຫັນໃບ (api crmPeople.ts): ພະນັກງານ = ຂອງຕົນ (ສ້າງ / ຮັບຜິດຊອບ) + ທີ່ເປັນຜູ້ຕິດຕາມ; ຫົວໜ້າ = + ຂອງລູກທີມ (leads); ຜູ້ດູແລລະບົບ ແລະ ຜູ້ອຳນວຍການຝ່າຍຂາຍ = ທຸກໃບ (top).
 * shared = ມີເມນູ CRM (ໂປຣເຈັກ, ທີມຂາຍ, ລາຍງານ). ເລືອກຄົນໄດ້ສະເພາະ ຕົນເອງ + ລູກທີມ; ຜູ້ອຳນວຍການຝ່າຍຂາຍ = ທຸກຄົນ (useCrmPeople)
 * ທຸກການປ່ຽນສະຖານະ api ບັນທຶກເສັ້ນທາງ (stages) — ຢູ່ແຕ່ລະຂັ້ນດົນປານໃດ, ໃຜຍ້າຍ, ເພາະຫຍັງ.
 * ຕົວເອກະສານເຮັດຢູ່ນອກລະບົບ — ອັບໂຫຼດໄຟລ໌ທີ່ສົ່ງໃຫ້ລູກຄ້າມາໄວ້ (files, QuoteFiles.tsx); ລະບົບເກັບຂໍ້ມູນຕິດຕາມ (ລູກຄ້າ, ວັນທີ, ມູນຄ່າ, ທີມ)
 */

export const QUOTE_DRAFT = 1;
export const QUOTE_FOLLOWING = 2;
export const QUOTE_WON = 3;
export const QUOTE_LOST = 4;
export const QUOTE_ON_HOLD = 5;
export const QUOTE_STATUS_ORDER = [QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD, QUOTE_WON, QUOTE_LOST];
/** ຍັງເປີດຢູ່ — ແກ້ໄຂ ແລະ ບັນທຶກການຕິດຕາມໄດ້ */
export const isOpenQuote = (status: number) => [QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(status);

/** ສະຖານະຫຼັກຂອງໃບ = ປະເພດຂອງຂັ້ນຕອນ: ຄຳແປ, ໄອຄອນ, ສີມາດຕະຖານ */
export const QUOTE_STATUSES: Record<number, { label: string; icon: string; color: string }> = {
  [QUOTE_DRAFT]: { label: 'crmStatusDraft', icon: 'fa-file-pen', color: '#64748b' },
  [QUOTE_FOLLOWING]: { label: 'crmStatusFollowing', icon: 'fa-phone-volume', color: '#1d7fc4' },
  [QUOTE_ON_HOLD]: { label: 'crmStatusHold', icon: 'fa-circle-pause', color: '#d08a12' },
  [QUOTE_WON]: { label: 'crmStatusWon', icon: 'fa-handshake', color: '#12a06c' },
  [QUOTE_LOST]: { label: 'crmStatusLost', icon: 'fa-circle-xmark', color: '#d93a41' },
};

/**
 * ຂັ້ນຕອນຂອງໂປຣເຈັກ (tbl_crm_stage) — ແຕ່ລະໂປຣເຈັກຕັ້ງຊື່ / ສີ / ລຳດັບ ເອງ. status = ປະເພດ (ສະຖານະຫຼັກ 1–5 ຂ້າງເທິງ) ທີ່
 * ແຈ້ງເຕືອນ, ລາຍງານ ແລະ ກົດເກນການຍ້າຍ ໃຊ້; quote.status = status ຂອງຂັ້ນທີ່ໃບຢູ່ ສະເໝີ
 */
export type CrmStage = { _uuid: number; project_id: number; name: string; status: number; color: string | null; sort_order: number; /** ໃບທີ່ຢູ່ຂັ້ນນີ້ */ quotes?: number };
/** ຂັ້ນທີ່ສະແດງເປັນປ້າຍ (ຂອງໃບ ຫຼື ຂອງເສັ້ນທາງ) */
export type StageLabel = Pick<CrmStage, '_uuid' | 'name' | 'status' | 'color'>;
export const PROJECT_ACTIVE = 1;
export const PROJECT_CLOSED = 2;
/** ໂປຣເຈັກຂອງໃບ (ສັ້ນ) */
export type QuoteProject = { _uuid: number; name: string; color: string | null; status: number };
/** stages = ຕາມລຳດັບ: ຮ່າງ → ກຳລັງຕິດຕາມ / ພັກ → ປິດໄດ້ → ຍົກເລີກ */
export type CrmProject = QuoteProject & { note: string | null; is_default: number; stages: CrmStage[]; /** ຈຳນວນໃບ (ສະເພາະຜູ້ມີເມນູ CRM) */ quotes: number; open: number };

/** ສີທີ່ເລືອກໄດ້ຂອງຂັ້ນ — ໂຕໜັງສືຂາວເທິງພື້ນສີອ່ານອອກ */
export const STAGE_COLORS = ['#64748b', '#1d7fc4', '#0f9fb5', '#7a5af8', '#d4489b', '#c2570c', '#d08a12', '#5f8a1f', '#12a06c', '#d93a41'];
/** ສີທີ່ຂັ້ນອື່ນຍັງບໍ່ໄດ້ໃຊ້ (ໃຊ້ໝົດແລ້ວ = ວົນຄືນ) */
export const freeStageColor = (used: (string | null)[]) => STAGE_COLORS.find((c) => !used.includes(c)) ?? STAGE_COLORS[used.length % STAGE_COLORS.length];
/** ລຳດັບຂອງປະເພດໃນໂປຣເຈັກ (ກົງກັບ KIND_RANK ຂອງ api) — ຂັ້ນສະຫຼັບບ່ອນກັນໄດ້ສະເພາະໃນລຳດັບດຽວກັນ */
export const kindRank = (status: number) => ({ [QUOTE_DRAFT]: 0, [QUOTE_WON]: 2, [QUOTE_LOST]: 3 })[status] ?? 1;
/** ທຸກໂປຣເຈັກຕ້ອງມີຂັ້ນຂອງປະເພດເຫຼົ່ານີ້ */
export const REQUIRED_KINDS = [QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_WON, QUOTE_LOST];

const kindOf = (status: number) => QUOTE_STATUSES[status] ?? QUOTE_STATUSES[QUOTE_DRAFT];
/** ຊື່ມາດຕະຖານ (ຮ່າງ, ກຳລັງຕິດຕາມ…) ທີ່ລະບົບສ້າງໃຫ້ — ບໍ່ແມ່ນຊື່ທີ່ບໍລິສັດຕັ້ງເອງ */
export const standardStageName = (status: number) => laoDict[kindOf(status).label as LaoDictKey].la;
export const isStandardStage = (stage: Pick<CrmStage, 'name' | 'status'>) => stage.name === standardStageName(stage.status);
/** ຊື່ຂັ້ນ: ຊື່ມາດຕະຖານແປຕາມພາສາ, ຊື່ທີ່ຕັ້ງເອງສະແດງຕາມເດີມ; ບໍ່ມີຂັ້ນ (ປະຫວັດເກົ່າ / ລວມທຸກໂປຣເຈັກ) = ຊື່ປະເພດ */
export const stageName = (stage: Pick<CrmStage, 'name' | 'status'> | null | undefined, status: number, t: (key: string) => string) =>
  (stage && !isStandardStage(stage) ? stage.name : t(kindOf(status).label));
export const stageColor = (stage: Pick<CrmStage, 'color'> | null | undefined, status: number) => stage?.color || kindOf(status).color;

/** ແບບຂອງການຍ້າຍຂັ້ນ = ກ່ອງຖາມຫຍັງ (StageDialog) */
export type QuoteAction = 'send' | 'won' | 'lost' | 'hold' | 'reopen';
/**
 * ຍ້າຍຈາກປະເພດ from → to (ກົງກັບກົດຂອງ applyStatus ໃນ api): 'direct' = ຍ້າຍເລີຍບໍ່ຕ້ອງຖາມ (ປະເພດດຽວກັນ ຫຼື ກັບເປັນຮ່າງ),
 * null = ໄປໂດຍກົງບໍ່ໄດ້ (ໃບທີ່ປິດແລ້ວ ຕ້ອງເປີດຕິດຕາມຄືນກ່ອນ)
 */
export const moveKind = (from: number, to: number): QuoteAction | 'direct' | null => {
  if (from === to) return 'direct';
  if (to === QUOTE_FOLLOWING) return from === QUOTE_DRAFT ? 'send' : 'reopen';
  if (!isOpenQuote(from)) return null;
  if (to === QUOTE_DRAFT) return 'direct';
  return to === QUOTE_WON ? 'won' : to === QUOTE_LOST ? 'lost' : 'hold';
};
/** ຂັ້ນທຳອິດຂອງປະເພດນັ້ນໃນໂປຣເຈັກ */
export const firstStage = (project: CrmProject | null | undefined, status: number) => project?.stages.find((s) => s.status === status) ?? null;
/** ຍ້າຍໃບໄປຂັ້ນ (PUT /crm/quote/:id/status) */
export const moveQuote = async (quote: Pick<Quote, '_uuid' | 'status'>, stage: Pick<CrmStage, '_uuid' | 'status'>, extra: { reason?: string | null; next_follow_up?: string | null } = {}) => {
  const res = await putApi(`/crm/quote/${quoteIdOf(quote)}/status`, { stage_id: stage._uuid, ...extra });
  // ປິດໄດ້ = ສະຫຼອງ (confetti) — ຍ້າຍລະຫວ່າງຂັ້ນ ປິດໄດ້ ດ້ວຍກັນ ບໍ່ນັບ
  if (stage.status === QUOTE_WON && quote.status !== QUOTE_WON) celebrate();
  return res;
};

/** ສະຖານະການນັດຕິດຕາມ (ແບບ activity ຂອງ Odoo): ກາຍກຳນົດ / ມື້ນີ້ / ນັດລ່ວງໜ້າ / ບໍ່ມີນັດ */
export type ActivityState = 'overdue' | 'today' | 'planned' | 'none';
export const ACTIVITY_STATES: Record<ActivityState, { label: string; color: string }> = {
  overdue: { label: 'crmActOverdue', color: '#d93a41' },
  today: { label: 'crmActToday', color: '#e8890c' },
  planned: { label: 'crmActPlanned', color: '#12a06c' },
  none: { label: 'crmActNone', color: '#c3ced7' },
};
export const ACTIVITY_STATE_ORDER: ActivityState[] = ['overdue', 'today', 'planned', 'none'];
export const activityStateOf = (q: Pick<Quote, 'status' | 'next_follow_up'>): ActivityState => {
  if (![QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(q.status) || !q.next_follow_up) return 'none';
  const days = moment(q.next_follow_up).startOf('day').diff(moment().startOf('day'), 'days');
  return days < 0 ? 'overdue' : days === 0 ? 'today' : 'planned';
};

/** ຕົວກັ່ນຂອງທໍ່ການຂາຍ — ກຸ່ມ (group) ດຽວກັນ = ຫຼື, ຄົນລະກຸ່ມ = ແລະ */
export type PipelineFilter = 'mine' | 'unassigned' | 'due' | 'late' | 'noNext' | 'open' | 'won' | 'lost';
export const PIPELINE_FILTERS: { key: PipelineFilter; group: 'people' | 'activity' | 'stage'; label: string; icon: string; test: (q: Quote) => boolean }[] = [
  { key: 'mine', group: 'people', label: 'crmScopeMine', icon: 'fa-user', test: (q) => q.mine || q.following },
  { key: 'unassigned', group: 'people', label: 'crmNoOwner', icon: 'fa-user-slash', test: (q) => !q.owner_id },
  { key: 'due', group: 'activity', label: 'crmFilterDue', icon: 'fa-bell', test: (q) => q.due },
  { key: 'late', group: 'activity', label: 'crmFilterLate', icon: 'fa-triangle-exclamation', test: (q) => q.overdue },
  { key: 'noNext', group: 'activity', label: 'crmFilterNoNext', icon: 'fa-calendar-xmark', test: (q) => [QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(q.status) && !q.next_follow_up },
  { key: 'open', group: 'stage', label: 'crmFilterOpen', icon: 'fa-folder-open', test: (q) => isOpenQuote(q.status) },
  { key: 'won', group: 'stage', label: 'crmStatusWon', icon: 'fa-handshake', test: (q) => q.status === QUOTE_WON },
  { key: 'lost', group: 'stage', label: 'crmStatusLost', icon: 'fa-circle-xmark', test: (q) => q.status === QUOTE_LOST },
];

/** ໃບທີ່ຜ່ານຕົວກັ່ນ */
export const passesFilters = (q: Quote, filters: PipelineFilter[]) => {
  const groups = new Set(PIPELINE_FILTERS.filter((f) => filters.includes(f.key)).map((f) => f.group));
  return [...groups].every((group) => PIPELINE_FILTERS.some((f) => f.group === group && filters.includes(f.key) && f.test(q)));
};

/** ຈັດກຸ່ມລາຍການຕາມ (null = ບໍ່ຈັດ) */
export type GroupBy = 'stage' | 'project' | 'team' | 'owner' | 'customer' | 'doc' | 'branch' | null;
export const GROUP_OPTIONS: { key: Exclude<GroupBy, null>; label: string; icon: string }[] = [
  { key: 'stage', label: 'crmStage', icon: 'fa-bars-progress' },
  { key: 'project', label: 'taskProject', icon: 'fa-diagram-project' },
  { key: 'team', label: 'crmTeam', icon: 'fa-people-group' },
  { key: 'owner', label: 'crmOwner', icon: 'fa-user' },
  { key: 'customer', label: 'crmCustomer', icon: 'fa-building' },
  { key: 'doc', label: 'crmDocType', icon: 'fa-file-lines' },
  { key: 'branch', label: 'hrBranch', icon: 'fa-code-branch' },
];
/** ສາຂາຂອງໃບ = ສາຂາຂອງຜູ້ຮັບຜິດຊອບ (0 = ສຳນັກງານໃຫຍ່); ບໍ່ມີຜູ້ຮັບຜິດຊອບ = null (ກົງກັບ branchWhere ຂອງ api) */
export const quoteBranch = (q: Pick<Quote, 'owner'>) => (q.owner ? Number(q.owner.branch_id) || 0 : null);

/** ຍອດແຍກສະກຸນ [ຊື່ສະກຸນ, ຍອດ] — ຕ່າງສະກຸນບໍ່ບວກກັນ ແລະ ບໍ່ທຽບກັນ; ສະແດງດ້ວຍ MoneyLines (1 ສະກຸນ = 1 ແຖວ) */
export type CurrencyTotals = [string, number][];
/** ລຳດັບສະກຸນ: ກີບກ່ອນ ແລ້ວຕາມຊື່ (ບໍ່ລຽງຕາມຍອດ — ຕົວເລກຕ່າງສະກຸນທຽບກັນບໍ່ໄດ້) */
export const byCurrency = (a: string, b: string) => {
  const kip = (cur: string) => Number(/^(LAK|KIP)$/i.test(cur));
  return kip(b) - kip(a) || a.localeCompare(b);
};
const totalsOf = (totals: Map<string, number>): CurrencyTotals => [...totals].filter(([, sum]) => sum > 0).sort((a, b) => byCurrency(a[0], b[0]));
/** ຍອດຂອງ api (currency_id → ຍອດ) → ຕາມຊື່ສະກຸນ */
export const namedTotals = (totals: Record<string, number> | undefined, nameOf: (id: string) => string) => {
  const named = new Map<string, number>();
  for (const [id, sum] of Object.entries(totals ?? {})) named.set(nameOf(id), (named.get(nameOf(id)) ?? 0) + sum);
  return totalsOf(named);
};
/** ຍອດຂອງໃບເຫຼົ່ານີ້ ແຍກສະກຸນ */
export const sumByCurrency = (rows: Pick<Quote, 'total' | 'currency'>[]) => {
  const totals = new Map<string, number>();
  for (const r of rows) {
    const cur = r.currency?.name ?? 'LAK';
    totals.set(cur, (totals.get(cur) ?? 0) + (Number(r.total) || 0));
  }
  return totalsOf(totals);
};

/** ປະເພດເອກະສານ (tbl_crm_doc_type) — ແຕ່ລະບໍລິສັດຕັ້ງຊື່ / ໄອຄອນ / ລຳດັບ ແລະ ເພີ່ມເອງ (DocTypesDialog) */
export type DocType = { _uuid: number; name: string; icon: string | null; sort_order: number };
export const DEFAULT_DOC_ICON = 'fa-file-lines';
/** ໄອຄອນທີ່ເລືອກໄດ້ */
export const DOC_ICONS = [
  'fa-file-invoice-dollar', 'fa-gavel', 'fa-receipt', 'fa-cart-shopping', DEFAULT_DOC_ICON, 'fa-file-signature', 'fa-file-contract', 'fa-file-circle-check',
  'fa-handshake', 'fa-truck', 'fa-box', 'fa-screwdriver-wrench', 'fa-shield-halved', 'fa-stamp', 'fa-certificate', 'fa-building', 'fa-clipboard-list',
  'fa-money-check-dollar', 'fa-envelope-open-text', 'fa-chart-line', 'fa-scale-balanced', 'fa-lightbulb',
];
/** ຊື່ມາດຕະຖານ (ຊຸດເລີ່ມຕົ້ນຂອງ api) ແປຕາມພາສາ; ຊື່ທີ່ບໍລິສັດຕັ້ງເອງ ສະແດງຕາມນັ້ນ */
const STANDARD_DOCS: LaoDictKey[] = ['crmDocQuote', 'crmDocBid', 'crmDocInvoice', 'crmDocOrder', 'crmDocOther'];
export const docTypeName = (doc: Pick<DocType, 'name'> | null | undefined, t: (key: string) => string) => {
  if (!doc) return '—';
  const standard = STANDARD_DOCS.find((key) => laoDict[key].la === doc.name);
  return standard ? t(standard) : doc.name;
};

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
  /** ສາຂາ (null = ສຳນັກງານໃຫຍ່) — ສາຂາຂອງໃບ = ສາຂາຂອງຜູ້ຮັບຜິດຊອບ */
  branch_id?: number | null;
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
  logo_url?: string | null;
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

/** ໄຟລ໌ທີ່ສົ່ງໃຫ້ລູກຄ້າ (tbl_crm_quote_file) — ອັບພ້ອມກັນ = createdAt ດຽວກັນ */
export type QuoteFile = {
  _uuid: number;
  original_name: string;
  mime_type: string | null;
  file_size: number;
  user_id: number | null;
  user?: { user_uuid: number; user_name: string } | null;
  createdAt: string;
};

/** ທີມຂອງໃບ (ສັ້ນ) */
export type QuoteTeam = { _uuid: number; name: string; color: string | null; status: number; leader_id: number | null };

/** 1 ຊ່ວງທີ່ໃບຢູ່ໃນຂັ້ນໜຶ່ງ (tbl_crm_stage_log) — left_at null = ຢູ່ຂັ້ນນີ້ປັດຈຸບັນ */
export type QuoteStage = {
  _uuid: number;
  status: number;
  /** ສະຖານະກ່ອນໜ້າ — null = ສ້າງໃໝ່ */
  from_status: number | null;
  /** ຂັ້ນຕອນຂອງໂປຣເຈັກ (ຊື່ / ສີ ປັດຈຸບັນ — ຂັ້ນທີ່ລຶບແລ້ວຍັງມີຊື່); null = ປະຫວັດເກົ່າ */
  stage?: StageLabel | null;
  from_stage?: StageLabel | null;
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
  /** ແກ້ / ປິດ / ລຶບໄດ້: ຫົວໜ້າຂອງທີມ (ຫຼື ຫົວໜ້າຂອງລາວ) ແລະ ຜູ້ດູແລລະບົບ */
  can_edit: boolean;
  /** ຕົວເລກຂອງໃບທີ່ຂ້ອຍເຫັນໄດ້: ໃບທັງໝົດ, ເປີດຢູ່, ປິດໄດ້ 12 ເດືອນ, ຍອດທີ່ເປີດຢູ່ແຍກສະກຸນ */
  stats: { quotes: number; open: number; won_12m: number; open_totals: Record<string, number> };
};

export type Quote = {
  _uuid: number;
  quote_no: string;
  partner_id: number;
  partner: QuotePartner | null;
  /** ຄົນໃນລາຍຊື່ຂອງລູກຄ້າ (contact_* = ຂໍ້ມູນຫຼ້າສຸດຂອງຄົນນັ້ນ) */
  contact_id: number | null;
  contact_name: string | null;
  contact_position: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  title: string;
  quote_date: string;
  valid_until: string | null;
  doc_type_id: number | null;
  /** ປະເພດເອກະສານ (ອັນທີ່ລຶບແລ້ວຍັງມີຊື່) */
  doc: DocType | null;
  currency_id: number | null;
  currency?: { _id: number; name: string } | null;
  /** ມູນຄ່າທີ່ປ້ອນເອງ (ລວມຍອດໃນລາຍງານການຂາຍ) */
  total: string | number;
  note: string | null;
  /** ຈຳນວນໄຟລ໌ທີ່ສົ່ງໃຫ້ລູກຄ້າ */
  file_count?: number;
  /** ໄຟລ໌ ໃໝ່ → ເກົ່າ (ສະເພາະລາຍລະອຽດ) */
  files?: QuoteFile[];
  status: number;
  status_reason: string | null;
  status_at: string | null;
  project_id: number | null;
  project: QuoteProject | null;
  stage_id: number | null;
  stage: CrmStage | null;
  /** ເຂົ້າຂັ້ນປັດຈຸບັນເມື່ອໃດ */
  stage_at: string | null;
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

/** ກຸ່ມໃບ: ຈຳນວນ, ຍອດແຍກສະກຸນ (currency_id → ຍອດ), _uuid ຂອງໃບ (ກົດເບິ່ງລາຍຊື່) */
export type SummaryBucket = { count: number; totals: Record<string, number>; ids: number[] };
/** ຕົວເລກຂອງໄລຍະໜຶ່ງ: ໃບໃໝ່ (ຕາມວັນທີຂອງໃບ), ປິດໄດ້ / ຍົກເລີກ (ຕາມມື້ປິດ), ອັດຕາປິດໄດ້, ເວລາຮອດປິດໄດ້, ຈຳນວນການຕິດຕາມ */
export type PeriodStats = {
  created: SummaryBucket;
  won: SummaryBucket;
  lost: SummaryBucket;
  win_rate: number | null;
  avg_won_seconds: number | null;
  activities: number;
};
export type FunnelStep = { key: string; status: number; stage: CrmStage | null; count: number; ids: number[] };
export type LeaderRow = {
  owner: CrmPerson | null;
  /** ເປີດຢູ່ປັດຈຸບັນ */
  open: SummaryBucket;
  /** ປິດໄດ້ / ຍົກເລີກ ໃນໄລຍະ */
  won: SummaryBucket;
  lost: SummaryBucket;
  /** ການຕິດຕາມທີ່ຄົນນີ້ບັນທຶກໃນໄລຍະ ແຍກຕາມປະເພດ (call, meeting…) */
  activities: Record<string, number>;
  activity_total: number;
};
export type QuietQuote = Quote & { silent_days: number; last_touch: string | null };
export type ExpiringQuote = Quote & { days_left: number };

/** GET /crm/summary — api: controllers/crm/crmReport.ts */
export type CrmSummary = {
  period: { start: string; end: string; prev_start: string; prev_end: string };
  /** ປັດຈຸບັນ ຕາມສະຖານະ */
  by_status: Record<string, SummaryBucket>;
  /** ເລືອກໂປຣເຈັກ = ແຕ່ລະຂັ້ນຕອນຂອງໂປຣເຈັກນັ້ນ (ປັດຈຸບັນ) */
  stages?: { stage: CrmStage; count: number; totals: Record<string, number>; ids: number[]; avg_seconds: number | null }[];
  kpi: { now: PeriodStats; prev: PeriodStats };
  /** 12 ເດືອນ ຮອດເດືອນທ້າຍໄລຍະ */
  trend: { month: string; created: SummaryBucket; won: SummaryBucket; lost: SummaryBucket }[];
  /** ໃບທີ່ສ້າງໃນໄລຍະ ໄປຮອດແຕ່ລະຂັ້ນ (ຫຼື ໄກກວ່າ) */
  funnel: FunnelStep[];
  leaders: LeaderRow[];
  /** ຕາມທີມ (team null = ບໍ່ມີທີມ) — ເປີດຢູ່ = ປັດຈຸບັນ, ປິດໄດ້ / ຍົກເລີກ = ໃນໄລຍະ */
  teams: { team: QuoteTeam | null; open: number; open_totals: Record<string, number>; open_ids: number[]; won: number; won_ids: number[]; lost: number; lost_ids: number[] }[];
  /** ການຕິດຕາມຕໍ່ອາທິດ (12 ອາທິດ, weeks = ມື້ຈັນ) */
  heat: { weeks: string[]; rows: { person: CrmPerson | null; counts: number[]; total: number; kinds: Record<string, number> }[] };
  due: Quote[];
  /** ກຳລັງຕິດຕາມ ແຕ່ງຽບ ≥ 14 ມື້ (ງຽບດົນສຸດກ່ອນ) */
  silent: QuietQuote[];
  /** ເປີດຢູ່ ແລະ ໝົດອາຍຸພາຍໃນ 7 ມື້ (days_left < 0 = ໝົດແລ້ວ) */
  expiring: ExpiringQuote[];
  /** ເວລາສະເລ່ຍທີ່ໃບຢູ່ແຕ່ລະຂັ້ນ (ຊ່ວງທີ່ອອກແລ້ວ 12 ເດືອນ) */
  stage_seconds: Record<string, { avg_seconds: number; count: number }>;
  top: boolean;
  shared: boolean;
  /** ເຫັນໃບຂອງຄົນອື່ນ (ຫົວໜ້າ ຫຼື ຜູ້ດູແລລະບົບ) */
  leads: boolean;
};

/** ໄລຍະຂອງລາຍງານ (YYYY-MM-DD) + ໄລຍະທີ່ເອົາມາທຽບ */
export type SummaryRange = { start: string; end: string; prev_start: string; prev_end: string };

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

/** ມື້ນັດ → ຂໍ້ຄວາມທີ່ແປແລ້ວ (ມື້ນີ້ / ມື້ອື່ນ / ກາຍ n ມື້ / ອີກ n ມື້) */
export const dueText = (date: string | null | undefined, t: (key: string) => string) => {
  const timing = followUpTiming(date);
  return timing ? t(timing.key).replace('{n}', String(Math.abs(timing.days))) : '';
};

const teamParam = (team: TeamFilter) => (team === null ? {} : { team_id: team });
export const useQuotes = (scope: Scope, team: TeamFilter = null) =>
  useGetData<{ data: Quote[]; top: boolean; shared: boolean; leads: boolean }>('/crm/quote/fetch', { scope, ...teamParam(team) });
export const useCrmSummary = (scope: Scope, team: TeamFilter, projectId: number | null, branch: { branch_id?: number }, range: SummaryRange) =>
  useGetData<{ data: CrmSummary }>('/crm/summary', { scope, ...teamParam(team), ...(projectId ? { project_id: projectId } : {}), ...branch, ...range });
/** ທີມຂາຍຂອງຂ້ອຍ (ຜູ້ດູແລລະບົບ = ທຸກທີມ) — all = ລວມທີມທີ່ປິດ; can_manage = ສ້າງທີມໄດ້ (ແກ້ = can_edit ຂອງແຕ່ລະທີມ) */
export const useCrmTeams = (all = false) => useGetData<{ data: CrmTeam[]; can_manage: boolean }>('/crm/team/fetch', all ? { all: 1 } : {});

/** ໂປຣເຈັກ + ຂັ້ນຕອນ ລວມທີ່ປິດ (ໃບເກົ່າຍັງຢູ່ໃນນັ້ນ) — ໂປຣເຈັກທົ່ວໄປຢູ່ຕົ້ນ; can_manage = ສ້າງ / ແກ້ໄດ້ (ມີເມນູ CRM) */
export const useCrmProjects = () => useGetData<{ data: CrmProject[]; can_manage: boolean }>('/crm/project/fetch', { all: 1 });

/** ປະເພດເອກະສານຂອງບໍລິສັດ ຕາມລຳດັບ; can_manage = ແກ້ໄດ້ (ມີເມນູ CRM) */
export const useCrmDocTypes = () => useGetData<{ data: DocType[]; can_manage: boolean }>('/crm/doc-type/fetch');

/** ກົງກັບ crmFiles.ts ຂອງ api: 5 ໄຟລ໌ຕໍ່ເທື່ອ, ໄຟລ໌ລະ ≤ 20MB */
export const MAX_QUOTE_UPLOAD = 5;
export const MAX_QUOTE_FILE = 20 * 1024 * 1024;

export const fileUrl = (file: Pick<QuoteFile, '_uuid'>) => `/crm/file/${btoa(String(file._uuid))}`;

/** ອັບໂຫຼດໄຟລ໌ເຂົ້າໃບທີ່ບັນທຶກແລ້ວ (onProgress = ສ່ວນຮ້ອຍ) */
export const uploadQuoteFiles = (quoteId: number, files: File[], onProgress?: (percent: number) => void) => {
  const body = new FormData();
  files.forEach((file) => body.append('files', file));
  return postApi(`/crm/quote/${btoa(String(quoteId))}/files`, body, {
    onUploadProgress: ({ loaded, total }) => onProgress?.(total ? Math.round((loaded / total) * 100) : 0),
  });
};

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

// ── ຂໍເປີດໃບສະເໜີລາຄາຈາກບ່ອນອື່ນ (ກົດແຈ້ງເຕືອນ) ─────────────────────────────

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
