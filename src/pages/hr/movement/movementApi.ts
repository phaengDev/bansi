import { useMyEmployee } from '../../account/accountMenus';
import { useMyInbox } from '../../me/meInbox';
import type { PayCurrency } from '../payroll/payrollApi';

/**
 * ການເຄື່ອນໄຫວພະນັກງານ — api-bansi /movement/*. HR ສະເໜີ → ຜູ້ມີສິດ (ຟອມຜູ້ໃຊ້ → ອະນຸມັດການເຄື່ອນໄຫວ) ອະນຸມັດ →
 * ມີຜົນໃນວັນທີກຳນົດ (ຂໍ້ມູນພະນັກງານປ່ຽນເອງ). ເງິນເດືອນຂອງເດືອນທີ່ປ່ຽນແບ່ງຕາມມື້
 */
export const MV_PENDING = 1;
export const MV_APPROVED = 2;
export const MV_REJECTED = 3;
export const MV_CANCELLED = 4;
export const MV_APPLIED = 5;

/** ປະເພດ — ໄອຄອນ, key ພາສາ, ຊ່ອງທີ່ມັກປ່ຽນ (ຟອມເປີດໃຫ້ກ່ອນ) */
export const MOVEMENT_KINDS: { value: number; label: string; icon: string; fields: MovementFieldKey[] }[] = [
  { value: 1, label: 'mvKindPromotion', icon: 'fa-arrow-trend-up', fields: ['position', 'salary'] },
  { value: 2, label: 'mvKindDemotion', icon: 'fa-arrow-trend-down', fields: ['position', 'salary'] },
  { value: 3, label: 'mvKindTransfer', icon: 'fa-right-left', fields: ['department', 'branch'] },
  { value: 4, label: 'mvKindSalary', icon: 'fa-sack-dollar', fields: ['salary'] },
  { value: 5, label: 'mvKindConfirm', icon: 'fa-user-check', fields: ['employee_type'] },
  { value: 6, label: 'mvKindContract', icon: 'fa-file-signature', fields: ['contract_end'] },
  { value: 7, label: 'mvKindOther', icon: 'fa-ellipsis', fields: [] },
];
export const kindOf = (value: number) => MOVEMENT_KINDS.find((k) => k.value === Number(value)) ?? MOVEMENT_KINDS[6];

/** currency = ສະກຸນເງິນເດືອນລາຍຄົນ (ມີຜົນມື້ທຳອິດຂອງຮອບເງິນເດືອນ, ຕ້ອງໃສ່ເງິນເດືອນໃໝ່ເປັນສະກຸນໃໝ່) */
export type MovementFieldKey = 'department' | 'position' | 'branch' | 'salary' | 'employee_type' | 'contract_end' | 'currency';

/** ສະຖານະ — key ພາສາ, ສີ (.mv-status.is-*), ໄອຄອນ */
export const MOVEMENT_STATUSES: Record<number, { label: string; tone: string; icon: string }> = {
  [MV_PENDING]: { label: 'mvStatusPending', tone: 'is-pending', icon: 'fa-hourglass-half' },
  [MV_APPROVED]: { label: 'mvStatusScheduled', tone: 'is-scheduled', icon: 'fa-calendar-check' },
  [MV_APPLIED]: { label: 'mvStatusApplied', tone: 'is-applied', icon: 'fa-circle-check' },
  [MV_REJECTED]: { label: 'mvStatusRejected', tone: 'is-rejected', icon: 'fa-circle-xmark' },
  [MV_CANCELLED]: { label: 'mvStatusCancelled', tone: 'is-cancelled', icon: 'fa-ban' },
};

export type MovementChange = { field: MovementFieldKey; label: string; from: string | null; to: string | null };

export type Movement = {
  _uuid: number;
  employee_id: number;
  kind: number;
  kind_name: string;
  effective_date: string;
  fields: string;
  changes: MovementChange[];
  from_department_id: number | null;
  to_department_id: number | null;
  from_position_id: number | null;
  to_position_id: number | null;
  from_branch_id: number | null;
  to_branch_id: number | null;
  /** null = ບໍ່ມີສິດເບິ່ງເງິນເດືອນ ຫຼື ບໍ່ໄດ້ປ່ຽນ */
  from_salary: number | null;
  to_salary: number | null;
  /** ສະກຸນເງິນເດືອນ (null = ຕາມບໍລິສັດ / ບໍ່ມີສິດເບິ່ງເງິນເດືອນ) */
  from_currency_id: number | null;
  to_currency_id: number | null;
  from_employee_type_id: number | null;
  to_employee_type_id: number | null;
  from_contract_end: string | null;
  to_contract_end: string | null;
  decision_no: string | null;
  reason: string | null;
  original_name: string | null;
  has_file: boolean;
  status: number;
  review_note: string | null;
  reviewedAt: string | null;
  appliedAt: string | null;
  createdAt: string;
  created_by: string | null;
  reviewed_by: string | null;
  employee: {
    _uuid: number; emp_code: string; first_name: string; last_name: string | null; profile_url: string | null; work_status: number; branch_id: number | null;
    department: { _uuid: number; depart_name: string } | null; position: { _uuid: number; position_name: string } | null;
  } | null;
};

/** GET /movement/fetch */
export type MovementList = {
  data: Movement[];
  can_approve: boolean;
  my_employee_id: number | null;
  pending: number;
};

/** GET /movement/current/:id — ຂໍ້ມູນປັດຈຸບັນ (ຟອມສະເໜີ) */
export type MovementCurrent = {
  data: {
    _uuid: number; emp_code: string; first_name: string; last_name: string | null;
    department_id: number | null; position_id: number | null; branch_id: number | null; basic_salary: number | null;
    currency_id: number | null; employee_type_id: number | null; contract_end: string | null; contract_fixed_term: number; start_date: string | null;
  };
  /** ສະກຸນເງິນເດືອນປັດຈຸບັນຂອງຄົນນີ້ (ແກ້ຄ່າວ່າງເປັນຂອງບໍລິສັດແລ້ວ) — api ລຸ້ນເກົ່າບໍ່ສົ່ງ */
  currency?: PayCurrency;
  /** ມື້ທຳອິດຂອງຮອບເງິນເດືອນຖັດໄປ — ວັນມີຜົນທີ່ແນະນຳເມື່ອປ່ຽນສະກຸນ */
  next_cycle_start?: string;
  open: { _uuid: number; kind: number; kind_name: string; effective_date: string; status: number } | null;
  paid_period: string | null;
};

/** ປ່ຽນຢູ່ໄດ້: ລໍຖ້າອະນຸມັດ (ແກ້ / ອະນຸມັດ / ຍົກເລີກ), ລໍວັນມີຜົນ (ຍົກເລີກ) */
export const isOpen = (m: Pick<Movement, 'status'>) => m.status === MV_PENDING || m.status === MV_APPROVED;

/**
 * ບັນຊີນີ້ມີສິດອະນຸມັດການເຄື່ອນໄຫວບໍ (ຜູກພະນັກງານ + ຕິກສິດໃນຟອມຜູ້ໃຊ້) — ມີ = ແກ້ ພະແນກ / ຕຳແໜ່ງ / ສາຂາ / ເງິນເດືອນ
 * ໃນຟອມພະນັກງານໂດຍກົງໄດ້ (backend ກວດຄືກັນ)
 */
export const useCanApproveMovement = () => {
  const me = useMyEmployee();
  const inbox = useMyInbox(!!me);
  return !!me && !!inbox.approvals?.rights?.movement;
};
