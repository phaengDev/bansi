import { useState, useSyncExternalStore } from 'react';

/**
 * ຕິດຕັ້ງເວັບເປັນໂປຣແກຣມ (ໄອຄອນຢູ່ໜ້າຈໍ Windows / Mac) — public/manifest.json ບອກຊື່ ແລະ ໄອຄອນ.
 * Chrome / Edge ສົ່ງ `beforeinstallprompt` ມາເທື່ອດຽວ ແລະ ອາດມາກ່ອນ React ເລີ່ມ, main.tsx ຈຶ່ງ import ໄຟລ໌ນີ້ໄວ້ຮັບແຕ່ຕົ້ນ.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pending: InstallPromptEvent | null = null;
const standalone = window.matchMedia('(display-mode: standalone)');
const browserTab = window.matchMedia('(display-mode: browser)');
let installed = standalone.matches;
/** ໜ້ານີ້ເປີດຢູ່ໃນໜ້າຕ່າງຂອງໂປຣແກຣມ (ບໍ່ແມ່ນແທັບຂອງ browser) */
let inApp = standalone.matches;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  pending = event as InstallPromptEvent;
  notify();
});
window.addEventListener('appinstalled', () => {
  pending = null;
  installed = true;
  notify();
});

// ຕິດຕັ້ງແລ້ວ Chrome ຍ້າຍແທັບເຂົ້າໜ້າຕ່າງໂປຣແກຣມທັນທີ. ເຕັມຈໍ (F11) = ບໍ່ແມ່ນທັງສອງ → ຈື່ຄ່າເກົ່າໄວ້
const updateInApp = () => {
  if (standalone.matches === browserTab.matches) return;
  inApp = standalone.matches;
  notify();
};
standalone.addEventListener('change', updateInApp);
browserTab.addEventListener('change', updateInApp);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** ວິທີຕິດຕັ້ງເອງ (dict key) — ໃຊ້ເມື່ອ browser ບໍ່ໃຫ້ໜ້າເວັບເປີດກ່ອງຕິດຕັ້ງ */
const manualSteps = () => {
  if (/Edg\//.test(navigator.userAgent)) return 'installAppStepsEdge';
  return 'onbeforeinstallprompt' in window ? 'installAppStepsChrome' : 'installAppStepsOther';
};

export const useInApp = () => useSyncExternalStore(subscribe, () => inApp);

export const useInstallApp = () => {
  /** ເປີດຢູ່ໃນໂປຣແກຣມແລ້ວ ຫຼື ຫາກໍຕິດຕັ້ງສຳເລັດ */
  const isInstalled = useSyncExternalStore(subscribe, () => installed);

  /** dict key ຂອງວິທີຕິດຕັ້ງເອງ — ສະແດງຫຼັງກົດປຸ່ມ ຖ້າເປີດກ່ອງຕິດຕັ້ງບໍ່ໄດ້ */
  const [steps, setSteps] = useState<string | null>(null);

  const install = () => {
    if (!pending) return setSteps((shown) => (shown ? null : manualSteps()));
    void pending.prompt();
    pending = null; // ໃຊ້ໄດ້ເທື່ອດຽວ
  };

  return { isInstalled, install, steps };
};
