import { lazy, useRef, useState } from 'react';
import AppWindow, { type AppWindowLabels } from '../../components/Elements/AppWindow';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import WindowContent from '../account/WindowContent';
import { useQuoteRequests } from './crmApi';

const QuotePage = lazy(() => import('./QuotePage'));

/**
 * ບ່ອນເປີດເອກະສານ CRM ສຳລັບຜູ້ທີ່ບໍ່ມີເມນູ "ໃບສະເໜີລາຄາ" (ເຊັ່ນ ຜູ້ຕິດຕາມທີ່ຖືກເພີ່ມເຂົ້າ) — ກົດແຈ້ງເຕືອນແລ້ວ
 * ເປີດໜ້າເອກະສານເຕັມໃນໜ້າຕ່າງຂອງມັນເອງ (ຂະຫຍາຍເຕັມ desktop). Shell ໃສ່ສະເພາະເມື່ອຜູ້ໃຊ້ບໍ່ມີເມນູນັ້ນ
 */
const QuoteHost = ({ desktopRef, labels }: { desktopRef: React.RefObject<HTMLElement | null>; labels: AppWindowLabels }) => {
  const t = useT();
  const [id, setId] = useState<number | null>(null);
  const dirty = useRef(false);
  const open = (next: number) => {
    dirty.current = false;
    setId(next);
  };
  useQuoteRequests((next) => {
    if (id === next) return;
    if (id && dirty.current) Notific.confirm(t('crmLeaveUnsaved'), () => open(next));
    else open(next);
  });
  const close = () => {
    if (dirty.current) Notific.confirm(t('crmLeaveUnsaved'), () => setId(null));
    else setId(null);
  };

  return (
    <AppWindow open={!!id} onClose={close} desktopRef={desktopRef} ariaLabel={t('accountAppCrmQuotes')} icon="fa-file-signature"
      title={t('accountAppCrmQuotes')} defaultMaximized labels={labels}
    >
      <WindowContent>
        {/* WindowContent ມີ Suspense + ບອກເມື່ອໂຫຼດໄຟລ໌ບໍ່ໄດ້ */}
        {id && (
          <QuotePage key={id} id={id} onBack={() => setId(null)} onChanged={() => undefined}
            onDirty={(next) => { dirty.current = next; }}
          />
        )}
      </WindowContent>
    </AppWindow>
  );
};

export default QuoteHost;
