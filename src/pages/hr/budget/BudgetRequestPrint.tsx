import moment from 'moment';
import { formatNumber } from '../../../utils/configApi';
import { amountInLaoWords } from '../../../utils/laoWords';
import { useT } from '../../../context/LanguageContext';
import OfficialPaper, { PaperFoot, PaperSign } from '../../../components/Elements/OfficialPaper';
import { PAY_TO_SHOP, STATES, budgetMoney, day, kindOf, type BudgetRequestDetailRow, type BudgetState } from './budgetRequestApi';

/** ຄຳຕັດສິນຂອງຜູ້ອະນຸມັດ — ກ່ອງໃຫ້ຕິກໃນເຈ້ຍ; ຕັດສິນໃນລະບົບແລ້ວ = ຕິກໃຫ້ */
const DECISIONS = [
  { key: 'approve', label: 'bgrLogApprove', states: ['approved', 'paid', 'over', 'settling', 'done'] },
  { key: 'reject', label: 'bgrLogReject', states: ['rejected'] },
  { key: 'return', label: 'bgrLogReturn', states: ['returned'] },
] as const;
const TAGGED: BudgetState[] = ['draft', 'returned', 'rejected', 'cancelled'];

/**
 * ໃບສະເໜີງົບປະມານ (ເຈ້ຍ A4) ໃຫ້ຫົວໜ້າ / ປະທານເຊັນ — ໂລໂກ້ + ບໍລິສັດ, ເລກທີ, ວັນທີອອກ, ຜູ້ສະເໜີ, ເຫດຜົນ,
 * ລາຍການ (ຫົວໜ່ວຍ, ຈຳນວນ, ລາຄາ, ເປັນເງິນ) + ລວມ + ຕົວໜັງສື, ເອກະສານປະກອບ, ຄຳເຫັນຂອງຜູ້ອະນຸມັດ ແລະ ບ່ອນເຊັນ 3 ຄົນ.
 * ສະຫຼຸບແລ້ວ = ມີຖັນໃຊ້ຈິງ. ງົບປະມານທີ່ເຫຼືອບໍ່ພິມ (ຜູ້ສະເໜີບໍ່ໃຫ້ເຫັນ)
 */
