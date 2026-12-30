import { getApi, putApi } from '../../../utils/configApi';
import { dayLabel } from '../attendance/attendanceApi';
import { payMoney, type PayCurrency } from '../payroll/payrollApi';
import type { BudgetCheck } from '../../account/budget/budgetApi';
import type { PrivateFile } from '../openFile';

/**
 * ສະເໜີງົບ (api-bansi /budget-request/…) — ຫົວໜ້າວາງແຜນ + ລວມເງິນ ສົ່ງໃຫ້ປະທານອະນຸມັດ, ບັນຊີຈ່າຍ (ມອບເງິນໃຫ້ຜູ້ສະເໜີ ຫຼື ຈ່າຍໃຫ້ຮ້ານ),
 * ໃຊ້ແລ້ວສະຫຼຸບພ້ອມໃບບິນ. ໃຊ້ຮ່ວມ: ໜ້າຕ່າງ HR, ສະເໜີງົບຂອງຂ້ອຍ, ອະນຸມັດຄຳຂໍ ແລະ ວຽກຈາກ HR ຂອງບັນຊີ
 */
export type BudgetKind = 'event' | 'purchase' | 'other';
export type BudgetState = 'draft' | 'pending' | 'returned' | 'approved' | 'paid' | 'over' | 'settling' | 'done' | 'rejected' | 'cancelled';

export const KINDS: Record<BudgetKind, { label: string; hint: string; icon: string; tone: string }> = {
  event: { label: 'bgrKindEvent', hint: 'bgrKindEventHint', icon: 'fa-champagne-glasses', tone: 'is-violet' },
  purchase: { label: 'bgrKindPurchase', hint: 'bgrKindPurchaseHint', icon: 'fa-cart-shopping', tone: 'is-sky' },
  other: { label: 'bgrKindOther', hint: 'bgrKindOtherHint', icon: 'fa-folder-open', tone: 'is-gold' },
};
export const kindOf = (kind: string) => KINDS[kind as BudgetKind] ?? KINDS.other;

/** ສະຖານະ: ຄຳສັ້ນ + ສີ (.att-state) */
export const STATES: Record<BudgetState, { label: string; tone: string; icon: string }> = {
  draft: { label: 'bgrDraft', tone: 'is-off', icon: 'fa-pen' },
  pending: { label: 'bgrPending', tone: 'is-late', icon: 'fa-hourglass-half' },
  returned: { label: 'bgrReturned', tone: 'is-late', icon: 'fa-rotate-left' },
  approved: { label: 'bgrApproved', tone: 'is-leave', icon: 'fa-money-bill-transfer' },
  paid: { label: 'bgrPaid', tone: 'is-leave', icon: 'fa-receipt' },
  over: { label: 'bgrOver', tone: 'is-absent', icon: 'fa-triangle-exclamation' },
  settling: { label: 'bgrSettling', tone: 'is-late', icon: 'fa-clipboard-check' },
  done: { label: 'bgrDone', tone: 'is-present', icon: 'fa-circle-check' },
  rejected: { label: 'bgrRejected', tone: 'is-absent', icon: 'fa-circle-xmark' },
  cancelled: { label: 'bgrCancelled', tone: 'is-off', icon: 'fa-ban' },
};
export const isOpen = (state: BudgetState) => !['done', 'rejected', 'cancelled', 'draft'].includes(state);

export type BudgetItem = {
  _uuid: number;
  name: string;
  quantity: number;
  unit: string | null;
  unit_price: number;
  amount: number;
  /** ໃຊ້ຈິງ — null = ຍັງບໍ່ໄດ້ສະຫຼຸບ */
  actual: number | null;
  /** ລາຍການທີ່ບໍ່ຢູ່ໃນແຜນ (ເພີ່ມຕອນສະຫຼຸບ) */
  extra: boolean;
};
export type BudgetPerson = {
  _uuid: number;
  emp_code: string;
  name: string;
  profile_url: string | null;
  working: boolean;
  department: string | null;
  position: string | null;
  branch_id?: number | null;
};
export type BudgetLog = { _uuid: number; action: string; note: string | null; actor: string | null; at: string };

export const PAY_TO_SHOP = 2;
export type BudgetRequestRow = {
  _uuid: number;
  number: string | null;
  state: BudgetState;
  kind: BudgetKind;
  title: string;
  reason: string | null;
  needed_date: string | null;
  currency: PayCurrency;
  /** ທົດສະນິຍົມທີ່ຍອດຖືກປັດ (ບໍລິສັດທີ່ມີໂມດູນບັນຊີ = 0 ທຸກສະກຸນ) */
  amount_decimals: number;
  amount: number;
  sub: { _uuid: number; name: string; category_id: number; category: string } | null;
  submitted_at: string | null;
  created_at: string;
  review_note: string | null;
  reviewer: string | null;
  reviewed_at: string | null;
  /** 1 = ມອບໃຫ້ຜູ້ສະເໜີ, 2 = ຈ່າຍໃຫ້ຮ້ານ */
  pay_mode: number | null;
  pay_date: string | null;
  account_id: number | null;
  account: string | null;
  paid_amount: number | null;
  settle_due: string | null;
  overdue: boolean;
  actual: number | null;
  /** + ເງິນເຫຼືອຕ້ອງສົ່ງຄືນ, − ຕ້ອງຈ່າຍເພີ່ມ */
  left: number | null;
  settle_note: string | null;
  settled_at: string | null;
  confirm_date: string | null;
  expense_id: number | null;
  /** ໜ້າລາຍການຂອງທຸກຄົນ ແລະ ລາຍລະອຽດ */
  employee?: BudgetPerson;
};
export type MyActions = { edit: boolean; recall: boolean; cancel: boolean; remove: boolean; settle: boolean };
export type StaffActions = {
  approve: boolean; reject: boolean; return: boolean; pay: boolean; unpay: boolean;
  confirm: boolean; settle_return: boolean; undo: boolean; settle: boolean; cancel: boolean;
};
export type BudgetRequestDetailRow = BudgetRequestRow & {
  items: BudgetItem[];
  quotes: PrivateFile[];
  receipts: PrivateFile[];
  logs: BudgetLog[];
  /** ງົບປະມານຂອງລາຍການລາຍຈ່າຍ — ສະເພາະຜູ້ອະນຸມັດ ແລະ ບັນຊີ */
  budget?: BudgetCheck | null;
  can: Partial<MyActions & StaffActions>;
};

