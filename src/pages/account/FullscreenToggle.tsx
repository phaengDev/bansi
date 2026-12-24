import { useSyncExternalStore } from 'react';
import { useT } from '../../context/LanguageContext';
import { useInApp } from '../../utils/installApp';

/** ເຕັມໜ້າຈໍ (Fullscreen API) — Safari ເກົ່າໃຊ້ຊື່ webkit */
type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const doc = () => document as FsDocument;
const isFullscreen = () => !!(doc().fullscreenElement ?? doc().webkitFullscreenElement);
const canFullscreen = () => !!(doc().fullscreenEnabled ?? doc().webkitFullscreenEnabled);

const subscribe = (onChange: () => void) => {
  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('webkitfullscreenchange', onChange);
  return () => {
    document.removeEventListener('fullscreenchange', onChange);
    document.removeEventListener('webkitfullscreenchange', onChange);
  };
};

const toggle = () => {
  if (isFullscreen()) {
    (document.exitFullscreen ?? doc().webkitExitFullscreen)?.call(document);
    return;
  }
  const root = document.documentElement as FsElement;
  (root.requestFullscreen ?? root.webkitRequestFullscreen)?.call(root);
};

/** ປຸ່ມແຂວນກາງຂອບເທິງຂອງ desktop — ກົດເພື່ອເຕັມໜ້າຈໍ / ອອກ (ບຣາວເຊີທີ່ບໍ່ຮອງຮັບ ຫຼື ເປີດຈາກໂປຣແກຣມທີ່ຕິດຕັ້ງແລ້ວ = ບໍ່ສະແດງ) */
const FullscreenToggle = () => {
  const t = useT();
  const full = useSyncExternalStore(subscribe, isFullscreen, () => false);
  const inApp = useInApp();
  if (inApp || !canFullscreen()) return null;
  const label = t(full ? 'desktopFullscreenExit' : 'desktopFullscreen');
  return (
    <button type="button" className={`life-fullscreen-tab${full ? ' is-full' : ''}`} onClick={toggle} title={label} aria-label={label}>
      <i className={`fa-solid ${full ? 'fa-compress' : 'fa-expand'}`} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
};

export default FullscreenToggle;
