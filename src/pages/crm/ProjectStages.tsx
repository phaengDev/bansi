import type { CSSProperties } from 'react';
import { useT } from '../../context/LanguageContext';
import { QUOTE_STATUSES, QUOTE_WON, isOpenQuote, stageColor, stageName, sumByCurrency, type CrmProject, type CrmStage, type Quote } from './crmApi';
import { MoneyLines } from './crmKit';

/**
 * ຂັ້ນຕອນຂອງໂປຣເຈັກ ແບບເສັ້ນທາງດຽວ: ຂັ້ນທີ່ກຳລັງຕິດຕາມລຽງຕາມເສັ້ນ (ມີໃບ = ວົງສີ + ຈຳນວນ + ມູນຄ່າ, ບໍ່ມີ = ຈຸດນ້ອຍ),
 * ຜົນ (ປິດໄດ້ / ບໍ່ໄດ້) ແຍກເປັນກ່ອງທາງຂວາ. ຊື່ຂັ້ນລົງແຖວໃໝ່ ບໍ່ຖືກຕັດ. ກົດຂັ້ນທີ່ມີໃບ = ເບິ່ງລາຍຊື່ໃບ.
 * ໜ້າຕ່າງແຄບ (ໂທລະສັບ) = ເສັ້ນຕັ້ງ (_crm.scss)
 */
const ProjectStages = ({ project, quotes, onPick }: {
  project: CrmProject;
  /** ໃບຂອງໂປຣເຈັກນີ້ທີ່ຜູ້ໃຊ້ເຫັນ */
  quotes: Quote[];
  onPick: (stage: CrmStage) => void;
}) => {
  const t = useT();
  const steps = project.stages.filter((s) => isOpenQuote(s.status));
  const results = project.stages.filter((s) => !isOpenQuote(s.status));

  const item = (s: CrmStage, isResult: boolean) => {
    const name = stageName(s, s.status, t);
    const count = s.quotes ?? 0;
    const mine = quotes.filter((q) => q.stage_id === s._uuid);
    // ໃບທີ່ບໍ່ໄດ້ ບໍ່ບອກມູນຄ່າ (ບໍ່ໄດ້ຊ່ວຍຕັດສິນໃຈ)
    const money = count > 0 && (!isResult || s.status === QUOTE_WON) && <MoneyLines totals={sumByCurrency(mine)} empty={null} />;
    const content = (
      <>
        <span className="crm-step-node" aria-hidden="true">{isResult ? <i className={`fa-solid ${QUOTE_STATUSES[s.status].icon}`} /> : count > 0 && count}</span>
        <span className="crm-step-name">{name}</span>
        {isResult && <b>{count}</b>}
        {money}
      </>
    );
    return (
      <li key={s._uuid} className={count ? '' : 'is-none'} style={{ '--stage': stageColor(s, s.status) } as CSSProperties}>
        {count > 0
          ? <button type="button" title={t('crmStageSee').replace('{n}', String(count))} aria-label={`${name}: ${count}`} onClick={() => onPick(s)}>{content}</button>
          : <div>{content}</div>}
      </li>
    );
  };

  return (
    <div className="crm-project-path">
      <ol className="crm-steps" aria-label={t('crmStages')}>{steps.map((s) => item(s, false))}</ol>
      <ul className="crm-results" aria-label={t('crmStageResults')}>{results.map((s) => item(s, true))}</ul>
    </div>
  );
};

export default ProjectStages;
