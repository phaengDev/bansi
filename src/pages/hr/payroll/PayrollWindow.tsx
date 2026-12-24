import { useMemo, useState } from 'react';
import AppPage from '../../../components/Elements/AppPage';
import { useT } from '../../../context/LanguageContext';
import { PAYROLL_MENU, toRailNav } from '../../account/config/SidebarPopup';
import { useHrPending } from '../hrPending';
import PayrollList from './PayrollList';
import PayrollDetail from './PayrollDetail';
import PayrollSettingPage from './PayrollSettingPage';
import AdvancePage from './AdvancePage';
import AllowancePage from './AllowancePage';
import WelfarePage from './WelfarePage';
import ExtraPayPage from './ExtraPayPage';
import PayrollTaxReport from './PayrollTaxReport';
import { useRailKey } from '../../account/windowMemory';

/**
 * ໜ້າຕ່າງ ເງິນເດືອນ — ແຖບຊ້າຍ: ໃບເງິນເດືອນປະຈຳເດືອນ (ລາຍການ → ລາຍລະອຽດ), ເງິນອຸດໜູນ, ສະຫວັດດີການ, ລາຍໄດ້ເພີ່ມ, ເງິນເບີກລ່ວງໜ້າ ແລະ ຕັ້ງຄ່າ (ປກສ, ອາກອນ, ການຫັກ)
 */
const PayrollWindow = () => {
  const t = useT();
  const [activeKey, setActiveKey] = useRailKey('payroll', PAYROLL_MENU);
  const [openId, setOpenId] = useState<number | null>(null);
  const [listVersion, setListVersion] = useState(0);
  const pending = useHrPending();
  // ຕົວເລກສີແດງ = ເບີກເງິນທີ່ລໍຖ້າ HR ອະນຸມັດ (ການຈ່າຍເງິນເປັນວຽກຂອງບັນຊີ)
  const railNav = useMemo(() => toRailNav(PAYROLL_MENU, t).map((item) => ({
    ...item,
    badge: item.key === 'advances' && pending ? pending.advance : undefined,
  })), [t, pending]);
  const active = railNav.find((item) => item.key === activeKey);
  const title = t('accountAppPayroll');

  const select = (key: string) => {
    setActiveKey(key);
    setOpenId(null);
  };

  return (
    <AppPage title={active?.label ?? title} subtitle={title} showHeader={activeKey !== 'runs' || !openId} railNav={railNav} railActiveKey={activeKey} onRailSelect={select}>
      {activeKey === 'settings' ? (
        <PayrollSettingPage />
      ) : activeKey === 'allowances' ? (
        <AllowancePage />
      ) : activeKey === 'welfare' ? (
        <WelfarePage />
      ) : activeKey === 'extraPay' ? (
        <ExtraPayPage />
      ) : activeKey === 'advances' ? (
        <AdvancePage />
      ) : activeKey === 'taxReport' ? (
        <PayrollTaxReport />
      ) : openId ? (
        <PayrollDetail id={openId} onBack={() => setOpenId(null)} onChanged={() => setListVersion((v) => v + 1)} />
      ) : (
        <PayrollList key={listVersion} onOpen={setOpenId} />
      )}
    </AppPage>
  );
};

export default PayrollWindow;
