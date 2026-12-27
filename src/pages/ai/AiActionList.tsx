import numeral from 'numeral';
import { useT } from '../../context/LanguageContext';
import AiActionCard, { verbOf } from './AiActionCard';
import type { AiAction, AiMessage } from './aiApi';

/**
 * ບັດທັງໝົດຂອງຄຳຕອບໜຶ່ງ. ຫຼາຍບັດ (ເຊັ່ນ ລົງລາຍການຈາກໄຟລ໌) = ແຖວຫຍໍ້ + ແຖບລວມ: ຍອດລວມແຍກສະກຸນ,
 * ບັນທຶກທັງໝົດ / ຍົກເລີກທັງໝົດ. ມີຂັ້ນຕໍ່ໄປ = ບອກໄວ້ ແລະ AI ເຮັດຕໍ່ເອງຫຼັງບັນທຶກຄົບ
 */

/** ເກີນນີ້ = ສະແດງແຕ່ລະບັດເປັນແຖວຫຍໍ້ */
const FULL_CARDS = 3;
const MONEY = ['income', 'expense', 'transfer', 'journal'] as const;
const MONEY_NAME = { income: 'aiActIncome', expense: 'aiActExpense', transfer: 'aiActTransfer', journal: 'aiActJournal' } as const;

/** ຍອດລວມຂອງບັດທີ່ລໍຢູ່ ແຍກປະເພດ ແລະ ສະກຸນ (ບໍ່ບວກສະກຸນປົນກັນ) */
const totalsOf = (actions: AiAction[]) => {
  const sums = new Map<string, { kind: (typeof MONEY)[number]; currency: string; amount: number }>();
  for (const { kind, amount, currency } of actions) {
    if (kind === 'work' || amount === undefined || !currency) continue;
    const key = `${kind} ${currency}`;
    const sum = sums.get(key) ?? { kind, currency, amount: 0 };
    sum.amount = Math.round((sum.amount + amount) * 100) / 100;
    sums.set(key, sum);
  }
  return [...sums.values()].sort((a, b) => MONEY.indexOf(a.kind) - MONEY.indexOf(b.kind));
};

type Props = {
  message: AiMessage;
  busy: boolean;
  onSave: (actions: AiAction[]) => void;
  onCancel: (actions: AiAction[]) => void;
  viewOf: (action: AiAction) => (() => void) | undefined;
  onNext: () => void;
};

const AiActionList = ({ message, busy, onSave, onCancel, viewOf, onNext }: Props) => {
  const t = useT();
  const actions = message.actions ?? [];
  if (!actions.length) return null;
  const pending = actions.filter((action) => action.status === 'pending');
  const saving = actions.some((action) => action.status === 'saving');
  const done = actions.filter((action) => action.status === 'done').length;
  const failed = actions.filter((action) => action.status === 'error');
  /** ລໍຢູ່ກ່ອນ; ໝົດແລ້ວ = ລອງອັນທີ່ບໍ່ສຳເລັດອີກເທື່ອ (ອັນທີ່ບໍ່ຮູ້ຜົນ ຕ້ອງກວດເອງກ່ອນ ຈຶ່ງບໍ່ລວມ) */
  const toSave = pending.length ? pending : failed.filter((action) => action.message !== 'unknown');
  const settled = done > 0 && actions.every((action) => action.status === 'done' || action.status === 'cancelled');
  // ທຸກບັດເຮັດຢ່າງດຽວກັນ = ໃຊ້ຄຳນັ້ນ (ອະນຸມັດທັງໝົດ), ປົນກັນ = ຢືນຢັນທັງໝົດ
  const buttons = new Set(pending.map((action) => verbOf(action).button));
  const button = buttons.size > 1 ? 'aiActConfirm' : [...buttons][0] ?? 'save';

  return (
    <div className="ai-cards">
      {actions.map((action) => (
        <AiActionCard
          key={action.id}
          action={action}
          compact={actions.length > FULL_CARDS}
          onSave={() => onSave([action])}
          onCancel={() => onCancel([action])}
          onView={viewOf(action)}
        />
      ))}
      {!message.pending && (pending.length > 1 || (saving && actions.length > 1) || (failed.length > 0 && actions.length > FULL_CARDS)) && (
        <div className="ai-cards-bar">
          <div className="ai-cards-sum">
            {pending.length > 0 && <span>{t('aiAllCount').replace('{n}', String(pending.length))}</span>}
            {done > 0 && <span>{t('aiAllDone').replace('{n}', String(done))}</span>}
            {failed.length > 0 && <span className="is-bad">{t('aiAllFailed').replace('{n}', String(failed.length))}</span>}
            {totalsOf(pending).map((sum) => (
              <span key={`${sum.kind}${sum.currency}`}>{t(MONEY_NAME[sum.kind])} <b>{numeral(sum.amount).format('0,0.[00]')} {sum.currency}</b></span>
            ))}
          </div>
          <div className="ai-card-buttons">
            {pending.length > 0 && <button type="button" className="is-ghost" disabled={saving} onClick={() => onCancel(pending)}>{t('aiAllCancel')}</button>}
            {(toSave.length > 0 || saving) && (
              <button type="button" className={button === 'aiActReject' ? 'is-danger' : 'is-primary'} disabled={saving} onClick={() => onSave(toSave)}>
                {saving && <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />} {saving || pending.length ? t('aiAllSave').replace('{v}', t(button)) : t('aiActRetry')}
              </button>
            )}
          </div>
        </div>
      )}
      {message.next && !message.nextDone && (
        <div className="ai-next">
          <i className="fa-solid fa-forward-step" aria-hidden="true" />
          <span>{t(settled ? 'aiNextReady' : 'aiNextAfter').replace('{s}', message.next)}</span>
          {settled && <button type="button" disabled={busy} onClick={onNext}>{t('aiNextGo')}</button>}
        </div>
      )}
    </div>
  );
};

export default AiActionList;
