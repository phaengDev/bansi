import { useT } from '../../context/LanguageContext';
import ContextMenu from '../account/ContextMenu';
import AiIcon from './AiIcon';

export type AiMenuSpot = { x: number; y: number; placement?: 'point' | 'above' };

type Props = AiMenuSpot & {
  /** ຢູ່ແຖບລຸ່ມແລ້ວ = ປຸ່ມທຳອິດແມ່ນ "ເປີດຄືນບ່ອນເກົ່າ" */
  docked: boolean;
  onDock: (docked: boolean) => void;
  /** null = ເຄື່ອງນີ້ / browser ນີ້ ເອີ້ນດ້ວຍສຽງບໍ່ໄດ້ (ບໍ່ສະແດງ) */
  voice: boolean | null;
  onVoice: (on: boolean) => void;
  onClose: () => void;
};

/** ເມນູຄລິກຂວາຂອງຜູ້ຊ່ວຍ AI — ໃຊ້ທັງປຸ່ມລອຍ ແລະ ປຸ່ມໃນແຖບລຸ່ມ */
const AiMenu = ({ docked, onDock, voice, onVoice, onClose, ...spot }: Props) => {
  const t = useT();
  const pick = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <ContextMenu {...spot} ariaLabel={t('aiTitle')} onClose={onClose}>
      <div className="life-context-menu-head">
        <AiIcon size={30} />
        <b>{t('aiTitle')}</b>
      </div>
      <button type="button" role="menuitem" autoFocus onClick={pick(() => onDock(!docked))}>
        <i className={`fa-solid ${docked ? 'fa-arrow-up-from-bracket' : 'fa-down-long'}`} aria-hidden="true" /> {t(docked ? 'aiUndock' : 'aiDock')}
      </button>
      {voice !== null && (
        <>
          <hr />
          <button type="button" role="menuitemcheckbox" aria-checked={voice} onClick={pick(() => onVoice(!voice))}>
            <i className={`fa-solid ${voice ? 'fa-microphone' : 'fa-microphone-slash'}`} aria-hidden="true" /> {t('aiVoice')}
            <span className={`ai-menu-state${voice ? ' is-on' : ''}`}>{t(voice ? 'lifeOn' : 'lifeOff')}</span>
          </button>
          <span className="life-context-menu-note">
            <i className="fa-solid fa-circle-info" aria-hidden="true" /> {t(voice ? 'aiVoiceOnNote' : 'aiVoiceOffNote')}
          </span>
        </>
      )}
    </ContextMenu>
  );
};

export default AiMenu;
