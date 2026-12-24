import React from 'react';
import { Toggle } from 'rsuite';
import { useT } from '../../context/LanguageContext';
import { BRAND } from '../../utils/brand';
import { useInstallApp } from '../../utils/installApp';
import { wallpaperColors, wallpaperPhotos, type WallpaperId } from './DesktopShared';

type DesktopSettingsProps = {
  taskbarPinned: boolean;
  onToggleTaskbarPinned: (pinned: boolean) => void;
  /** ຈື່ໜ້າຕ່າງທີ່ເປີດໄວ້ — ໂຫຼດໜ້າເວັບໃໝ່ (F5) ແລ້ວເປີດຄືນ ແລະ ກັບໄປເມນູເກົ່າ */
  keepWindows: boolean;
  onToggleKeepWindows: (on: boolean) => void;
  /** ລັອກໄອຄອນ — ເປີດ = ລາກຍ້າຍໄອຄອນ/ກຸ່ມເທິງ desktop ບໍ່ໄດ້ */
  iconsLocked: boolean;
  onToggleIconsLocked: (locked: boolean) => void;
  /** "Arrange icons" — snaps every desktop icon back to the default tidy grid. */
  onArrangeIcons: () => void;
  wallpaper: WallpaperId;
  onSelectWallpaper: (id: WallpaperId) => void;
};

type WallpaperSwatchesProps = {
  /** background id → dict key of its name */
  names: Partial<Record<WallpaperId, string>>;
  selected: WallpaperId;
  onSelect: (id: WallpaperId) => void;
};

/** One button per background, all in sight at once. The preview is the real thing: same `data-wallpaper` rules as the desktop. */
const WallpaperSwatches: React.FC<WallpaperSwatchesProps> = ({ names, selected, onSelect }) => {
  const t = useT();

  return (
    <div className="settings-menu-swatches">
      {(Object.keys(names) as WallpaperId[]).map((id) => (
        <button
          key={id}
          type="button"
          className="settings-menu-swatch"
          onClick={() => onSelect(id)}
          aria-pressed={selected === id}
        >
          <span className="settings-menu-swatch-preview" data-wallpaper={id}>
            {selected === id && <i className="fa-solid fa-check" aria-hidden="true" />}
          </span>
          <span className="settings-menu-swatch-label">{t(names[id] ?? id)}</span>
        </button>
      ))}
    </div>
  );
};

/** ຂໍ້ຄວາມຂຶ້ນຢູ່ທ້າຍເມນູ — ເລື່ອນໃຫ້ເຫັນ */
const reveal = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'nearest' });

/**
 * The rows inside the Desktop Settings flyout (see the corner icon in the taskbar) — a plain list,
 * grouped into small sections. Add more rows here as settings come; each row is self-contained.
 */
const DesktopSettings: React.FC<DesktopSettingsProps> = ({
  taskbarPinned,
  onToggleTaskbarPinned,
  keepWindows,
  onToggleKeepWindows,
  iconsLocked,
  onToggleIconsLocked,
  onArrangeIcons,
  wallpaper,
  onSelectWallpaper,
}) => {
  const t = useT();
  const { isInstalled, install, steps } = useInstallApp();

  return (
    <div className="settings-menu-body">
      <div className="settings-menu-section">{t('lifeSettingsTaskbarSection')}</div>
      <div className="settings-menu-row">
        <span className="settings-menu-row-label">
          <i className="fa-solid fa-thumbtack" aria-hidden="true" />
          {t('lifeSettingsTaskbarRowLabel')}
        </span>
        <span className="settings-menu-row-control">
          <span className="settings-menu-row-state">
            {taskbarPinned ? t('lifeOn') : t('lifeOff')}
          </span>
          <Toggle
            checked={taskbarPinned}
            onChange={onToggleTaskbarPinned}
            label={<span className="visually-hidden">{t('lifeSettingsTaskbarRowLabel')}</span>}
          />
        </span>
      </div>

      <div className="settings-menu-section">{t('lifeSettingsWindowsSection')}</div>
      <div className="settings-menu-row">
        <span className="settings-menu-row-label">
          <i className="fa-solid fa-window-restore" aria-hidden="true" />
          <span>
            {t('lifeSettingsKeepWindowsLabel')}
            <small className="settings-menu-row-hint">{t('lifeSettingsKeepWindowsHint')}</small>
          </span>
        </span>
        <span className="settings-menu-row-control">
          <span className="settings-menu-row-state">
            {keepWindows ? t('lifeOn') : t('lifeOff')}
          </span>
          <Toggle
            checked={keepWindows}
            onChange={onToggleKeepWindows}
            label={<span className="visually-hidden">{t('lifeSettingsKeepWindowsLabel')}</span>}
          />
        </span>
      </div>

      <div className="settings-menu-section">{t('lifeSettingsIconsSection')}</div>
      <div className="settings-menu-row">
        <span className="settings-menu-row-label">
          <i className={`fa-solid ${iconsLocked ? 'fa-lock' : 'fa-lock-open'}`} aria-hidden="true" />
          <span>
            {t('lifeSettingsLockIconsLabel')}
            <small className="settings-menu-row-hint">{t('lifeSettingsLockIconsHint')}</small>
          </span>
        </span>
        <span className="settings-menu-row-control">
          <span className="settings-menu-row-state">
            {iconsLocked ? t('lifeOn') : t('lifeOff')}
          </span>
          <Toggle
            checked={iconsLocked}
            onChange={onToggleIconsLocked}
            label={<span className="visually-hidden">{t('lifeSettingsLockIconsLabel')}</span>}
          />
        </span>
      </div>
      <div className="settings-menu-row">
        <span className="settings-menu-row-label">
          <i className="fa-solid fa-table-cells" aria-hidden="true" />
          {t('lifeSettingsArrangeRowLabel')}
        </span>
        <button type="button" className="settings-menu-btn" onClick={onArrangeIcons}>
          {t('lifeSettingsArrangeButton')}
        </button>
      </div>

      <div className="settings-menu-section">{t('lifeSettingsWallpaperSection')}</div>

      {/* Colours */}
      <div className="settings-menu-row is-label-only">
        <span className="settings-menu-row-label">
          <i className="fa-solid fa-palette" aria-hidden="true" />
          {t('lifeSettingsWallpaperColorLabel')}
        </span>
      </div>
      <WallpaperSwatches names={wallpaperColors} selected={wallpaper} onSelect={onSelectWallpaper} />

      {/* Pictures */}
      <div className="settings-menu-row is-label-only">
        <span className="settings-menu-row-label">
          <i className="fa-regular fa-image" aria-hidden="true" />
          {t('lifeSettingsWallpaperPhotoLabel')}
        </span>
      </div>
      <WallpaperSwatches names={wallpaperPhotos} selected={wallpaper} onSelect={onSelectWallpaper} />

      {!isInstalled && (
        <>
          <div className="settings-menu-section">{t('lifeSettingsMoreSection')}</div>
          <div className="settings-menu-row">
            <span className="settings-menu-row-label">
              <img className="settings-menu-app-icon" src={BRAND.appIcon} alt="" width={38} height={38} />
              <span>
                {t('installAppLabel')}
                <small className="settings-menu-row-hint">{t('installAppHint')}</small>
              </span>
            </span>
            <button type="button" className="settings-menu-btn" onClick={install}>
              {t('installAppButton')}
            </button>
          </div>
          {steps && <p ref={reveal} className="settings-menu-hint" role="status">{t(steps)}</p>}
        </>
      )}

    </div>
  );
};

export default DesktopSettings;
