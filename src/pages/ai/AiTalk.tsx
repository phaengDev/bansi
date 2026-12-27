import React from 'react';
import { useT } from '../../context/LanguageContext';
import AiOrb from './AiOrb';
import type { TalkPhase } from './useTalk';

/**
 * ໜ້າລົມກັນດ້ວຍສຽງ (ແທນບົດສົນທະນາ): ມີແຕ່ວົງກົມທີ່ເຄື່ອນໄຫວຕາມສຽງ — ບໍ່ຂຶ້ນຕົວໜັງສືຂອງສິ່ງທີ່ລົມກັນ.
 * ບັດທີ່ AI ກຽມໃຫ້ (children) ຂຶ້ນໃຕ້ວົງກົມ ເພາະຕ້ອງກວດ ແລະ ກົດບັນທຶກເອງ
 */

/** ສະຖານະ (ໂປຣແກຣມອ່ານໜ້າຈໍ) ແລະ ກົດວົງກົມ = ເຮັດຫຍັງ */
const STATE: Record<Exclude<TalkPhase, 'off'>, { label: string; tap: string }> = {
  listening: { label: 'aiTalkListening', tap: 'aiTalkAnswerNow' },
  thinking: { label: 'aiThinking', tap: 'aiStop' },
  speaking: { label: 'aiTalkSpeaking', tap: 'aiTalkInterrupt' },
  paused: { label: 'aiTalkPaused', tap: 'aiTalkResume' },
};

type Props = {
  phase: Exclude<TalkPhase, 'off'>;
  hearing: boolean;
  onTap: () => void;
  children?: React.ReactNode;
};

const AiTalk = ({ phase, hearing, onTap, children }: Props) => {
  const t = useT();
  const { label, tap } = STATE[phase];
  return (
    <div className={`ai-talk is-${phase}${hearing ? ' is-hearing' : ''}${children ? ' has-cards' : ''}`}>
      <button type="button" className="ai-talk-orb" onClick={onTap} title={t(tap)} aria-label={t(tap)}>
        <AiOrb phase={phase} hearing={hearing} />
      </button>
      <span className="ai-talk-state" role="status">{t(label)}</span>
      {children && <div className="ai-talk-cards">{children}</div>}
    </div>
  );
};

export default AiTalk;
