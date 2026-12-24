import { useMemo, type ReactNode } from 'react';
import AppPage from '../../components/Elements/AppPage';
import { useT } from '../../context/LanguageContext';
import { HR_MENU, forBranchHead, keepItems, toRailNav, withFeatures } from '../account/config/SidebarPopup';
import { featureOn, useAccountSetting } from '../account/accountSettings';
import UserPage from './UserPage';
import CompanyPage from './CompanyPage';
import BranchPage from './branch/BranchPage';
import ShiftPage from './attendance/ShiftPage';
import DepartmentPage from './DepartmentPage';
import PositionPage from './PositionPage';
import HrOptionPage from './HrOptionPage';
import SkillPage from './SkillPage';
import OrgChartPage from './org/OrgChartPage';
import AppReleasePage from './AppReleasePage';
import AuditLogPage from './AuditLogPage';
import BankDirectoryPage from '../account/setting/BankDirectoryPage';
import CurrencyRatePage from '../account/setting/CurrencyRatePage';
import MenuLockPage from '../account/setting/MenuLockPage';
import { useHrPays, useIsUserAdmin, useMyBranches } from '../account/accountMenus';
import { useRailKey } from '../account/windowMemory';

/** key ຂອງເມນູ (HR_MENU) → ໜ້າ */
const HR_PAGES: Record<string, ReactNode> = {
  users: <UserPage />,
  company: <CompanyPage />,
  branches: <BranchPage />,
  shifts: <ShiftPage />,
  departments: <DepartmentPage />,
  positions: <PositionPage />,
  empOptions: <HrOptionPage />,
  skills: <SkillPage />,
  orgChart: <OrgChartPage />,
  appRelease: <AppReleasePage />,
  auditLog: <AuditLogPage />,
  currency: <CurrencyRatePage />,
  bankAccount: <BankDirectoryPage />,
  menuLock: <MenuLockPage />,
};

/**
 * ໜ້າຕ່າງ ຕັ້ງຄ່າຂໍ້ມູນພື້ນຖານ (HR) — ແຖບຊ້າຍ: ຜູ້ໃຊ້ລະບົບ, ອັບເດດແອັບພະນັກງານ, ຂໍ້ມູນບໍລິສັດ, ພະແນກ ແລະ ຕຳແໜ່ງ
 * (ພະນັກງານ ແຍກເປັນໄອຄອນຂອງຕົນເອງເທິງ desktop — Shell.tsx).
 * ຫົວໜ້າສາຂາເຫັນສະເພາະ ຜູ້ໃຊ້ລະບົບ (ບັນຊີຂອງພະນັກງານໃນສາຂາຕົນເອງ); ຜູ້ໃຊ້ທົ່ວໄປ ບໍ່ເຫັນໜ້າຜູ້ໃຊ້ລະບົບ.
 * ບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ (ບໍ່ມີເມນູ ຕັ້ງຄ່າບັນຊີ) ມີກຸ່ມ "ທົ່ວໄປ" ນຳ: ອັດຕາແລກປ່ຽນ, ທະນາຄານ, ລະຫັດຜ່ານເມນູ.
 * ເປືອກດຽວກັບໜ້າຕັ້ງຄ່າບັນຊີ (ຫົວ = ຊື່ເມນູທີ່ເລືອກ)
 */
const HrWindow = () => {
  const t = useT();
  const setting = useAccountSetting();
  const limited = !!useMyBranches();
  const userAdmin = useIsUserAdmin();
  const noAccounting = useHrPays();
  const menu = useMemo(
    () => keepItems(forBranchHead(withFeatures(HR_MENU, (f) => featureOn(setting, f)), limited), (item) => (userAdmin || item.key !== 'users') && (noAccounting || !item.noAccounting)),
    [setting, limited, userAdmin, noAccounting],
  );
  const [savedKey, setActiveKey] = useRailKey('hr', HR_MENU);
  const railNav = useMemo(() => toRailNav(menu, t), [menu, t]);
  // ແຖບທີ່ຈື່ໄວ້ຖືກປິດ (ບໍລິສັດປິດສາຂາ) = ກັບໄປແຖບທຳອິດ
  const activeKey = railNav.some((item) => item.key === savedKey) ? savedKey : railNav[0]?.key ?? 'users';
  const active = railNav.find((item) => item.key === activeKey);
  const title = t('accountAppHr');

  return (
    <AppPage title={active?.label ?? title} subtitle={title} railNav={railNav} railActiveKey={activeKey} onRailSelect={setActiveKey}>
      {HR_PAGES[activeKey]}
    </AppPage>
  );
};

export default HrWindow;
