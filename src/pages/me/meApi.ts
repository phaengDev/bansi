import type { AttendanceRecord, DayPart, DayPlanRef, HalfRef, LeaveBalance, MonthStats } from '../hr/attendance/attendanceApi';
import type { Correction, LeaveRequest } from '../hr/attendance/requestKit';
import type { SalaryAdvance } from '../hr/payroll/advanceApi';
import type { PayCurrency, PayrollLine } from '../hr/payroll/payrollApi';
import type { Task, TaskFile, TaskItem } from '../hr/task/taskApi';
import type { DueInput } from '../hr/task/TaskBits';
import type { AttendanceDay } from '../hr/attendance/attendanceKit';
import type { EmployeeRef } from '../hr/hrApi';
import type { PersonBranch } from '../hr/branch/branchKit';
import type { LeaveFile } from '../hr/attendance/LeaveFiles';
import type { BudgetRequestDetailRow } from '../hr/budget/budgetRequestApi';
import type { BudgetCheck } from '../account/budget/budgetApi';

/**
 * ພື້ນທີ່ຂອງຂ້ອຍ — ຂໍ້ມູນຂອງພະນັກງານເອງຜ່ານ route /…/me (ຄືກັນກັບ app ພະນັກງານ). backend ຮັບ token ຂອງຜູ້ໃຊ້ລະບົບ
 * ທີ່ຜູກກັບພະນັກງານ (selfEmployee) — ບໍ່ຜູກ = 400. ການສະແກນເຂົ້າ-ອອກວຽກເຮັດໃນມືຖືເທົ່ານັ້ນ (GPS/QR), ໃນຄອມເບິ່ງໄດ້ຢ່າງດຽວ
 */

