import { useHrPending } from '../hr/hrPending';
import { useAccountingPending } from './accountingPending';
import type { ShortcutId } from './DesktopShared';

// ແຍກໄຟລ໌ຈາກ DesktopShared: accountingPending → accountMenus → DesktopShared (shortcuts) — ຢູ່ໃນ DesktopShared = import ວົນ

/**
 * ຕົວເລກສີແດງຂອງເມນູ = ຄຳຮ້ອງທີ່ລໍຖ້າ HR (ການເຂົ້າ-ອອກວຽກ: ລາພັກ + ລືມສະແກນ; ເງິນເດືອນ: ເບີກເງິນລໍຖ້າອະນຸມັດ;
 * ການເຄື່ອນໄຫວ) ແລະ ວຽກທີ່ລໍຖ້າບັນຊີ (ບັນທຶກບັນຊີປະຈຳວັນ). ໂຫຼດຢູ່ <AccountShell> ບ່ອນດຽວ — ໄອຄອນເທິງ desktop ແລະ
 * ປຸ່ມກຸ່ມທີ່ປິດໄວ້ໃນ taskbar ໃຊ້ຮ່ວມກັນ.
 * ຂອງຂ້ອຍ (ລໍອະນຸມັດ / ແຈ້ງເຕືອນ) ບອກຢູ່ປຸ່ມ "ຂອງຂ້ອຍ" ໃນ taskbar (MySpaceTray)
 */
export const useMenuBadges = () => {
  const pending = useHrPending();
  const desk = useAccountingPending();
  return (id: ShortcutId) => {
    // ບັນທຶກບັນຊີປະຈຳວັນ = ວຽກທີ່ HR ສົ່ງມາລໍຖ້າບັນຊີ (ເງິນເດືອນ, ຈ່າຍເງິນເບີກ, ຢືນຢັນເງິນຄືນ)
    if (id === 'journal') return desk?.counts.total ?? 0;
    if (!pending) return 0;
    if (id === 'attendance') return pending.leave + pending.correction;
    // ເງິນເດືອນ = ເບີກເງິນລໍຖ້າ HR ອະນຸມັດ (ການຈ່າຍເປັນວຽກຂອງບັນຊີ)
    if (id === 'payroll') return pending.advance;
    if (id === 'movements') return pending.movement ?? 0;
    return 0;
  };
};
