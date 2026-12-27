import React from 'react';
import { useT } from '../../context/LanguageContext';
import AiOrb from './AiOrb';
import AiWave from './AiWave';
import type { TalkPhase } from './useTalk';

/**
 * ໜ້າລົມກັນດ້ວຍສຽງ (ແທນບົດສົນທະນາ): ວົງກົມ, ຄື້ນສຽງ ແລະ ຄຳບອກສັ້ນໆວ່າ ກຳລັງຟັງ / ຄິດ / ເວົ້າ — ບໍ່ຂຶ້ນຕົວໜັງສືຂອງສິ່ງທີ່ລົມກັນ.
 * ບັດທີ່ AI ກຽມໃຫ້ (children) ຂຶ້ນໃຕ້ວົງກົມ ເພາະຕ້ອງກວດ ແລະ ກົດບັນທຶກເອງ
 */

/** ສະຖານະ (ຂຽນໃຕ້ຄື້ນ) ແລະ ກົດວົງກົມ = ເຮັດຫຍັງ */
const STATE: Record<Exclude<TalkPhase, 'off'>, { label: string; tap: string }> = {
  listening: { label: 'aiTalkListening', tap: 'aiTalkAnswerNow' },
  thinking: { label: 'aiThinking', tap: 'aiStop' },
  speaking: { label: 'aiTalkSpeaking', tap: 'aiTalkInterrupt' },
  paused: { label: 'aiTalkPaused', tap: 'aiTalkResume' },
};

type Props = {
  phase: Exclude<TalkPhase, 'off'>;
  hearing: boolean;
  /** ຄວາມດັງຂອງສຽງຜູ້ໃຊ້ (0–1) */
  mic: React.RefObject<number>;
  onTap: () => void;
  children?: React.ReactNode;
};

const AiTalk = ({ phase, hearing, mic, onTap, children }: Props) => {
  const t = useT();
  const { label, tap } = STATE[phase];
  return (
    <div className={`ai-talk is-${phase}${hearing ? ' is-hearing' : ''}${children ? ' has-cards' : ''}`}>
      <button type="button" className="ai-talk-orb" onClick={onTap} title={t(tap)} aria-label={t(tap)}>
        <AiOrb phase={phase} hearing={hearing} />
      </button>
      <AiWave phase={phase} mic={mic} />
      <span className="ai-talk-state" role="status">{t(phase === 'listening' && !hearing ? 'aiListening' : label)}</span>
      {children && <div className="ai-talk-cards">{children}</div>}
    </div>
  );
};

export default AiTalk;
