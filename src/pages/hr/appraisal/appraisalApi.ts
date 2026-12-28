import moment from 'moment';

/**
 * ການປະເມີນຜົນງານ — api-bansi /appraisal/*. HR ເປີດຮອບ (ຊື່, ຊ່ວງວັນທີ, ຄົນ) → ລະບົບຄິດຕົວເລກຈາກຂໍ້ມູນຈິງ (ການເຂົ້າວຽກ,
 * ວຽກທີ່ມອບໝາຍ, ແຜນວຽກ) + AI ວິເຄາະ → ຫົວໜ້າສາຍງານໃຫ້ຄະແນນ 1–5 ລາຍເກນ ແລ້ວສົ່ງ → HR ຢືນຢັນ → ພະນັກງານເຫັນຜົນໃນ app.
 * ຄົນທີ່ບໍ່ມີຫົວໜ້າ HR ປະເມີນເອງ. ເກນ + ນ້ຳໜັກ ຂອງບໍລິສັດ (ລວມ 100 %), ຮອບເກັບສຳເນົາເກນໄວ້
 */
export const AP_WAITING = 1;
export const AP_SUBMITTED = 2;
export const AP_CONFIRMED = 3;
export const ROUND_OPEN = 1;
export const ROUND_CLOSED = 2;

export type CriterionKind = 'attendance' | 'tasks' | 'plans' | 'meetings' | 'manual';

/** ແຫຼ່ງຂໍ້ມູນຂອງເກນ — key ພາສາ, ໄອຄອນ; manual = ຫົວໜ້າໃຫ້ຄະແນນຈາກການສັງເກດ */
export const CRITERION_KINDS: { value: CriterionKind; label: string; hint: string; icon: string }[] = [
  { value: 'attendance', label: 'aprKindAttendance', hint: 'aprKindAttendanceHint', icon: 'fa-user-clock' },
  { value: 'tasks', label: 'aprKindTasks', hint: 'aprKindTasksHint', icon: 'fa-list-check' },
  { value: 'plans', label: 'aprKindPlans', hint: 'aprKindPlansHint', icon: 'fa-calendar-week' },
  { value: 'meetings', label: 'aprKindMeetings', hint: 'aprKindMeetingsHint', icon: 'fa-people-line' },
  { value: 'manual', label: 'aprKindManual', hint: 'aprKindManualHint', icon: 'fa-user-pen' },
];
export const kindOf = (kind: string) => CRITERION_KINDS.find((k) => k.value === kind) ?? CRITERION_KINDS[4];

/** ຄະແນນ 1–5 — key ພາສາ */
export const SCORE_LABELS: Record<number, string> = {
  1: 'aprScore1', 2: 'aprScore2', 3: 'aprScore3', 4: 'aprScore4', 5: 'aprScore5',
};

export type Grade = { grade: string; min: number; name: string };
/** ເກຣດ — ຄືກັບ API (GRADES ໃນ appraisalController.ts); key ພາສາ */
export const GRADES: { grade: string; min: number; label: string }[] = [
  { grade: 'A', min: 90, label: 'aprGradeA' },
  { grade: 'B', min: 75, label: 'aprGradeB' },
  { grade: 'C', min: 60, label: 'aprGradeC' },
  { grade: 'D', min: 45, label: 'aprGradeD' },
  { grade: 'E', min: 0, label: 'aprGradeE' },
];
export const gradeOf = (total: number) => GRADES.find((g) => total >= g.min)!;
export const gradeLabel = (grade: string | null | undefined) => GRADES.find((g) => g.grade === grade)?.label ?? null;

/** ສະຖານະ — key ພາສາ, ສີ (.mv-status.is-* ຂອງໜ້າການເຄື່ອນໄຫວ), ໄອຄອນ */
export const APPRAISAL_STATUSES: Record<number, { label: string; tone: string; icon: string }> = {
  [AP_WAITING]: { label: 'aprStatusWaiting', tone: 'is-pending', icon: 'fa-hourglass-half' },
  [AP_SUBMITTED]: { label: 'aprStatusSubmitted', tone: 'is-scheduled', icon: 'fa-paper-plane' },
  [AP_CONFIRMED]: { label: 'aprStatusConfirmed', tone: 'is-applied', icon: 'fa-circle-check' },
};

export type Criterion = {
  _uuid: number;
  name: string;
  description: string | null;
  kind: CriterionKind;
  weight: number;
  sort: number;
  status: number;
};

