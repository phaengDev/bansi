import { useEffect, useRef } from 'react';

/**
 * ແຈ້ງໜ້າທີ່ເປີດຢູ່ວ່າຂໍ້ມູນປ່ຽນ ຈາກບ່ອນອື່ນ (ເຊັ່ນ ຜູ້ຊ່ວຍ AI ບັນທຶກລາຍຮັບ) — ໜ້ານັ້ນໂຫຼດຄືນເອງ
 * income / expense = ລາຍການຂອງບັນທຶກບັນຊີປະຈຳວັນ, treasury = ຍອດ ແລະ ລາຍການຂອງບັນຊີເງິນສົດ / ທະນາຄານ
 */
export type DataKind = 'income' | 'expense' | 'treasury';

const EVENT = 'app-data-changed';

export const notifyDataChanged = (...kinds: DataKind[]) => {
  window.dispatchEvent(new CustomEvent<DataKind[]>(EVENT, { detail: kinds }));
};

export const useDataChanged = (kind: DataKind, onChange: () => void) => {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    const handler = (event: Event) => {
      if ((event as CustomEvent<DataKind[]>).detail?.includes(kind)) latest.current();
    };
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, [kind]);
};
