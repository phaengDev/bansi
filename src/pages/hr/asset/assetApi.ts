import { useCallback, useEffect, useRef, useState } from 'react';
import { getApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import type { PayCurrency } from '../payroll/payrollApi';

/**
 * ຊັບສິນ / ອຸປະກອນ ທີ່ເບີກໃຫ້ພະນັກງານ — api-bansi /asset/*. ລາຍການ = ຂອງທີ່ HR ເພີ່ມ + ທະບຽນຊັບສົມບັດຄົງທີ່ (ລະບົບສ້າງໃຫ້ເອງ);
 * HR ເບີກໃຫ້ → ພະນັກງານຢືນຢັນຮັບໃນ app; ພະນັກງານຂໍເບີກໃນ app → ຜູ້ມີສິດ (ຟອມຜູ້ໃຊ້ → ເບີກຊັບສິນ) ອະນຸມັດ → HR ເບີກໃຫ້.
 * ຮັບຄືນ: ສະພາບດີ / ເສຍຫາຍ / ເສຍ — ສອງອັນຫຼັງຫັກເງິນເດືອນໄດ້ (ແຖວ "ຫັກຄ່າຊັບສິນ" ໃນສະລິບ)
 */
export const ITEM_ACTIVE = 1;
export const ITEM_RETIRED = 2;
export const ISSUE_HOLDING = 1;
export const ISSUE_RETURNED = 2;
export const COND_GOOD = 1;
export const COND_DAMAGED = 2;
export const COND_LOST = 3;
export const REQ_PENDING = 1;
export const REQ_APPROVED = 2;
export const REQ_REJECTED = 3;
export const REQ_CANCELLED = 4;
export const REQ_FULFILLED = 5;

export type AssetCategory = 'it' | 'phone' | 'vehicle' | 'furniture' | 'uniform' | 'key' | 'tool' | 'other';

/** ປະເພດ — key ພາສາ, ໄອຄອນ, ສີ (.acc-tone) */
export const ASSET_CATEGORIES: { value: AssetCategory; label: string; icon: string; tone: string }[] = [
  { value: 'it', label: 'astCatIt', icon: 'fa-laptop', tone: 'sky' },
  { value: 'phone', label: 'astCatPhone', icon: 'fa-mobile-screen', tone: 'violet' },
  { value: 'vehicle', label: 'astCatVehicle', icon: 'fa-motorcycle', tone: 'coral' },
  { value: 'furniture', label: 'astCatFurniture', icon: 'fa-chair', tone: 'gold' },
  { value: 'uniform', label: 'astCatUniform', icon: 'fa-shirt', tone: 'emerald' },
  { value: 'key', label: 'astCatKey', icon: 'fa-key', tone: 'gold' },
  { value: 'tool', label: 'astCatTool', icon: 'fa-screwdriver-wrench', tone: 'slate' },
  { value: 'other', label: 'astCatOther', icon: 'fa-box', tone: 'blue' },
];
export const categoryOf = (value: string | null | undefined) => ASSET_CATEGORIES.find((c) => c.value === value) ?? ASSET_CATEGORIES[7];

/** ສະພາບຕອນຮັບຄືນ */
export const CONDITIONS: { value: number; label: string; icon: string; tone: string }[] = [
  { value: COND_GOOD, label: 'astCondGood', icon: 'fa-circle-check', tone: 'is-good' },
  { value: COND_DAMAGED, label: 'astCondDamaged', icon: 'fa-screwdriver-wrench', tone: 'is-damaged' },
  { value: COND_LOST, label: 'astCondLost', icon: 'fa-circle-question', tone: 'is-lost' },
];
export const conditionOf = (value: number | null | undefined) => CONDITIONS.find((c) => c.value === Number(value)) ?? null;

/** ສະຖານະຄຳຂໍ (.mv-status.is-* ຂອງໜ້າການເຄື່ອນໄຫວ) */
export const REQUEST_STATUSES: Record<number, { label: string; tone: string; icon: string }> = {
  [REQ_PENDING]: { label: 'mvStatusPending', tone: 'is-pending', icon: 'fa-hourglass-half' },
  [REQ_APPROVED]: { label: 'astReqToIssue', tone: 'is-scheduled', icon: 'fa-box-open' },
  [REQ_FULFILLED]: { label: 'astReqFulfilled', tone: 'is-applied', icon: 'fa-circle-check' },
  [REQ_REJECTED]: { label: 'mvStatusRejected', tone: 'is-rejected', icon: 'fa-circle-xmark' },
  [REQ_CANCELLED]: { label: 'mvStatusCancelled', tone: 'is-cancelled', icon: 'fa-ban' },
};

export type AssetPerson = {
  _uuid: number;
  emp_code: string;
  name: string;
  profile_url: string | null;
  department: string | null;
  position: string | null;
  working: boolean;
};

export type AssetItem = {
  _uuid: number;
  code: string | null;
  name: string;
  category: AssetCategory;
  category_name: string;
  serial_no: string | null;
  quantity: number;
  unit: string | null;
  value: number;
  purchase_date: string | null;
  fixed_asset_id: number | null;
  /** ມາຈາກທະບຽນຊັບສົມບັດຄົງທີ່ (ລະຫັດ / ຊື່ / ເລກເຄື່ອງ / ລາຄາ ແກ້ຢູ່ທະບຽນ) */
  from_register: boolean;
  note: string | null;
  status: number;
};

export type AssetHolder = { issue_id: number; qty: number; issued_date: string; received: boolean; employee: AssetPerson | null };

export type AssetRow = AssetItem & {
  held: number;
  lost: number;
  available: number;
  holders: AssetHolder[];
};

export type AssetList = {
  data: AssetRow[];
  categories: { code: AssetCategory; name: string }[];
  setting: { handover_form: boolean };
  can_approve: boolean;
  self_employee_id: number | null;
  pending_requests: number;
  approved_requests: number;
};

export type AssetIssue = {
  _uuid: number;
  item: AssetItem | null;
  employee: AssetPerson | null;
  qty: number;
  issued_date: string;
  issue_note: string | null;
  issued_by: string | null;
  /** ພະນັກງານກົດຢືນຢັນຮັບໃນ app */
  received_at: string | null;
  status: number;
  returned_date: string | null;
  return_condition: number | null;
  condition_name: string | null;
  return_note: string | null;
  returned_by: string | null;
  /** null = ບໍ່ມີສິດເບິ່ງເງິນເດືອນ */
  deduction: number | null;
  has_deduction: boolean;
  deduct_period: string | null;
  /** ເດືອນທີ່ຫັກສົ່ງ / ຈ່າຍແລ້ວ */
  deducted: boolean;
  currency: PayCurrency;
  request_id: number | null;
  createdAt: string;
};

export type AssetRequest = {
  _uuid: number;
  employee: AssetPerson | null;
  category: AssetCategory;
  category_name: string;
  title: string;
  qty: number;
  reason: string | null;
  needed_date: string | null;
  status: number;
  status_name: string;
  reviewer: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  issue_id: number | null;
  createdAt: string;
};

export type ReturnInfo = {
  currency: PayCurrency;
  default_period: string;
  resign_last_day: string | null;
  value: number;
  can_see_money: boolean;
};

export const idOf = (id: number) => btoa(String(id));

/** "ຫວ່າງ 3/5 ອັນ" ແລະ ສີ */
export const availabilityOf = (row: Pick<AssetRow, 'available' | 'quantity' | 'status' | 'lost' | 'held'>) => {
  if (row.status !== ITEM_ACTIVE) return { key: 'retired', label: 'astRetired', icon: 'fa-box-archive' };
  if (row.available > 0) return { key: 'free', label: 'astAvailable', icon: 'fa-circle-check' };
  if (row.held > 0) return { key: 'out', label: 'astAllOut', icon: 'fa-user-check' };
  return { key: 'lost', label: 'astCondLost', icon: 'fa-circle-question' };
};

/** ໂຫຼດຂໍ້ມູນຈາກ path (ຄຳຕອບເກົ່າທີ່ມາຊ້າ ບໍ່ທັບອັນໃໝ່); path null = ບໍ່ໂຫຼດ */
const useLoad = <T,>(path: string | null, pick: (data: any) => T) => {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const reload = useCallback(async () => {
    if (!path) return;
    const request = ++latest.current;
    try {
      setLoading(true);
      const res = await getApi(path);
      if (request === latest.current) setData(pickRef.current(res.data));
    } catch (error) {
      if (request === latest.current) Notific.error(getErrorMessage(error));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, loading, reload };
};

/** ລາຍການ + ຜູ້ຖື + ຕັ້ງຄ່າ */
export const useAssets = (enabled = true) => useLoad<AssetList>(enabled ? '/asset/fetch' : null, (d) => d);

/** ປະຫວັດການເບີກ (ຂອງຄົນດຽວ / ລາຍການດຽວ / ທັງໝົດ) */
export const useAssetIssues = (query: { employee_id?: number | null; item_id?: number | null; status?: number } = {}, enabled = true) => {
  const params = new URLSearchParams();
  if (query.employee_id) params.set('employee_id', String(query.employee_id));
  if (query.item_id) params.set('item_id', String(query.item_id));
  if (query.status) params.set('status', String(query.status));
  const qs = params.toString();
  return useLoad<AssetIssue[]>(enabled ? `/asset/issues${qs ? `?${qs}` : ''}` : null, (d) => d.data ?? []);
};

/** ຄຳຂໍເບີກ */
export const useAssetRequests = (enabled = true) => useLoad<AssetRequest[]>(enabled ? '/asset/requests' : null, (d) => d.data ?? []);
