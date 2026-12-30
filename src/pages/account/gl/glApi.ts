import moment from 'moment';
import { formatNumber } from '../../../utils/configApi';

/**
 * ສ່ວນກາງຂອງລະບົບບັນຊີຄູ່ (GL) ໃນໜ້າເວັບ — ຊະນິດຂໍ້ມູນ, ກຸ່ມ/ໝວດຍ່ອຍ ຂອງຜັງບັນຊີ ແລະ ການຄິດຍອດ.
 * backend: controllers/bansi/chartAccountController.ts, journalController.ts (ຕາຕະລາງຈາກ sql/create_gl_accounting.sql)
 */

export const DEBIT = 1;
export const CREDIT = 2;

export type ChartAccount = {
  _uuid: number;
  account_code: string;
  name_la: string;
  name_en?: string | null;
  name_cn?: string | null;
  parent_id: number | null;
  account_group: number;
  account_type: string;
  normal_side: number;
  is_postable: number;
  currency_id?: number | null;
  is_system: number;
  description?: string | null;
  status: number;
  /** ຍອດສະສົມທັງໝົດ (LAK) ຈາກ /chart-account/fetch */
  debit?: number;
  credit?: number;
  lines?: number;
  /** ບົດບາດຂອງລະບົບທີ່ຜູກກັບບັນຊີນີ້ */
  roles?: string[];
};

export type JournalLine = {
  _uuid: number;
  line_no: number;
  account_id: number;
  description?: string | null;
  debit: string | number;
  credit: string | number;
  currency_id?: number | null;
  amount_currency: string | number;
  exchange_rate: string | number;
  treasury_account_id?: number | null;
  account?: Pick<ChartAccount, '_uuid' | 'account_code' | 'name_la' | 'name_en' | 'name_cn' | 'account_group'>;
};

export type JournalEntry = {
  _uuid: number;
  entry_number: string;
  entry_date: string;
  source_type: string;
  source_id?: string | null;
  reference?: string | null;
  description?: string | null;
  total_debit: string | number;
  total_credit: string | number;
  reversal_of?: number | null;
  reversed_by?: number | null;
  createdAt: string;
  user?: { user_uuid: number; user_name: string } | null;
  lines: JournalLine[];
};

export type Balance = { account_id: number; opening: number; debit: number; credit: number; closing: number };

/**
 * ໝວດໃນປື້ນບັນຊີ (ເລກທຳອິດຂອງລະຫັດ, ຜັງມາດຕະຖານລາວ 7 ໝວດ) → ກຸ່ມທີ່ແນະນຳ — ຕ້ອງກົງກັບ CLASS_GROUP ຂອງ backend.
 * ໝວດ 5 (ບັນຊີພົວພັນ, ລໍຖ້າສະສາງ) ປົນກຸ່ມກັນ ຈຶ່ງບໍ່ມີ: ເລືອກເອງ
 */
export const CLASS_GROUP: Record<string, number> = { '1': 1, '2': 1, '3': 3, '4': 2, '6': 5, '7': 4 };
export const MIXED_CLASS = '5';

/** ກຸ່ມ 5 ປະເພດ — ເກັບແຍກຈາກລະຫັດ (account_group), ໃຊ້ຈັດແຖວໃນໃບລາຍງານ */
export const GROUPS = [
  { value: 1, label: 'glGroupAsset', icon: 'fa-building-columns', tone: 'is-sky', side: DEBIT },
  { value: 2, label: 'glGroupLiability', icon: 'fa-file-invoice-dollar', tone: 'is-coral', side: CREDIT },
  { value: 3, label: 'glGroupEquity', icon: 'fa-landmark', tone: 'is-violet', side: CREDIT },
  { value: 4, label: 'glGroupRevenue', icon: 'fa-arrow-trend-up', tone: 'is-emerald', side: CREDIT },
  { value: 5, label: 'glGroupExpense', icon: 'fa-arrow-trend-down', tone: 'is-gold', side: DEBIT },
] as const;
export const groupOf = (value: number) => GROUPS.find((g) => g.value === Number(value)) ?? GROUPS[0];

