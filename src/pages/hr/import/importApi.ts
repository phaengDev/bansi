import type { Employee } from '../hrApi';

/** POST /employee/import/check — ຜົນກວດທຸກແຖວ (ບໍ່ບັນທຶກ) */
export type ImportCheck = {
  total: number;
  valid: number;
  /** id null + created = "ລໍຈັດພະແນກ" ທີ່ຈະສ້າງໃຫ້ຕອນບັນທຶກ */
  department: { id: number | null; name: string; created: boolean };
  /** null = ແພັກເກດບໍ່ຈຳກັດຈຳນວນພະນັກງານ */
  seats: { max: number; used: number; left: number } | null;
  plan_error: string | null;
  rows: { row: number; first_name: string; last_name: string | null; phone: string; errors: string[] }[];
};
/** POST /employee/import */
export type ImportDone = { created: number; skipped: number; ids: number[]; department: { id: number; name: string; created: boolean } };
/** PUT /employee/bulk */
export type BulkResult = { updated: number; unchanged: number; skipped: { id: number; name: string; reason: string }[]; missing: number };

export type BulkField = 'department_id' | 'position_id' | 'branch_id' | 'scan_any_branch' | 'shift_id' | 'attendance_mode'
  | 'reports_to_id' | 'employee_type_id' | 'start_date' | 'bank_id' | 'wage_type';

/**
 * ຊ່ອງທີ່ຕັ້ງຫຼາຍຄົນພ້ອມກັນໄດ້ (ຄືກັບ BULK_FIELDS ຂອງ API) — locked = ສະເພາະຜູ້ມີສິດອະນຸມັດການເຄື່ອນໄຫວ,
 * feature = ສະແດງເມື່ອບໍລິສັດເປີດໃຊ້ສາຂາ / ກະ. ສ່ວນອື່ນ (ເງິນເດືອນ, ສະກຸນເງິນ, ເລກບັດ, ສັນຍາ…) ແກ້ທີລະຄົນໃນຟອມ
 */
export const BULK_FIELDS: { key: BulkField; label: string; icon: string; locked?: boolean; feature?: 'branches' | 'shifts' }[] = [
  { key: 'department_id', label: 'hrDepartment', icon: 'fa-sitemap', locked: true },
  { key: 'position_id', label: 'hrPosition', icon: 'fa-id-badge', locked: true },
  { key: 'branch_id', label: 'hrBranch', icon: 'fa-store', locked: true, feature: 'branches' },
  { key: 'scan_any_branch', label: 'hrScanAnyBranch', icon: 'fa-location-dot', feature: 'branches' },
  { key: 'shift_id', label: 'hrFixedShift', icon: 'fa-clock', feature: 'shifts' },
  { key: 'attendance_mode', label: 'amField', icon: 'fa-fingerprint' },
  { key: 'reports_to_id', label: 'hrReportsTo', icon: 'fa-user-tie' },
  { key: 'employee_type_id', label: 'hrEmployeeType', icon: 'fa-tags' },
  { key: 'start_date', label: 'hrStartDate', icon: 'fa-calendar-check' },
  { key: 'bank_id', label: 'hrBank', icon: 'fa-building-columns' },
  { key: 'wage_type', label: 'hrWageType', icon: 'fa-money-bill-wave' },
];

/** ຄ່າປັດຈຸບັນຂອງຄົນນີ້ (ທຽບວ່າຈະປ່ຽນບໍ) */
export const currentValue = (row: Employee, field: BulkField): string => {
  const value = (row as unknown as Record<string, unknown>)[field];
  if (field === 'scan_any_branch' || field === 'attendance_mode') return String(Number(value) || 0);
  if (field === 'wage_type') return String(Number(value) || 1);
  return value === null || value === undefined ? '' : String(value);
};
