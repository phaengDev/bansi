import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

type Props = {
  /** ຈຸດທີ່ຄລິກຂວາ (clientX/clientY) — ເມນູຍັບເຂົ້າໃນຈໍເອງຖ້າລົ້ນ */
  x: number;
  y: number;
  /** 'above' = ເມນູຂຶ້ນເທິງຈຸດ y (ເປີດຈາກປຸ່ມໃນ taskbar) */
  placement?: 'point' | 'above';
  /** ປຸ່ມທີ່ເປີດເມນູນີ້ — ຄລິກມັນບໍ່ນັບວ່າ "ຄລິກບ່ອນອື່ນ" (ປຸ່ມເປີດ/ປິດເອງ) */
  anchorRef?: RefObject<HTMLElement | null>;
  ariaLabel: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * ກອບຂອງເມນູຄລິກຂວາທຸກອັນ (ລາຍການໃນ Start menu, ກອບກຸ່ມເທິງ desktop) — ແກ້ວເຂັ້ມ ວາງຕາມຈຸດທີ່ຄລິກ.
 * ປິດເມື່ອຄລິກບ່ອນອື່ນ, ກົດ Esc, ປ່ຽນຂະໜາດຈໍ ຫຼື ສະຫຼັບໜ້າຕ່າງ. ເນື້ອໃນ (ຫົວ + ປຸ່ມ) ມາຈາກຜູ້ໃຊ້.
 * render ຜ່ານ portal ໄປທີ່ .life-desktop (ໄດ້ສີຕາມພາບພື້ນຫຼັງ) — ຢູ່ໃນ taskbar (backdrop-filter) ແລ້ວ position: fixed
 * ຈະອີງ taskbar ແທນຈໍ ເມນູຈຶ່ງຫຼຸດອອກນອກຈໍ
 */
const ContextMenu = ({ x, y, placement = 'point', anchorRef, ariaLabel, onClose, children }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  // ວັດຂະໜາດແທ້ກ່ອນ paint ແລ້ວຍັບເຂົ້າ — ຄລິກໃກ້ຂອບຂວາ/ລຸ່ມ ເມນູບໍ່ລົ້ນຈໍ
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // offset* = ຂະໜາດເຕັມ (getBoundingClientRect ໄດ້ຂະໜາດທີ່ animation ຫຍໍ້ໄວ້ — ເມນູຈຶ່ງຊິດຂອບຈໍ)
    const { offsetWidth: width, offsetHeight: height } = el;
    const top = placement === 'above' ? y - height - 10 : y;
    setPos({
      left: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(top, window.innerHeight - height - 8)),
    });
  }, [x, y, placement]);

  useEffect(() => {
    const onPointerAway = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !anchorRef?.current?.contains(target)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onPointerAway);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onClose);
    window.addEventListener('blur', onClose);
    return () => {
      document.removeEventListener('mousedown', onPointerAway);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose, anchorRef]);

  return createPortal(
    <div
      ref={ref}
      className="life-context-menu"
      role="menu"
      aria-label={ariaLabel}
      style={{ left: pos.left, top: pos.top }}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </div>,
    document.querySelector('.life-desktop') ?? document.body,
  );
};

export default ContextMenu;
