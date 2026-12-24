import type { PayCurrency } from '../payroll/payrollApi';

/**
 * ການລາອອກ / ເລີກຈ້າງ — api-bansi /resignation/*. ພະນັກງານຂໍຜ່ານ app ຫຼື HR ບັນທຶກ → ຜູ້ມີສິດ (ຟອມຜູ້ໃຊ້ → ການເຄື່ອນໄຫວພະນັກງານ)
 * ອະນຸມັດ → ມື້ຖັດຈາກມື້ສຸດທ້າຍ ລະບົບຕັ້ງສະຖານະລາອອກເອງ. ເງິນຊົດເຊີຍ + ມື້ລາຈ່າຍຄືນ ເຂົ້າໃບເງິນເດືອນຂອງຮອບທີ່ມື້ສຸດທ້າຍຢູ່
 */
export const RS_PENDING = 1;
export const RS_APPROVED = 2;
export const RS_REJECTED = 3;
export const RS_CANCELLED = 4;
export const RS_DONE = 5;

/** ເຫດຜົນ — key ພາສາ, ໄອຄອນ; company = ບໍລິສັດເປັນຝ່າຍເລີກຈ້າງ */
export const RESIGN_KINDS: { value: number; label: string; icon: string; company: boolean }[] = [
  { value: 1, label: 'rsKindResign', icon: 'fa-door-open', company: false },
  { value: 2, label: 'rsKindContract', icon: 'fa-file-circle-xmark', company: false },
  { value: 3, label: 'rsKindDismiss', icon: 'fa-user-minus', company: true },
  { value: 4, label: 'rsKindUnjust', icon: 'fa-scale-unbalanced', company: true },
  { value: 5, label: 'rsKindMisconduct', icon: 'fa-gavel', company: true },
  { value: 6, label: 'rsKindOther', icon: 'fa-ellipsis', company: false },
];
export const resignKindOf = (value: number) => RESIGN_KINDS.find((k) => k.value === Number(value)) ?? RESIGN_KINDS[5];

/** ສະຖານະ — key ພາສາ, ສີ (.mv-status.is-* ຂອງໜ້າການເຄື່ອນໄຫວ), ໄອຄອນ */
export const RESIGN_STATUSES: Record<number, { label: string; tone: string; icon: string }> = {
  [RS_PENDING]: { label: 'mvStatusPending', tone: 'is-pending', icon: 'fa-hourglass-half' },
  [RS_APPROVED]: { label: 'rsStatusScheduled', tone: 'is-scheduled', icon: 'fa-calendar-check' },
  [RS_DONE]: { label: 'rsStatusDone', tone: 'is-applied', icon: 'fa-circle-check' },
  [RS_REJECTED]: { label: 'mvStatusRejected', tone: 'is-rejected', icon: 'fa-circle-xmark' },
  [RS_CANCELLED]: { label: 'mvStatusCancelled', tone: 'is-cancelled', icon: 'fa-ban' },
};

export type Resignation = {
  _uuid: number;
  employee_id: number;
  kind: number;
  kind_name: string;
  last_day: string;
  notice_date: string | null;
  reason: string | null;
  /** 1 ພະນັກງານຂໍຜ່ານ app, 2 HR ບັນທຶກ */
  source: number;
  status: number;
  status_name: string;
  severance_months: number;
  severance_rate: number;
  /** null = ບໍ່ມີສິດເບິ່ງເງິນເດືອນ */
  severance_base: number | null;
  severance_amount: number | null;
  severance_manual: number;
  leave_days: number;
  leave_manual: number;
  currency: PayCurrency;
  /** ເດືອນເງິນເດືອນທີ່ເງິນຊົດເຊີຍເຂົ້າ (YYYY-MM) */
  pay_period: string;
  original_name: string | null;
  has_file: boolean;
  /** ຊັບສິນທີ່ຍັງບໍ່ສົ່ງຄືນ (API ລຸ້ນເກົ່າ = ບໍ່ມີ) */
  assets_held?: number;
  review_note: string | null;
  reviewedAt: string | null;
  doneAt: string | null;
  createdAt: string;
  created_by: string | null;
  reviewed_by: string | null;
  employee: {
    _uuid: number; emp_code: string; first_name: string; last_name: string | null; profile_url: string | null; work_status: number; branch_id: number | null;
    start_date: string | null; department: { _uuid: number; depart_name: string } | null; position: { _uuid: number; position_name: string } | null;
  } | null;
};

/** GET /resignation/fetch */
export type ResignationList = {
  data: Resignation[];
  can_approve: boolean;
  my_employee_id: number | null;
  pending: number;
  can_see_salary: boolean;
};

/** GET /resignation/preview — ການຄິດກ່ອນບັນທຶກ */
export type ResignPreview = {
  employee_id: number;
  start_date: string | null;
  work_status: number;
  kind: number;
  last_day: string;
  months: number;
  base: number | null;
  rate: number;
  severance: number | null;
  /** ບໍລິສັດເລືອກຈ່າຍຄືນມື້ລາພັກທີ່ເຫຼືອ */
  leave_payout: boolean;
  leave_type: { _uuid: number; name: string } | null;
  leave: { days: number; entitled: number; used: number; pending: number; full: number | null } | null;
  advance_balance: number | null;
  currency: PayCurrency;
  pay_period: string;
  open: { _uuid: number; kind: number; last_day: string; status: number } | null;
  /** ມື້ສຸດທ້າຍຢູ່ໃນຮອບທີ່ສົ່ງ / ຈ່າຍແລ້ວ */
  problem: string | null;
};

/** GET /resignation/setting */
export type ResignSetting = {
  severance_rates: Record<string, number>;
  default_rates: Record<string, number>;
  severance_untaxed: boolean;
  severance_no_sso: boolean;
  leave_payout: boolean;
  leave_payout_type_id: number | null;
  kinds: { kind: number; name: string }[];
};

/** ປ່ຽນຢູ່ໄດ້: ລໍຖ້າອະນຸມັດ (ແກ້ / ອະນຸມັດ / ຍົກເລີກ), ລໍມື້ສຸດທ້າຍ (ແກ້ / ຍົກເລີກ — ຜູ້ມີສິດອະນຸມັດ) */
export const isOpenResign = (r: Pick<Resignation, 'status'>) => r.status === RS_PENDING || r.status === RS_APPROVED;
