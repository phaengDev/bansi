import React, { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useT } from '../../context/LanguageContext';
import { useIsTouch } from '../../utils/hook/useMediaQuery';
import { isFolderId, menuGroupByKey, type DesktopFolder, type LifeOutletContext, type MenuGroupKey, type ShortcutId } from './DesktopShared';
import type { AccountMenu } from './accountMenus';
import DesktopGlance, { hasGlance, useGlanceHidden } from './DesktopGlance';
import ContextMenu from './ContextMenu';
import FullscreenToggle from './FullscreenToggle';

type DragState = {
  id: string;
  /** ລາກມາຈາກກຸ່ມທີ່ເປີດຢູ່ ແລະ ຍັງບໍ່ອອກນອກກອບ — ອອກເມື່ອໃດ ຈຶ່ງອອກຈາກກຸ່ມມາລາກຕໍ່ເທິງ desktop */
  folderId?: string;
  pointerId: number;
  offsetX: number;
  offsetY: number;
  /** ຈາກ pointer ຫາກາງໄອຄອນທີ່ຈັບຢູ່ — ກາງໄອຄອນໄປທັບໄອຄອນອື່ນ = ປ່ອຍແລ້ວຈະເປັນກຸ່ມ */
  probeX: number;
  probeY: number;
  startX: number;
  startY: number;
  /** ບ່ອນ pointer ຫຼ້າສຸດ — ເລື່ອນໜ້າເອງຕອນລາກໄປຊິດຂອບ (autoScroll) */
  lastX: number;
  lastY: number;
  /** ພ້ອມລາກ: ເມົ້າ = ທັນທີ, ນິ້ວ = ຫຼັງກົດຄ້າງ (HOLD_MS) — ກ່ອນນັ້ນ ການເລື່ອນນິ້ວແມ່ນເລື່ອນໜ້າ */
  armed: boolean;
  dragging: boolean;
};

/** ນິ້ວກົດຄ້າງດົນເທົ່ານີ້ (ms) ຈຶ່ງຈັບໄອຄອນຂຶ້ນ ຄືໜ້າຫຼັກຂອງໂທລະສັບ — ໄວກວ່າເມນູກົດຄ້າງຂອງ Android (500) */
const HOLD_MS = 380;
/** ນິ້ວຂະຍັບເກີນນີ້ (px) ກ່ອນຄົບເວລາ = ກຳລັງເລື່ອນໜ້າ ບໍ່ແມ່ນກົດຄ້າງ */
const HOLD_SLOP = 10;
/** ລາກເຂົ້າໃກ້ຂອບເທິງ/ລຸ່ມເທົ່ານີ້ (px) = ໜ້າເລື່ອນຕາມ */
const SCROLL_EDGE = 56;

/**
 * ໄອຄອນອື່ນທີ່ຢູ່ກ້ອງຈຸດ (x, y): `dropId` = ກ່ອງໄອຄອນເທິງ desktop (ທັບແລ້ວເປັນກຸ່ມ),
 * `folderSlot` = ຊ່ອງໃນກຸ່ມທີ່ເປີດຢູ່ (ສະລັບລຳດັບ)
 */
const dropTargetAt = (x: number, y: number, draggedId: string, attribute: 'dropId' | 'folderSlot') =>
  document.elementsFromPoint(x, y)
    .map((element) => (element as HTMLElement).dataset?.[attribute])
    .find((id) => id && id !== draggedId) ?? null;

