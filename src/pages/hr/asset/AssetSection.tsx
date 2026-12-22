import { canCreate, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { useAccountMenus } from '../../account/accountMenus';
import { RESIGNED, type Employee } from '../hrApi';
import { useAssetActions } from './useAssetActions';
import { CategoryIcon, ConditionBadge, DeductionText, ReceivedBadge, day } from './assetKit';
import { ISSUE_HOLDING, useAssetIssues, useAssets } from './assetApi';

const RETURNED_SHOWN = 5;

/**
 * ຊັບສິນທີ່ພະນັກງານ 1 ຄົນຖື (ລາຍລະອຽດພະນັກງານ) — ທີ່ຍັງຖືຢູ່ (ຮັບຄືນ / ພິມໃບ) + ທີ່ສົ່ງຄືນລ່າສຸດ, ປຸ່ມເບີກໃຫ້.
 * ສະເພາະຜູ້ມີສິດເມນູ ຊັບສິນ; ບໍ່ເຄີຍເບີກ ແລະ ລາອອກແລ້ວ = ບໍ່ສະແດງ
 */
const AssetSection = ({ employee }: { employee: Employee }) => {
  const t = useT();
  const allowed = useAccountMenus().some((menu) => menu.id === 'assets');
  const issues = useAssetIssues({ employee_id: employee._uuid }, allowed);
  const assets = useAssets(allowed);
  const reload = () => {
    issues.reload();
    assets.reload();
  };
  const handover = !!assets.data?.setting.handover_form;
  const actions = useAssetActions({ items: assets.data?.data ?? [], handover, reload });
  const rows = issues.data ?? [];
  const working = Number(employee.work_status) !== RESIGNED;
  if (!allowed || !issues.data || (!rows.length && !working)) return null;
  const holding = rows.filter((i) => i.status === ISSUE_HOLDING);
  const returned = rows.filter((i) => i.status !== ISSUE_HOLDING).slice(0, RETURNED_SHOWN);

  return (
    <section className="hr-profile-block ast-section">
      <header>
        <h6><i className="fa-solid fa-laptop" /> {t('astHeldTitle')}</h6>
        <span className="ast-row-actions">
          {handover && holding.length > 0 && (
            <button type="button" className="acc-rp-btn" onClick={() => actions.print(holding)}>
              <i className="fa-solid fa-print" /> {t('astPrintForm')}
            </button>
          )}
          {canCreate && working && (
            <button type="button" className="acc-rp-btn" onClick={() => actions.issue({ employeeId: employee._uuid })}>
              <i className="fa-solid fa-plus" /> {t('astIssue')}
            </button>
          )}
        </span>
      </header>
      {!rows.length ? (
        <p className="al-empty">{t('astNoneHeld')}</p>
      ) : (
        <ul className="ast-section-list">
          {holding.map((i) => (
            <li key={i._uuid}>
              <CategoryIcon category={i.item?.category ?? 'other'} size="sm" />
              <span className="ast-line-main">
                <b>{i.item?.name ?? '—'}{i.qty > 1 ? ` × ${i.qty}` : ''}</b>
                <small>{[i.item?.serial_no && `S/N ${i.item.serial_no}`, `${t('astSince')} ${day(i.issued_date)}`].filter(Boolean).join(' · ')}</small>
              </span>
              <ReceivedBadge at={i.received_at} />
              <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => actions.returnIssue(i)}>
                <i className="fa-solid fa-rotate-left" /> {t('astReturnShort')}
              </button>
            </li>
          ))}
          {returned.map((i) => (
            <li key={i._uuid} className="is-returned">
              <CategoryIcon category={i.item?.category ?? 'other'} size="sm" />
              <span className="ast-line-main">
                <b>{i.item?.name ?? '—'}{i.qty > 1 ? ` × ${i.qty}` : ''}</b>
                <small>{day(i.issued_date)} → {day(i.returned_date)}</small>
              </span>
              <ConditionBadge condition={i.return_condition} />
              <DeductionText issue={i} />
            </li>
          ))}
        </ul>
      )}
      {actions.modals}
    </section>
  );
};

export default AssetSection;