/** ໝວດຍ່ອຍ (account_type) ຂອງແຕ່ລະກຸ່ມ — ໃຊ້ຈັດແຖວໃນໃບລາຍງານ; ຕ້ອງກົງກັບ TYPES_BY_GROUP ຂອງ backend */
export const ACCOUNT_TYPES: Record<number, { value: string; label: string }[]> = {
  1: [
    { value: 'CASH', label: 'glTypeCash' },
    { value: 'RECEIVABLE', label: 'glTypeReceivable' },
    { value: 'CURRENT_ASSET', label: 'glTypeCurrentAsset' },
    { value: 'FIXED_ASSET', label: 'glTypeFixedAsset' },
    { value: 'NONCURRENT_ASSET', label: 'glTypeNoncurrentAsset' },
  ],
  2: [
    { value: 'PAYABLE', label: 'glTypePayable' },
    { value: 'CURRENT_LIABILITY', label: 'glTypeCurrentLiability' },
    { value: 'NONCURRENT_LIABILITY', label: 'glTypeNoncurrentLiability' },
  ],
  3: [{ value: 'EQUITY', label: 'glTypeEquity' }],
  4: [
    { value: 'REVENUE', label: 'glTypeRevenue' },
    { value: 'OTHER_INCOME', label: 'glTypeOtherIncome' },
  ],
  5: [
    { value: 'COST_OF_SALES', label: 'glTypeCostOfSales' },
    { value: 'EXPENSE', label: 'glTypeExpense' },
    { value: 'OTHER_EXPENSE', label: 'glTypeOtherExpense' },
    { value: 'TAX_EXPENSE', label: 'glTypeTaxExpense' },
  ],
};
export const typeLabelOf = (group: number, type: string) =>
  ACCOUNT_TYPES[Number(group)]?.find((x) => x.value === type)?.label ?? type;

