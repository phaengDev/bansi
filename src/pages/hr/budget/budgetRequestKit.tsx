import type { ReactNode } from 'react';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { formatNumber } from '../../../utils/configApi';
import { HrAvatar } from '../hrKit';
import { PAY_TO_SHOP, STATES, budgetMoney, day, isOpen, kindOf, LOG_META, type BudgetItem, type BudgetPerson, type BudgetRequestDetailRow, type BudgetRequestRow, type BudgetState } from './budgetRequestApi';

/** ຊິ້ນສ່ວນຂອງ ສະເໜີງົບ ທີ່ໃຊ້ຮ່ວມ: ໜ້າຕ່າງ HR, ຂອງຂ້ອຍ, ອະນຸມັດຄຳຂໍ, ວຽກຈາກ HR ຂອງບັນຊີ */

export const BudgetStatePill = ({ state }: { state: BudgetState }) => {
  const t = useT();
  const meta = STATES[state] ?? STATES.cancelled;
  return <span className={`att-state ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

export const KindIcon = ({ kind, size }: { kind: string; size?: 'sm' }) => {
  const t = useT();
  const meta = kindOf(kind);
  return <span className={`ast-cat-icon acc-tone ${meta.tone}${size ? ` is-${size}` : ''}`} title={t(meta.label)}><i className={`fa-solid ${meta.icon}`} /></span>;
};

/** ຜູ້ສະເໜີ: ຮູບ + ຊື່ + ລະຫັດ · ພະແນກ · ສາຂາ · ຕຳແໜ່ງ */
export const BudgetPersonLine = ({ person, branch }: { person?: BudgetPerson; branch?: string | null }) => {
  const t = useT();
  return (
    <span className="hr-person bgr-person">
      <HrAvatar url={person?.profile_url} name={person?.name} />
      <span>
        <b>{person?.name ?? '—'}{person && !person.working && <em className="bgr-left">{t('hrResigned')}</em>}</b>
        <small className="acc-gl-ref">{[person?.emp_code, person?.department, branch, person?.position].filter(Boolean).join(' · ')}</small>
      </span>
    </span>
  );
};

/** ຂັ້ນຕອນ 4 ຈຸດ: ສະເໜີ → ອະນຸມັດ → ຈ່າຍເງິນ → ສະຫຼຸບ (ຈ່າຍໃຫ້ຮ້ານ = ບໍ່ມີສະຫຼຸບ) */
export const BudgetSteps = ({ row }: { row: Pick<BudgetRequestRow, 'state' | 'pay_mode'> }) => {
  const t = useT();
  const shop = row.pay_mode === PAY_TO_SHOP;
  /** ຈຳນວນຂັ້ນທີ່ຜ່ານແລ້ວ */
  const passed: Record<BudgetState, number> = { draft: 0, returned: 0, pending: 1, rejected: 1, cancelled: 1, approved: 2, paid: 3, over: 3, settling: 3, done: 4 };
  const done = passed[row.state] ?? 0;
  const stopped = row.state === 'rejected' || row.state === 'cancelled';
  const steps = [
    { label: 'bgrStepPropose', icon: 'fa-file-pen' },
    { label: 'bgrStepApprove', icon: 'fa-user-check' },
    { label: shop ? 'bgrStepPayShop' : 'bgrStepPay', icon: shop ? 'fa-store' : 'fa-money-bill-transfer' },
    ...(shop ? [] : [{ label: 'bgrStepSettle', icon: 'fa-receipt' }]),
  ];
  return (
    <ol className="bgr-steps">
      {steps.map((step, index) => {
        const state = index < done ? 'is-done' : index === done ? (stopped ? 'is-stopped' : 'is-now') : '';
        return (
          <li key={step.label} className={state} aria-current={state === 'is-now' ? 'step' : undefined}>
            <span><i className={`fa-solid ${state === 'is-done' ? 'fa-check' : state === 'is-stopped' ? 'fa-xmark' : step.icon}`} /></span>
            <small>{t(step.label)}</small>
          </li>
        );
      })}
    </ol>
  );
};

const qtyText = (item: Pick<BudgetItem, 'quantity' | 'unit' | 'unit_price'>) =>
  `${item.quantity.toLocaleString('en-US', { maximumFractionDigits: 3 })}${item.unit ? ` ${item.unit}` : ''} × ${formatNumber(item.unit_price)}`;

/** ຕາຕະລາງລາຍການ: ແຜນ — ແລະ ໃຊ້ຈິງ ເມື່ອສະຫຼຸບແລ້ວ (ເກີນແຜນ = ສີແດງ) */
export const BudgetItemsTable = ({ row }: { row: Pick<BudgetRequestRow, 'currency' | 'amount_decimals' | 'amount' | 'actual' | 'pay_mode'> & { items: BudgetItem[] } }) => {
  const t = useT();
  const settled = row.actual !== null && row.pay_mode !== PAY_TO_SHOP;
  return (
    <div className="acc-rp-scroll">
      <table className="acc-gl-table bgr-items">
        <thead>
          <tr>
            <th className="bgr-no">#</th>
            <th>{t('expenseItemName')}</th>
            <th className="is-num">{t('bgrPlanned')}</th>
            {settled && <th className="is-num">{t('bgrActual')}</th>}
          </tr>
        </thead>
        <tbody>
          {row.items.map((item, index) => (
            <tr key={item._uuid}>
              <td className="bgr-no">{index + 1}</td>
              <td>
                <b>{item.name}</b>
                <small className="acc-gl-ref d-block">{item.extra ? t('bgrExtraItem') : qtyText(item)}</small>
              </td>
              <td className="is-num">{item.extra ? '—' : formatNumber(item.amount)}</td>
              {settled && <td className={`is-num${(item.actual ?? 0) > item.amount ? ' pay-minus' : ''}`}>{formatNumber(item.actual ?? 0)}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>{t('expenseSubtotal')}</td>
            <td className="is-num"><b>{budgetMoney(row.amount, row)}</b></td>
            {settled && <td className="is-num"><b>{budgetMoney(row.actual, row)}</b></td>}
          </tr>
        </tfoot>
      </table>
    </div>
  );
};

/** ໄດ້ຮັບ / ໃຊ້ຈິງ / ເຫຼືອຄືນ ຫຼື ຈ່າຍເພີ່ມ */
export const SettleSummary = ({ row, actual = row.actual, left = row.left }: { row: BudgetRequestRow; actual?: number | null; left?: number | null }) => {
  const t = useT();
  if (row.paid_amount === null) return null;
  return (
    <div className="adv-sum bgr-sum">
      <span><small>{t('bgrReceived')}</small><b>{budgetMoney(row.paid_amount, row)}</b></span>
      <span><small>{t('bgrActual')}</small><b>{actual === null ? '—' : budgetMoney(actual, row)}</b></span>
      <span className={left === null ? '' : left < 0 ? 'is-due' : 'is-left'}>
        <small>{t(left !== null && left < 0 ? 'bgrPayMore' : 'bgrGiveBack')}</small>
        <b>{left === null ? '—' : budgetMoney(Math.abs(left), row)}</b>
      </span>
    </div>
  );
};

/** ທາມໄລນ໌ຂອງໃບ (ເກົ່າ → ໃໝ່): ໃຜເຮັດຫຍັງ ເມື່ອໃດ, ປິດທ້າຍດ້ວຍຂັ້ນທີ່ກຳລັງລໍ */
export const BudgetTimeline = ({ row }: { row: Pick<BudgetRequestDetailRow, 'logs' | 'state' | 'settle_due'> }) => {
  const t = useT();
  const waiting = isOpen(row.state) ? STATES[row.state] : null;
  return (
    <ol className="bgr-logs">
      {row.logs.map((log) => {
        const meta = LOG_META[log.action] ?? { label: log.action, icon: 'fa-circle', tone: 'is-slate' };
        return (
          <li key={log._uuid}>
            <span className={`ast-cat-icon acc-tone is-sm ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /></span>
            <span>
              <b>{t(meta.label)}</b>
              {log.actor && <span>{log.actor}</span>}
              <small>{moment(log.at).format('DD/MM/YYYY HH:mm')}</small>
              {log.note && <span className="bgr-log-note">{log.note}</span>}
            </span>
          </li>
        );
      })}
      {waiting && (
        <li className="is-waiting" aria-current="step">
          <span className="ast-cat-icon is-sm"><i className={`fa-solid ${waiting.icon}`} /></span>
          <span>
            <b>{t(waiting.label)}</b>
            {row.state === 'paid' && row.settle_due && <small>{t('bgrSettleBy')} {day(row.settle_due)}</small>}
          </span>
        </li>
      )}
    </ol>
  );
};

