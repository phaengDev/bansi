import { canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import type { AccountMenu } from './accountMenus';
import type { MenuLockMode } from './setting/MenuLockPage';
import ContextMenu from './ContextMenu';

type Props = {
  menu: AccountMenu;
  /** ຈຸດທີ່ຄລິກຂວາ (clientX/clientY) */
  x: number;
  y: number;
  onOpen: () => void;
  onLock: (mode: MenuLockMode) => void;
  onClose: () => void;
};

/** ເມນູຄລິກຂວາຂອງລາຍການໃນ Start menu — ເປີດ + ຕັ້ງ/ປ່ຽນ/ຍົກເລີກ ລະຫັດຜ່ານເມນູ */
const MenuContextMenu = ({ menu, x, y, onOpen, onLock, onClose }: Props) => {
  const t = useT();

  return (
    <ContextMenu x={x} y={y} ariaLabel={menu.name} onClose={onClose}>
      <div className="life-context-menu-head">
        <span className={`life-desktop-shortcut-icon is-${menu.tone}`}>
          <i className={menu.iconClass} aria-hidden="true" />
        </span>
        <b>{menu.name}</b>
        {menu.locked && <em><i className="fa-solid fa-lock" aria-hidden="true" /> {t('menuLockLocked')}</em>}
      </div>

      <button type="button" role="menuitem" autoFocus onClick={onOpen}>
        <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" /> {t('menuLockOpenMenu')}
      </button>

      <hr />

      {!menu.lockable ? (
        <span className="life-context-menu-note">
          <i className="fa-solid fa-circle-info" aria-hidden="true" /> {t('menuLockNotAllowed')}
        </span>
      ) : menu.locked ? (
        <>
          <button type="button" role="menuitem" disabled={!canEdit} onClick={() => onLock('change')}>
            <i className="fa-solid fa-key" aria-hidden="true" /> {t('menuLockChange')}
          </button>
          <button type="button" role="menuitem" className="is-danger" disabled={!canEdit} onClick={() => onLock('remove')}>
            <i className="fa-solid fa-lock-open" aria-hidden="true" /> {t('menuLockRemove')}
          </button>
        </>
      ) : (
        <button type="button" role="menuitem" disabled={!canEdit} onClick={() => onLock('set')}>
          <i className="fa-solid fa-lock" aria-hidden="true" /> {t('menuLockSet')}
        </button>
      )}
    </ContextMenu>
  );
};

export default MenuContextMenu;
