import { Fragment, useState, type ReactNode } from 'react';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { money, showDate } from '../account/loans/loanApi';
import { PAYMENT_TYPES, type ContractDetail, type TimelineRow } from './creditApi';

type Tone = 'good' | 'warn' | 'bad' | 'todo' | 'info' | 'muted';

/** ມື້ລະຫວ່າງສອງວັນທີ (YYYY-MM-DD) */
const daysBetween = (from: string, to: string) => moment(to).diff(moment(from), 'days');

/**
 * ປະຫວັດການຈ່າຍຂອງສັນຍາ — ຮັບເງິນກູ້ → ແຕ່ລະງວດ (ຈ່າຍມື້ໃດ, ໃບຮັບເງິນໃດ, ຕາມກຳນົດ / ຊ້າຈັກມື້, ຄ່າປັບ ເກີດ / ຈ່າຍ / ຍົກເວັ້ນ)
 * + ການຄິດຕາຕະລາງໃໝ່ (ຈ່າຍຕົ້ນທຶນລ່ວງໜ້າ) → ຜົນຕອນສິ້ນສຸດ (ຈ່າຍຄົບ / ປິດກ່ອນ / ຍົກຍອດໄປສັນຍາໃໝ່ / ຕັດໜີ້ສູນ / ຍັງຄ້າງ)
 * ແລະ ສະຫຼຸບເງິນ (ຕົ້ນທຶນ, ດອກເບ້ຍ ຕາມສັນຍາເດີມ / ຈ່າຍແລ້ວ / ບໍ່ໄດ້ເກັບ, ຄ່າທຳນຽມ, ຄ່າປັບ, ລວມທີ່ລູກຄ້າຈ່າຍ)
 */
