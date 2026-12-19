import { useEffect, useRef } from 'react';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import {
  QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_LOST, QUOTE_ON_HOLD, QUOTE_WON, USER_KINDS, durationText, firstStage, isOpenQuote, isStandardStage, moveKind, stageAuthorOf,
  stageColor, stageName, stagePeriods, type CrmProject, type CrmStage, type Quote,
} from './crmApi';
import { StageBadge } from './crmKit';

type StageButton = { stage: CrmStage; label: string; icon: string; className: string };

/** ຂັ້ນທີ່ໃບເຄີຍຕິດຕາມຢູ່ຫຼ້າສຸດ (ກັບຈາກພັກ / ເປີດຄືນ ໃຫ້ໄປບ່ອນເກົ່າ) — ບໍ່ເຄີຍ ຫຼື ຂັ້ນນັ້ນຖືກລຶບ = ຂັ້ນຕິດຕາມທຳອິດ */
const lastFollowed = (quote: Quote, project: CrmProject) => {
  for (const log of [...(quote.stages ?? [])].reverse()) {
    const found = project.stages.find((s) => s._uuid === log.stage?._uuid && s.status === QUOTE_FOLLOWING);
    if (found) return found;
  }
  return firstStage(project, QUOTE_FOLLOWING);
};

/** ປຸ່ມຍ້າຍຂັ້ນຂອງໃບ — ອັນທຳອິດ = ຂັ້ນຕໍ່ໄປທີ່ແນະນຳ (ປຸ່ມເຕັມສີ); ຂັ້ນທີ່ຕັ້ງຊື່ເອງ = ປຸ່ມເປັນຊື່ນັ້ນ */
const buttonsOf = (quote: Quote, project: CrmProject, t: (key: string) => string): StageButton[] => {
  const button = (stage: CrmStage | null, label: string, icon: string, className: string): StageButton[] =>
    (stage ? [{ stage, label: isStandardStage(stage) ? t(label) : stageName(stage, stage.status, t), icon, className }] : []);
  const reopen = () => {
    const stage = lastFollowed(quote, project);
    return stage ? [{ stage, label: t('crmActReopen'), icon: 'fa-rotate-left', className: 'is-reopen' }] : [];
  };
  if (!isOpenQuote(quote.status)) return reopen();
  const won = button(firstStage(project, QUOTE_WON), 'crmActWon', 'fa-handshake', 'is-won');
  const lost = button(firstStage(project, QUOTE_LOST), 'crmActLost', 'fa-circle-xmark', 'is-lost');
  if (quote.status === QUOTE_ON_HOLD) return [...reopen(), ...won, ...lost];
  const at = project.stages.findIndex((s) => s._uuid === quote.stage_id);
  const next = project.stages.slice(at + 1).find((s) => [QUOTE_DRAFT, QUOTE_FOLLOWING].includes(s.status)) ?? null;
  return [
    ...button(next, 'crmActSend', next && isStandardStage(next) ? 'fa-paper-plane' : 'fa-arrow-right', 'is-send'),
    ...won,
    ...(quote.status === QUOTE_DRAFT ? [] : button(firstStage(project, QUOTE_ON_HOLD), 'crmActHold', 'fa-circle-pause', 'is-hold')),
    ...lost,
  ];
};

/** ເວລາລວມຂອງແຕ່ລະຂັ້ນ (ເຂົ້າຂັ້ນດຽວກັນຫຼາຍເທື່ອ = ບວກກັນ) */
const secondsByStage = (quote: Quote | null) => {
  const sums: Record<number, number> = {};
  for (const s of quote?.stages ?? []) if (s.stage) sums[s.stage._uuid] = (sums[s.stage._uuid] ?? 0) + s.seconds;
  return sums;
};

/**
 * ແຖບຂັ້ນຂອງຟອມ (statusbar): ຊ້າຍ = ປຸ່ມຍ້າຍຂັ້ນ, ຂວາ = ລູກສອນຂັ້ນທັງໝົດຂອງໂປຣເຈັກ ພ້ອມເວລາທີ່ຢູ່ແຕ່ລະຂັ້ນ — ກົດຂັ້ນທີ່ໄປໄດ້ = ຍ້າຍ.
 * ຂັ້ນຍົກເລີກສະແດງສະເພາະໃບທີ່ຢູ່ຂັ້ນນັ້ນ; quote null = ໃບໃໝ່ (ຢູ່ຂັ້ນຮ່າງ stageId ຫຼື ຂັ້ນທຳອິດ). ຂັ້ນຫຼາຍຈົນບໍ່ພໍ = ເລື່ອນຂ້າງ (ຂັ້ນປັດຈຸບັນຢູ່ໃນສາຍຕາ)
 */
