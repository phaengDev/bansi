import { useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { fileBlob } from './aiFiles';
import { actionBrief, type AiAction, type AiActionKind } from './aiApi';

/**
 * ບັດທີ່ຜູ້ຊ່ວຍ AI ກະກຽມ (ລາຍຮັບ / ລາຍຈ່າຍ / ໂອນເງິນ / ໃບບັນທຶກບັນຊີ / ວຽກອື່ນໆ) — ຜູ້ໃຊ້ກວດ ແລ້ວກົດ "ບັນທຶກ" ຈຶ່ງບັນທຶກແທ້.
 * ບັນທຶກແລ້ວ = ເລກທີເອກະສານ + ປຸ່ມເປີດເບິ່ງ; ຜິດພາດ = ຂໍ້ຄວາມຂອງ server + ບັນທຶກອີກຄັ້ງ.
 * compact (ຫຼາຍບັດພ້ອມກັນ) = ແຖວດຽວ ກົດເພື່ອເບິ່ງທັງໝົດ
 */

const KIND: Record<Exclude<AiActionKind, 'work'>, { title: string; icon: string }> = {
  income: { title: 'aiActIncome', icon: 'fa-arrow-trend-up' },
  expense: { title: 'aiActExpense', icon: 'fa-arrow-trend-down' },
  transfer: { title: 'aiActTransfer', icon: 'fa-right-left' },
  journal: { title: 'aiActJournal', icon: 'fa-book' },
};

/** ປຸ່ມ ແລະ ສະຖານະຕາມວຽກ (ບໍ່ມີ verb = ບັນທຶກ) */
const VERB = {
  save: { button: 'save', done: 'aiActDone', icon: 'fa-floppy-disk' },
  approve: { button: 'aiActApprove', done: 'aiActApproved', icon: 'fa-check' },
  reject: { button: 'aiActReject', done: 'aiActRejected', icon: 'fa-xmark' },
  send: { button: 'aiActSend', done: 'aiActSent', icon: 'fa-paper-plane' },
} as const;
export const verbOf = (action: AiAction) => VERB[action.verb ?? 'save'];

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
  reference: 'aiFReference',
};

type Props = {
  action: AiAction;
  compact?: boolean;
  onSave: () => void;
  onCancel: () => void;
  /** ບໍ່ມີໜ້າໃຫ້ເປີດ = ບໍ່ສະແດງປຸ່ມ */
  onView?: () => void;
};