/**
 * ປັບ % ໃຫ້ລວມ 100 ຕາມສັດສ່ວນເດີມ (ແຕ່ລະອັນຢ່າງໜ້ອຍ 1) — ເສດທີ່ເຫຼືອຈາກການປັດ ໃຫ້ອັນທີ່ມີເສດຫຼາຍສຸດກ່ອນ.
 * ທຸກອັນເປັນ 0 = ແບ່ງເທົ່າກັນ
 */
export const fitTo100 = (weights: number[]) => {
  if (!weights.length) return weights;
  const sum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  const raw = weights.map((w) => (sum > 0 ? (Math.max(0, w) * 100) / sum : 100 / weights.length));
  const out = raw.map((v) => Math.max(1, Math.floor(v)));
  const order = raw.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
  let left = 100 - out.reduce((s, v) => s + v, 0);
  for (let k = 0; left !== 0 && k < 10000; k++) {
    const i = left > 0 ? order[k % order.length] : order[order.length - 1 - (k % order.length)];
    if (left > 0) out[i]++;
    else if (out[i] > 1) out[i]--;
    else continue;
    left += left > 0 ? -1 : 1;
  }
  return out;
};

/** ເກນຂອງຮອບ (ສຳເນົາຕອນເປີດຮອບ) — data_score = ຄະແນນທີ່ຄິດຈາກຂໍ້ມູນ (null = ບໍ່ມີຂໍ້ມູນ / ໃຫ້ຄະແນນເອງ) */
export type RoundCriterion = {
  id: number;
  name: string;
  description: string | null;
  kind: CriterionKind;
  weight: number;
  data_score?: number | null;
};

/**
 * ຈຳນວນຕາມສະຖານະ — ບໍ່ນັບຄົນທີ່ໝາຍ "ບໍ່ປະເມີນ" (excluded = ຈຳນວນຄົນເຫຼົ່ານັ້ນ); started = ໃຫ້ຄະແນນແລ້ວ ລວມຮ່າງຂອງຫົວໜ້າ.
 * excluded, started: API ລຸ້ນເກົ່າ = ບໍ່ມີ
 */
export type RoundCounts = { total: number; waiting: number; submitted: number; confirmed: number; analyzed: number; excluded?: number; started?: number };

export type Round = {
  _uuid: number;
  name: string;
  start_date: string;
  end_date: string;
  due_date: string | null;
  note: string | null;
  status: number;
  criteria: RoundCriterion[];
  counts: RoundCounts;
  createdAt: string;
};

/** ຈຳນວນຄົນທີ່ໃຫ້ຄະແນນແລ້ວ — ມີ = ແກ້ຊ່ວງວັນທີ / ເກນຂອງຮອບບໍ່ໄດ້ (ກົດດຽວກັບ API updateRound) */
export const startedCount = (round: Round) => round.counts.started ?? round.counts.submitted + round.counts.confirmed;

export type PersonRef = {
  _uuid: number;
  emp_code: string;
  first_name: string;
  last_name: string | null;
  profile_url: string | null;
  department: string | null;
  position: string | null;
  /** ສາຂາ (null = ສຳນັກງານໃຫຍ່) */
  branch_id: number | null;
};