/** ບົດບາດຂອງລະບົບ (tbl_gl_mapping ROLE) — ຕ້ອງກົງກັບ ROLES ຂອງ backend */
export const ROLES = [
  { key: 'DEFAULT_CASH', label: 'glRoleDefaultCash', hint: 'glRoleDefaultCashHint', groups: [1] },
  { key: 'DEFAULT_BANK', label: 'glRoleDefaultBank', hint: 'glRoleDefaultBankHint', groups: [1] },
  { key: 'AR', label: 'glRoleAr', hint: 'glRoleArHint', groups: [1] },
  { key: 'AP', label: 'glRoleAp', hint: 'glRoleApHint', groups: [2] },
  { key: 'DEFAULT_REVENUE', label: 'glRoleDefaultRevenue', hint: 'glRoleDefaultRevenueHint', groups: [4] },
  { key: 'DEFAULT_EXPENSE', label: 'glRoleDefaultExpense', hint: 'glRoleDefaultExpenseHint', groups: [5] },
  { key: 'VAT_OUTPUT', label: 'glRoleVatOutput', hint: 'glRoleVatOutputHint', groups: [2] },
  { key: 'VAT_INPUT', label: 'glRoleVatInput', hint: 'glRoleVatInputHint', groups: [1] },
  { key: 'OPENING_EQUITY', label: 'glRoleOpeningEquity', hint: 'glRoleOpeningEquityHint', groups: [3] },
  { key: 'RETAINED_EARNINGS', label: 'glRoleRetainedEarnings', hint: 'glRoleRetainedEarningsHint', groups: [3] },
  { key: 'FX_GAIN', label: 'glRoleFxGain', hint: 'glRoleFxGainHint', groups: [4] },
  { key: 'FX_LOSS', label: 'glRoleFxLoss', hint: 'glRoleFxLossHint', groups: [5] },
  { key: 'SALARY_EXPENSE', label: 'glRoleSalaryExpense', hint: 'glRoleSalaryExpenseHint', groups: [5] },
  { key: 'SALARY_PAYABLE', label: 'glRoleSalaryPayable', hint: 'glRoleSalaryPayableHint', groups: [2] },
  { key: 'SSO_EXPENSE', label: 'glRoleSsoExpense', hint: 'glRoleSsoExpenseHint', groups: [5] },
  { key: 'SSO_PAYABLE', label: 'glRoleSsoPayable', hint: 'glRoleSsoPayableHint', groups: [2] },
  { key: 'PIT_PAYABLE', label: 'glRolePitPayable', hint: 'glRolePitPayableHint', groups: [2] },
  { key: 'PAYROLL_DEDUCTION', label: 'glRolePayrollDeduction', hint: 'glRolePayrollDeductionHint', groups: [1, 2] },
  { key: 'EMPLOYEE_ADVANCE', label: 'glRoleEmployeeAdvance', hint: 'glRoleEmployeeAdvanceHint', groups: [1] },
  { key: 'ACCUM_DEPRECIATION', label: 'glRoleAccumDepreciation', hint: 'glRoleAccumDepreciationHint', groups: [1] },
  { key: 'DEPRECIATION_EXPENSE', label: 'glRoleDepreciationExpense', hint: 'glRoleDepreciationExpenseHint', groups: [5] },
  { key: 'ASSET_DISPOSAL_LOSS', label: 'glRoleAssetDisposalLoss', hint: 'glRoleAssetDisposalLossHint', groups: [5] },
  { key: 'INCOME_TAX_EXPENSE', label: 'glRoleIncomeTaxExpense', hint: 'glRoleIncomeTaxExpenseHint', groups: [5] },
  { key: 'PROFIT_TAX_PAYABLE', label: 'glRoleProfitTaxPayable', hint: 'glRoleProfitTaxPayableHint', groups: [2] },
  { key: 'WHT_PAYABLE', label: 'glRoleWhtPayable', hint: 'glRoleWhtPayableHint', groups: [2] },
  { key: 'LOAN_PAYABLE', label: 'glRoleLoanPayable', hint: 'glRoleLoanPayableHint', groups: [2] },
  { key: 'LOAN_RECEIVABLE', label: 'glRoleLoanReceivable', hint: 'glRoleLoanReceivableHint', groups: [1] },
  { key: 'INTEREST_EXPENSE', label: 'glRoleInterestExpense', hint: 'glRoleInterestExpenseHint', groups: [5] },
  { key: 'INTEREST_INCOME', label: 'glRoleInterestIncome', hint: 'glRoleInterestIncomeHint', groups: [4] },
  { key: 'INTEREST_PAYABLE', label: 'glRoleInterestPayable', hint: 'glRoleInterestPayableHint', groups: [2] },
  { key: 'INTEREST_RECEIVABLE', label: 'glRoleInterestReceivable', hint: 'glRoleInterestReceivableHint', groups: [1] },
  { key: 'LOAN_FEE_EXPENSE', label: 'glRoleLoanFeeExpense', hint: 'glRoleLoanFeeExpenseHint', groups: [5] },
  { key: 'LOAN_FEE_INCOME', label: 'glRoleLoanFeeIncome', hint: 'glRoleLoanFeeIncomeHint', groups: [4] },
  // ລະບົບສິນເຊື່ອ
  { key: 'CREDIT_FEE_INCOME', label: 'glRoleCreditFeeIncome', hint: 'glRoleCreditFeeIncomeHint', groups: [4] },
  { key: 'CREDIT_PENALTY_INCOME', label: 'glRoleCreditPenaltyIncome', hint: 'glRoleCreditPenaltyIncomeHint', groups: [4] },
  { key: 'LOAN_RECOVERY_INCOME', label: 'glRoleLoanRecoveryIncome', hint: 'glRoleLoanRecoveryIncomeHint', groups: [4] },
  { key: 'LOAN_PROVISION_EXPENSE', label: 'glRoleLoanProvisionExpense', hint: 'glRoleLoanProvisionExpenseHint', groups: [5] },
  { key: 'LOAN_ALLOWANCE', label: 'glRoleLoanAllowance', hint: 'glRoleLoanAllowanceHint', groups: [1] },
] as const;
export const roleLabelOf = (key: string) => ROLES.find((r) => r.key === key)?.label ?? key;