/** GET /attendance/me?month=YYYY-MM */
export type MyAttendanceData = {
  /** attendance_mode = ຮູບແບບການເຂົ້າວຽກທີ່ HR ຕັ້ງ (ATT_*) — api ລຸ້ນເກົ່າ = ບໍ່ມີ */
  employee: EmployeeRef & { attendance_mode?: number };
  company: {
    name_la: string;
    name_en: string | null;
    work_start: string;
    work_end: string;
    break_start: string | null;
    break_end: string | null;
    /** ວັນພັກປະຈຳອາທິດ (0 = ອາທິດ … 6 = ເສົາ) */
    days_off: number[];
  } | null;
  /** half = ລາເຄິ່ງມື້ມື້ນີ້ (ເຄິ່ງທີ່ລາ + ເວລາທີ່ຕ້ອງມາວຽກ) — api ລຸ້ນເກົ່າ = ບໍ່ມີ */
  today: {
    date: string;
    workday: boolean;
    holiday: string | null;
    record: AttendanceRecord | null;
    half?: HalfRef | null;
    /** ມື້ຫຼາຍຊ່ວງ (ກະແບ່ງ 2 ຊ່ວງ / ກະເພີ່ມ): ເວລາແຕ່ລະຊ່ວງ + ການສະແກນຄັ້ງຕໍ່ໄປ (ຊ່ວງ index) — 1 ຊ່ວງ = null */
    parts?: DayPart[] | null;
    next_scan?: { type: 'in' | 'out'; part: number; again: boolean; label: string } | null;
    extra?: DayPlanRef['shift'];
  };
  period: string;
  days: AttendanceDay[];
  summary: MonthStats;
  /** ນາທີຜ່ອນຜັນ (api ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  grace?: number;
};

/** GET /holiday/me?year=YYYY */
export type MyHolidays = {
  year: number;
  today: string;
  data: { holiday_date: string; name: string; workday: boolean; kind: number }[];
};

/** GET /leave/me?year=YYYY — ຄຳຂໍຂອງຕົນເອງ + ປະເພດທີ່ຂໍໄດ້ພ້ອມມື້ທີ່ເຫຼືອ */
export type MyLeaveData = {
  year: string;
  data: LeaveRequest[];
  types: LeaveBalance[];
  summary: { pending: number; paid_days: number; unpaid_days: number };
};

/** GET /correction/me?year=YYYY */
export type MyCorrectionData = {
  year: string;
  data: Correction[];
  summary: { pending: number };
};

/** GET /advance/me — ລາຍການ + ຍອດຄ້າງ + ເງື່ອນໄຂຂອງຟອມ (max_amount null = ບໍ່ຈຳກັດ) */
export type MyAdvanceData = {
  data: SalaryAdvance[];
  balance: number;
  rules: { enabled: boolean; max_percent: number; max_amount: number | null; max_installments: number; start_period: string; pending: boolean };
  /** ສະກຸນເງິນເດືອນຂອງບໍລິສັດ (ເງິນເບີກໃໝ່ເປັນສະກຸນນີ້) */
  currency?: PayCurrency;
};

/** ເປີດໜ້າໃນພື້ນທີ່ຂອງຂ້ອຍ ພ້ອມສິ່ງທີ່ຈະເຮັດ — ເຊັ່ນ ເປີດຟອມຂໍໃໝ່ (ຈາກປຸ່ມລັດໃນ "ມື້ນີ້") ຫຼື ແຈ້ງລືມສະແກນຂອງມື້ໜຶ່ງ */
/** ສິ່ງທີ່ໜ້າປາຍທາງເຮັດເມື່ອເປີດ: new = ເປີດຟອມຂໍໃໝ່, open = ເປີດລາຍການ id (ເຊັ່ນ ວຽກຈາກແຈ້ງເຕືອນ), tab = ໄປແຖບນັ້ນ, person = ແຊັດກັບພະນັກງານ id */
export type MyIntent = { action: 'new'; date?: string } | { action: 'open'; id: number } | { action: 'tab'; tab: string } | { action: 'person'; id: number };
export type MyOpen = (key: string, intent?: MyIntent) => void;

/** ໄອດີໃນ URL ຂອງ backend (decodeId = atob) */
export const idOf = (row: { _uuid: number }) => btoa(String(row._uuid));

/** GET /payroll/me?year=YYYY — ສະລິບທີ່ຈ່າຍແລ້ວ (ເດືອນໃໝ່ສຸດກ່ອນ) + ບໍລິສັດ (ຫົວສະລິບ) */
export type MyPayslip = PayrollLine & {
  payroll: { _uuid: number; period: string; workdays: number; number: string | null; pay_date: string | null };
  /** ສະກຸນຂອງໃບເງິນເດືອນນັ້ນ */
  currency?: PayCurrency;
};
export type MyPayslipData = {
  data: MyPayslip[];
  company: { name_la: string; name_en: string | null; logo_url: string | null } | null;
};

/**
 * GET /payroll/me/preview?month=YYYY-MM — ເງິນເດືອນຫຼວງໜ້າ: estimate = ຍັງບໍ່ມີໃບເງິນເດືອນ (ຄິດຈາກການເຂົ້າວຽກເຖິງມື້ນີ້,
 * ມື້ທີ່ຍັງບໍ່ຮອດນັບວ່າມາວຽກ), draft = HR ກຳລັງກວດ, paid = ຈ່າຍແລ້ວ (ແຖວຈິງ)
 */
export type MyPayPreview = {
  period: string;
  status: 'estimate' | 'draft' | 'paid';
  pay_date: string | null;
  today: string;
  complete: boolean;
  line: PayrollLine;
  /** ສະກຸນຂອງໃບ (ຈ່າຍແລ້ວ) ຫຼື ຂອງບໍລິສັດ (ຄາດຄະເນ / HR ກຳລັງກວດ) */
  currency?: PayCurrency;
};

/** ວຽກໃນພື້ນທີ່ຂອງຂ້ອຍ (GET /task/me, /task/me/assigned) — ໂຄງດຽວກັບວຽກໃນໜ້າ HR + ຜູ້ມອບໝາຍ */
export type MyTask = Task & {
  items?: TaskItem[];
  files?: TaskFile[];
  assigned_by_employee_id?: number | null;
  assigned_by?: { employee_id: number | null; name: string; profile_url: string | null } | null;
  /** ຜູ້ຕິດຕາມ = ຫົວໜ້າຂັ້ນ 1 ຂອງຜູ້ມອບໝາຍ (ເລືອກຕອນມອບໝາຍ / ພາຍຫຼັງ) — null = ບໍ່ມີ */
  follower?: { employee_id: number; name: string; profile_url: string | null } | null;
};
/** ລູກທີມທີ່ມອບໝາຍວຽກໃຫ້ໄດ້ (ຕາມໂຄງຮ່າງ) */
export type MyTeamMember = { _uuid: number; emp_code: string; first_name: string; last_name: string | null; profile_url: string | null; position: string | null; department: string | null; branch?: PersonBranch; depth: number };
/** ຫົວໜ້າຂັ້ນ 1 ຂອງຂ້ອຍຕາມໂຄງຮ່າງ — ເລືອກເປັນຜູ້ຕິດຕາມວຽກທີ່ຂ້ອຍມອບໝາຍໄດ້ */
export type MyBoss = { _uuid: number; first_name: string; last_name: string | null; profile_url: string | null; position: string | null };
/** /task/me/assigned ສົ່ງ team + boss + following (ວຽກທີ່ລູກທີມມອບໝາຍ ແລະ ໃຫ້ຂ້ອຍຕິດຕາມ) ນຳ */
export type MyTasksData = { data: MyTask[]; open: number; today: string; team?: MyTeamMember[]; boss?: MyBoss | null; following?: MyTask[] };

/** ແຜນວຽກຂອງຕົນເອງ (GET /employee/me/workplan) */
export type WorkPlanUpdate = { at: string; progress: number; kind: string; note: string | null };
export type WorkPlan = {
  _uuid: number;
  title: string;
  note: string | null;
  start_date: string;
  end_date: string;
  done: boolean | number;
  progress: number;
  done_at: string | null;
  createdAt: string;
  update_count: number;
  last_update: WorkPlanUpdate | null;
  updates?: WorkPlanUpdate[];
  important: boolean | null;
  urgent: boolean | null;
};
export type WorkPlanScope = 'active' | 'upcoming' | 'history';
export type WorkPlanPage = { today: string; data: WorkPlan[]; has_more: boolean; counts: { active: number; upcoming: number; history: number; overdue: number } };
/** GET /employee/me/workplan?scope=range&from=&to= — ທຸກແຜນ (ສຳເລັດ ແລະ ບໍ່) ທີ່ຊ້ອນທັບຊ່ວງວັນທີ */
export type WorkPlanRange = { today: string; from: string; to: string; data: WorkPlan[]; has_more: boolean };
export const isPlanDone = (plan: Pick<WorkPlan, 'done'>) => plan.done === true || Number(plan.done) === 1;
/** ເວລາຂອງແຜນ (ສຳລັບປ້າຍເວລາ / ແຖບເວລາ / ກຸ່ມ ຕາມກຳນົດ) */
export const dueOfPlan = (plan: WorkPlan): DueInput => ({ start: plan.start_date, end: plan.end_date, done: isPlanDone(plan), progress: plan.progress });

/** ໂນດສ່ວນຕົວ (GET /note/me) — marks / ink ເປັນ JSON ຂອງ app (ສີ/ໂຕໜາ/ໄຮໄລ້ ຂອງບາງຄຳ, ຮູບຂີດແຕ້ມ) */
export type MyNote = {
  _uuid: number;
  folder_id: number | null;
  title: string | null;
  body: string | null;
  marks: string | null;
  ink: string | null;
  color: string | null;
  pinned: boolean | number;
  createdAt: string;
  updatedAt: string;
};
export type MyNoteFolder = { _uuid: number; name: string; count: number };
export type MyNoteBook = { data: MyNote[]; folders: MyNoteFolder[] };

/**
 * ອະນຸມັດຄຳຂໍ (GET /approve/me) — ສິດທີ່ HR ຕິກໃຫ້ໃນຟອມຜູ້ໃຊ້ (leave / correction / advance) + team = ເປັນຫົວໜ້າທີມ
 * (ອະນຸມັດລາພັກຂອງລູກທີມຂັ້ນທຳອິດ). overtime / swap = ຂັ້ນຫົວໜ້າທີມ ແລະ ຂັ້ນສຸດທ້າຍ (approve_overtime) ໃນແຖບດຽວ.
 * ບໍ່ເຫັນ ແລະ ອະນຸມັດຄຳຂໍຂອງຕົນເອງບໍ່ໄດ້
 */
export type ApprovalKind = 'team' | 'leave' | 'correction' | 'advance' | 'budget' | 'movement' | 'overtime' | 'swap';
export type MyApprovals = {
  rights: Record<ApprovalKind, boolean>;
  pending: Record<ApprovalKind, number>;
  /** ເມນູ ສະເໜີງົບຂອງຂ້ອຍ: ສະແດງບໍ, ໃບທີ່ຂ້ອຍຕ້ອງສະຫຼຸບ / ແກ້ (API ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  budget?: { show: boolean; can_propose: boolean; to_settle: number; returned: number };
};
export type ApprovalState = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'returned';
/** return = ສົ່ງກັບໃຫ້ແກ້ (ສະເໜີງົບ) */
export type ApprovalAction = 'approve' | 'reject' | 'return';
/** ຄຳຂໍໃນຮູບແບບດຽວກັນທຸກປະເພດ (backend ຂຽນຫົວຂໍ້ / ລາຍລະອຽດ / ຄຳເຕືອນໃຫ້ແລ້ວ) */
export type ApprovalItem = {
  _uuid: number;
  kind: ApprovalKind;
  state: ApprovalState;
  title: string;
  lines: string[];
  warn: string[];
  reason: string | null;
  files: LeaveFile[];
  created_at: string;
  reviewed_at: string | null;
  review_note: string | null;
  reviewer: string | null;
  /** OT / ແລກກະ: ຍັງບໍ່ຮອດຂັ້ນຂອງຂ້ອຍ (ລໍເພື່ອນຕອບ / ລໍຫົວໜ້າທີມຄົນອື່ນ) — ເຫດຜົນ; ສະແດງແຕ່ບໍ່ມີປຸ່ມ */
  locked?: string | null;
  /** ສິ່ງທີ່ເຮັດໄດ້ — ບໍ່ສົ່ງມາ = ອະນຸມັດ / ປະຕິເສດ */
  actions?: ApprovalAction[];
  /** ໃບສະເໜີງົບ: ລາຍການ, ໄຟລ໌ ແລະ ງົບທີ່ເຫຼືອ (remaining) */
  budget?: Omit<BudgetRequestDetailRow, 'can' | 'logs' | 'budget'> & { remaining: BudgetCheck | null };
  /** branch = ຊື່ສາຂາ (null = ບໍລິສັດບໍ່ໃຊ້ສາຂາ) */
  person: { _uuid: number; emp_code: string; name: string; profile_url: string | null; department: string | null; position: string | null; branch?: string | null };
};
/** GET /approve/me/:kind — ລໍຖ້າ (ເກົ່າສຸດກ່ອນ) + ທີ່ຕັດສິນແລ້ວໃນ 30 ມື້ */
export type ApprovalList = { pending: ApprovalItem[]; recent: ApprovalItem[] };

/** GET /employee/me/colleagues — ສະເພາະຂໍ້ມູນຕິດຕໍ່ວຽກ (ບໍ່ມີເງິນເດືອນ / ຂໍ້ມູນສ່ວນຕົວ) */
export type Colleague = {
  _uuid: number;
  emp_code: string;
  first_name: string;
  last_name: string | null;
  phone: string | null;
  profile_url: string | null;
  department: { _uuid: number; depart_name: string } | null;
  branch?: PersonBranch;
  position: { _uuid: number; position_name: string } | null;
  birthday_today: boolean;
  on_leave_today: boolean;
  is_me: boolean;
};
export type ColleagueData = { today: string; data: Colleague[]; summary: { total: number; on_leave: number; birthdays: number } };

/** GET /notification/me — ໃໝ່ສຸດກ່ອນ (ບໍ່ເກີນ 100); ref = "<ປະເພດ>:<id>" ຂອງສິ່ງທີ່ແຈ້ງ (ເປີດໜ້ານັ້ນ) */
export type MyNotification = { _uuid: number; type: string; title: string; body: string | null; ref: string | null; is_new: boolean; createdAt: string };
export type MyNotificationData = { data: MyNotification[]; unread: number };
