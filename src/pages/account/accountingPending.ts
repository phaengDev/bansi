import { useSyncExternalStore } from 'react';
import { getApi } from '../../utils/configApi';
import { useIsAccounting } from './accountMenus';

/** ວຽກທີ່ HR ສົ່ງມາລໍຖ້າບັນຊີ (GET /accounting/pending) */
export type PendingPayroll = {
  _uuid: number;
  period: string;
  /** ຮອບຂອງໃບ (ວັນຕັດຮອບ) — null = ເດືອນປະຕິທິນ */
  start_date: string | null;
  end_date: string | null;
  employees: number;
  total_net: number;
  total_gross: number;
  total_tax: number;
  total_sso_employee: number;
  total_sso_employer: number;
  total_other_deduction: number;
  total_advance_deduction: number;
  submitted_by: string | null;
  submittedAt: string | null;
};
export type PendingAdvance = {
  _uuid: number;
  employee: string;
  employee_id: number;
  amount: number;
  installments: number;
  monthly_deduction: number;
  start_period: string;
  reason: string | null;
  approved_by: string | null;
  approvedAt: string | null;
};
export type PendingRepayment = {
  _uuid: number;
  advance_id: number;
  number: string | null;
  employee: string;
  amount: number;
  repay_date: string;
  note: string | null;
  /** ຍອດຄ້າງຂອງເງິນເບີກ (ຍັງບໍ່ນັບລາຍການນີ້) */
  left: number;
  recorded_by: string | null;
};
export type AccountingPending = {
  payrolls: PendingPayroll[];
  advances: PendingAdvance[];
  repayments: PendingRepayment[];
  counts: { payrolls: number; advances: number; repayments: number; total: number };
};

/**
 * store ກາງ — ໂຫຼດບ່ອນດຽວ ທຸກບ່ອນທີ່ໃຊ້ (ຕົວເລກເທິງໄອຄອນ, ຕ້ອງຕິດຕາມ, ກ່ອງໃນໜ້າ ບັນທຶກບັນຊີປະຈຳວັນ) ເຫັນພ້ອມກັນ.
 * ໂຫຼດທຸກນາທີ ຕອນມີຜູ້ໃຊ້, ຕອນກັບມາເບິ່ງແທັບ ແລະ ຫຼັງ refreshAccountingPending() (ຈ່າຍ / ຢືນຢັນ / ແຈ້ງເຕືອນໃໝ່)
 */
let state: AccountingPending | null = null;
const listeners = new Set<() => void>();
let timer: number | null = null;
let inflight: Promise<void> | null = null;

const load = () => {
  inflight ??= getApi('/accounting/pending')
    .then((res) => {
      // ຄຳຕອບທີ່ບໍ່ມີ counts (API ລຸ້ນເກົ່າ / ຜິດຮູບແບບ) = ບໍ່ມີຂໍ້ມູນ — ບໍ່ໃຫ້ desktop ລົ້ມ
      state = res.data?.counts ? res.data : null;
      listeners.forEach((notify) => notify());
    })
    .catch(() => undefined)
    .finally(() => {
      inflight = null;
    });
  return inflight;
};

const onVisible = () => {
  if (document.visibilityState === 'visible') void load();
};

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  if (listeners.size === 1) {
    void load();
    timer = window.setInterval(() => void load(), 60_000);
    document.addEventListener('visibilitychange', onVisible);
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      if (timer) window.clearInterval(timer);
      timer = null;
      document.removeEventListener('visibilitychange', onVisible);
    }
  };
};

/** ຫຼັງບັນຊີຈ່າຍ / ຢືນຢັນ / ສົ່ງຄືນ ຫຼື ມີແຈ້ງເຕືອນໃໝ່ — ໂຫຼດໃໝ່ທັນທີ */
export const refreshAccountingPending = () => {
  if (listeners.size) void load();
};

const noSubscribe = () => () => undefined;

/** ຜູ້ທີ່ບໍ່ແມ່ນບັນຊີ = null ສະເໝີ (ບໍ່ຖາມ API — ຈະໄດ້ 403) */
export const useAccountingPending = () => {
  const accounting = useIsAccounting();
  return useSyncExternalStore(accounting ? subscribe : noSubscribe, () => (accounting ? state : null));
};

/** ແທັບຂອງກ່ອງ "ລໍຖ້າບັນຊີ" */
export type DeskTab = 'payroll' | 'advance' | 'repay';

let deskRequest: { tab: DeskTab } | null = null;
const deskListeners = new Set<() => void>();
const deskSubscribe = (listener: () => void) => {
  deskListeners.add(listener);
  return () => {
    deskListeners.delete(listener);
  };
};

/** ກ່ອງເຫຼືອງໃນ desktop / ກົດແຈ້ງເຕືອນຂອງບັນຊີ (ref acct:*) → ເປີດໜ້າຕ່າງ "ລໍຖ້າບັນຊີ" (<AccountingDesk> ໃນ AccountShell) ທີ່ແທັບນັ້ນ */
export const openAccountingDesk = (tab: DeskTab) => {
  deskRequest = { tab };
  deskListeners.forEach((listener) => listener());
  refreshAccountingPending();
};

export const useAccountingDeskRequest = () => useSyncExternalStore(deskSubscribe, () => deskRequest);

/** ເປີດແລ້ວ — ລ້າງສະເພາະຄຳຂໍອັນດຽວກັນ */
export const clearAccountingDeskRequest = (done: { tab: DeskTab }) => {
  if (deskRequest !== done) return;
  deskRequest = null;
  deskListeners.forEach((listener) => listener());
};