/** ປະເພດເອກະສານຕົ້ນທາງຂອງໃບບັນທຶກ */
export const SOURCES: Record<string, { label: string; icon: string; tone: string }> = {
  MANUAL: { label: 'glSourceManual', icon: 'fa-pen-nib', tone: 'is-violet' },
  INCOME: { label: 'glSourceIncome', icon: 'fa-arrow-trend-up', tone: 'is-emerald' },
  EXPENSE: { label: 'glSourceExpense', icon: 'fa-arrow-trend-down', tone: 'is-coral' },
  TRANSFER: { label: 'glSourceTransfer', icon: 'fa-right-left', tone: 'is-sky' },
  OPENING: { label: 'glSourceOpening', icon: 'fa-flag-checkered', tone: 'is-gold' },
  CLOSING: { label: 'glSourceClosing', icon: 'fa-lock', tone: 'is-slate' },
  AR_INVOICE: { label: 'arInvoice', icon: 'fa-file-invoice-dollar', tone: 'is-emerald' },
  AR_RECEIPT: { label: 'arReceipt', icon: 'fa-hand-holding-dollar', tone: 'is-emerald' },
  AP_BILL: { label: 'apBill', icon: 'fa-file-lines', tone: 'is-coral' },
  AP_PAYMENT: { label: 'apPayment', icon: 'fa-money-bill-transfer', tone: 'is-coral' },
  PAYROLL: { label: 'glSourcePayroll', icon: 'fa-money-check-dollar', tone: 'is-violet' },
  PAYROLL_ACCRUAL: { label: 'glSourcePayrollAccrual', icon: 'fa-calendar-check', tone: 'is-violet' },
  ADVANCE: { label: 'glSourceAdvance', icon: 'fa-hand-holding-dollar', tone: 'is-violet' },
  ADVANCE_REPAY: { label: 'glSourceAdvanceRepay', icon: 'fa-money-bill-wave', tone: 'is-violet' },
  BUDGET_PAY: { label: 'glSourceBudgetPay', icon: 'fa-file-invoice-dollar', tone: 'is-violet' },
  BUDGET_SETTLE: { label: 'glSourceBudgetSettle', icon: 'fa-receipt', tone: 'is-violet' },
  DEPRECIATION: { label: 'glSourceDepreciation', icon: 'fa-chart-line', tone: 'is-gold' },
  ASSET_OPENING: { label: 'glSourceAssetOpening', icon: 'fa-building', tone: 'is-gold' },
  ASSET_DISPOSAL: { label: 'glSourceAssetDisposal', icon: 'fa-building-circle-xmark', tone: 'is-gold' },
  FX_REVAL: { label: 'glSourceFxReval', icon: 'fa-arrow-right-arrow-left', tone: 'is-sky' },
  TREASURY_RECLASS: { label: 'glSourceTreasuryReclass', icon: 'fa-folder-tree', tone: 'is-sky' },
  PROFIT_TAX: { label: 'glSourceProfitTax', icon: 'fa-percent', tone: 'is-slate' },
  WHT: { label: 'glSourceWht', icon: 'fa-hand-holding-dollar', tone: 'is-slate' },
  TAX_PAYMENT: { label: 'closeTaxPayment', icon: 'fa-building-columns', tone: 'is-slate' },
  LOAN_START: { label: 'glSourceLoanStart', icon: 'fa-sack-dollar', tone: 'is-coral' },
  LOAN_PAYMENT: { label: 'glSourceLoanPayment', icon: 'fa-money-bill-transfer', tone: 'is-coral' },
  LOAN_ACCRUAL: { label: 'glSourceLoanAccrual', icon: 'fa-percent', tone: 'is-coral' },
  LOAN_ACCRUAL_REV: { label: 'glSourceLoanAccrualRev', icon: 'fa-rotate-left', tone: 'is-coral' },
  LOAN_PROVISION: { label: 'glSourceLoanProvision', icon: 'fa-layer-group', tone: 'is-coral' },
  LOAN_WRITEOFF: { label: 'glSourceLoanWriteoff', icon: 'fa-skull-crossbones', tone: 'is-coral' },
  LOAN_RESTRUCTURE: { label: 'glSourceLoanRestructure', icon: 'fa-shuffle', tone: 'is-coral' },
};
export const sourceOf = (type: string) => SOURCES[type] ?? { label: type, icon: 'fa-file', tone: 'is-slate' };

