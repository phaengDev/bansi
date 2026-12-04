import { Component, Suspense, type ReactNode } from 'react';
import { Button, Loader } from 'rsuite';
import { useT } from '../../context/LanguageContext';

const WindowLoading = () => {
  const t = useT();
  return <div className="app-window-state"><Loader size="md" content={t('loadingDots')} vertical /></div>;
};

const WindowLoadFailed = () => {
  const t = useT();
  return (
    <div className="app-window-state" role="alert">
      <span className="app-window-state-icon"><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /></span>
      <p className="app-window-state-text">{t('windowLoadFailed')}</p>
      {/* ໂຫຼດໜ້າໃໝ່ — ໜ້າຕ່າງທີ່ເປີດຢູ່ເປີດຄືນເອງ (windowMemory); ມີລຸ້ນໃໝ່ຂຶ້ນ server ກໍ່ໄດ້ໄຟລ໌ໃໝ່ */}
      <Button appearance="primary" onClick={() => window.location.reload()}>
        <i className="fa-solid fa-rotate-right me-2" aria-hidden="true" />{t('windowLoadRetry')}
      </Button>
    </div>
  );
};

/** ໜ້າຕ່າງເປີດບໍ່ໄດ້ (ໄຟລ໌ໂຫຼດບໍ່ໄດ້: ເນັດຂາດ / ມີລຸ້ນໃໝ່ຂຶ້ນ server ແລ້ວ, ຫຼື ໜ້າລົ້ມ) — ບອກໃນໜ້າຕ່າງນັ້ນ ບໍ່ໃຫ້ທັງ desktop ລົ້ມ */
class WindowErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('window failed to open', error);
  }

  render() {
    return this.state.failed ? <WindowLoadFailed /> : this.props.children;
  }
}

/** ເນື້ອໃນຂອງໜ້າຕ່າງ: ລະຫວ່າງໂຫຼດ = ກຳລັງໂຫຼດ, ໂຫຼດບໍ່ສຳເລັດ = ຂໍ້ຄວາມ + ປຸ່ມລອງໃໝ່ */
const WindowContent = ({ children }: { children: ReactNode }) => (
  <WindowErrorBoundary>
    <Suspense fallback={<WindowLoading />}>{children}</Suspense>
  </WindowErrorBoundary>
);

export default WindowContent;
