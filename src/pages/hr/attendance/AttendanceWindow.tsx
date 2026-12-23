import { useMemo, type ReactNode } from 'react';
import AppPage from '../../../components/Elements/AppPage';
import { useT } from '../../../context/LanguageContext';
import { ATTENDANCE_MENU, forBranchHead, toRailNav, withFeatures } from '../../account/config/SidebarPopup';
import { featureOn, useAccountSetting } from '../../account/accountSettings';
import { useHrPending } from '../hrPending';
import AttendanceDaily from './AttendanceDaily';
import AttendanceModePage from './AttendanceModePage';
import AttendanceMonthly from './AttendanceMonthly';
import CorrectionPage from './CorrectionPage';
import HolidayPage from './HolidayPage';
import LeavePage from './LeavePage';
import LeaveTypePage from './LeaveTypePage';
import OtRequestPage from './OtRequestPage';
import OvertimePage from './OvertimePage';
import RosterPage from './RosterPage';
import SwapPage from './SwapPage';
import { useMyBranches } from '../../account/accountMenus';
import { useRailKey } from '../../account/windowMemory';

const PAGES: Record<string, ReactNode> = {
  daily: <AttendanceDaily />,
  monthly: <AttendanceMonthly />,
  leaves: <LeavePage />,
  corrections: <CorrectionPage />,
  overtime: <OvertimePage />,
  otRequests: <OtRequestPage />,
  roster: <RosterPage />,
  swaps: <SwapPage />,
  holidays: <HolidayPage />,
  leaveTypes: <LeaveTypePage />,
  attendanceModes: <AttendanceModePage />,
};

/**
 * ໜ້າຕ່າງ ການເຂົ້າ-ອອກວຽກ — ແຖບຊ້າຍ: ລາຍວັນ, ລາຍເດືອນ, ຄຳຂໍລາພັກ, ລ່ວງເວລາ (OT), ຕາຕະລາງກະ
 * (ສະເພາະບໍລິສັດທີ່ເປີດໃຊ້ກະ — ກະເຮັດວຽກຕັ້ງຢູ່ ຕັ້ງຄ່າຂໍ້ມູນພື້ນຖານ), ວັນພັກ, ປະເພດການລາພັກ, ຍົກເວັ້ນລາຍຄົນ (ບໍ່ຕ້ອງສະແກນ).
 * ພະນັກງານສະແກນຜ່ານ app ມືຖື (POST /attendance/scan) ພາຍໃນໄລຍະຂອງບໍລິສັດ (ຂໍ້ມູນບໍລິສັດ → ທີ່ຕັ້ງ)
 */
const AttendanceWindow = () => {
  const t = useT();
  const setting = useAccountSetting();
  const limited = !!useMyBranches();
  const menu = useMemo(() => forBranchHead(withFeatures(ATTENDANCE_MENU, (f) => featureOn(setting, f)), limited), [setting, limited]);
  const [savedKey, setActiveKey] = useRailKey('attendance', ATTENDANCE_MENU);
  const pending = useHrPending();
  // ຕົວເລກສີແດງ = ຄຳຂໍທີ່ລໍຖ້າ HR (ລາພັກ, ລືມສະແກນ, OT, ແລກກະ) + ມາວຽກວັນພັກທີ່ຍັງບໍ່ມີ OT
  const railNav = useMemo(() => {
    const badges: Record<string, number | undefined> = {
      leaves: pending?.leave, corrections: pending?.correction, otRequests: pending?.ot_request, swaps: pending?.swap, overtime: pending?.offday_ot,
    };
    return toRailNav(menu, t).map((item) => ({ ...item, badge: badges[item.key] }));
  }, [menu, t, pending]);
  // ແຖບທີ່ຈື່ໄວ້ຖືກປິດ (ບໍລິສັດປິດກະ) = ກັບໄປແຖບທຳອິດ
  const activeKey = railNav.some((item) => item.key === savedKey) ? savedKey : railNav[0]?.key ?? 'daily';
  const active = railNav.find((item) => item.key === activeKey);
  const title = t('accountAppAttendance');

  return (
    <AppPage title={active?.label ?? title} subtitle={title} railNav={railNav} railActiveKey={activeKey} onRailSelect={setActiveKey}>
      {PAGES[activeKey]}
    </AppPage>
  );
};

export default AttendanceWindow;
