import { useState } from 'react';
import { Form, Input, NumberInput } from 'rsuite';
import { formatNumber, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { FormStep, SettingModal } from '../../account/setting/settingKit';
import { num } from '../../account/journal/lineMath';
import FileDropField, { useFileDrop } from '../FileDrop';
import { openPrivateFile, type PrivateFile } from '../openFile';
import { AdvanceField } from '../payroll/advanceKit';
import { payFormatter } from '../payroll/payrollApi';
import { MAX_BUDGET_FILES } from './BudgetRequestForm';
import { MY_FILES, STAFF_FILES, idOf, budgetMoney, type BudgetRequestDetailRow } from './budgetRequestApi';
import { SettleSummary } from './budgetRequestKit';

type Actual = { id: number; name: string; plan: number | null; actual: number | null };
let extraSeq = 0;

/**
 * ສະຫຼຸບການໃຊ້ງົບ — ປ້ອນຍອດໃຊ້ຈິງຂອງແຕ່ລະລາຍການ (ເພີ່ມລາຍການນອກແຜນໄດ້), ແນບໃບບິນ. ລະບົບຄິດໃຫ້ວ່າ ເຫຼືອຄືນ ຫຼື ໃຊ້ເກີນ;
 * ໃຊ້ເກີນ = ຕ້ອງບອກເຫດຜົນ ແລະ ໄປຫາປະທານກ່ອນ. staff = HR ສະຫຼຸບແທນ (ເຊັ່ນ ຜູ້ສະເໜີລາອອກແລ້ວ)
 */
const BudgetSettleForm = ({ row, staff, onClose, onSaved }: { row: BudgetRequestDetailRow; staff?: boolean; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const [items, setItems] = useState<Actual[]>(() => row.items.map((item) => ({ id: item._uuid, name: item.name, plan: item.extra ? null : item.amount, actual: item.actual })));
  const [note, setNote] = useState(row.settle_note ?? '');
  const [kept, setKept] = useState<PrivateFile[]>(row.receipts);
  const [added, setAdded] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const drop = useFileDrop({
    saved: kept.length, pending: added, max: MAX_BUDGET_FILES, maxWarning: 'bgrFileMax', disabled: saving, onAdd: (files) => setAdded((list) => [...list, ...files]),
  });
  const unit = 10 ** row.amount_decimals;
  const round = (value: number) => Math.round(value * unit) / unit;
  const total = round(items.reduce((sum, item) => sum + num(item.actual), 0));
  const left = round(num(row.paid_amount) - total);
  const entered = items.some((item) => item.actual !== null);
  const set = (id: number, patch: Partial<Actual>) => setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const formatter = payFormatter({ decimals: row.amount_decimals });

  const submit = async () => {
    if (!entered) return Notific.warning('bgrActualRequired');
    if (items.some((item) => item.plan === null && num(item.actual) > 0 && !item.name.trim())) return Notific.warning('bgrExtraNameRequired');
    if (left < 0 && !note.trim()) return Notific.warning('bgrOverReasonRequired');
    const body = new FormData();
    body.append('items', JSON.stringify(items
      .filter((item) => item.plan !== null || item.name.trim())
      .map((item) => (item.plan !== null ? { _uuid: item.id, actual: num(item.actual) } : { name: item.name.trim(), actual: num(item.actual) }))));
    body.append('note', note.trim());
    body.append('keep_files', JSON.stringify(kept.map((file) => file._uuid)));
    added.forEach((file) => body.append('files', file));
    try {
      setSaving(true);
      const res = await putApi(staff ? `/budget-request/settle/${idOf(row)}` : `/budget-request/me/${idOf(row)}/settle`, body);
      Notific.success(res.data?.message ?? 'saveSuccessDone');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t('bgrSettle')} hint={`${row.number ?? ''} · ${row.title}`} icon="fa-receipt" saving={saving} onClose={onClose} onSubmit={submit}
      wide keyboard={false} className="is-steps bgr-form" submit={{ label: t(left < 0 ? 'bgrSettleSendOver' : 'bgrSettleSend'), icon: 'fa-paper-plane' }}
    >
      <Form fluid {...drop.dropProps}>
        {row.review_note && row.state === 'paid' && row.settled_at && (
          <p className="acc-bg-note"><i className="fa-solid fa-rotate-left" /> <span><b>{t('bgrFixThis')}</b> {row.review_note}</span></p>
        )}
        <FormStep no={1} done={entered} title={t('bgrActual')} hint={t('bgrActualHint')}>
          <div className="is-wide bgr-actuals">
            <div className="bgr-actual-tools">
              <button type="button" className="acc-rp-btn" onClick={() => setItems((list) => list.map((item) => (item.plan === null ? item : { ...item, actual: item.plan })))}>
                <i className="fa-solid fa-clone" /> {t('bgrSameAsPlan')}
              </button>
            </div>
            {items.map((item, index) => (
              <div key={item.id} className={`bgr-actual${item.plan !== null && num(item.actual) > item.plan ? ' is-over' : ''}`}>
                <span className="acc-ex-no">{index + 1}</span>
                {item.plan !== null ? (
                  <span className="bgr-actual-name"><b>{item.name}</b><small>{t('bgrPlanned')} {formatNumber(item.plan)}</small></span>
                ) : (
                  <Input value={item.name} onChange={(name) => set(item.id, { name })} maxLength={255} placeholder={t('bgrExtraName')} aria-label={t('bgrExtraName')} autoFocus />
                )}
                <NumberInput value={item.actual} min={0} controls={false} formatter={formatter} prefix={row.currency.symbol} placeholder="0" aria-label={`${t('bgrActual')} ${item.name}`}
                  onChange={(value) => set(item.id, { actual: value === '' || value === null ? null : Math.max(0, num(value)) })}
                />
                {item.plan === null ? (
                  <button type="button" className="acc-ex-remove" title={t('expenseRemoveLine')} aria-label={t('expenseRemoveLine')} onClick={() => setItems((list) => list.filter((x) => x.id !== item.id))}>
                    <i className="fa-solid fa-xmark" />
                  </button>
                ) : <span />}
              </div>
            ))}
            <button type="button" className="acc-ex-add" onClick={() => setItems((list) => [...list, { id: --extraSeq, name: '', plan: null, actual: null }])}>
              <i className="fa-solid fa-plus" /> {t('bgrAddExtra')}
            </button>
          </div>
          <div className="is-wide">
            <SettleSummary row={row} actual={entered ? total : null} left={entered ? left : null} />
            {left < 0 && <p className="my-form-warn"><i className="fa-solid fa-triangle-exclamation" /> {t('bgrOverNote').replace('{amount}', budgetMoney(-left, row))}</p>}
            {entered && left > 0 && <p className="bgr-tip"><i className="fa-solid fa-hand-holding-dollar" /> {t('bgrLeftNote').replace('{amount}', budgetMoney(left, row))}</p>}
          </div>
        </FormStep>
        <FormStep no={2} done={!!(kept.length + added.length)} title={t('bgrReceipts')} hint={t('bgrReceiptsHint')}>
          <div className="is-wide">
            <FileDropField files={kept} pending={added} dragging={drop.dragging} disabled={saving} note={t('bgrFileNote')} onPick={drop.add}
              onDownload={(file) => openPrivateFile(staff ? STAFF_FILES : MY_FILES, file as PrivateFile)}
              onRemove={(file) => setKept((list) => list.filter((x) => x._uuid !== file._uuid))}
              onRemovePending={(file) => setAdded((list) => list.filter((x) => x !== file))}
            />
          </div>
          <AdvanceField label={t(left < 0 ? 'bgrOverReason' : 'bgrSettleNote')} required={left < 0} wide>
            <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={1000} />
          </AdvanceField>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default BudgetSettleForm;
