import { useMemo, type ReactNode } from 'react';
import AppPage from '../../../components/Elements/AppPage';
import { useT } from '../../../context/LanguageContext';
import { ATTENDANCE_MENU, toRailNav, withFeatures } from '../../account/config/SidebarPopup';
import { featureOn, useAccountSetting } from '../../account/accountSettings';
import { useHrPending } from '../hrPending';
import AttendanceDaily from './AttendanceDaily';
import AttendanceMonthly from './AttendanceMonthly';
import CorrectionPage from './CorrectionPage';
import HolidayPage from './HolidayPage';
import LeavePage from './LeavePage';
import LeaveTypePage from './LeaveTypePage';
import OvertimePage from './OvertimePage';
import ShiftPage from './ShiftPage';
import RosterPage from './RosterPage';
import { useRailKey } from '../../account/windowMemory';

const PAGES: Record<string, ReactNode> = {
  daily: <AttendanceDaily />,
  monthly: <AttendanceMonthly />,
  leaves: <LeavePage />,
  corrections: <CorrectionPage />,
  overtime: <OvertimePage />,
  roster: <RosterPage />,
  shifts: <ShiftPage />,
  holidays: <HolidayPage />,
  leaveTypes: <LeaveTypePage />,
};

/**
 * ໜ້າຕ່າງ ການເຂົ້າ-ອອກວຽກ — ແຖບຊ້າຍ: ລາຍວັນ, ລາຍເດືອນ, ຄຳຂໍລາພັກ, ລ່ວງເວລາ (OT), ຕາຕະລາງກະ + ກະເຮັດວຽກ
 * (ສະເພາະບໍລິສັດທີ່ເປີດໃຊ້ກະ), ວັນພັກ, ປະເພດການລາພັກ.
 * ພະນັກງານສະແກນຜ່ານ app ມືຖື (POST /attendance/scan) ພາຍໃນໄລຍະຂອງບໍລິສັດ (ຂໍ້ມູນບໍລິສັດ → ທີ່ຕັ້ງ)
 */
const AttendanceWindow = () => {
  const t = useT();
  const setting = useAccountSetting();
  const menu = useMemo(() => withFeatures(ATTENDANCE_MENU, (f) => featureOn(setting, f)), [setting]);
  const [savedKey, setActiveKey] = useRailKey('attendance', ATTENDANCE_MENU);
  const pending = useHrPending();
  // ຕົວເລກສີແດງ = ຄຳຂໍລາພັກ / ແຈ້ງລືມສະແກນ ທີ່ລໍຖ້າອະນຸມັດ
  const railNav = useMemo(() => toRailNav(menu, t).map((item) => ({
    ...item,
    badge: item.key === 'leaves' ? pending?.leave : item.key === 'corrections' ? pending?.correction : undefined,
  })), [menu, t, pending]);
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
