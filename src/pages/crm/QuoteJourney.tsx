import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { QUOTE_LOST, QUOTE_STATUSES, QUOTE_WON, durationText, stageAuthorOf, type QuoteStage } from './crmApi';

/**
 * ເສັ້ນທາງຂອງໃບສະເໜີລາຄາ (stages ຂອງ api — tbl_crm_stage_log): ໃບຜ່ານຂັ້ນໃດແດ່ ຢູ່ແຕ່ລະຂັ້ນດົນປານໃດ ຈົນປິດ.
 * StageStrip = ແຖບສະຫຼຸບ (ຮ່າງ 2 ມື້ → ກຳລັງຕິດຕາມ 5 ມື້ → ປິດໄດ້); StageHeader = ຫົວຂອງຊ່ວງໃນປະຫວັດຕາມຂັ້ນ (crmApi.stagePeriods)
 */

const CLOSED = [QUOTE_WON, QUOTE_LOST];

/** ແຖບສະຫຼຸບເສັ້ນທາງ + ເວລາທັງໝົດ (ປິດແລ້ວ = ຈົນປິດ, ຍັງເປີດ = ຮອດຕອນນີ້) */
export const StageStrip = ({ stages }: { stages: QuoteStage[] }) => {
  const t = useT();
  if (!stages.length) return null;
  const last = stages[stages.length - 1];
  const closed = CLOSED.includes(last.status);
  // ຂັ້ນທີ່ປິດແລ້ວ ບໍ່ນັບເວລາທີ່ຢູ່ໃນສະຖານະປິດ (ຢູ່ຕະຫຼອດໄປ)
  const total = stages.reduce((sum, s) => sum + (closed && s.current ? 0 : s.seconds), 0);
  return (
    <div className="crm-journey">
      <ol>
        {stages.map((s) => {
          const meta = QUOTE_STATUSES[s.status] ?? QUOTE_STATUSES[1];
          const final = s.current && CLOSED.includes(s.status);
          return (
            <li key={s._uuid} className={`acc-tone ${meta.tone}${s.current ? ' is-current' : ''}`}
              title={`${t(meta.label)} · ${moment(s.entered_at).format('DD/MM/YYYY HH:mm')}${s.left_at ? ` → ${moment(s.left_at).format('DD/MM/YYYY HH:mm')}` : ''}`}
            >
              <i className={`fa-solid ${meta.icon}`} />
              <b>{t(meta.label)}</b>
              {!final && <small>{durationText(s.seconds, t)}</small>}
            </li>
          );
        })}
      </ol>
      <small className="crm-journey-total">
        <i className="fa-regular fa-clock" /> {t(closed ? 'crmJourneyTotalClosed' : 'crmJourneyTotalOpen').replace('{d}', durationText(total, t))}
      </small>
    </div>
  );
};

/** ຫົວຂອງຊ່ວງ: ສະຖານະ, ເຂົ້າເມື່ອໃດ / ໃຜຍ້າຍ, ຢູ່ດົນປານໃດ, ເຫດຜົນ */
export const StageHeader = ({ stage, count }: { stage: QuoteStage; count: number }) => {
  const t = useT();
  const meta = QUOTE_STATUSES[stage.status] ?? QUOTE_STATUSES[1];
  const author = stageAuthorOf(stage);
  const final = stage.current && CLOSED.includes(stage.status);
  const how = stage.from_status === null ? 'crmStageCreated' : stage.activity_id ? 'crmStageAuto' : 'crmStageMoved';
  return (
    <header className={`crm-stage-head acc-tone ${meta.tone}${stage.current ? ' is-current' : ''}`}>
      <span className="crm-stage-icon"><i className={`fa-solid ${meta.icon}`} /></span>
      <div>
        <b>
          {t(meta.label)}
          {stage.current && !final && <em className="crm-stage-now">{t('crmStageNow')}</em>}
        </b>
        <small>
          {t(how)} {moment(stage.entered_at).format('DD/MM/YYYY HH:mm')}{author ? ` · ${author}` : ''}
          {!final && <> · <span className="crm-stage-dur"><i className="fa-regular fa-clock" /> {durationText(stage.seconds, t)}</span></>}
          {count > 0 && <> · {t('crmStageActs').replace('{n}', String(count))}</>}
        </small>
        {stage.note && <p>{stage.note}</p>}
      </div>
    </header>
  );
};
