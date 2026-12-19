import { useEffect, useState } from 'react';
import { getApi } from '../../utils/configApi';

/** ໂຫຼດຄືນທຸກ 5 ນາທີ (ມື້ນັດປ່ຽນຊ້າ — ບໍ່ຕ້ອງຖີ່) + ຕອນກັບມາເບິ່ງແທັບ + ຕອນ CRM ບັນທຶກ (refreshCrmDue) */
const EVERY_MS = 5 * 60_000;
const EVENT = 'crm-due-refresh';

/** ບອກໄອຄອນ desktop ໃຫ້ນັບໃໝ່ — ເອີ້ນຫຼັງບັນທຶກການຕິດຕາມ / ປ່ຽນຂັ້ນ */
export const refreshCrmDue = () => window.dispatchEvent(new Event(EVENT));

/**
 * ຕົວເລກສີແດງຂອງໄອຄອນ "ໃບສະເໜີລາຄາ" = ໃບຂອງຂ້ອຍ (ສ້າງ / ຮັບຜິດຊອບ / ຕິດຕາມ) ທີ່ຮອດ ຫຼື ກາຍມື້ນັດຕິດຕາມ.
 * enabled = ບັນຊີນີ້ມີເມນູໃບສະເໜີລາຄາ; ໂຫຼດບໍ່ໄດ້ = 0
 */
export const useCrmDue = (enabled: boolean) => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const load = async () => {
      try {
        const res = await getApi('/crm/summary', { params: { scope: 'mine' } });
        const due = res.data?.data?.due;
        if (alive) setCount(Array.isArray(due) ? due.filter((q: { due?: boolean }) => q.due).length : 0);
      } catch {
        // ເນັດຂາດ / ບໍ່ມີສິດ — ບໍ່ສະແດງຕົວເລກ
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    void load();
    const timer = window.setInterval(load, EVERY_MS);
    window.addEventListener(EVENT, load);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener(EVENT, load);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled]);
  return enabled ? count : 0;
};
