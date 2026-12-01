import { useCallback, useRef, useState } from 'react';
import { useT } from '../../context/LanguageContext';
import ContextMenu from './ContextMenu';
import type { MenuGroupKey, ShortcutId, useDesktopLayout } from './DesktopShared';

type Props = {
  /** ກອບທີ່ປິດໄວ້ ຕາມລຳດັບທີ່ປິດ (ອັນສຸດທ້າຍ = ຫາກໍ່ປິດ) */
  closed: ReturnType<typeof useDesktopLayout>['closed'];
  badgeOf: (id: ShortcutId) => number;
  onOpen: (key: MenuGroupKey) => void;
  onOpenAll: () => void;
};

const badgeText = (count: number) => (count > 99 ? '99+' : String(count));

/**
 * ກອບກຸ່ມທີ່ປິດໄວ້ (ຄລິກຂວາກອບເທິງ desktop → ປິດກຸ່ມນີ້) — ລວມຢູ່ປຸ່ມດຽວໃນ taskbar ທາງຊ້າຍ.
 * ປິດໄວ້ກຸ່ມດຽວ: ກົດ = ກອບກັບມາທັນທີ. ສອງກຸ່ມຂຶ້ນໄປ: ກົດ = ປ໊ອບອັບຂຶ້ນໃຫ້ເລືອກວ່າຈະເປີດກຸ່ມໃດ (ຫຼື ເປີດທັງໝົດ).
 * ຕົວເລກສີແດງ = ລວມຄຳຮ້ອງທີ່ລໍຖ້າຂອງເມນູໃນກອບທີ່ປິດ — ບໍ່ໃຫ້ຫາຍໄປພ້ອມກອບ
 */
const ClosedGroupsTray = ({ closed, badgeOf, onOpen, onOpenAll }: Props) => {
  const t = useT();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [picker, setPicker] = useState<{ x: number; y: number } | null>(null);
  const closePicker = useCallback(() => setPicker(null), []);

  if (!closed.length) return null;

  const pendingOf = (ids: ShortcutId[]) => ids.reduce((sum, id) => sum + badgeOf(id), 0);
  const total = closed.reduce((sum, { ids }) => sum + pendingOf(ids), 0);
  const single = closed.length === 1 ? closed[0] : null;
  // ຫາກໍ່ປິດ = ໜ້າສຸດຂອງກອງ
  const [front, back] = [...closed].reverse();
  const label = single
    ? `${t(single.group.label)} · ${t('desktopGroupReopen')}`
    : `${t('desktopGroupsClosed')} (${closed.length}) · ${t('desktopGroupsPick')}`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`life-taskbar-group-btn${picker ? ' is-active' : ''}`}
        title={label}
        aria-label={label}
        aria-haspopup={single ? undefined : 'menu'}
        aria-expanded={single ? undefined : !!picker}
        onClick={() => {
          if (single) {
            onOpen(single.group.key);
            return;
          }
          if (picker) {
            setPicker(null);
            return;
          }
          const rect = buttonRef.current!.getBoundingClientRect();
          setPicker({ x: rect.left, y: rect.top });
        }}
      >
        <span className={`life-taskbar-group-stack${back ? ' is-stacked' : ''}`} aria-hidden="true">
          {back && (
            <span className={`life-taskbar-app-icon is-${back.group.tone} is-back`}>
              <i className={`fa-solid ${back.group.icon}`} />
            </span>
          )}
          <span className={`life-taskbar-app-icon is-${front.group.tone}`}>
            <i className={`fa-solid ${front.group.icon}`} />
          </span>
          {!single && <b className="life-taskbar-group-count">{closed.length}</b>}
        </span>
        {total > 0 && <em className="life-desktop-shortcut-badge">{badgeText(total)}</em>}
      </button>

      {picker && !single && (
        <ContextMenu
          x={picker.x}
          y={picker.y}
          placement="above"
          anchorRef={buttonRef}
          ariaLabel={t('desktopGroupsClosed')}
          onClose={closePicker}
        >
          <div className="life-context-menu-head">
            <span className="life-desktop-shortcut-icon is-slate">
              <i className="fa-solid fa-layer-group" aria-hidden="true" />
            </span>
            <b>{t('desktopGroupsClosed')}</b>
            <small>{t('desktopGroupsCount').replace('{n}', String(closed.length))}</small>
          </div>
          {closed.map(({ group, ids }, index) => {
            const pending = pendingOf(ids);
            return (
              <button
                key={group.key}
                type="button"
                role="menuitem"
                className="life-context-menu-group"
                autoFocus={index === 0}
                onClick={() => {
                  setPicker(null);
                  onOpen(group.key);
                }}
              >
                <span className={`life-desktop-shortcut-icon is-${group.tone}`} aria-hidden="true">
                  <i className={`fa-solid ${group.icon}`} />
                </span>
                <span className="life-context-menu-group-text">
                  <strong>{t(group.label)}</strong>
                  <small>{t('desktopGroupApps').replace('{n}', String(ids.length))}</small>
                </span>
                {pending > 0 && <em>{badgeText(pending)}</em>}
              </button>
            );
          })}
          <hr />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setPicker(null);
              onOpenAll();
            }}
          >
            <i className="fa-solid fa-table-cells-large" aria-hidden="true" /> {t('desktopGroupsOpenAll')}
          </button>
        </ContextMenu>
      )}
    </>
  );
};

export default ClosedGroupsTray;