/**
 * The desktop "app launcher" view — wallpaper and the shortcut icons, freely draggable to anywhere
 * on the desktop (position remembered per-browser). Rendered by <LifeShell> via <Outlet> as the
 * index route of `life/*`; the taskbar, popups, brand/user menu, and Start menu all live in
 * <LifeShell> so they persist no matter which `life/*` page is active.
 *
 * ໄອຄອນຢູ່ໃນກອບຕາມກຸ່ມເມນູ (ບັນຊີ / ບຸກຄະລາກອນ / ທົ່ວໄປ) — ລາກຍ້າຍໄດ້ພາຍໃນກອບຂອງມັນ ·
 * ລາກໄອຄອນໄປທັບອີກອັນ = ຈັດເປັນກຸ່ມ (ຄືໜ້າຫຼັກຂອງໂທລະສັບ) · ຄລິກກຸ່ມ = ເປີດເບິ່ງ ແລະ ປ່ຽນຊື່ ·
 * ລາກໄອຄອນອອກນອກກອບກຸ່ມ = ເອົາອອກຈາກກຸ່ມ.
 *
 * Dragging uses pointer events (not the HTML5 drag-and-drop API — it's flaky across browsers and
 * doesn't work on touch), same technique as dragging an <AppWindow> popup by its titlebar. With a mouse
 * the drag starts at once; with a finger a plain swipe scrolls the page and only a press-and-hold
 * (HOLD_MS) picks the icon up — otherwise a phone could not be scrolled by touching an icon. Move/up are
 * heard on window so a drag carries on after its icon leaves the folder popup and remounts on the desktop.
 */