/** 1 ໃບໃນລາຍການ (.ast-row) — ກົດ = ລາຍລະອຽດ; children = ປຸ່ມລັດທ້າຍແຖວ */
export const BudgetRow = ({ row, branch, onClick, children }: { row: BudgetRequestRow; branch?: string | null; onClick: () => void; children?: ReactNode }) => {
  const t = useT();
  const line = [row.number, t(kindOf(row.kind).label), row.needed_date && `${t('bgrNeededBy')} ${day(row.needed_date)}`].filter(Boolean).join(' · ');
  return (
    <article className={`ast-row bgr-row${row.employee ? '' : ' is-mine'}`} role="button" tabIndex={0} onClick={onClick}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        onClick();
      }}
    >
      <KindIcon kind={row.kind} />
      <div className="ast-row-main">
        <b>{row.title}</b>
        <small>{line}</small>
      </div>
      {row.employee && <BudgetPersonLine person={row.employee} branch={branch} />}
      <span className="bgr-row-money">
        <b>{budgetMoney(row.amount, row)}</b>
        {row.actual !== null && row.actual !== row.amount && <small>{t('bgrActual')} {budgetMoney(row.actual, row)}</small>}
      </span>
      <span className="bgr-row-state">
        <BudgetStatePill state={row.state} />
        {row.overdue && <em className="bgr-overdue"><i className="fa-solid fa-clock" /> {t('bgrOverdue')} {day(row.settle_due)}</em>}
      </span>
      <span className="ast-row-actions" onClick={(e) => e.stopPropagation()}>{children ?? <i className="fa-solid fa-chevron-right bgr-chevron" aria-hidden="true" />}</span>
    </article>
  );
};
