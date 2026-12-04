import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useLanguage, useT, type LangCode } from '../../context/LanguageContext';
import { Notific } from '../../utils/Notification';
import AppWindow from '../../components/Elements/AppWindow';
import DesktopSettings from './DesktopSettings';
import CalendarPage from '../calendar';
// Same lunar engine the full calendar page uses, so the flyout can't drift out of step with it.
import { getLaoLunarDate, type LaoLunarDate } from '../calendar/laoLunarCalendar';
import AppPage from '../../components/Elements/AppPage';
import AccountModule from './AccountModule';
import AccountSettingPage from './setting/AccountSettingPage';
import TreasuryAccountPage from './ledger/TreasuryAccountPage';
import GeneralLedgerPage from './gl/GeneralLedgerPage';
import JournalPage from './journal/JournalPage';
import FinancialStatementsPage from './statements/FinancialStatementsPage';
import ChartOfAccountsPage from './gl/ChartOfAccountsPage';
import TrialBalancePage from './gl/TrialBalancePage';
import ArApWindow from './arap/ArApWindow';
import BudgetWindow from './budget/BudgetWindow';
import HrWindow from '../hr/HrWindow';
import EmployeePage from '../hr/EmployeePage';
import MovementPage from '../hr/movement/MovementPage';
import TaskPage from '../hr/task/TaskPage';
import MyWindow from '../me/MyWindow';
import { MY_WINDOWS, useMyPageRequest } from '../me/meNav';
import MySpaceTray from '../me/MySpaceTray';
import { useCreditAppRequest } from '../credit/creditNav';
import { MY_INBOX_MENU, MY_PAY_MENU, MY_TASKS_MENU, MY_TEAM_MENU, MY_WORK_MENU } from './config/SidebarPopup';
import AttendanceWindow from '../hr/attendance/AttendanceWindow';
import PayrollWindow from '../hr/payroll/PayrollWindow';
import ClosingWindow from './closing/ClosingWindow';
import FixedAssetWindow from './assets/FixedAssetWindow';
import LoanWindow from './loans/LoanWindow';
import CreditCustomersWindow from '../credit/CreditCustomersWindow';
import CreditContractsWindow, { CreditApplicationsWindow } from '../credit/CreditContractsWindow';
import CreditOverview from '../credit/CreditOverview';
import CollectionsPage from '../credit/CollectionsPage';
import ClassificationPage from '../credit/ClassificationPage';
import CreditReportsWindow from '../credit/CreditReportsWindow';
import CreditSettingsWindow from '../credit/CreditSettingsWindow';
import MenuUnlockModal from './MenuUnlockModal';
import PlatformWindow from '../platform/PlatformWindow';
import { PlanBadge } from './PlanSummary';
import MenuContextMenu from './MenuContextMenu';
import ClosedGroupsTray from './ClosedGroupsTray';
import { MenuLockForm, type MenuLockMode } from './setting/MenuLockPage';
import { refreshAccountMenus, useAccountMenus, useAccountMenusLoaded, useMyEmployee } from './accountMenus';
import { featureOn, refreshAccountSetting, useAccountSetting, useAccountSettingLoaded } from './accountSettings';
import { keepWindowsOn, onWindowOpenRequest, readOpenWindows, saveKeepWindows, saveOpenWindows } from './windowMemory';
import { useCompany, useCompanyBranding } from './companyStore';
import { useMenuBadges } from './menuBadges';
import {
  langLabels,
  localeByLanguage,
  shortcutDescKeys,
  shortcutNameKeys,
  shortcuts,
  TRAY_APPS,
  useDesktopLayout,
  usePopupWindow,
  useWallpaper,
  type LifeOutletContext,
  type ShortcutId,
} from './DesktopShared';
import { BRAND } from '../../utils/brand';

/**
 * ໂມດູນທີ່ມີໜ້າແທ້ແລ້ວ — ອັນທີ່ບໍ່ມີໃນນີ້ຂຶ້ນ <AccountModule> (ກຳລັງພັດທະນາ). ຊື່ ແລະ ຄຳອະທິບາຍຢູ່ຫົວ
 * <AppWindow> ແລ້ວ ຈຶ່ງເຊື່ອງຫົວຂອງ <AppPage>.
 */
const MODULE_PAGES: Partial<Record<ShortcutId, React.ReactNode>> = {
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
  employees: <AppPage showHeader={false}><EmployeePage /></AppPage>,
  movements: <AppPage showHeader={false}><MovementPage /></AppPage>,
  tasks: <AppPage showHeader={false}><TaskPage /></AppPage>,
  hr: <HrWindow />,
  attendance: <AttendanceWindow />,
  payroll: <PayrollWindow />,
  myWork: <MyWindow id="myWork" menu={MY_WORK_MENU} />,
  myPay: <MyWindow id="myPay" menu={MY_PAY_MENU} />,
  myTasks: <MyWindow id="myTasks" menu={MY_TASKS_MENU} />,
  myTeam: <MyWindow id="myTeam" menu={MY_TEAM_MENU} />,
  myInbox: <MyWindow id="myInbox" menu={MY_INBOX_MENU} />,
  platform: <PlatformWindow />,
};

/** ໜ້າຕ່າງຂອງລະບົບສິນເຊື່ອ — ຂຶ້ນເມື່ອເປີດ use_credit */
/** ໜ້າຕ່າງຂອງຂ້ອຍ — ຢູ່ໃນກ່ອງ "ຂອງຂ້ອຍ" ຂອງ taskbar ແທນກອບເທິງ desktop */
const MY_WINDOW_IDS: ShortcutId[] = MY_WINDOWS.map((w) => w.id);
const CREDIT_WINDOWS: ShortcutId[] = ['creditOverview', 'creditCustomers', 'creditApplications', 'creditContracts', 'creditCollections', 'creditClassification', 'creditReports', 'creditSettings'];