const PaymentTimeline = ({ contract, onOpenContract }: { contract: ContractDetail; onOpenContract: (id: number) => void }) => {
  const t = useT();
  const [showAll, setShowAll] = useState(false);
  const cur = contract.currency;
  const m = (amount: number) => money(amount, cur);
  const tl = contract.timeline;
  const today = moment().format('YYYY-MM-DD');
  const grace = Number(contract.grace_days) || 0;
  const reason = Number(contract.close_reason) || null;
  const penaltyOf = new Map(contract.penalty.rows.map((r) => [r.no, r]));
  const active = contract.payments.filter((p) => Number(p.status) === 1);
  const paidTotal = active.reduce((n, p) => n + (Number(p.total) || 0), 0);

  // ---- ພຶດຕິກຳການຈ່າຍ ----
  const rows = tl.rows;
  const onTime = rows.filter((r) => r.status === 'on_time');
  const late = rows.filter((r) => r.status === 'late');
  const lateInGrace = late.filter((r) => r.days <= grace);
  const overdue = rows.filter((r) => r.status === 'overdue');
  const worst = Math.max(0, ...[...late, ...overdue].map((r) => r.days));
  const due = onTime.length + late.length + overdue.length;

  // ງວດທີ່ຍັງບໍ່ຮອດກຳນົດ: ສະແດງງວດຕໍ່ໄປ, ທີ່ເຫຼືອພັບໄວ້
  const firstFuture = rows.findIndex((r) => r.status === 'upcoming' || r.status === 'partial');
  const hidden = !showAll && firstFuture >= 0 ? rows.length - firstFuture - 1 : 0;
  const visible = hidden > 0 ? rows.slice(0, firstFuture + 1) : rows;

  const statusOf = (r: TimelineRow): { tone: Tone; icon: string; text: string } => {
    const left = r.amount - r.paid_principal - r.paid_interest;
    switch (r.status) {
      case 'on_time':
        return r.days < 0
          ? { tone: 'good', 
            icon: 'fa-circle-check', 
            text: t('crTlEarly').replace('{n}', 
              String(-r.days)) }
          : { tone: 'good', 
            icon: 'fa-circle-check', 
            text: t('crTlOnTime') };
      case 'late':
        return r.days <= grace
          ? { tone: 'warn', icon: 'fa-clock', text: t('crTlLateGrace').replace('{n}', String(r.days)) }
          : { tone: 'bad', icon: 'fa-clock', text: t('crTlLate').replace('{n}', String(r.days)) };
      case 'overdue':
        return { tone: 'bad', icon: 'fa-triangle-exclamation', text: t('crTlOverdue').replace('{n}', String(r.days)).replace('{a}', m(left)) };
      case 'partial':
        return { tone: 'info', icon: 'fa-circle-half-stroke', text: t('crTlPartial').replace('{p}', m(r.paid_principal + r.paid_interest)).replace('{a}', m(r.amount)) };
      case 'settled':
        return { tone: 'muted', icon: 'fa-flag-checkered', text: t('crTlSettled') };
      case 'closed':
        return {
          tone: 'muted', icon: reason === 4 ? 'fa-skull-crossbones' : 'fa-shuffle',
          text: t(reason === 3 ? 'crTlMovedToNew' : reason === 4 ? 'crTlWrittenOff' : 'lnStateClosed'),
        };
      default: {
        const inDays = daysBetween(today, r.due_date);
        return { tone: 'todo', icon: 'fa-hourglass-start', text: inDays <= 0 ? t('crTlDueToday') : t('crTlDueIn').replace('{n}', String(inDays)) };
      }
    }
  };

  // ຈ່າຍຕົ້ນທຶນລ່ວງໜ້າ: ວາງກ່ອນງວດທຳອິດທີ່ຄົບກຳນົດຫຼັງມື້ຈ່າຍ
  const reschedulesBefore = (r: TimelineRow, i: number) => tl.reschedules.filter((x) => {
    const date = x.date ?? '';
    const prev = i > 0 ? visible[i - 1].due_date : '';
    return date > prev && date <= r.due_date;
  });
  const lastDue = visible[visible.length - 1]?.due_date ?? '';
  const trailing = tl.reschedules.filter((x) => (x.date ?? '') > lastDue && hidden === 0);

  const rescheduleNode = (x: (typeof tl.reschedules)[number]) => (
    <li key={`rs-${x.payment_id}`} className="cr-tl-item is-info is-event">
      <span className="cr-tl-dot"><i className="fa-solid fa-forward" /></span>
      <div className="cr-tl-body">
        <b>{t('crTlPrepaid').replace('{a}', m(x.prepaid_principal))}</b>
        <small>
          {[x.date && showDate(x.date), t(x.mode === 1 ? 'crPrepayTerm' : 'crPrepayInstallment'), `${x.term_before} → ${x.term_after} ${t('lnInstallments')}`].filter(Boolean).join(' · ')}
        </small>
        <p className="cr-tl-line">
          <i className="fa-solid fa-percent" /> {t('crTlInterestChange').replace('{a}', m(x.interest_before)).replace('{b}', m(x.interest_after))}
          {x.interest_before > x.interest_after && <em className="is-good">{t('crTlSaved').replace('{a}', m(x.interest_before - x.interest_after))}</em>}
        </p>
      </div>
    </li>
  );

  // ---- ຜົນຕອນສິ້ນສຸດ ----
  const lastPaidOn = rows.map((r) => r.paid_on).filter(Boolean).sort().pop() ?? null;
  const outcome = ((): { tone: Tone; icon: string; title: string; lines: ReactNode[] } => {
    const maturity = tl.maturity;
    const closedOn = contract.closed_date ?? lastPaidOn;
    const lines: ReactNode[] = [];
    if (tl.original_maturity && maturity && tl.original_maturity !== maturity) {
      lines.push(t('crTlMaturityMoved').replace('{a}', showDate(tl.original_maturity)).replace('{b}', showDate(maturity)));
    }
    if (reason === 3 && contract.closure.restructured_into) {
      const r = contract.closure.restructured_into;
      const next = tl.next_contract;
      lines.push(t('crTlCarried').replace('{p}', m(r.old_outstanding)).replace('{i}', m(r.capitalized_interest)));
      lines.push(t('crTlNewTerms').replace('{r1}', String(r.old_rate)).replace('{r2}', String(r.new_rate)).replace('{t1}', String(r.old_term)).replace('{t2}', String(r.new_term)));
      if (r.reason) lines.push(`${t('crReason')}: ${r.reason}`);
      if (next) {
        lines.push(next.closed
          ? t('crTlNextPaid').replace('{c}', next.loan_code).replace('{d}', next.closed_date ? showDate(next.closed_date) : '—')
          : t('crTlNextProgress').replace('{c}', next.loan_code).replace('{p}', String(next.paid_installments)).replace('{n}', String(next.installments))
            .replace('{o}', m(next.outstanding)).replace('{d}', next.maturity ? showDate(next.maturity) : '—')
            + (next.overdue_count ? ` · ${t('crTlNextOverdue').replace('{n}', String(next.overdue_count))}` : ''));
        lines.push(t('crTlNextInterest').replace('{a}', m(next.total_interest)).replace('{b}', m(next.paid_interest)));
      }
      return { tone: 'warn', icon: 'fa-shuffle', title: t('crTlEndRestructured').replace('{c}', r.other_code ?? '—').replace('{d}', showDate(r.date)), lines };
    }
    if (reason === 4 && contract.closure.writeoff) {
      const w = contract.closure.writeoff;
      lines.push(t('crTlWriteOffAmounts').replace('{p}', m(w.principal)).replace('{i}', m(w.interest)).replace('{x}', m(w.penalty)));
      if (w.recovered > 0) lines.push(t('crTlRecovered').replace('{a}', m(w.recovered)));
      return { tone: 'bad', icon: 'fa-skull-crossbones', title: t('crTlEndWrittenOff').replace('{d}', showDate(w.date)), lines };
    }
    if (contract.closed) {
      const early = reason === 2;
      const gap = closedOn && maturity ? daysBetween(maturity, closedOn) : 0;
      if (early || gap < 0) {
        const saved = tl.original_interest - contract.paid_interest;
        if (saved > 0) lines.push(t('crTlInterestNotCharged').replace('{a}', m(saved)));
        if (contract.paid_fee > 0) lines.push(t('crTlPayoffFee').replace('{a}', m(contract.paid_fee)));
        return { tone: 'good', icon: 'fa-flag-checkered', title: t('crTlEndEarly').replace('{d}', closedOn ? showDate(closedOn) : '—').replace('{n}', String(Math.max(0, -gap))), lines };
      }
      if (late.length) lines.push(t('crTlLateCount').replace('{n}', String(late.length)).replace('{m}', String(worst)));
      return gap > 0
        ? { tone: 'warn', icon: 'fa-circle-check', title: t('crTlEndPaidLate').replace('{d}', closedOn ? showDate(closedOn) : '—').replace('{n}', String(gap)), lines }
        : { tone: 'good', icon: 'fa-circle-check', title: t('crTlEndPaidOnTime').replace('{d}', closedOn ? showDate(closedOn) : '—'), lines };
    }
    const left = rows.filter((r) => ['overdue', 'partial', 'upcoming'].includes(r.status)).length;
    if (maturity && maturity < today) {
      lines.push(t('crTlStillOwed').replace('{p}', m(contract.outstanding)).replace('{x}', m(contract.penalty.due)));
      return { tone: 'bad', icon: 'fa-triangle-exclamation', title: t('crTlEndPastMaturity').replace('{d}', showDate(maturity)).replace('{n}', String(daysBetween(maturity, today))), lines };
    }
    lines.push(t('crTlRemaining').replace('{n}', String(left)).replace('{o}', m(contract.outstanding)));
    return { tone: 'todo', icon: 'fa-flag', title: t('crTlEndPlanned').replace('{d}', maturity ? showDate(maturity) : '—'), lines };
  })();

  const interestLeft = contract.closed ? 0 : Math.max(0, contract.total_interest - contract.paid_interest);
  // ດອກທີ່ບໍ່ໄດ້ເກັບ: ສະເພາະປິດປົກກະຕິ (ຈ່າຍຄົບ / ປິດກ່ອນ) — ຍົກໄປສັນຍາໃໝ່ / ຕັດໜີ້ສູນ ບອກແຍກ
  const notCharged = contract.closed && reason !== 3 && reason !== 4 ? Math.max(0, tl.original_interest - contract.paid_interest) : 0;
  const carriedInterest = reason === 3 ? contract.closure.restructured_into?.capitalized_interest ?? 0 : 0;
  const writtenInterest = reason === 4 ? contract.closure.writeoff?.interest ?? 0 : 0;
  const principalRest = reason === 3 ? 'crTlPrincipalMoved' : reason === 4 ? 'crTlPrincipalWrittenOff' : 'crTlPrincipalLeft';

  return (
    <section className="cr-tl">
      <div className="cr-tl-stats">
        <div className="is-good"><small>{t('crTlStatOnTime')}</small><b>{onTime.length}<em> / {due}</em></b></div>
        <div className={late.length ? 'is-warn' : ''}>
          <small>{t('crTlStatLate')}</small><b>{late.length}</b>
          {late.length > 0 && <em>{lateInGrace.length ? t('crTlInGraceN').replace('{n}', String(lateInGrace.length)) : ''}{worst ? ` · ${t('crTlWorstN').replace('{n}', String(worst))}` : ''}</em>}
        </div>
        <div className={overdue.length ? 'is-bad' : ''}><small>{t('crTlStatOverdue')}</small><b>{overdue.length}</b>{overdue.length > 0 && <em>{m(contract.overdue_amount)}</em>}</div>
        <div className={contract.penalty.accrued ? 'is-warn' : ''}>
          <small>{t('crPenalty')}</small><b>{m(contract.penalty.accrued)}</b>
          <em>{t('crTlPenaltySplit').replace('{p}', m(contract.penalty.paid)).replace('{w}', m(contract.penalty.waived)).replace('{d}', m(contract.penalty.due))}</em>
        </div>
      </div>

      <ol className="cr-tl-list">
        {contract.closure.restructured_from && (
          <li className="cr-tl-item is-warn is-event">
            <span className="cr-tl-dot"><i className="fa-solid fa-shuffle" /></span>
            <div className="cr-tl-body">
              <b>{t('crTlFrom').replace('{c}', contract.closure.restructured_from.other_code ?? '—')}</b>
              <small>{showDate(contract.closure.restructured_from.date)}</small>
              <p className="cr-tl-line">{t('crTlCarried').replace('{p}', m(contract.closure.restructured_from.old_outstanding)).replace('{i}', m(contract.closure.restructured_from.capitalized_interest))}</p>
              <button type="button" className="acc-rp-btn" onClick={() => onOpenContract(contract.closure.restructured_from!.other_id)}>
                <i className="fa-solid fa-arrow-up-right-from-square" /> {contract.closure.restructured_from.other_code}
              </button>
            </div>
          </li>
        )}
        <li className="cr-tl-item is-info is-event">
          <span className="cr-tl-dot"><i className="fa-solid fa-money-bill-transfer" /></span>
          <div className="cr-tl-body">
            <b>{t('crTlDisbursed').replace('{a}', m(contract.principal))}</b>
            <small>{[showDate(contract.start_date), contract.upfront_fee > 0 && `${t('crFee')} ${m(contract.upfront_fee)}`, `${contract.annual_rate}% ${t('lnPerYear')}`].filter(Boolean).join(' · ')}</small>
          </div>
        </li>

        {visible.map((r, i) => {
          const s = statusOf(r);
          const pen = penaltyOf.get(r.no);
          return (
            <Fragment key={r.no}>
              {reschedulesBefore(r, i).map(rescheduleNode)}
              <li className={`cr-tl-item is-${s.tone}`}>
                <span className="cr-tl-dot"><i className={`fa-solid ${s.icon}`} /></span>
                <div className="cr-tl-body">
                  <div className="cr-tl-head">
                    <b>{t('lnInstallmentNo')} {r.no}</b>
                    <span className="cr-tl-due">{t('crTlDueOn')} {showDate(r.due_date)}</span>
                    <span className="cr-tl-amount">{m(r.amount)}</span>
                  </div>
                  <small className="cr-tl-split">{t('crTlSplit').replace('{p}', m(r.principal)).replace('{i}', m(r.interest))}</small>
                  <span className={`cr-tl-chip is-${s.tone}`}>{s.text}{r.paid_on && r.status !== 'settled' ? ` · ${t('crTlPaidOn')} ${showDate(r.paid_on)}` : ''}</span>
                  {r.payments.length > 0 && (
                    <ul className="cr-tl-pays">
                      {r.payments.map((p) => (
                        <li key={p._uuid}>
                          <i className="fa-solid fa-receipt" />
                          <span>{showDate(p.pay_date)}</span>
                          {p.number && <code>{p.number}</code>}
                          <b>{m(p.principal + p.interest)}</b>
                          <small>{t('crTlSplit').replace('{p}', m(p.principal)).replace('{i}', m(p.interest))}</small>
                          {Number(p.payment_type) > 1 && PAYMENT_TYPES[p.payment_type] && <em>{t(PAYMENT_TYPES[p.payment_type].label)}</em>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {pen && (pen.accrued > 0 || pen.days_late > 0) && (
                    <p className={`cr-tl-line ${pen.due > 0 ? 'is-bad' : ''}`}>
                      <i className="fa-solid fa-gavel" />
                      {pen.accrued > 0
                        ? t('crTlPenaltyRow').replace('{a}', m(pen.accrued)).replace('{p}', m(pen.paid)).replace('{w}', m(pen.waived)).replace('{d}', m(pen.due))
                        : t('crTlNoPenaltyGrace')}
                    </p>
                  )}
                </div>
              </li>
            </Fragment>
          );
        })}
        {trailing.map(rescheduleNode)}

        {hidden > 0 && (
          <li className="cr-tl-item is-todo is-more">
            <span className="cr-tl-dot"><i className="fa-solid fa-ellipsis" /></span>
            <div className="cr-tl-body">
              <button type="button" className="acc-rp-btn" onClick={() => setShowAll(true)}>
                <i className="fa-solid fa-chevron-down" /> {t('crTlShowMore').replace('{n}', String(hidden)).replace('{d}', showDate(rows[rows.length - 1].due_date))}
              </button>
            </div>
          </li>
        )}

        <li className={`cr-tl-item is-${outcome.tone} is-end`}>
          <span className="cr-tl-dot"><i className={`fa-solid ${outcome.icon}`} /></span>
          <div className="cr-tl-body">
            <b>{outcome.title}</b>
            {outcome.lines.map((line, i) => <p key={i} className="cr-tl-line">{line}</p>)}
            {reason === 3 && contract.closure.restructured_into && (
              <button type="button" className="acc-rp-btn" onClick={() => onOpenContract(contract.closure.restructured_into!.other_id)}>
                <i className="fa-solid fa-arrow-up-right-from-square" /> {t('crTlOpenNew').replace('{c}', contract.closure.restructured_into.other_code ?? '')}
              </button>
            )}
          </div>
        </li>
      </ol>

      <dl className="cr-tl-totals">
        <div>
          <dt><i className="fa-solid fa-sack-dollar" /> {t('crTlPrincipal')}</dt>
          <dd>
            {t('crTlPrincipalLine').replace('{a}', m(contract.principal)).replace('{p}', m(contract.paid_principal))}
            {` · ${t(principalRest).replace('{o}', m(contract.closed ? contract.closed_balance : contract.outstanding))}`}
          </dd>
        </div>
        <div>
          <dt><i className="fa-solid fa-percent" /> {t('crTlInterest')}</dt>
          <dd>
            {t('crTlInterestOriginal').replace('{a}', m(tl.original_interest))}
            {Math.abs(tl.original_interest - contract.total_interest) > 0.004 && ` · ${t('crTlInterestCurrent').replace('{a}', m(contract.total_interest))}`}
            {` · ${t('crTlInterestPaid').replace('{a}', m(contract.paid_interest))}`}
            {interestLeft > 0 && ` · ${t('crTlInterestLeft').replace('{a}', m(interestLeft))}`}
            {notCharged > 0 && ` · ${t('crTlInterestNotCharged').replace('{a}', m(notCharged))}`}
            {carriedInterest > 0 && ` · ${t('crTlInterestCarried').replace('{a}', m(carriedInterest))}`}
            {writtenInterest > 0 && ` · ${t('crTlInterestWrittenOff').replace('{a}', m(writtenInterest))}`}
          </dd>
        </div>
        <div>
          <dt><i className="fa-solid fa-file-invoice-dollar" /> {t('crTlFees')}</dt>
          <dd>{t('crTlFeesLine').replace('{a}', m(contract.upfront_fee)).replace('{b}', m(contract.paid_fee))}</dd>
        </div>
        <div>
          <dt><i className="fa-solid fa-gavel" /> {t('crPenalty')}</dt>
          <dd>{t('crTlPenaltySplit').replace('{p}', m(contract.penalty.paid)).replace('{w}', m(contract.penalty.waived)).replace('{d}', m(contract.penalty.due))}</dd>
        </div>
        <div className="is-total">
          <dt>{t('crTlCustomerPaid')}</dt>
          <dd>{m(paidTotal + contract.upfront_fee)}<small>{t('crTlCustomerPaidNote')}</small></dd>
        </div>
      </dl>
    </section>
  );
};

export default PaymentTimeline;