const AccountDesktopMenu: React.FC = () => {
  const { openShortcut, desktopLayout, menus, openWindows, badgeOf } = useOutletContext<LifeOutletContext>();
  const [glanceHidden, setGlanceHidden] = useGlanceHidden();
  const glance = hasGlance(menus);
  const { items, sections, framed, dragTo, dropItem, pullFromFolder, moveInFolder, renameFolder, setArea, grid, closeSection, locked } = desktopLayout;
  const t = useT();
  const touch = useIsTouch();
  const containerRef = useRef<HTMLElement>(null);
  const folderPanelRef = useRef<HTMLElement>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const wasDraggingRef = useRef(false);
  const holdTimerRef = useRef(0);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  /** ໄອຄອນທີ່ກຳລັງຖືກທັບ — ປ່ອຍຕອນນີ້ = ລວມເປັນກຸ່ມ (ຫຼື ສະລັບລຳດັບ ຖ້າລາກຢູ່ໃນກຸ່ມ) */
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  /** ໄອຄອນໃນກຸ່ມທີ່ລາກຢູ່ ເລື່ອນຈາກບ່ອນເດີມເທົ່າໃດ (ຍັງຢູ່ໃນກອບກຸ່ມ) */
  const [folderDragOffset, setFolderDragOffset] = useState<{ x: number; y: number } | null>(null);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  /** ໄອຄອນເຂົ້າມາຄົບແລ້ວ — ອັນທີ່ເກີດໃໝ່ພາຍຫຼັງ (ກຸ່ມໃໝ່, ອອກຈາກກຸ່ມ) ຂຶ້ນທັນທີ ບໍ່ລໍຖ້າຕາມລຳດັບ */
  const [settled, setSettled] = useState(false);
  /** ເມນູຄລິກຂວາຂອງກອບກຸ່ມ (ບັນຊີ / ບຸກຄະລາກອນ / …) — ປິດກອບໄປໄວ້ທີ່ taskbar */
  const [groupMenu, setGroupMenu] = useState<{ key: MenuGroupKey; x: number; y: number } | null>(null);

  const menuById = new Map(menus.map((menu) => [menu.id, menu]));
  const membersOf = (folder: DesktopFolder) => folder.items.flatMap((id) => menuById.get(id) ?? []);
  const folderName = (folder: DesktopFolder) => folder.name.trim() || t('desktopFolderUntitled');
  const openFolder = items.find((item) => item.id === openFolderId)?.folder;

  /**
   * ບອກຂະໜາດຂອງພື້ນທີ່ວາງໄອຄອນໃຫ້ຮູ້ຢູ່ສະເໝີ — ຕາໜ່າງຕັ້ງຕົ້ນຄິດຈຳນວນແຖວຕໍ່ຖັນຈາກຄວາມສູງອັນນີ້
   * ຈຶ່ງລຽງລົງທາງລຸ່ມແລ້ວຂຶ້ນຖັນໃໝ່ພໍດີກັບຈໍ ບໍ່ວ່າຈະມີປຸ່ມລັດຈັກອັນ ຫຼື ປ່ຽນຂະໜາດໜ້າຕ່າງແນວໃດ
   */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      // ຄ່າເກົ່າຄືນອັນເກົ່າ — ບໍ່ໃຫ້ render ຊ້ຳໂດຍບໍ່ຈຳເປັນ
      setArea((current) =>
        current.width === width && current.height === height ? current : { width, height });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [setArea]);

  // ລຳດັບການເຂົ້າມາ (--shortcut-order) ໃຊ້ສະເພາະຕອນເປີດໜ້າ — ເກີນເວລາທີ່ໄອຄອນສຸດທ້າຍເຂົ້າມາແລ້ວ
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!openFolderId) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenFolderId(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [openFolderId]);

  /** ນິ້ວກົດຄ້າງຄົບເວລາ — ຈັບໄອຄອນຂຶ້ນ, ຈາກນີ້ການເລື່ອນນິ້ວແມ່ນລາກ ບໍ່ແມ່ນເລື່ອນໜ້າ */
  const pickUp = () => {
    const state = dragStateRef.current;
    if (!state) return;
    state.armed = true;
    wasDraggingRef.current = true; // ປ່ອຍນິ້ວໂດຍບໍ່ໄດ້ລາກ ກໍ່ບໍ່ເປີດເມນູ
    setDraggedId(state.id);
    navigator.vibrate?.(15);
  };

  const dropHold = () => {
    window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = 0;
  };

  const startDrag = (event: React.PointerEvent<HTMLButtonElement>, id: string, folderId?: string) => {
    // ລັອກໄອຄອນ (ຕັ້ງຄ່າ Desktop) — ບໍ່ເລີ່ມລາກເລີຍ, ຄລິກເປີດເມນູໄດ້ຄືເກົ່າ
    if (event.button !== 0 || locked) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const icon = event.currentTarget.querySelector('.life-desktop-shortcut-icon')!.getBoundingClientRect();
    const byMouse = event.pointerType === 'mouse';
    wasDraggingRef.current = false;
    dropHold();
    dragStateRef.current = {
      id,
      folderId,
      pointerId: event.pointerId,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      probeX: icon.left + icon.width / 2 - event.clientX,
      probeY: icon.top + icon.height / 2 - event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      armed: byMouse,
      dragging: false,
    };
    if (byMouse) event.currentTarget.setPointerCapture(event.pointerId);
    else holdTimerRef.current = window.setTimeout(pickUp, HOLD_MS);
  };

  /**
   * ອອກນອກກອບກຸ່ມແລ້ວ ໄອຄອນຈະໄປເປັນປຸ່ມເທິງ desktop — ຕັ້ງ offset ໃໝ່ໃຫ້ກາງໄອຄອນຂອງປຸ່ມນັ້ນຢູ່ບ່ອນດຽວ
   * ກັບກາງໄອຄອນທີ່ຈັບຢູ່. ກ່ອງໄອຄອນຢູ່ບ່ອນດຽວກັນໃນທຸກປຸ່ມ ຈຶ່ງວັດຈາກປຸ່ມໃດກໍ່ໄດ້ (offset* ບໍ່ນັບ transform)
   */
  const alignToDesktopButton = (state: DragState, container: HTMLElement) => {
    const icon = container.querySelector<HTMLElement>('.life-desktop-shortcut > .life-desktop-shortcut-icon');
    const button = icon?.parentElement;
    const iconCenterX = icon && button ? button.clientLeft + icon.offsetLeft + icon.offsetWidth / 2 : grid.width / 2;
    const iconCenterY = icon && button ? button.clientTop + icon.offsetTop + icon.offsetHeight / 2 : grid.height / 2;
    state.offsetX = iconCenterX - state.probeX;
    state.offsetY = iconCenterY - state.probeY;
  };

  /** ບ່ອນຂອງໄອຄອນທີ່ລາກຢູ່ ໃນພື້ນທີ່ວາງ (ນັບສ່ວນທີ່ເລື່ອນໄປແລ້ວ) — ບໍ່ອອກນອກຈໍ ຫຼື ນອກກອບສຸດທ້າຍ */
  const desktopPositionOf = (state: DragState, container: HTMLElement) => {
    const rect = container.getBoundingClientRect();
    const maxX = Math.max(container.clientWidth, ...sections.map((frame) => frame.x + frame.width)) - grid.width;
    const maxY = Math.max(container.clientHeight, ...sections.map((frame) => frame.y + frame.height)) - grid.height;
    return {
      x: Math.min(Math.max(0, maxX), Math.max(0, state.lastX - rect.left + container.scrollLeft - state.offsetX)),
      y: Math.min(Math.max(0, maxY), Math.max(0, state.lastY - rect.top + container.scrollTop - state.offsetY)),
    };
  };

  const handlePointerMove = useEffectEvent((event: PointerEvent) => {
    const state = dragStateRef.current;
    const container = containerRef.current;
    if (!state || state.pointerId !== event.pointerId || !container) return;

    state.lastX = event.clientX;
    state.lastY = event.clientY;
    const moved = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
    if (!state.armed) {
      if (moved > HOLD_SLOP) {
        dropHold();
        dragStateRef.current = null;
      }
      return;
    }

    if (!state.dragging) {
      if (moved < 6) return;
      state.dragging = true;
      wasDraggingRef.current = true;
      setDraggedId(state.id);
    }

    const probeX = event.clientX + state.probeX;
    const probeY = event.clientY + state.probeY;

    if (state.folderId) {
      const panel = folderPanelRef.current?.getBoundingClientRect();
      const insidePanel = panel
        && event.clientX >= panel.left && event.clientX <= panel.right
        && event.clientY >= panel.top && event.clientY <= panel.bottom;
      if (insidePanel) {
        setFolderDragOffset({ x: event.clientX - state.startX, y: event.clientY - state.startY });
        setDropTargetId(dropTargetAt(probeX, probeY, state.id, 'folderSlot'));
        return;
      }
      alignToDesktopButton(state, container);
    }

    const next = desktopPositionOf(state, container);

    if (state.folderId) {
      pullFromFolder(state.folderId, state.id as ShortcutId, next);
      state.folderId = undefined;
      setOpenFolderId(null);
      setFolderDragOffset(null);
      setDropTargetId(null);
      return;
    }

    dragTo(state.id, next);
    // ກຸ່ມບໍ່ຊ້ອນເຂົ້າກຸ່ມອື່ນ — ລາກກຸ່ມບໍ່ມີເປົ້າໃຫ້ທັບ
    setDropTargetId(isFolderId(state.id) ? null : dropTargetAt(probeX, probeY, state.id, 'dropId'));
  });

  const endDrag = useEffectEvent((event: PointerEvent) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dropHold();
    dragStateRef.current = null;
    setDraggedId(null);
    setDropTargetId(null);
    setFolderDragOffset(null);
    if (!state.dragging) return;

    const target = event.type === 'pointerup'
      ? dropTargetAt(
        event.clientX + state.probeX,
        event.clientY + state.probeY,
        state.id,
        state.folderId ? 'folderSlot' : 'dropId',
      )
      : null;

    if (state.folderId) {
      if (target) moveInFolder(state.folderId, state.id as ShortcutId, target as ShortcutId);
      return;
    }
    // Let go of a dragged icon: onto another icon → they become a folder; anywhere else → it settles
    // onto the grid, nudged to the nearest free cell so icons stay evenly spaced instead of piling up.
    dropItem(state.id, target);
  });

  useEffect(() => {
    const move = (event: PointerEvent) => handlePointerMove(event);
    const end = (event: PointerEvent) => endDrag(event);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, []);

  // ຈັບໄອຄອນຂຶ້ນແລ້ວ — ບໍ່ໃຫ້ browser ເລື່ອນໜ້າຕາມນິ້ວ (ຕ້ອງບໍ່ແມ່ນ passive ຈຶ່ງໃສ່ເອງ ບໍ່ຜ່ານ React)
  useEffect(() => {
    const container = containerRef.current;
    const holdPage = (event: TouchEvent) => {
      if (dragStateRef.current?.armed && event.cancelable) event.preventDefault();
    };
    container?.addEventListener('touchmove', holdPage, { passive: false });
    // ໃສ່ໃສ່ໄອຄອນໃນກຸ່ມໂດຍກົງ ແລະ ບໍ່ຖອດອອກ: ລາກອອກຈາກກຸ່ມແລ້ວກຸ່ມປິດ ແຕ່ນິ້ວຍັງຕິດກັບໄອຄອນອັນເກົ່າ
    // ທີ່ບໍ່ຢູ່ໃນໜ້າແລ້ວ — event ຂອງມັນບໍ່ຂຶ້ນໄປຫາກອບນອກອີກ
    folderPanelRef.current?.querySelectorAll('button').forEach((button) =>
      button.addEventListener('touchmove', holdPage as EventListener, { passive: false }));
    return () => container?.removeEventListener('touchmove', holdPage);
  }, [openFolderId]);

  /** ລາກໄປຊິດຂອບເທິງ/ລຸ່ມ — ໜ້າເລື່ອນຕາມ ໄອຄອນຢູ່ກັບນິ້ວຄືເກົ່າ */
  const autoScroll = useEffectEvent(() => {
    const state = dragStateRef.current;
    const container = containerRef.current;
    if (!state?.dragging || state.folderId || !container) return;
    const rect = container.getBoundingClientRect();
    const before = container.scrollTop;
    if (state.lastY > rect.bottom - SCROLL_EDGE) container.scrollTop += 8;
    else if (state.lastY < rect.top + SCROLL_EDGE) container.scrollTop -= 8;
    if (container.scrollTop !== before) dragTo(state.id, desktopPositionOf(state, container));
  });

  useEffect(() => {
    if (!draggedId) return;
    let frame = 0;
    const tick = () => {
      autoScroll();
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [draggedId]);

  useEffect(() => () => window.clearTimeout(holdTimerRef.current), []);

  /** ຄລິກທີ່ຕາມຫຼັງການລາກ ບໍ່ນັບເປັນການເປີດ */
  const clickedAfterDrag = () => {
    if (!wasDraggingRef.current) return false;
    wasDraggingRef.current = false;
    return true;
  };

  /** ຄລິກຂວາໃນກອບໃດ (ພື້ນກອບ ຫຼື ໄອຄອນໃນມັນ) = ເມນູຂອງກອບນັ້ນ; ນອກກອບ = ເມນູປົກກະຕິຂອງ browser */
  const openGroupMenu = (event: React.MouseEvent<HTMLElement>) => {
    // ນິ້ວກົດຄ້າງຢູ່ໄອຄອນ = ຈັບໄອຄອນຂຶ້ນ ບໍ່ແມ່ນເປີດເມນູ (Android ສົ່ງ contextmenu ມານຳ)
    if (dragStateRef.current?.armed && wasDraggingRef.current) {
      event.preventDefault();
      return;
    }
    if (!framed) return;
    const container = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - container.left + event.currentTarget.scrollLeft;
    const y = event.clientY - container.top + event.currentTarget.scrollTop;
    const section = sections.find((frame) =>
      x >= frame.x && x <= frame.x + frame.width && y >= frame.y && y <= frame.y + frame.height);
    if (!section) return;
    event.preventDefault();
    setGroupMenu({ key: section.key, x: event.clientX, y: event.clientY });
  };
  const closeGroupMenu = useCallback(() => setGroupMenu(null), []);
  const menuGroup = groupMenu && menuGroupByKey(groupMenu.key);
  /** ຈຳນວນເມນູໃນກອບ (ນັບສະມາຊິກຂອງກຸ່ມໄອຄອນນຳ) */
  const groupMenuCount = items
    .filter((item) => item.section === groupMenu?.key)
    .reduce((sum, item) => sum + (item.folder ? membersOf(item.folder).length : 1), 0);

  const badge = (count: number) => !!count && <em className="life-desktop-shortcut-badge">{count > 99 ? '99+' : count}</em>;

  const renderIcon = (menu: AccountMenu, dropId?: string) => (
    <span className={`life-desktop-shortcut-icon is-${menu.tone}`} data-drop-id={dropId}>
      <i className={menu.iconClass} aria-hidden="true" />
      {badge(badgeOf(menu.id))}
      {menu.locked && (
        <em className="life-desktop-shortcut-lock" title={t('menuLockLocked')}>
          <i className="fa-solid fa-lock" aria-hidden="true" />
        </em>
      )}
    </span>
  );

  return (
    <>
      <FullscreenToggle />
      {/* ພາບລວມຢູ່ຂວາ — ຕອນສະແດງ ພື້ນທີ່ວາງໄອຄອນແຄບລົງ (has-glance) ບໍ່ໃຫ້ໄອຄອນໄປຢູ່ກ້ອງມັນ */}
      {glance && (glanceHidden ? (
        <button type="button" className="acc-glance-pill" onClick={() => setGlanceHidden(false)}>
          <i className="fa-solid fa-chart-simple" /> {t('glanceShow')}
        </button>
      ) : (
        <DesktopGlance menus={menus} openShortcut={openShortcut} openWindows={openWindows} onHide={() => setGlanceHidden(true)} />
      ))}
      <nav
        ref={containerRef}
        className={`life-desktop-shortcuts${glance && !glanceHidden ? ' has-glance' : ''}${settled ? ' is-settled' : ''}${locked ? ' is-locked' : ''}`}
        aria-label={t('lifeShortcutsAriaLabel')}
        onContextMenu={openGroupMenu}
      >
        {/* ກອບຂອງແຕ່ລະກຸ່ມເມນູ — ຢູ່ຫຼັງໄອຄອນ, ບໍ່ຮັບການຄລິກ (ລາກ/ຄລິກໄອຄອນຄືເກົ່າ); ໂມດູນດຽວ = ບໍ່ມີກອບ */}
        {framed && sections.map((section, index) => (
          <div
            key={section.key}
            className={`life-desktop-section is-${section.key}${groupMenu?.key === section.key ? ' is-context' : ''}`}
            style={{
              left: section.x,
              top: section.y,
              width: section.width,
              height: section.height,
              '--section-order': index,
            } as React.CSSProperties}
            aria-hidden="true"
          />
        ))}
        {items.map((item, index) => {
          const menu = item.folder ? undefined : menuById.get(item.id as ShortcutId);
          if (!item.folder && !menu) return null;
          const isDragged = draggedId === item.id;
          const className = [
            'life-desktop-shortcut',
            item.folder && 'is-folder',
            isDragged && 'is-dragging',
            isDragged && dropTargetId && 'is-merging',
            dropTargetId === item.id && 'is-drop-target',
          ].filter(Boolean).join(' ');

          return (
            <button
              type="button"
              key={item.id}
              className={className}
              style={{
                left: item.position.x,
                top: item.position.y,
                width: grid.width,
                '--shortcut-order': index,
              } as React.CSSProperties}
              aria-haspopup={item.folder ? 'dialog' : undefined}
              onClick={(event) => {
                event.stopPropagation();
                if (clickedAfterDrag()) return;
                if (item.folder) setOpenFolderId(item.id);
                else openShortcut(menu!.id);
              }}
              onPointerDown={(event) => startDrag(event, item.id)}
            >
              {item.folder ? (
                <span className="life-desktop-shortcut-icon is-folder" data-drop-id={item.id}>
                  {/* ໄອຄອນນ້ອຍຂອງສະມາຊິກ 3×3 ຄືກຸ່ມໃນໂທລະສັບ */}
                  {membersOf(item.folder).slice(0, 9).map((member) => (
                    <span key={member.id} className={`life-desktop-shortcut-icon is-${member.tone}`} aria-hidden="true">
                      <i className={member.iconClass} />
                    </span>
                  ))}
                  {/* ກຸ່ມ = ລວມຕົວເລກຂອງສະມາຊິກ */}
                  {badge(membersOf(item.folder).reduce((sum, member) => sum + badgeOf(member.id), 0))}
                </span>
              ) : (
                renderIcon(menu!, item.id)
              )}
              <span>{item.folder ? folderName(item.folder) : menu!.name}</span>
            </button>
          );
        })}
      </nav>

      {groupMenu && (
        <ContextMenu x={groupMenu.x} y={groupMenu.y} ariaLabel={t(menuGroup!.label)} onClose={closeGroupMenu}>
          <div className="life-context-menu-head">
            <span className={`life-desktop-shortcut-icon is-${menuGroup!.tone}`}>
              <i className={`fa-solid ${menuGroup!.icon}`} aria-hidden="true" />
            </span>
            <b>{t(menuGroup!.label)}</b>
            <small>{t('desktopGroupApps').replace('{n}', String(groupMenuCount))}</small>
          </div>
          <button
            type="button"
            role="menuitem"
            autoFocus
            onClick={() => {
              setGroupMenu(null);
              closeSection(groupMenu.key);
            }}
          >
            <i className="fa-solid fa-down-left-and-up-right-to-center" aria-hidden="true" /> {t('desktopGroupClose')}
          </button>
          <span className="life-context-menu-note">
            <i className="fa-solid fa-circle-info" aria-hidden="true" /> {t('desktopGroupCloseHint')}
          </span>
        </ContextMenu>
      )}

      {openFolder && (
        <div
          className="life-desktop-folder-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpenFolderId(null);
          }}
        >
          <section ref={folderPanelRef} className={`life-desktop-folder${locked ? ' is-locked' : ''}`} role="dialog" aria-label={folderName(openFolder)}
            onContextMenu={(event) => {
              if (dragStateRef.current?.armed) event.preventDefault();
            }}
          >
            <input
              className="life-desktop-folder-name"
              value={openFolder.name}
              placeholder={t('desktopFolderUntitled')}
              aria-label={t('desktopFolderName')}
              maxLength={40}
              onChange={(event) => renameFolder(openFolder.id, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
            <div className="life-desktop-folder-apps">
              {membersOf(openFolder).map((menu, index) => {
                const isDragged = draggedId === menu.id;
                return (
                  <button
                    type="button"
                    key={menu.id}
                    autoFocus={index === 0}
                    className={`life-desktop-folder-app${isDragged ? ' is-dragging' : ''}${dropTargetId === menu.id ? ' is-drop-target' : ''}`}
                    style={isDragged && folderDragOffset
                      ? { transform: `translate(${folderDragOffset.x}px, ${folderDragOffset.y}px)` }
                      : undefined}
                    data-folder-slot={menu.id}
                    onClick={() => {
                      if (clickedAfterDrag()) return;
                      setOpenFolderId(null);
                      openShortcut(menu.id);
                    }}
                    onPointerDown={(event) => startDrag(event, menu.id, openFolder.id)}
                  >
                    {renderIcon(menu)}
                    <span>{menu.name}</span>
                  </button>
                );
              })}
            </div>
            <p className="life-desktop-folder-hint">
              {locked ? <><i className="fa-solid fa-lock" aria-hidden="true" /> {t('desktopFolderLockedHint')}</> : t(touch ? 'desktopFolderHintTouch' : 'desktopFolderHint')}
            </p>
          </section>
        </div>
      )}
    </>
  );
};

export default AccountDesktopMenu;