/**
 * The persistent chrome around every `/account/*` page — taskbar (start button, running popups, pinned
 * links, language switcher, clock), one <AppWindow> popup per accounting module, and the Start menu. Renders whichever
 * page is active (DesktopMenu, ExampleRegister, …) full-bleed via <Outlet> above the taskbar, so
 * popups and the taskbar stay put no matter which "app" is open.
 */
/** ຮູບຂອງບັດຜູ້ໃຊ້ (taskbar) — ຮູບພະນັກງານທີ່ຜູກໄວ້ (ວົງມົນ) ຫຼື ໂລໂກ້ບໍລິສັດ / ໂລໂກ້ເດີມ */
const DEFAULT_LOGO = '/assets/img/logo/logo.png';
const UserBadge = ({ photo, logo, large }: { photo: string | null; logo: string | null; large?: boolean }) => {
  // ໄຟລ໌ຮູບຫາຍຈາກ server → ໃຊ້ຮູບຖັດໄປແທນ
  const [missing, setMissing] = useState<string[]>([]);
  const src = [photo, logo].find((file) => file && !missing.includes(file)) ?? DEFAULT_LOGO;
  return (
    <span className={`life-taskbar-user-logo${large ? ' is-large' : ''}${src === photo ? ' is-photo' : ''}`} aria-hidden="true">
      <img src={src} alt="" onError={() => setMissing((files) => (src === DEFAULT_LOGO || files.includes(src) ? files : [...files, src]))} />
    </span>
  );
};