export const StageBar = ({ quote, project, stageId, disabled, onMove }: {
  quote: Quote | null;
  project: CrmProject | null;
  /** ຂັ້ນຮ່າງຂອງໃບໃໝ່ */
  stageId?: number | null;
  disabled: boolean;
  onMove: (stage: CrmStage) => void;
}) => {
  const t = useT();
  const pathRef = useRef<HTMLOListElement>(null);
  const stages = project?.stages ?? [];
  const status = quote?.status ?? QUOTE_DRAFT;
  const currentId = quote?.stage_id ?? stageId ?? firstStage(project, QUOTE_DRAFT)?._uuid;
  const spent = secondsByStage(quote);
  const path = stages.filter((s) => (s.status === QUOTE_LOST ? s._uuid === currentId : s.status !== QUOTE_WON || status !== QUOTE_LOST));
  useEffect(() => {
    const list = pathRef.current;
    const item = list?.querySelector<HTMLElement>('.is-current');
    if (list && item) list.scrollLeft = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
  }, [currentId, path.length]);
  return (
    <div className="crm-statusbar">
      <div className="crm-statusbar-actions">
        {quote && project && buttonsOf(quote, project, t).map(({ stage, label, icon, className }, i) => (
          <button key={stage._uuid} type="button" className={`crm-btn ${className}${i === 0 ? ' is-primary' : ''}`} disabled={disabled} onClick={() => onMove(stage)}>
            <i className={`fa-solid ${icon}`} /> {label}
          </button>
        ))}
      </div>
      <ol className="crm-path" ref={pathRef}>
        {path.map((s) => {
          const current = s._uuid === currentId;
          const reachable = !!quote && !current && !!moveKind(status, s.status);
          const passed = spent[s._uuid] !== undefined;
          return (
            <li key={s._uuid} className={`${current ? 'is-current' : ''}${passed && !current ? ' is-passed' : ''}`} style={{ '--stage': stageColor(s, s.status) } as React.CSSProperties}>
              <button type="button" disabled={disabled || !reachable} aria-current={current ? 'step' : undefined} onClick={() => onMove(s)}>
                <b>{stageName(s, s.status, t)}</b>
                {passed && <small>{durationText(spent[s._uuid], t)}</small>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

/** ແທັບ "ເສັ້ນທາງ": ທຸກຊ່ວງຂອງໃບ ໃໝ່ → ເກົ່າ — ຂັ້ນໃດ, ໃຜຍ້າຍ, ເມື່ອໃດ, ດົນປານໃດ, ຕິດຕາມຈັກເທື່ອ, ເຫດຜົນ */
export const JourneyTable = ({ quote }: { quote: Quote }) => {
  const t = useT();
  const stages = quote.stages ?? [];
  const system = ['create', 'send', 'status', 'note'];
  const periods = stagePeriods(stages, (quote.activities ?? []).filter((a) => USER_KINDS.includes(a.kind as never)), system);
  if (!periods.length) return <p className="crm-empty-line">{t('crmNoJourney')}</p>;
  const longest = Math.max(1, ...stages.map((s) => s.seconds));
  const open = isOpenQuote(quote.status);
  // ໃບທີ່ປິດແລ້ວ: ນັບຮອດມື້ປິດ (ຊ່ວງສຸດທ້າຍ = ຢູ່ຂັ້ນປິດ ບໍ່ນັບ)
  const total = stages.filter((s) => open || !s.current).reduce((sum, s) => sum + s.seconds, 0);
  return (
    <div className="crm-journey">
      <p className="crm-journey-total">
        <i className={`fa-solid ${open ? 'fa-hourglass-half' : 'fa-flag-checkered'}`} /> {t(open ? 'crmJourneyTotalOpen' : 'crmJourneyTotalClosed').replace('{d}', durationText(total, t))}
      </p>
      <ol>
        {periods.map(({ stage, activities }) => (
          <li key={stage._uuid} className={stage.current ? 'is-current' : ''} style={{ '--stage': stageColor(stage.stage, stage.status) } as React.CSSProperties}>
            <StageBadge status={stage.status} stage={stage.stage} solid={stage.current} />
            <div>
              <p>
                {moment(stage.entered_at).format('DD/MM/YYYY HH:mm')}
                {stage.left_at ? ` → ${moment(stage.left_at).format('DD/MM/YYYY HH:mm')}` : ` · ${t('crmStageNow')}`}
                {stageAuthorOf(stage) && <span className="crm-muted"> · {stageAuthorOf(stage)}</span>}
              </p>
              {stage.note && <blockquote>{stage.note}</blockquote>}
              {(activities.length > 0 || stage.activity_id) && (
                <small className="crm-muted">
                  {[activities.length ? t('crmStageActs').replace('{n}', String(activities.length)) : null, stage.activity_id ? t('crmStageAuto') : null].filter(Boolean).join(' · ')}
                </small>
              )}
            </div>
            <span className="crm-journey-time">
              <b>{durationText(stage.seconds, t)}</b>
              <i><em style={{ width: `${Math.max(3, (stage.seconds * 100) / longest)}%` }} /></i>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
};