/** GET /budget-request/me */
export type MyBudgetData = { data: (BudgetRequestRow & { can: MyActions })[]; can_propose: boolean; to_settle: number };
/** GET /budget-request/me/options */
export type BudgetOptions = {
  kinds: { code: BudgetKind; name: string }[];
  currencies: (PayCurrency & { amount_decimals: number })[];
  subs: { _uuid: number; name: string; category: string }[];
  has_approver: boolean;
  settle_days: number;
};
/** GET /budget-request/options — HR ສະເໜີແທນ: ສະເໜີໃນນາມໃຜໄດ້ແດ່ ແລະ ແຕ່ລະຄົນມີຜູ້ອະນຸມັດບໍ (ບໍ່ນັບຕົນເອງ) */
export type StaffBudgetOptions = BudgetOptions & { proposers: { _uuid: number; has_approver: boolean }[] };
/** POST /budget-request/fetch */
export type BudgetListData = { data: BudgetRequestRow[]; year: number; has_accounting: boolean; can: { pay: boolean; approve: boolean } };
/** GET /budget-request/setting */
/** blocked_ids = ຫົວໜ້າທີ່ HR ປິດສິດສະເໜີ (API ລຸ້ນເກົ່າ = ບໍ່ມີ) */
export type BudgetSetting = { settle_days: number; extra_ids: number[]; blocked_ids?: number[]; heads: { _uuid: number; name: string }[]; approvers: { _uuid: number; name: string }[] };

/** ໄຟລ໌ແນບ: ຂອງຕົນເອງ ຫຼື ຜູ້ອະນຸມັດ (ພື້ນທີ່ຂອງຂ້ອຍ) / HR ແລະ ບັນຊີ */
export const MY_FILES = '/budget-request/me/file';
export const STAFF_FILES = '/budget-request/file/download';

export const idOf = (row: { _uuid: number }) => btoa(String(row._uuid));
export const day = (date: string | null | undefined) => (date ? dayLabel(date) : '—');

/** ຍອດເງິນຂອງໃບ ພ້ອມສັນຍາລັກສະກຸນ */
export const budgetMoney = (value: unknown, row: Pick<BudgetRequestRow, 'currency' | 'amount_decimals'>) =>
  payMoney(value, { symbol: row.currency.symbol, decimals: row.amount_decimals });

/** ຂັ້ນຕອນຂອງ HR / ບັນຊີ / ຜູ້ອະນຸມັດ — ຄືນໃບທີ່ປ່ຽນແລ້ວ */
export type StaffStep = 'approve' | 'reject' | 'return' | 'cancel' | 'pay' | 'unpay' | 'settle/confirm' | 'settle/return' | 'settle/undo';
export const staffStep = async (step: StaffStep, row: { _uuid: number }, body: object = {}) =>
  (await putApi(`/budget-request/${step}/${idOf(row)}`, body)).data as { message: string; data: BudgetRequestDetailRow };

/** mine = ຂອງຕົນເອງ (ຜູ້ສະເໜີ) */
export const loadBudgetRequest = async (id: number, mine: boolean) =>
  (await getApi(`/budget-request/${mine ? 'me/' : ''}${btoa(String(id))}`)).data?.data as BudgetRequestDetailRow;

/** ແຖວເສັ້ນທາງ (log.action) */
export const LOG_META: Record<string, { label: string; icon: string; tone: string }> = {
  submit: { label: 'bgrLogSubmit', icon: 'fa-paper-plane', tone: 'is-sky' },
  recall: { label: 'bgrLogRecall', icon: 'fa-rotate-left', tone: 'is-slate' },
  approve: { label: 'bgrLogApprove', icon: 'fa-circle-check', tone: 'is-emerald' },
  reject: { label: 'bgrLogReject', icon: 'fa-circle-xmark', tone: 'is-coral' },
  return: { label: 'bgrLogReturn', icon: 'fa-rotate-left', tone: 'is-gold' },
  cancel: { label: 'bgrLogCancel', icon: 'fa-ban', tone: 'is-slate' },
  pay: { label: 'bgrLogPay', icon: 'fa-money-bill-transfer', tone: 'is-emerald' },
  pay_shop: { label: 'bgrLogPayShop', icon: 'fa-store', tone: 'is-emerald' },
  unpay: { label: 'bgrLogUnpay', icon: 'fa-rotate-left', tone: 'is-slate' },
  settle: { label: 'bgrLogSettle', icon: 'fa-receipt', tone: 'is-sky' },
  over_ok: { label: 'bgrLogOverOk', icon: 'fa-circle-check', tone: 'is-emerald' },
  settle_return: { label: 'bgrLogSettleReturn', icon: 'fa-rotate-left', tone: 'is-gold' },
  confirm: { label: 'bgrLogConfirm', icon: 'fa-clipboard-check', tone: 'is-emerald' },
  undo: { label: 'bgrLogUndo', icon: 'fa-rotate-left', tone: 'is-slate' },
};