/** API ຕອບ 503 notReady = ຍັງບໍ່ໄດ້ແລ່ນ sql/create_gl_accounting.sql */
export const isNotReady = (error: any) => error?.response?.status === 503 && !!error?.response?.data?.notReady;

/** ຍອດຕາມຝັ່ງປົກກະຕິ: ບັນຊີຝັ່ງໜີ້ = ໜີ້ − ມີ, ຝັ່ງມີ = ມີ − ໜີ້ (ບວກ = ປົກກະຕິ) */
export const naturalOf = (side: number, debitMinusCredit: number) =>
  Number(side) === CREDIT ? -debitMinusCredit : debitMinusCredit;

/** ຊ່ວງວັນທີຕັ້ງຕົ້ນຂອງປຶ້ມບັນຊີໃຫຍ່: ຕົ້ນປີ → ມື້ນີ້ */
export const defaultLedgerRange = (): [Date, Date] => [moment().startOf('year').toDate(), moment().toDate()];

/** ຕົວເລກແບບບັນຊີ — ລົບຢູ່ໃນວົງເລັບ; 0 = ຂີດ */
export const money = (value: number) => {
  const n = Math.round((Number(value) || 0) * 100) / 100;
  if (!n) return '–';
  return n < 0 ? `(${formatNumber(-n)})` : formatNumber(n);
};

export type TreeNode = ChartAccount & { depth: number; children: TreeNode[] };

/** ສ້າງຕົ້ນໄມ້ຕາມ parent_id (ລຽງຕາມລະຫັດ) — ບັນຊີທີ່ແມ່ຫາຍ ຂຶ້ນເປັນຮາກ */
export const buildTree = (accounts: ChartAccount[]) => {
  const byId = new Map<number, TreeNode>();
  accounts.forEach((a) => byId.set(a._uuid, { ...a, depth: 0, children: [] }));
  const roots: TreeNode[] = [];
  byId.forEach((node) => {
    const parent = node.parent_id ? byId.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  const sort = (list: TreeNode[], depth: number) => {
    list.sort((a, b) => a.account_code.localeCompare(b.account_code, undefined, { numeric: true }));
    list.forEach((n) => {
      n.depth = depth;
      sort(n.children, depth + 1);
    });
  };
  sort(roots, 0);
  return roots;
};

/** ລາຍການແບນຕາມລຳດັບຕົ້ນໄມ້ (ພໍ່ກ່ອນລູກ) */
export const flatten = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap((n) => [n, ...flatten(n.children)]);

/**
 * ລວມຍອດຂຶ້ນຫາບັນຊີຫົວ — value(account) = ໜີ້ − ມີ ຂອງບັນຊີນັ້ນເອງ;
 * ຄືນ Map id → ໜີ້ − ມີ ລວມທັງລູກຫຼານ
 */
export const rollup = (roots: TreeNode[], value: (a: ChartAccount) => number) => {
  const totals = new Map<number, number>();
  const walk = (node: TreeNode): number => {
    const sum = value(node) + node.children.reduce((n, c) => n + walk(c), 0);
    totals.set(node._uuid, sum);
    return sum;
  };
  roots.forEach(walk);
  return totals;
};

/** ຂໍ້ຄວາມບັນຊີສັ້ນ: "1110 · ເງິນສົດ" */
export const accountText = (a: { account_code: string } & Record<string, any>, name: string) => `${a.account_code} · ${name}`;