const BudgetRequestPrint = ({ row, onClose }: { row: BudgetRequestDetailRow; onClose: () => void }) => {
  const t = useT();
  const person = row.employee;
  const settled = row.actual !== null && row.pay_mode !== PAY_TO_SHOP;
  const decision = DECISIONS.find((d) => (d.states as readonly string[]).includes(row.state));
  const log = decision && [...row.logs].reverse().find((l) => l.action === decision.key);
  const signed = decision?.key === 'approve' ? log : undefined;
  const unit = row.currency.symbol;
  const note = log?.note ?? null;

  return (
    <OfficialPaper title={t('bgrPaper')} subtitle={row.title} tag={TAGGED.includes(row.state) && t(STATES[row.state].label)}
      number={row.number ?? '—'} date={row.submitted_at ?? row.created_at} dateLabel={t('cdIssueDate')} className="bgr-paper" numbered onClose={onClose}
    >
      <dl className="doc-paper-facts">
        <div><dt>{t('bgrPaperBy')}</dt><dd><b>{person?.name ?? '—'}</b>{person?.emp_code && ` (${person.emp_code})`}</dd></div>
        <div><dt>{t('type')}</dt><dd>{t(kindOf(row.kind).label)}</dd></div>
        <div><dt>{t('hrPosition')}</dt><dd>{person?.position ?? '—'}</dd></div>
        <div><dt>{t('bgrNeededDate')}</dt><dd><b>{day(row.needed_date)}</b></dd></div>
        <div><dt>{t('hrDepartment')}</dt><dd>{person?.department ?? '—'}</dd></div>
        {row.sub && <div><dt>{t('bgrExpenseItem')}</dt><dd>{row.sub.name}</dd></div>}
      </dl>

      {row.reason && <><h3>{t('bgrReason')}</h3><p className="bgr-paper-text">{row.reason}</p></>}

      <h3>{t('bgrPaperItems')}</h3>
      <table className="bgr-paper-items">
        <thead>
          <tr>
            <th>{t('ivpNo')}</th>
            <th>{t('expenseItemName')}</th>
            <th>{t('ivpUnit')}</th>
            <th className="is-num">{t('ivpQty')}</th>
            <th className="is-num">{t('bgrPaperPrice')} ({unit})</th>
            <th className="is-num">{t('bgrPaperAmount')} ({unit})</th>
            {settled && <th className="is-num">{t('bgrActual')} ({unit})</th>}
          </tr>
        </thead>
        <tbody>
          {row.items.map((item, index) => (
            <tr key={item._uuid}>
              <td>{index + 1}</td>
              <td>{item.name}{item.extra && ` (${t('bgrExtraItem')})`}</td>
              <td>{item.unit || '—'}</td>
              <td className="is-num">{item.extra ? '—' : item.quantity.toLocaleString('en-US', { maximumFractionDigits: 3 })}</td>
              <td className="is-num">{item.extra ? '—' : formatNumber(item.unit_price)}</td>
              <td className="is-num">{item.extra ? '—' : formatNumber(item.amount)}</td>
              {settled && <td className="is-num">{formatNumber(item.actual ?? 0)}</td>}
            </tr>
          ))}
          {/* ລວມ ຢູ່ໃນ tbody — tfoot ຖືກພິມຊ້ຳທຸກໜ້າ */}
          <tr className="is-total">
            <td colSpan={5}>{t('bgrTotal')}</td>
            <td className="is-num">{budgetMoney(row.amount, row)}</td>
            {settled && <td className="is-num">{budgetMoney(row.actual, row)}</td>}
          </tr>
        </tbody>
      </table>

      {/* ໃບຫຼາຍໜ້າ: ຍອດເງິນ + ຄຳເຫັນ + ບ່ອນເຊັນ ຢູ່ໜ້າດຽວກັນສະເໝີ */}
      <div className="doc-paper-end">
        <p className="bgr-paper-words">{t('ivpInWords')}: <b>{amountInLaoWords(row.amount, row.currency.code)}</b></p>
        {settled && row.paid_amount !== null && row.left !== null && (
          <p className="bgr-paper-words">
            {t('bgrReceived')} <b>{budgetMoney(row.paid_amount, row)}</b> · {t('bgrActual')} <b>{budgetMoney(row.actual, row)}</b> · {t(row.left < 0 ? 'bgrPayMore' : 'bgrGiveBack')} <b>{budgetMoney(Math.abs(row.left), row)}</b>
          </p>
        )}

        {!!row.quotes.length && (
          <>
            <h3>{t('bgrPaperFiles')}</h3>
            <ol className="bgr-paper-files">{row.quotes.map((file) => <li key={file._uuid}>{file.original_name}</li>)}</ol>
          </>
        )}
        <section className="bgr-paper-decide">
          <div>
            <b>{t('bgrPaperOpinion')}</b>
            {DECISIONS.map((d) => <label key={d.key}><i>{d.key === decision?.key ? '✓' : ''}</i> {t(d.label)}</label>)}
          </div>
          {note ? <p>{note}</p> : <><hr /><hr /></>}
        </section>
        <div className="doc-paper-signs is-three">
          <PaperSign label="bgrPaperBy" hint="fsSignHint" name={person?.name} />
          <PaperSign label="bgrPaperMoney" hint="fsSignHint" />
          <PaperSign label="crSignApprover" hint="fsSignSealHint" name={signed?.actor} />
        </div>
        <PaperFoot note={signed && `${t('bgrPaperInSystem')} ${signed.actor ?? ''} · ${moment(signed.at).format('DD/MM/YYYY HH:mm')}`} />
      </div>
    </OfficialPaper>
  );
};

export default BudgetRequestPrint;