export type AppraisalRow = {
  _uuid: number;
  status: number;
  employee: PersonRef | null;
  reviewer: PersonRef | null;
  total: number | null;
  grade: string | null;
  analyzed: boolean;
  submitted_at: string | null;
  confirmed_at: string | null;
  acknowledged_at: string | null;
  return_note: string | null;
  /** HR ໝາຍ "ບໍ່ປະເມີນ" — ຍັງຢູ່ໃນຮອບແຕ່ບໍ່ນັບ, ຫົວໜ້າບໍ່ເຫັນ (API ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  excluded_at?: string | null;
  exclude_reason?: string | null;
};

/** ຄົນທີ່ໝາຍ "ບໍ່ປະເມີນ" */
export const isExcluded = (row: Pick<AppraisalRow, 'excluded_at'>) => !!row.excluded_at;

/** ເຫດຜົນທີ່ພົບເລື້ອຍ (key ພາສາ) — ກົດແລ້ວໃສ່ໃນຊ່ອງເຫດຜົນ, ແກ້ຕໍ່ໄດ້ */
export const EXCLUDE_REASONS = ['aprExReasonNew', 'aprExReasonLeave', 'aprExReasonMaternity', 'aprExReasonResigning', 'aprExReasonMoved'];

export type Score = { criterion_id: number; score: number | null; note: string | null };

export type TaskRow = {
  title: string;
  priority: number;
  due_date: string | null;
  done_on: string | null;
  result: 'done_on_time' | 'done_late' | 'overdue' | 'open';
  progress: number;
  lead: boolean;
};

/** ຕົວເລກທີ່ລະບົບຄິດ (ບໍ່ແມ່ນ AI) — api appraisalMetrics.ts */
export type Metrics = {
  period: { start: string; end: string; until: string; days: number };
  profile: { position: string | null; department: string | null; start_date: string | null; months_worked: number | null };
  attendance: {
    exempt: boolean;
    workdays: number;
    present_days: number;
    late_days: number;
    late_minutes: number;
    early_minutes: number;
    absent_days: number;
    leave_days: number;
    unpaid_days: number;
    offday_work_days: number;
    ot_hours: number;
    missed_scan_requests: number;
  } | null;
  tasks: {
    assigned: number;
    done: number;
    done_on_time: number;
    done_late: number;
    overdue_open: number;
    open_not_due: number;
    as_lead: number;
    important_or_urgent: number;
    avg_open_progress: number | null;
    comments: number;
    items_done: number;
    list: TaskRow[];
    recent_comments: string[];
  };
  plans: {
    planned: number;
    due: number;
    done: number;
    done_on_time: number;
    overdue_open: number;
    avg_progress: number | null;
    progress_updates: number;
    list: { title: string; end_date: string; done: boolean; progress: number }[];
  };
  meetings: null;
  /** ແຊັດກັບຜູ້ປະເມີນໃນຊ່ວງ (ຈຳນວນເທົ່ານັ້ນ — ຂໍ້ຄວາມບໍ່ສົ່ງມາ); ບໍ່ມີຟີວ = ຂໍ້ມູນທີ່ຢືນຢັນກ່ອນມີລະບົບແຊັດ */
  chat?: { sent: number; received: number; active_days: number; reply_minutes: number | null } | null;
  previous: { round: string; total: number | null; grade: string | null } | null;
  computed_at: string;
};

export type AiAnalysis = {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  advice: string[];
  criteria: { criterion_id: number; score: number; reason: string }[];
  /** ສິ່ງທີ່ AI ເຫັນຈາກແຊັດກັບຜູ້ປະເມີນ (ບົດວິເຄາະເກົ່າບໍ່ມີ) */
  chat_notes?: string;
  data_notes: string;
  model: string;
};

export type AppraisalDetail = AppraisalRow & {
  round: { _uuid: number; name: string; start_date: string; end_date: string; due_date: string | null; status: number };
  period: Metrics['period'];
  criteria: RoundCriterion[];
  scores: Score[];
  metrics: Metrics | null;
  ai: AiAnalysis | null;
  ai_at: string | null;
  reviewer_comment: string | null;
  hr_comment: string | null;
  submitted_by: string | null;
  can: { edit: boolean; analyze: boolean; submit: boolean; confirm: boolean; return: boolean; unconfirm: boolean; exclude?: boolean; include?: boolean };
};

/** ຮອບ + ລາຍຊື່ຂອງຫົວໜ້າ (GET /appraisal/me/team) */
export type TeamRound = {
  _uuid: number;
  name: string;
  start_date: string;
  end_date: string;
  due_date: string | null;
  people: AppraisalRow[];
};

/** ຄະແນນລວມ (ເຕັມ 100) ຂອງເກນທີ່ມີຄະແນນ — ຄືກັບ totalOf ຂອງ API */
export const totalOf = (criteria: RoundCriterion[], scores: Record<number, number | null>) => {
  let weight = 0;
  let points = 0;
  for (const c of criteria) {
    const score = scores[c.id];
    if (!score) continue;
    weight += c.weight;
    points += (c.weight * score) / 5;
  }
  if (!weight) return null;
  return Math.round((points / weight) * 1000) / 10;
};

/** ເກນທີ່ຍັງຕ້ອງໃຫ້ຄະແນນກ່ອນສົ່ງ — ເກນຂໍ້ມູນທີ່ບໍ່ມີຂໍ້ມູນ (ການປະຊຸມ …) ປ່ອຍວ່າງໄດ້ */
export const missingOf = (criteria: RoundCriterion[], scores: Record<number, number | null>) =>
  criteria.filter((c) => !scores[c.id] && (c.kind === 'manual' || (c.data_score ?? null) !== null));

export const day = (value: string | null | undefined) => (value ? moment(value).format('DD/MM/YYYY') : '—');
export const rangeText = (start: string, end: string) => `${day(start)} – ${day(end)}`;

/** ຊື່ເຕັມຂອງຄົນ (ບໍ່ມີ = ວ່າງ) */
export const personName = (p: Pick<PersonRef, 'first_name' | 'last_name'> | null | undefined) =>
  (p ? `${p.first_name}${p.last_name ? ` ${p.last_name}` : ''}` : '');