const AccountShell: React.FC = () => {
  const { lang, setLang } = useLanguage();
  const t = useT();
  const navigate = useNavigate();
  const desktopRef = useRef<HTMLElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  const [startOpen, setStartOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [clockPanelOpen, setClockPanelOpen] = useState(false);
  // The flyout's own little month grid: closed until the date is clicked, and the month it is showing.
  const [clockCalendarOpen, setClockCalendarOpen] = useState(false);
  const [clockMonth, setClockMonth] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [taskbarPinned, setTaskbarPinned] = useState<boolean>(
    () => (localStorage.getItem('accountTaskbarPinned') ?? localStorage.getItem('lifeTaskbarPinned')) !== 'false',
  );
  const [taskbarRevealed, setTaskbarRevealed] = useState(false);
  /** ຈື່ໜ້າຕ່າງທີ່ເປີດໄວ້ — ໂຫຼດໜ້າເວັບໃໝ່ແລ້ວເປີດຄືນ (windowMemory) */
  const [keepWindows, setKeepWindows] = useState(keepWindowsOn);
  /** ລຳດັບທີ່ເປີດ/ກົດເປີດຄືນ — ອັນສຸດທ້າຍ = ຢູ່ໜ້າສຸດ, ເປີດຄືນຕາມລຳດັບນີ້ */
  const focusOrderRef = useRef<ShortcutId[]>([]);
  /** ເປີດຄືນແລ້ວ (ຫຼື ບໍ່ຕ້ອງເປີດ) — ກ່ອນນັ້ນບໍ່ບັນທຶກ ບໍ່ໃຫ້ລາຍການວ່າງທັບຂອງເກົ່າ */
  const restoredRef = useRef(false);
  const taskbarVisible = taskbarPinned || taskbarRevealed;
  const userName = localStorage.getItem('user_name');
  const { wallpaper, setWallpaper } = useWallpaper();
  /** ເມນູທີ່ຜູ້ໃຊ້ຄົນນີ້ເຂົ້າໄດ້ ຈາກ GET /menu/main (ລຳດັບ, ຊື່, ໄອຄອນ, ລັອກ) — ບໍ່ຢູ່ໃນລາຍການ = ເປີດບໍ່ໄດ້ */
  const setting = useAccountSetting();
  const settingLoaded = useAccountSettingLoaded();
  // ຊັບສົມບັດຄົງທີ່ / ລະບົບສິນເຊື່ອ ຂຶ້ນສະເພາະບໍລິສັດທີ່ເປີດໃຊ້ (ຕັ້ງຄ່າບັນຊີ → ຕັ້ງຄ່າທົ່ວໄປ) — ລໍຮູ້ຕັ້ງຄ່າກ່ອນ ບໍ່ໃຫ້ກະພິບຂຶ້ນ
  const menus = useAccountMenus().filter((menu) => {
    const feature = menu.id === 'fixedAssets' ? 'use_fixed_assets' : CREDIT_WINDOWS.includes(menu.id) ? 'use_credit' : null;
    return !feature || (settingLoaded && featureOn(setting, feature));
  });
  const menusLoaded = useAccountMenusLoaded();
  /**
   * ຕຳແໜ່ງໄອຄອນ ແລະ ກຸ່ມໄອຄອນເທິງ desktop — ປະຕິທິນ ແລະ ໜ້າຕ່າງຂອງຂ້ອຍບໍ່ຢູ່ desktop
   * (ເປີດຈາກປຸ່ມໃນ taskbar ທາງຂວາ: ປະຕິທິນ / ກ່ອງ "ຂອງຂ້ອຍ" — ຫຼື Start menu)
   */
  const desktopLayout = useDesktopLayout(menus.filter((menu) => !TRAY_APPS.includes(menu.id) && !MY_WINDOW_IDS.includes(menu.id)).map((menu) => menu.id));
  /** ຕົວເລກລໍຖ້າຂອງເມນູ — ໄອຄອນ desktop ແລະ ປຸ່ມກຸ່ມທີ່ປິດໄວ້ໃນ taskbar */
  const badgeOf = useMenuBadges();
  const myMenus = MY_WINDOW_IDS.flatMap((id) => menus.find((menu) => menu.id === id) ?? []);
  const menuOf = (id: ShortcutId) => menus.find((menu) => menu.id === id);
  const menuName = (id: ShortcutId) => menuOf(id)?.name ?? t(shortcutNameKeys[id]);
  /** ເມນູທີ່ກຳລັງຖາມລະຫັດຜ່ານ (null = ບໍ່ມີ) */
  const [unlocking, setUnlocking] = useState<ShortcutId | null>(null);
  /** ເມນູຄລິກຂວາໃນ Start menu (ຕຳແໜ່ງ + ລາຍການ) ແລະ ຟອມລະຫັດຜ່ານທີ່ເປີດຈາກມັນ */
  const [contextMenu, setContextMenu] = useState<{ id: ShortcutId; x: number; y: number } | null>(null);
  const [lockForm, setLockForm] = useState<{ id: ShortcutId; mode: MenuLockMode } | null>(null);
  const journalWindow = usePopupWindow();
  const chartWindow = usePopupWindow();
  const ledgerWindow = usePopupWindow();
  const cashBankWindow = usePopupWindow();
  const receivablesWindow = usePopupWindow();
  const payablesWindow = usePopupWindow();
  const trialBalanceWindow = usePopupWindow();
  const statementsWindow = usePopupWindow();
  const budgetWindow = usePopupWindow();
  const fixedAssetsWindow = usePopupWindow();
  const closingWindow = usePopupWindow();
  const loansWindow = usePopupWindow();
  const creditOverviewWindow = usePopupWindow();
  const creditCustomersWindow = usePopupWindow();
  const creditApplicationsWindow = usePopupWindow();
  const creditContractsWindow = usePopupWindow();
  const creditCollectionsWindow = usePopupWindow();
  const creditClassificationWindow = usePopupWindow();
  const creditReportsWindow = usePopupWindow();
  const creditSettingsWindow = usePopupWindow();
  const employeesWindow = usePopupWindow();
  const movementsWindow = usePopupWindow();
  const tasksWindow = usePopupWindow();
  const hrWindow = usePopupWindow();
  const attendanceWindow = usePopupWindow();
  const payrollWindow = usePopupWindow();
  const calendarWindow = usePopupWindow();
  const myWorkWindow = usePopupWindow();
  const myPayWindow = usePopupWindow();
  const myTasksWindow = usePopupWindow();
  const myTeamWindow = usePopupWindow();
  const myInboxWindow = usePopupWindow();
  const settingsWindow = usePopupWindow();
  const platformWindow = usePopupWindow();
  const popupWindows: Partial<Record<ShortcutId, ReturnType<typeof usePopupWindow>>> = {
    journal: journalWindow,
    chartOfAccounts: chartWindow,
    generalLedger: ledgerWindow,
    cashBank: cashBankWindow,
    receivables: receivablesWindow,
    payables: payablesWindow,
    trialBalance: trialBalanceWindow,
    financialStatements: statementsWindow,
    budget: budgetWindow,
    fixedAssets: fixedAssetsWindow,
    closing: closingWindow,
    loans: loansWindow,
    creditOverview: creditOverviewWindow,
    creditCustomers: creditCustomersWindow,
    creditApplications: creditApplicationsWindow,
    creditContracts: creditContractsWindow,
    creditCollections: creditCollectionsWindow,
    creditClassification: creditClassificationWindow,
    creditReports: creditReportsWindow,
    creditSettings: creditSettingsWindow,
    employees: employeesWindow,
    movements: movementsWindow,
    tasks: tasksWindow,
    hr: hrWindow,
    attendance: attendanceWindow,
    payroll: payrollWindow,
    calendar: calendarWindow,
    myWork: myWorkWindow,
    myPay: myPayWindow,
    myTasks: myTasksWindow,
    myTeam: myTeamWindow,
    myInbox: myInboxWindow,
    settings: settingsWindow,
    platform: platformWindow,
  };
  // ໜ້າຕ່າງທີ່ເປີດຢູ່ ແລະ ຍັງບໍ່ໄດ້ຫຍໍ້ — ປຸ່ມ "ຫຍໍ້ທັງໝົດ" ໃນ taskbar ຫຍໍ້ລົງທັງໝົດເພື່ອເຫັນ desktop
  const shownWindows = Object.values(popupWindows).filter((popup) => popup?.open && !popup.minimized);
  const minimizeAll = () => {
    setStartOpen(false);
    setSettingsMenuOpen(false);
    shownWindows.forEach((popup) => popup?.windowRef.current?.minimize());
  };
  // Shared minimize/maximize/restore/close labels for every <AppWindow> popup in this shell.
  const windowLabels = {
    minimize: t('lifeWindowMinimize'),
    maximize: t('lifeWindowMaximize'),
    restore: t('lifeWindowRestore'),
    close: t('close'),
  };

  const handleLogout = () => {
    Notific.confirm('logoutConfirm', () => {
      // ເກັບພາສາທີ່ເລືອກໄວ້ — clear() ລຶບ token, ສິດ ແລະ ຂໍ້ມູນຜູ້ໃຊ້ທັງໝົດ
      const savedLang = localStorage.getItem('lang');
      localStorage.clear();
      if (savedLang) localStorage.setItem('lang', savedLang);
      window.location.href = '/login';
    });
  };

  const showShortcut = (id: ShortcutId) => {
    const popup = popupWindows[id];
    if (popup) {
      popup.show();
      focusOrderRef.current = [...focusOrderRef.current.filter((item) => item !== id), id];
      return;
    }
    const shortcut = shortcuts.find((item) => item.id === id);
    if (shortcut) navigate(shortcut.path);
  };

  // ເມນູທີ່ຕັ້ງລະຫັດໄວ້ (ໜ້າ ຕັ້ງຄ່າບັນຊີ → ລະຫັດຜ່ານເມນູ) ຖາມລະຫັດທຸກເທື່ອທີ່ເປີດໃໝ່;
  // ໜ້າຕ່າງທີ່ເປີດຢູ່ແລ້ວ (ລວມທັງຫຍໍ້ລົງ taskbar) ບໍ່ຖາມຊ້ຳ — ປິດໜ້າຕ່າງແລ້ວຈຶ່ງລັອກຄືນ
  // ເມນູທີ່ບໍ່ໄດ້ສິດ (ຟອມຜູ້ໃຊ້ → ເມນູທີ່ໃຊ້ໄດ້) ບໍ່ຢູ່ໃນ menus — ເປີດບໍ່ໄດ້ຈາກທຸກທາງ
  const openShortcut = (id: ShortcutId) => {
    setStartOpen(false);
    if (!menuOf(id)) return;
    if (menuOf(id)?.locked && !popupWindows[id]?.open) {
      setUnlocking(id);
      return;
    }
    showShortcut(id);
  };

  // ໜ້າຂອງເມນູຂອງຂ້ອຍຂໍເປີດໜ້າຂອງເມນູອື່ນ (ເຊັ່ນ ມື້ນີ້ → ເງິນເດືອນ) — ເປີດໜ້າຕ່າງນັ້ນ, ໜ້າຕ່າງໄປທີ່ໜ້າເອງ
  const myPageRequest = useMyPageRequest();
  useEffect(() => {
    if (myPageRequest) openShortcut(myPageRequest.window);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myPageRequest]);

  // ແຖບ browser = ໂລໂກ້ + ຊື່ຂອງບໍລິສັດທີ່ login ຢູ່
  useCompanyBranding();
  // ບັດຜູ້ໃຊ້ໃນ taskbar: ຮູບພະນັກງານທີ່ຜູກ (ມີຮູບ) → ໂລໂກ້ບໍລິສັດ → ໂລໂກ້ເດີມ
  const myPhoto = useMyEmployee()?.profile_url ?? null;
  const companyLogo = useCompany()?.logo_url ?? null;

  // ໜ້າໃນໜ້າຕ່າງໜຶ່ງຂໍເປີດໜ້າຂອງໜ້າຕ່າງອື່ນ (openWindowPage — ເຊັ່ນ ກະເຮັດວຽກ → ຕາຕະລາງກະ)
  const openRef = useRef(openShortcut);
  openRef.current = openShortcut;
  useEffect(() => onWindowOpenRequest((id) => openRef.current(id as ShortcutId)), []);

  // ແຈ້ງເຕືອນ "ຄຳຮ້ອງຂໍກູ້ລໍທ່ານພິຈາລະນາ" → ເປີດໜ້າຕ່າງ ຄຳຮ້ອງຂໍກູ້ (ໜ້າຄຳຮ້ອງເປີດລາຍລະອຽດເອງ)
  const creditAppRequest = useCreditAppRequest();
  useEffect(() => {
    if (creditAppRequest) openShortcut('creditApplications');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creditAppRequest]);

  // ສິດເຂົ້າເມນູອາດຖືກປ່ຽນຈາກເຄື່ອງອື່ນ — ກວດຄືນທຸກເທື່ອທີ່ກັບມາທີ່ແຖບນີ້
  useEffect(() => {
    refreshAccountMenus();
    refreshAccountSetting();
    const refreshOnReturn = () => {
      if (document.visibilityState === 'visible') refreshAccountMenus();
    };
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => document.removeEventListener('visibilitychange', refreshOnReturn);
  }, []);

  // ຖືກຖອນສິດເມນູທີ່ເປີດຢູ່ → ປິດໜ້າຕ່າງນັ້ນ
  const menuSignature = menus.map((menu) => menu.id).join(',');
  useEffect(() => {
    if (!menusLoaded) return;
    shortcuts.forEach((shortcut) => {
      const popup = popupWindows[shortcut.id];
      if (popup?.open && !menuOf(shortcut.id)) popup.setOpen(false);
    });
  }, [menusLoaded, menuSignature]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- ຈື່ໜ້າຕ່າງທີ່ເປີດໄວ້ (ຕັ້ງຄ່າ Desktop) ----
  const openSignature = shortcuts
    .filter((shortcut) => popupWindows[shortcut.id]?.open)
    .map((shortcut) => `${shortcut.id}${popupWindows[shortcut.id]?.minimized ? '-' : ''}`)
    .join(',');

  // ລໍຮູ້ສະຖານະລັອກຂອງເມນູກ່ອນ: ເມນູທີ່ຕັ້ງລະຫັດໄວ້ ຫຼື ບໍ່ມີສິດແລ້ວ ບໍ່ເປີດຄືນເອງ (ຕ້ອງໃສ່ລະຫັດທຸກເທື່ອ)
  useEffect(() => {
    if (restoredRef.current || !menusLoaded) return;
    restoredRef.current = true;
    if (!keepWindowsOn()) return;
    const saved = readOpenWindows().filter((w) => {
      const menu = menus.find((item) => item.id === w.id);
      return menu && !menu.locked && popupWindows[menu.id];
    });
    if (!saved.length) return;
    saved.forEach((w) => showShortcut(w.id as ShortcutId));
    // ຫຼັງໜ້າຕ່າງຂຶ້ນແລ້ວ: ອັນທີ່ຫຍໍ້ໄວ້ ຫຍໍ້ຄືນ, ອັນທີ່ໃຊ້ຫຼ້າສຸດ (ບໍ່ໄດ້ຫຍໍ້) ຂຶ້ນມາຢູ່ໜ້າສຸດ
    window.setTimeout(() => {
      saved.forEach((w) => {
        if (w.minimized) popupWindows[w.id as ShortcutId]?.windowRef.current?.minimize();
      });
      const top = [...saved].reverse().find((w) => !w.minimized);
      if (top) popupWindows[top.id as ShortcutId]?.windowRef.current?.restore();
    }, 80);
  }, [menusLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!keepWindows || !restoredRef.current) return;
    const open = openSignature ? openSignature.split(',') : [];
    const ids = open.map((item) => item.replace(/-$/, ''));
    const order = [...ids.filter((id) => !focusOrderRef.current.includes(id as ShortcutId)), ...focusOrderRef.current.filter((id) => ids.includes(id))];
    saveOpenWindows(order.map((id) => ({ id, minimized: open.includes(`${id}-`) })));
  }, [keepWindows, openSignature]);

  const toggleKeepWindows = (on: boolean) => {
    setKeepWindows(on);
    saveKeepWindows(on);
  };

  useEffect(() => {
    localStorage.setItem('accountTaskbarPinned', String(taskbarPinned));
    if (taskbarPinned) setTaskbarRevealed(false);
  }, [taskbarPinned]);

  // The tray only shows hours/minutes, so 30s is plenty — but the flyout puts a big clock on screen,
  // so while it's open tick every second (and refresh straight away) to keep it honest.
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), clockPanelOpen ? 1_000 : 30_000);
    return () => window.clearInterval(timer);
  }, [clockPanelOpen]);

  // Closing the flyout folds the month grid away and forgets whatever month was being browsed, so it
  // always comes back showing today.
  useEffect(() => {
    if (clockPanelOpen) return;
    setClockCalendarOpen(false);
    setClockMonth(new Date());
  }, [clockPanelOpen]);

  useEffect(() => {
    const closeOnClickAway = (event: MouseEvent) => {
      if (userRef.current && !userRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setSettingsMenuOpen(false);
      }
      if (clockRef.current && !clockRef.current.contains(event.target as Node)) {
        setClockPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', closeOnClickAway);
    return () => document.removeEventListener('mousedown', closeOnClickAway);
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setStartOpen(false);
        setLangMenuOpen(false);
        setUserMenuOpen(false);
        setSettingsMenuOpen(false);
        setClockPanelOpen(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredMenus = normalizedQuery
    ? menus.filter((menu) => menu.name.toLocaleLowerCase().includes(normalizedQuery))
    : menus;

  const locale = localeByLanguage[lang];
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  const date = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(now);
  // ງວດບັນຊີປັດຈຸບັນ (MM/YYYY) ສະແດງໃຕ້ຊື່ຜູ້ໃຊ້ ໃນເມນູຜູ້ໃຊ້ຂອງ taskbar
  const period = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  // Spelled out for the clock flyout, where there is room for the full thing.
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(now);
  const longDate = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);

  // ----- the flyout's month grid -------------------------------------------------------------
  const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const shiftClockMonth = (months: number) =>
    setClockMonth((current) => new Date(current.getFullYear(), current.getMonth() + months, 1));

  const clockMonthLabel = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
  }).format(clockMonth);

  // Weeks run Monday→Sunday like the full calendar app, so seed the labels from a known Monday.
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, 1 + index)),
  );

  // Always six rows, so the panel doesn't change height as the months are flipped through.
  const clockMonthDays = (() => {
    const firstOfMonth = new Date(clockMonth.getFullYear(), clockMonth.getMonth(), 1);
    const mondayOffset = (firstOfMonth.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(clockMonth.getFullYear(), clockMonth.getMonth(), 1 - mondayOffset + index);
      return { day, lunar: getLaoLunarDate(day) };
    });
  })();

  const todayLunar = getLaoLunarDate(now);
  const phaseLabel = (phase: 'waxing' | 'waning') => t(phase === 'waxing' ? 'lunarWaxing' : 'lunarWaning');
  const phaseLabelShort = (phase: 'waxing' | 'waning') =>
    t(phase === 'waxing' ? 'lunarWaxingShort' : 'lunarWaningShort');
  // "ຫຼັງ" in the engine's own label is Lao-only, so rebuild it from the dict for the other languages.
  const lunarMonthLabel = (lunar: LaoLunarDate) =>
    lunar.isSecondEighthMonth ? `8 ${t('lunarSecondEighth')}` : String(lunar.month);
  const lunarSummary = (lunar: LaoLunarDate) =>
    `${phaseLabel(lunar.phase)} ${lunar.phaseDay} ${t('lunarNightUnit')} · ${t('lunarMonthShort')} ${lunarMonthLabel(lunar)}`;

  const openWindows = Object.values(popupWindows).filter((popup) => popup?.open).length;
  const outletContext: LifeOutletContext = { openShortcut, desktopLayout, menus, openWindows, badgeOf };

  return (
    <main
      ref={desktopRef}
      className={`life-desktop ${!taskbarVisible ? 'is-taskbar-hidden' : ''}`}
      data-wallpaper={wallpaper}
      onClick={() => {
        setStartOpen(false);
        setLangMenuOpen(false);
      }}
    >
      <div className="life-desktop-wallpaper" aria-hidden="true">
        <div className="life-desktop-glow" />
        <div className="life-desktop-bloom life-desktop-bloom--back" />
        <div className="life-desktop-bloom life-desktop-bloom--middle" />
        <div className="life-desktop-bloom life-desktop-bloom--front" />
      </div>
      <div className={`life-desktop-stage ${!taskbarVisible ? 'is-full' : ''}`}>
        <Outlet context={outletContext} />
      </div>

      {/* ໜຶ່ງໂມດູນບັນຊີ = ໜຶ່ງໜ້າຕ່າງ — ຕາຕະລາງບັນຊີກວ້າງ ຈຶ່ງເປີດເຕັມຈໍໄວ້ກ່ອນ (ຍົກເວັ້ນປະຕິທິນ ແລະ ຕັ້ງຄ່າ) */}
      {shortcuts.map((shortcut) => {
        const popup = popupWindows[shortcut.id];
        if (!popup) return null;
        const isCalendar = shortcut.id === 'calendar';
        // ຕັ້ງຄ່າ ແລະ ປະຕິທິນ ເປີດເປັນໜ້າຕ່າງຂະໜາດປົກກະຕິ — ຜູ້ໃຊ້ຂະຫຍາຍເຕັມຈໍເອງໄດ້
        const isSettings = shortcut.id === 'settings';
        const descKey = shortcutDescKeys[shortcut.id];
        return (
          <AppWindow
            key={shortcut.id}
            ref={popup.windowRef}
            open={popup.open}
            onClose={() => popup.setOpen(false)}
            onMinimizedChange={popup.setMinimized}
            desktopRef={desktopRef}
            ariaLabel={menuName(shortcut.id)}
            icon={shortcut.icon}
            title={menuName(shortcut.id)}
            subtitle={descKey ? t(descKey) : undefined}
            width={isCalendar ? 1040 : isSettings ? 900 : 1140}
            height={isCalendar ? 700 : isSettings ? 610 : 720}
            defaultMaximized={!isCalendar && !isSettings}
            labels={windowLabels}
          >
            {isCalendar ? (
              <CalendarPage />
            ) : isSettings ? (
              <AccountSettingPage
                title={t(shortcutNameKeys.settings)}
                onClose={() => popup.setOpen(false)}
              />
            ) : (
              MODULE_PAGES[shortcut.id] ?? <AccountModule id={shortcut.id} />
            )}
          </AppWindow>
        );
      })}

      {unlocking && menuOf(unlocking) && (
        <MenuUnlockModal
          menu={menuOf(unlocking)!}
          onClose={() => setUnlocking(null)}
          onUnlocked={() => {
            setUnlocking(null);
            showShortcut(unlocking);
          }}
        />
      )}

      {contextMenu && menuOf(contextMenu.id) && (
        <MenuContextMenu
          menu={menuOf(contextMenu.id)!}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onOpen={() => {
            setContextMenu(null);
            openShortcut(contextMenu.id);
          }}
          onLock={(mode) => {
            setContextMenu(null);
            setStartOpen(false);
            setLockForm({ id: contextMenu.id, mode });
          }}
        />
      )}

      {lockForm && menuOf(lockForm.id) && (
        <MenuLockForm menu={menuOf(lockForm.id)!} mode={lockForm.mode} onClose={() => setLockForm(null)} />
      )}

      {startOpen && (
        <section
          className="life-start"
          aria-label={t('lifePinnedApps')}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="life-start-search">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('lifeSearchApps')}
              aria-label={t('lifeSearchApps')}
            />
          </div>

          <div className="life-start-heading">
            <strong>{t('lifePinnedApps')}</strong>
            <button type="button" onClick={() => setStartOpen(false)} aria-label={t('close')}>
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </div>

          {filteredMenus.length > 0 ? (
            <div className="life-start-apps">
              {filteredMenus.map((menu) => (
                <button
                  type="button"
                  key={menu.id}
                  className={contextMenu?.id === menu.id ? 'is-context' : ''}
                  onClick={() => openShortcut(menu.id)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setContextMenu({ id: menu.id, x: event.clientX, y: event.clientY });
                  }}
                >
                  <span className={`life-desktop-shortcut-icon is-${menu.tone}`}>
                    <i className={menu.iconClass} aria-hidden="true" />
                    {menu.locked && (
                      <em className="life-desktop-shortcut-lock" title={t('menuLockLocked')}>
                        <i className="fa-solid fa-lock" aria-hidden="true" />
                      </em>
                    )}
                  </span>
                  <span>{menu.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="life-start-empty">
              <i className="fa-regular fa-folder-open" aria-hidden="true" />
              <span>{t('lifeNoMatchingApps')}</span>
            </div>
          )}

          <div className="life-start-footer">
            <img src={BRAND.logo} alt="" />
            <span>
              <strong>{BRAND.company}</strong>
              <small>{t('accountWorkspaceTitle')}</small>
            </span>
          </div>
        </section>
      )}

      {!taskbarPinned && (
        <div
          className="life-taskbar-trigger"
          onMouseEnter={() => setTaskbarRevealed(true)}
          aria-hidden="true"
        />
      )}

      <footer
        className={`life-taskbar ${!taskbarVisible ? 'is-hidden' : ''}`}
        onClick={(event) => event.stopPropagation()}
        onMouseLeave={() => {
          if (!taskbarPinned) setTaskbarRevealed(false);
        }}
      >
        <div className="life-taskbar-left">
          <div className="life-taskbar-settings" ref={settingsRef}>
          <button
            type="button"
            className={`life-taskbar-settings-btn ${settingsMenuOpen ? 'is-active' : ''}`}
            aria-label={t('lifeSettingsTitle')}
            aria-haspopup="menu"
            aria-expanded={settingsMenuOpen}
            onClick={(event) => {
              event.stopPropagation();
              setStartOpen(false);
              setSettingsMenuOpen((open) => !open);
            }}
          >
            <i className="fa-solid fa-sliders" aria-hidden="true" />
          </button>

          {settingsMenuOpen && (
            <div className="settings-menu" onClick={(event) => event.stopPropagation()}>
              <div className="settings-menu-heading">{t('lifeSettingsTitle')}</div>
              <DesktopSettings
                taskbarPinned={taskbarPinned}
                onToggleTaskbarPinned={setTaskbarPinned}
                keepWindows={keepWindows}
                onToggleKeepWindows={toggleKeepWindows}
                onArrangeIcons={desktopLayout.resetPositions}
                wallpaper={wallpaper}
                onSelectWallpaper={setWallpaper}
              />
            </div>
          )}
          </div>
          {/* ກອບກຸ່ມທີ່ປິດໄວ້ (ຄລິກຂວາກອບ → ປິດກຸ່ມ) ລວມຢູ່ປຸ່ມດຽວ ລະຫວ່າງປຸ່ມຕັ້ງຄ່າ ແລະ ປຸ່ມຫຍໍ້ໜ້າຕ່າງ — ກົດແລ້ວກອບກັບມາບ່ອນເກົ່າ */}
          <ClosedGroupsTray
            closed={desktopLayout.closed}
            badgeOf={badgeOf}
            onOpen={desktopLayout.openSection}
            onOpenAll={desktopLayout.openAllSections}
          />
          <button
            type="button"
            className="life-taskbar-desktop-btn"
            disabled={!shownWindows.length}
            onClick={minimizeAll}
            title={t('lifeShowDesktop')}
            aria-label={t('lifeShowDesktop')}
          >
            <i className="fa-solid fa-desktop" aria-hidden="true" />
          </button>
        </div>

        <div className="life-taskbar-apps is-center">
          <button
            type="button"
            className={startOpen ? 'is-active' : ''}
            onClick={() => setStartOpen((open) => !open)}
            title={t('lifeOpenMenu')}
            aria-label={t('lifeOpenMenu')}
            aria-expanded={startOpen}
          >
            <span className="life-taskbar-start" aria-hidden="true">
              <i /><i /><i /><i />
            </span>
          </button>
          {shortcuts
            .filter((shortcut) => popupWindows[shortcut.id]?.open)
            .map((shortcut) => {
              const popup = popupWindows[shortcut.id]!;
              return (
                <button
                  key={shortcut.id}
                  type="button"
                  className={`life-taskbar-running-app ${popup.minimized ? '' : 'is-active'}`}
                  onClick={() => {
                    setStartOpen(false);
                    popup.toggleFromTaskbar();
                  }}
                  title={menuName(shortcut.id)}
                  aria-label={menuName(shortcut.id)}
                >
                  <span className={`life-taskbar-app-icon is-${menuOf(shortcut.id)?.tone ?? shortcut.tone}`} aria-hidden="true">
                    <i className={menuOf(shortcut.id)?.iconClass ?? `fa-solid ${shortcut.icon}`} />
                  </span>
                </button>
              );
            })}
        </div>

        <div className="life-taskbar-tray" aria-label={`${time}, ${date}`}>
          {/* ທົດລອງໃຊ້ / ໃກ້ໝົດອາຍຸ / ໝົດອາຍຸ — ບໍ່ຂຶ້ນເມື່ອແພັກເກດບໍ່ມີວັນໝົດອາຍຸ */}
          <PlanBadge />
          <MySpaceTray menus={myMenus} onOpenMenu={openShortcut} openIds={MY_WINDOW_IDS.filter((id) => popupWindows[id]?.open)} />
          {TRAY_APPS.filter((id) => menuOf(id)).map((id) => (
            <button
              key={id}
              type="button"
              className={`life-taskbar-tray-app${popupWindows[id]?.open ? ' is-open' : ''}`}
              title={menuName(id)}
              aria-label={menuName(id)}
              onClick={() => openShortcut(id)}
            >
              <i className={`fa-solid ${shortcuts.find((shortcut) => shortcut.id === id)?.icon}`} aria-hidden="true" />
            </button>
          ))}
          {/* ຜູ້ໃຊ້ທີ່ເຂົ້າລະບົບ — ກົດເປີດເມນູຂຶ້ນເທິງ: ຕັ້ງຄ່າ / ອອກຈາກລະບົບ */}
          <div className="life-taskbar-user" ref={userRef}>
            <button
              type="button"
              className={`life-taskbar-user-btn${userMenuOpen ? ' is-active' : ''}`}
              title={userName || 'PLC'}
              aria-label={userName || 'PLC'}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              onClick={(event) => {
                event.stopPropagation();
                setStartOpen(false);
                setLangMenuOpen(false);
                setClockPanelOpen(false);
                setUserMenuOpen((open) => !open);
              }}
            >
              <UserBadge photo={myPhoto} logo={companyLogo} />
              <span className="life-taskbar-user-name">{userName || 'PLC'}</span>
            </button>

            {userMenuOpen && (
              <div className="life-taskbar-user-menu" role="menu" onClick={(event) => event.stopPropagation()}>
                <div className="life-taskbar-user-head">
                  <UserBadge photo={myPhoto} logo={companyLogo} large />
                  <span>
                    <strong>{userName || 'PLC'}</strong>
                    <small><i className="fa-solid fa-calculator" aria-hidden="true" /> {t('accountWorkspaceTitle')} · {t('accountFiscalPeriod')} {period}</small>
                  </span>
                </div>
                {menuOf('settings') && (
                  <button
                    type="button"
                    role="menuitem"
                    className="life-taskbar-user-item"
                    onClick={() => {
                      setUserMenuOpen(false);
                      openShortcut('settings');
                    }}
                  >
                    <i className="fa-solid fa-gear" aria-hidden="true" /> {t('settings')}
                  </button>
                )}
                <button type="button" role="menuitem" className="life-taskbar-user-item is-danger" onClick={handleLogout}>
                  <i className="fa-solid fa-right-from-bracket" aria-hidden="true" /> {t('logOut')}
                </button>
              </div>
            )}
          </div>
          <div className="life-taskbar-lang">
            <button
              type="button"
              className={langMenuOpen ? 'is-active' : ''}
              onClick={(event) => {
                event.stopPropagation();
                setLangMenuOpen((open) => !open);
              }}
              aria-haspopup="listbox"
              aria-expanded={langMenuOpen}
            >
              {langLabels[lang]}
            </button>
            {langMenuOpen && (
              <div className="life-taskbar-lang-menu" role="listbox">
                {(Object.keys(langLabels) as LangCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    role="option"
                    aria-selected={code === lang}
                    className={code === lang ? 'is-selected' : ''}
                    onClick={() => {
                      setLang(code);
                      setLangMenuOpen(false);
                    }}
                  >
                    {langLabels[code]}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="life-taskbar-clock" ref={clockRef}>
            <button
              type="button"
              className={`life-taskbar-clock-trigger ${clockPanelOpen ? 'is-active' : ''}`}
              aria-label={t('lifeClockPanel')}
              aria-haspopup="dialog"
              aria-expanded={clockPanelOpen}
              onClick={(event) => {
                event.stopPropagation();
                setStartOpen(false);
                setLangMenuOpen(false);
                setSettingsMenuOpen(false);
                setClockPanelOpen((open) => !open);
              }}
            >
              <strong>{time}</strong>
              <small>{date}</small>
            </button>

            {clockPanelOpen && (
              <div
                className="life-clock-panel"
                role="dialog"
                aria-label={t('lifeClockPanel')}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="life-clock-panel-time">{time}</div>
                <div className="life-clock-panel-weekday">{weekday}</div>
                <div className="life-clock-panel-lunar">
                  {lunarSummary(todayLunar)}
                  {todayLunar.isWanPhra && (
                    <strong>
                      <img src="/assets/img/calendar/wan-phra-buddha.png" alt="" aria-hidden="true" />
                      {t('wanPhra')}
                    </strong>
                  )}
                </div>

                <button
                  type="button"
                  className={`life-clock-panel-date ${clockCalendarOpen ? 'is-open' : ''}`}
                  aria-expanded={clockCalendarOpen}
                  onClick={() => setClockCalendarOpen((open) => !open)}
                >
                  <span>
                    <strong>{longDate}</strong>
                    <small>{t('lifeOpenCalendar')}</small>
                  </span>
                  <i
                    className={`fa-solid ${clockCalendarOpen ? 'fa-chevron-up' : 'fa-chevron-down'}`}
                    aria-hidden="true"
                  />
                </button>

                {clockCalendarOpen && (
                  <div className="life-clock-calendar">
                    <div className="life-clock-calendar-head">
                      <button
                        type="button"
                        aria-label={t('lifePreviousMonth')}
                        onClick={() => shiftClockMonth(-1)}
                      >
                        <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                      </button>
                      <strong>{clockMonthLabel}</strong>
                      <button
                        type="button"
                        aria-label={t('lifeNextMonth')}
                        onClick={() => shiftClockMonth(1)}
                      >
                        <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="life-clock-calendar-grid">
                      {weekdayLabels.map((label) => (
                        <span key={label} className="life-clock-calendar-weekday">{label}</span>
                      ))}
                      {clockMonthDays.map(({ day, lunar }) => (
                        <span
                          key={day.toDateString()}
                          className={
                            'life-clock-calendar-day' +
                            (day.getMonth() === clockMonth.getMonth() ? '' : ' is-outside') +
                            (isSameDay(day, now) ? ' is-today' : '') +
                            (lunar.isWanPhra ? ' is-wan-phra' : '')
                          }
                          title={
                            lunarSummary(lunar) + (lunar.isWanPhra ? ` · ${t('wanPhra')}` : '')
                          }
                        >
                          <em>
                            {day.getDate()}
                            {lunar.isWanPhra && (
                              <img
                                src="/assets/img/calendar/wan-phra-buddha.png"
                                alt=""
                                aria-hidden="true"
                              />
                            )}
                          </em>
                          <small>{phaseLabelShort(lunar.phase)} {lunar.phaseDay}</small>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </footer>
    </main>
  );
};

export default AccountShell;