const AiActionCard = ({ action, compact = false, onSave, onCancel, onView }: Props) => {
  const t = useT();
  const [opened, setOpened] = useState(false);
  const kind = action.kind === 'work' ? null : KIND[action.kind];
  const title = kind ? t(kind.title) : t(action.title ?? '');
  const verb = verbOf(action);
  const { status } = action;
  const items = action.lines.filter((line) => line.key === 'item');
  const fields = action.lines.filter((line) => line.key !== 'item');
  const unknown = status === 'error' && action.message === 'unknown';
  // ມີບັນຫາ = ເປີດໃຫ້ເຫັນເຫດຜົນເລີຍ
  const folded = compact && !opened && status !== 'error';
  const money = action.kind === 'income' || action.kind === 'expense' || action.kind === 'transfer';

  const badge = status === 'done' ? t(verb.done) : status === 'cancelled' ? t('cancel') : status === 'saving' ? t('aiActSaving') : status === 'error' ? t('aiActFailed') : t(action.verb ? 'aiActWaiting' : 'aiActDraft');

  return (
    <div className={`ai-card is-${action.kind} is-${status}${action.verb ? ` is-${action.verb}` : ''}${folded ? ' is-folded' : ''}`}>
      {compact ? (
        <button type="button" className="ai-card-head" aria-expanded={!folded} onClick={() => setOpened(folded)}>
          <span className="ai-card-icon" aria-hidden="true"><i className={`fa-solid ${kind?.icon ?? action.icon ?? 'fa-pen'}`} /></span>
          <span className="ai-card-brief">
            <strong>{title}</strong>
            {folded && <small>{actionBrief(action)}</small>}
          </span>
          {folded && action.total && <b className="ai-card-sum">{action.total}</b>}
          {status === 'pending' && folded ? null : <span className="ai-card-badge">{badge}</span>}
          <i className={`fa-solid fa-chevron-${folded ? 'down' : 'up'} ai-card-fold`} aria-hidden="true" />
        </button>
      ) : (
        <div className="ai-card-head">
          <span className="ai-card-icon" aria-hidden="true"><i className={`fa-solid ${kind?.icon ?? action.icon ?? 'fa-pen'}`} /></span>
          <strong>{title}</strong>
          <span className="ai-card-badge">{badge}</span>
        </div>
      )}

      {!folded && (
        <>
          {fields.length > 0 && (
            <dl className="ai-card-lines">
              {fields.map((line, index) => (
                <div key={`${line.key}-${index}`}>
                  <dt>{line.label ? t(line.label) : t(FIELD[line.key] ?? line.key)}</dt>
                  <dd>{line.value}</dd>
                </div>
              ))}
            </dl>
          )}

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

          {!!action.entries?.length && (
            <table className="ai-card-entries">
              <thead>
                <tr><th>{t('aiFAccount')}</th><th>{t('aiFDebit')}</th><th>{t('aiFCredit')}</th></tr>
              </thead>
              <tbody>
                {action.entries.map((row, index) => (
                  <tr key={index} className={row.credit ? 'is-credit' : undefined}>
                    <td>{row.account}{row.note && <small>{row.note}</small>}</td>
                    <td>{row.debit}</td>
                    <td>{row.credit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {action.file && (
            <div className="ai-card-file">
              <i className="fa-solid fa-paperclip" aria-hidden="true" /> <span>{action.file.name}</span>
              {/* ໂຫຼດໜ້າໃໝ່ແລ້ວ = ໄຟລ໌ບໍ່ຢູ່ ຈະບັນທຶກໂດຍບໍ່ມີໄຟລ໌ */}
              {status !== 'done' && !fileBlob(action.file.id) && <small>{t('aiFileGone')}</small>}
            </div>
          )}

          {action.total && (
            <div className="ai-card-total">
              <span>{t('aiFTotal')}</span>
              <strong>{action.total}</strong>
            </div>
          )}

          <div className="ai-card-foot">
            {status === 'pending' && (
              <>
                <small>{t(money ? 'aiActHint' : 'aiActHintWork')}</small>
                <div className="ai-card-buttons">
                  <button type="button" className="is-ghost" onClick={onCancel}>{t('cancel')}</button>
                  <button type="button" className={action.verb === 'reject' ? 'is-danger' : 'is-primary'} onClick={onSave}>
                    <i className={`fa-solid ${verb.icon}`} aria-hidden="true" /> {t(verb.button)}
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
                  <i className="fa-solid fa-circle-check" aria-hidden="true" /> {action.message ?? t(verb.done)}
                  {action.number ? ` · ${t('aiActNumber').replace('{n}', action.number)}` : ''}
                </small>
                {onView && (
                  <div className="ai-card-buttons">
                    <button type="button" className="is-ghost" onClick={onView}>
                      <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" /> {t('aiActView')}
                    </button>
                  </div>
                )}
              </>
            )}
            {status === 'cancelled' && <small className="ai-card-state">{t('aiActCancelled')}</small>}
            {status === 'error' && (
              <>
                <small className="ai-card-state is-bad">
                  <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /> {unknown ? t('aiActUnknown') : `${t('aiActFailed')}${action.message ? `: ${t(action.message)}` : ''}`}
                </small>
                <div className="ai-card-buttons">
                  <button type="button" className="is-ghost" onClick={onCancel}>{t('cancel')}</button>
                  <button type="button" className="is-primary" onClick={onSave}>{t('aiActRetry')}</button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AiActionCard;
