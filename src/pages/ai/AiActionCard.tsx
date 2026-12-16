import { useT } from '../../context/LanguageContext';
import type { AiAction, AiActionKind } from './aiApi';

/**
 * ບັດລາຍການທີ່ຜູ້ຊ່ວຍ AI ກະກຽມ (ລາຍຮັບ / ລາຍຈ່າຍ / ໂອນເງິນ) — ຜູ້ໃຊ້ກວດ ແລ້ວກົດ "ບັນທຶກ" ຈຶ່ງບັນທຶກແທ້.
 * ບັນທຶກແລ້ວ = ເລກທີເອກະສານ + ປຸ່ມເປີດເບິ່ງ; ຜິດພາດ = ຂໍ້ຄວາມຂອງ server + ບັນທຶກອີກຄັ້ງ
 */

const KIND: Record<AiActionKind, { title: string; icon: string }> = {
  income: { title: 'aiActIncome', icon: 'fa-arrow-trend-up' },
  expense: { title: 'aiActExpense', icon: 'fa-arrow-trend-down' },
  transfer: { title: 'aiActTransfer', icon: 'fa-right-left' },
};

const FIELD: Record<string, string> = {
  date: 'aiFDate',
  category: 'aiFCategory',
  title: 'aiFTitle',
  into: 'aiFInto',
  from: 'aiFFrom',
  payer: 'aiFPayer',
  payee: 'aiFPayee',
  bill: 'aiFBill',
  amount: 'aiFAmount',
  tax: 'aiFTax',
  note: 'aiFNote',
};

type Props = {
  action: AiAction;
  onSave: () => void;
  onCancel: () => void;
  onView: () => void;
};

const AiActionCard = ({ action, onSave, onCancel, onView }: Props) => {
  const t = useT();
  const kind = KIND[action.kind];
  const { status } = action;
  const items = action.lines.filter((line) => line.key === 'item');
  const fields = action.lines.filter((line) => line.key !== 'item');
  const unknown = status === 'error' && action.message === 'unknown';

  return (
    <div className={`ai-card is-${action.kind} is-${status}`}>
      <div className="ai-card-head">
        <span className="ai-card-icon" aria-hidden="true"><i className={`fa-solid ${kind.icon}`} /></span>
        <strong>{t(kind.title)}</strong>
        <span className="ai-card-badge">
          {status === 'done' ? t('aiActDone') : status === 'cancelled' ? t('cancel') : t('aiActDraft')}
        </span>
      </div>

      <dl className="ai-card-lines">
        {fields.map((line, index) => (
          <div key={`${line.key}-${index}`}>
            <dt>{line.label ?? t(FIELD[line.key] ?? line.key)}</dt>
            <dd>{line.value}</dd>
          </div>
        ))}
      </dl>

      {items.length > 0 && (
        <ul className="ai-card-items">
          {items.map((line, index) => (
            <li key={index}>
              <span>{line.label}</span>
              <span>{line.value}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="ai-card-total">
        <span>{t('aiFTotal')}</span>
        <strong>{action.total}</strong>
      </div>

      <div className="ai-card-foot">
        {status === 'pending' && (
          <>
            <small>{t('aiActHint')}</small>
            <div className="ai-card-buttons">
              <button type="button" className="is-ghost" onClick={onCancel}>{t('cancel')}</button>
              <button type="button" className="is-primary" onClick={onSave}>
                <i className="fa-solid fa-floppy-disk" aria-hidden="true" /> {t('save')}
              </button>
            </div>
          </>
        )}
        {status === 'saving' && (
          <small className="ai-card-state"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> {t('aiActSaving')}</small>
        )}
        {status === 'done' && (
          <>
            <small className="ai-card-state is-ok">
              <i className="fa-solid fa-circle-check" aria-hidden="true" /> {t('aiActDone')}
              {action.number ? ` · ${t('aiActNumber').replace('{n}', action.number)}` : ''}
            </small>
            <div className="ai-card-buttons">
              <button type="button" className="is-ghost" onClick={onView}>
                <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" /> {t('aiActView')}
              </button>
            </div>
          </>
        )}
        {status === 'cancelled' && <small className="ai-card-state">{t('aiActCancelled')}</small>}
        {status === 'error' && (
          <>
            <small className="ai-card-state is-bad">
              <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /> {unknown ? t('aiActUnknown') : `${t('aiActFailed')}${action.message ? `: ${action.message}` : ''}`}
            </small>
            <div className="ai-card-buttons">
              <button type="button" className="is-ghost" onClick={onCancel}>{t('cancel')}</button>
              <button type="button" className="is-primary" onClick={onSave}>{t('aiActRetry')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AiActionCard;
