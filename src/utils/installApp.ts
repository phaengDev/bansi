import { useState, useSyncExternalStore } from 'react';

/**
 * ຕິດຕັ້ງເວັບເປັນໂປຣແກຣມ (ໄອຄອນຢູ່ໜ້າຈໍ Windows / Mac) — public/manifest.json ບອກຊື່ ແລະ ໄອຄອນ.
 * Chrome / Edge ສົ່ງ `beforeinstallprompt` ມາເທື່ອດຽວ ແລະ ອາດມາກ່ອນ React ເລີ່ມ, main.tsx ຈຶ່ງ import ໄຟລ໌ນີ້ໄວ້ຮັບແຕ່ຕົ້ນ.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pending: InstallPromptEvent | null = null;
let installed = window.matchMedia('(display-mode: standalone)').matches;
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

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** ວິທີຕິດຕັ້ງເອງ (dict key) — ໃຊ້ເມື່ອ browser ບໍ່ໃຫ້ໜ້າເວັບເປີດກ່ອງຕິດຕັ້ງ */
const manualSteps = () => {
  if (/Edg\//.test(navigator.userAgent)) return 'installAppStepsEdge';
  return 'onbeforeinstallprompt' in window ? 'installAppStepsChrome' : 'installAppStepsOther';
};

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
