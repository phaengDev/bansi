/* eslint-disable react-refresh/only-export-components -- ທະບຽນໜ້າຂອງໜ້າຕ່າງ (lazy): ບໍ່ມີ component ຂອງຕົນເອງໃຫ້ fast refresh */
import { lazy, type ReactNode } from 'react';
import AppPage from '../../components/Elements/AppPage';
import { MY_BUDGET_MENU, MY_CHAT_MENU, MY_INBOX_MENU, MY_MONEY_MENU, MY_PAY_MENU, MY_TASKS_MENU, MY_TEAM_MENU, MY_WORK_MENU } from './config/SidebarPopup';
import type { ShortcutId } from './DesktopShared';

/**
 * ໜ້າຂອງແຕ່ລະໜ້າຕ່າງ — ແຕ່ລະອັນເປັນໄຟລ໌ແຍກ ໂຫຼດເມື່ອເປີດເທື່ອທຳອິດ: desktop ຂຶ້ນໄວ ບໍ່ຕ້ອງລໍໂຄດຂອງທຸກໂມດູນ.
 * preloadWindows ໂຫຼດໄຟລ໌ຂອງເມນູທີ່ຜູ້ໃຊ້ມີ ລ່ວງໜ້າຕອນ desktop ວ່າງ — ເປີດເທື່ອທຳອິດກໍ່ບໍ່ຕ້ອງລໍ
 */
const LOADERS: Partial<Record<ShortcutId, () => Promise<unknown>>> = {};
const page = <M,>(ids: ShortcutId[], load: () => Promise<M>) => {
  for (const id of ids) LOADERS[id] = load;
  return load;
};

const journal = page(['journal'], () => import('./journal/JournalPage'));
const generalLedger = page(['generalLedger'], () => import('./gl/GeneralLedgerPage'));
const cashBank = page(['cashBank'], () => import('./ledger/TreasuryAccountPage'));
const statements = page(['financialStatements'], () => import('./statements/FinancialStatementsPage'));
const chart = page(['chartOfAccounts'], () => import('./gl/ChartOfAccountsPage'));
const trialBalance = page(['trialBalance'], () => import('./gl/TrialBalancePage'));
const arap = page(['receivables', 'payables'], () => import('./arap/ArApWindow'));
const budget = page(['budget'], () => import('./budget/BudgetWindow'));
const fixedAssets = page(['fixedAssets'], () => import('./assets/FixedAssetWindow'));
const closing = page(['closing'], () => import('./closing/ClosingWindow'));
const loans = page(['loans'], () => import('./loans/LoanWindow'));
const creditOverview = page(['creditOverview'], () => import('../credit/CreditOverview'));
const creditCustomers = page(['creditCustomers'], () => import('../credit/CreditCustomersWindow'));
const creditContracts = page(['creditContracts', 'creditApplications'], () => import('../credit/CreditContractsWindow'));
const collections = page(['creditCollections'], () => import('../credit/CollectionsPage'));
const classification = page(['creditClassification'], () => import('../credit/ClassificationPage'));
const creditReports = page(['creditReports'], () => import('../credit/CreditReportsWindow'));
const creditSettings = page(['creditSettings'], () => import('../credit/CreditSettingsWindow'));
const crmQuotes = page(['crmQuotes'], () => import('../crm/QuotesWindow'));
const employees = page(['employees'], () => import('../hr/EmployeePage'));
const movements = page(['movements'], () => import('../hr/movement/MovementPage'));
const resignations = page(['resignations'], () => import('../hr/resignation/ResignationPage'));
const assets = page(['assets'], () => import('../hr/asset/AssetPage'));
const budgetRequests = page(['budgetRequests'], () => import('../hr/budget/BudgetRequestPage'));
const appraisals = page(['appraisals'], () => import('../hr/appraisal/AppraisalPage'));
const meetings = page(['meetings'], () => import('../hr/meeting/MeetingPage'));
const tasks = page(['tasks'], () => import('../hr/task/TaskPage'));
const hr = page(['hr'], () => import('../hr/HrWindow'));
const attendance = page(['attendance'], () => import('../hr/attendance/AttendanceWindow'));
const payroll = page(['payroll'], () => import('../hr/payroll/PayrollWindow'));
const my = page(['myWork', 'myPay', 'myMoney', 'myBudget', 'myTasks', 'myTeam', 'myChat', 'myInbox'], () => import('../me/MyWindow'));
const platform = page(['platform'], () => import('../platform/PlatformWindow'));
const calendar = page(['calendar'], () => import('../calendar'));
const settings = page(['settings'], () => import('./setting/AccountSettingPage'));

