import { useHrPending } from '../hr/hrPending';
import { useCrmDue } from '../crm/crmDue';
import { useAccountingPending } from './accountingPending';
import type { ShortcutId } from './DesktopShared';

/**
 * ຕົວເລກສີແດງຂອງເມນູ = ຄຳຮ້ອງທີ່ລໍຖ້າ HR (ການເຂົ້າ-ອອກວຽກ: ລາພັກ + ລືມສະແກນ + OT + ແລກກະ; ເງິນເດືອນ: ເບີກເງິນລໍຖ້າອະນຸມັດ;
 * ການເຄື່ອນໄຫວ). ໂຫຼດຢູ່ <AccountShell> ບ່ອນດຽວ — ໄອຄອນເທິງ desktop ແລະ ປຸ່ມກຸ່ມທີ່ປິດໄວ້ໃນ taskbar ໃຊ້ຮ່ວມກັນ.
 * ບັນທຶກບັນຊີປະຈຳວັນ = ເງິນເດືອນ / ເງິນເບີກ ທີ່ HR ສົ່ງມາ ລໍຖ້າບັນຊີ.
 * ໃບສະເໜີລາຄາ = ໃບຂອງຂ້ອຍທີ່ຮອດ / ກາຍມື້ນັດຕິດຕາມ (crm = ບັນຊີນີ້ມີເມນູນັ້ນ).
 * ຂອງຂ້ອຍ (ລໍອະນຸມັດ / ແຈ້ງເຕືອນ) ບອກຢູ່ປຸ່ມ "ຂອງຂ້ອຍ" ໃນ taskbar (MySpaceTray)
 */
export const useMenuBadges = (crm = false) => {
  const pending = useHrPending();
  const accounting = useAccountingPending()?.counts.total ?? 0;
  const crmDue = useCrmDue(crm);
  return (id: ShortcutId) => {
    if (id === 'journal') return accounting;
    if (id === 'crmQuotes') return crmDue;
    if (!pending) return 0;
    // ການເຂົ້າ-ອອກວຽກ = ລາພັກ + ລືມສະແກນ + ຄຳຂໍ OT + ແລກກະ (ມາວຽກວັນພັກບໍ່ມີ OT ຢູ່ "ຕ້ອງຕິດຕາມ")
    if (id === 'attendance') return pending.leave + pending.correction + (pending.ot_request ?? 0) + (pending.swap ?? 0);
    // ເງິນເດືອນ = ເບີກເງິນລໍຖ້າ HR ອະນຸມັດ (ການຈ່າຍເປັນວຽກຂອງບັນຊີ)
    if (id === 'payroll') return pending.advance;
    if (id === 'movements') return pending.movement ?? 0;
    if (id === 'resignations') return pending.resign ?? 0;
    // ຊັບສິນ = ຄຳຂໍເບີກທີ່ລໍຖ້າອະນຸມັດ + ອະນຸມັດແລ້ວ ລໍເບີກໃຫ້
    if (id === 'assets') return pending.asset ?? 0;
    // ສະເໜີງົບ = ລໍອະນຸມັດ + (ບໍລິສັດບໍ່ມີໂມດູນບັນຊີ) ລໍ HR ຈ່າຍ / ຢືນຢັນ
    if (id === 'budgetRequests') return pending.budget ?? 0;
    if (id === 'appraisals') return pending.appraisal ?? 0;
    return 0;
  };
};