const JournalPage = lazy(journal);
const GeneralLedgerPage = lazy(generalLedger);
const TreasuryAccountPage = lazy(cashBank);
const FinancialStatementsPage = lazy(statements);
const ChartOfAccountsPage = lazy(chart);
const TrialBalancePage = lazy(trialBalance);
const ArApWindow = lazy(arap);
const BudgetWindow = lazy(budget);
const FixedAssetWindow = lazy(fixedAssets);
const ClosingWindow = lazy(closing);
const LoanWindow = lazy(loans);
const CreditOverview = lazy(creditOverview);
const CreditCustomersWindow = lazy(creditCustomers);
const CreditContractsWindow = lazy(creditContracts);
const CreditApplicationsWindow = lazy(() => creditContracts().then((m) => ({ default: m.CreditApplicationsWindow })));
const CollectionsPage = lazy(collections);
const ClassificationPage = lazy(classification);
const CreditReportsWindow = lazy(creditReports);
const CreditSettingsWindow = lazy(creditSettings);
const QuotesWindow = lazy(crmQuotes);
const EmployeePage = lazy(employees);
const MovementPage = lazy(movements);
const ResignationPage = lazy(resignations);
const AssetPage = lazy(assets);
const BudgetRequestPage = lazy(budgetRequests);
const AppraisalPage = lazy(appraisals);
const MeetingPage = lazy(meetings);
const TaskPage = lazy(tasks);
const HrWindow = lazy(hr);
const AttendanceWindow = lazy(attendance);
const PayrollWindow = lazy(payroll);
const MyWindow = lazy(my);
const PlatformWindow = lazy(platform);
const CalendarPage = lazy(calendar);
const AccountSettingPage = lazy(settings);

/**
 * ໂມດູນທີ່ມີໜ້າແທ້ແລ້ວ — ອັນທີ່ບໍ່ມີໃນນີ້ຂຶ້ນ <AccountModule> (ກຳລັງພັດທະນາ). ຊື່ ແລະ ຄຳອະທິບາຍຢູ່ຫົວ
 * <AppWindow> ແລ້ວ ຈຶ່ງເຊື່ອງຫົວຂອງ <AppPage>.
 */
export const MODULE_PAGES: Partial<Record<ShortcutId, ReactNode>> = {
  journal: <JournalPage />,
  generalLedger: <GeneralLedgerPage />,
  cashBank: <AppPage showHeader={false}><TreasuryAccountPage /></AppPage>,
  financialStatements: <FinancialStatementsPage />,
  chartOfAccounts: <ChartOfAccountsPage />,
  trialBalance: <TrialBalancePage />,
  receivables: <ArApWindow kind={1} />,
  payables: <ArApWindow kind={2} />,
  budget: <BudgetWindow />,
  fixedAssets: <FixedAssetWindow />,
  closing: <ClosingWindow />,
  loans: <LoanWindow />,
  creditOverview: <AppPage showHeader={false}><CreditOverview /></AppPage>,
  creditCustomers: <CreditCustomersWindow />,
  creditApplications: <CreditApplicationsWindow />,
  creditContracts: <CreditContractsWindow />,
  creditCollections: <AppPage showHeader={false}><CollectionsPage /></AppPage>,
  creditClassification: <AppPage showHeader={false}><ClassificationPage /></AppPage>,
  creditReports: <CreditReportsWindow />,
  creditSettings: <CreditSettingsWindow />,
  crmQuotes: <AppPage showHeader={false}><QuotesWindow /></AppPage>,
  employees: <AppPage showHeader={false}><EmployeePage /></AppPage>,
  movements: <AppPage showHeader={false}><MovementPage /></AppPage>,
  resignations: <AppPage showHeader={false}><ResignationPage /></AppPage>,
  assets: <AppPage showHeader={false}><AssetPage /></AppPage>,
  budgetRequests: <AppPage showHeader={false}><BudgetRequestPage /></AppPage>,
  appraisals: <AppPage showHeader={false}><AppraisalPage /></AppPage>,
  meetings: <AppPage showHeader={false}><MeetingPage /></AppPage>,
  tasks: <AppPage showHeader={false}><TaskPage /></AppPage>,
  hr: <HrWindow />,
  attendance: <AttendanceWindow />,
  payroll: <PayrollWindow />,
  myWork: <MyWindow id="myWork" menu={MY_WORK_MENU} />,
  myPay: <MyWindow id="myPay" menu={MY_PAY_MENU} />,
  myMoney: <MyWindow id="myMoney" menu={MY_MONEY_MENU} />,
  myBudget: <MyWindow id="myBudget" menu={MY_BUDGET_MENU} />,
  myTasks: <MyWindow id="myTasks" menu={MY_TASKS_MENU} />,
  myTeam: <MyWindow id="myTeam" menu={MY_TEAM_MENU} />,
  myChat: <MyWindow id="myChat" menu={MY_CHAT_MENU} />,
  myInbox: <MyWindow id="myInbox" menu={MY_INBOX_MENU} />,
  platform: <PlatformWindow />,
};

/** ປະຕິທິນ (ໜ້າຕ່າງຂະໜາດປົກກະຕິ) */
export const CALENDAR_PAGE = <CalendarPage />;

/** ຕັ້ງຄ່າບັນຊີ — ປິດໄດ້ຈາກໃນໜ້າ */
export const settingsPage = (title: string, onClose: () => void) => <AccountSettingPage title={title} onClose={onClose} />;

/** ໂຫຼດໄຟລ໌ຂອງໜ້າຕ່າງເຫຼົ່ານີ້ລ່ວງໜ້າ ເທື່ອລະອັນ (ບໍ່ແຍ່ງເນັດກັບຂໍ້ມູນຂອງ desktop); ໂຫຼດບໍ່ໄດ້ = ໂຫຼດຕອນເປີດແທນ */
export const preloadWindows = (ids: ShortcutId[]) => {
  const loads = [...new Set(ids.map((id) => LOADERS[id]).filter((load): load is () => Promise<unknown> => !!load))];
  void loads.reduce<Promise<unknown>>((previous, load) => previous.then(() => load().catch(() => undefined)), Promise.resolve());
};
