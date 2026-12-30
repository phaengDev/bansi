import { useMemo, useState } from 'react';
import { DatePicker, Form, Input, SelectPicker } from 'rsuite';
import { postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { useCurrency, useEmployees } from '../../../utils/selectOption';
import CurrencyPicker from '../../../components/Elements/CurrencyPicker';
import { ChoiceTiles, FormStep, SettingModal } from '../../account/setting/settingKit';
import { fromApiDate, toApiDate } from '../../account/setting/settingApi';
import ItemLines from '../../account/journal/ItemLines';
import { filledLines, lineTotalOf, linesReady, newLine, num, type ItemLine } from '../../account/journal/lineMath';
import FileDropField, { useFileDrop } from '../FileDrop';
import { employeeLabel } from '../hrKit';
import { openPrivateFile, type PrivateFile } from '../openFile';
import { AdvanceField } from '../payroll/advanceKit';
import { KIP, payMoney } from '../payroll/payrollApi';
import { KINDS, MY_FILES, STAFF_FILES, idOf, type BudgetKind, type BudgetOptions, type BudgetRequestDetailRow, type StaffBudgetOptions } from './budgetRequestApi';
import { BudgetPersonLine } from './budgetRequestKit';

export const MAX_BUDGET_FILES = 10;

/** ສະເໜີໃນນາມໃຜ: ສະເພາະຫົວໜ້າທີ່ມີລູກທີມ + ຄົນທີ່ HR ເພີ່ມໃນຕັ້ງຄ່າ */
const OwnerPicker = ({ proposers, value, onChange, invalid }: {
  proposers: StaffBudgetOptions['proposers'];
  value: number | null;
  onChange: (id: number | null) => void;
  invalid: boolean;
}) => {
  const t = useT();
  const employees = useEmployees();
  const data = useMemo(() => {
    const allowed = new Set(proposers.map((p) => p._uuid));
    return employees.filter((e) => allowed.has(e._uuid)).map((e) => ({ value: e._uuid, label: e.label, employee: e }));
  }, [proposers, employees]);
  if (!proposers.length) return <p className="acc-arap-empty">{t('bgrNoProposers')}</p>;
  return (
    <SelectPicker block data={data} value={value} onChange={onChange} placeholder={t('select')} className={invalid ? 'is-invalid' : ''}
      renderOption={employeeLabel} renderValue={employeeLabel} popupClassName="acc-book-menu" locale={{ searchPlaceholder: t('search') }}
    />
  );
};

/**
 * ຟອມສະເໜີງົບ (3 ຂັ້ນ) — 1 ຈະເຮັດຫຍັງ: ປະເພດ, ຊື່, ວັນທີໃຊ້ເງິນ, ສະກຸນ, ເຫດຜົນ; 2 ລາຍການ (ລະບົບລວມເງິນໃຫ້);
 * 3 ລາຍການລາຍຈ່າຍ (ທຽບງົບປະມານ — ບໍລິສັດທີ່ໃຊ້ບັນຊີ) + ໃບສະເໜີລາຄາ, ບໍ່ບັງຄັບ.
 * ເກັບຮ່າງ = ໃສ່ບໍ່ຄົບໄດ້ (ຕ້ອງມີຊື່); ສົ່ງ = ໄປຫາຜູ້ອະນຸມັດ.
 * options ຂອງ HR (ມີ proposers) = ສະເໜີແທນ: ເລືອກກ່ອນວ່າໃນນາມໃຜ (ແກ້ໃບ = ຄົນເດີມ), ບໍ່ມີເກັບຮ່າງ (HR ບໍ່ເຫັນຮ່າງ)
 */
const BudgetRequestForm = ({ row, options, onClose, onSaved }: {
  /** ຮ່າງ / ໃບທີ່ຖືກສົ່ງກັບໃຫ້ແກ້ — ບໍ່ມີ = ໃບໃໝ່ */
  row?: BudgetRequestDetailRow | null;
  options: BudgetOptions | StaffBudgetOptions;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const currencies = useCurrency();
  const proposers = 'proposers' in options ? options.proposers : null;
  const [ownerId, setOwnerId] = useState<number | null>(row?.employee?._uuid ?? null);
  const [kind, setKind] = useState<BudgetKind>(row?.kind ?? 'event');
  const [title, setTitle] = useState(row?.title ?? '');
  const [reason, setReason] = useState(row?.reason ?? '');
  const [needed, setNeeded] = useState<Date | null>(() => fromApiDate(row?.needed_date));
  const [code, setCode] = useState(row?.currency.code ?? KIP.code);
  const [subId, setSubId] = useState<number | null>(row?.sub?._uuid ?? null);
  const [lines, setLines] = useState<ItemLine[]>(() => (row?.items.length
    ? row.items.map((item) => newLine({ name: item.name, qty: item.quantity, unit: item.unit ?? '', price: item.unit_price }))
    : [newLine()]));
  const [kept, setKept] = useState<PrivateFile[]>(row?.quotes ?? []);
  const [added, setAdded] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [checked, setChecked] = useState(false);
  const drop = useFileDrop({
    saved: kept.length, pending: added, max: MAX_BUDGET_FILES, maxWarning: 'bgrFileMax', disabled: saving, onAdd: (files) => setAdded((list) => [...list, ...files]),
  });

  const currency = options.currencies.find((c) => c.code === code) ?? options.currencies[0] ?? { ...KIP, amount_decimals: 0 };
  const decimals = currency.amount_decimals;
  const filled = filledLines(lines);
  const total = filled.reduce((sum, line) => sum + lineTotalOf(line, decimals), 0);
  const money = payMoney(total, { symbol: currency.symbol, decimals });
  /** ຍັງບໍ່ເລືອກຄົນ ຫຼື ແກ້ໃບຂອງຄົນທີ່ຖືກປິດສິດແລ້ວ (ບໍ່ຢູ່ໃນລາຍຊື່) = ບໍ່ເຕືອນ, API ກວດເອງ */
  const hasApprover = proposers ? proposers.find((p) => p._uuid === ownerId)?.has_approver ?? true : options.has_approver;
  const planReady = (!proposers || !!ownerId) && !!title.trim() && !!reason.trim() && !!needed;
  const itemsReady = linesReady(lines) && total > 0;

  const save = async (submit: boolean) => {
    setChecked(true);
    if (proposers && !ownerId) return Notific.warning('bgrOwnerRequired');
    if (!title.trim()) return Notific.warning('bgrTitleRequired');
    if (submit) {
      if (!needed) return Notific.warning('bgrNeededRequired');
      if (!reason.trim()) return Notific.warning('bgrReasonRequired');
      if (!filled.length) return Notific.warning('bgrItemsRequired');
    }
    if (filled.length && !linesReady(lines)) return Notific.warning('expenseLinesInvalid');
    if (submit && total <= 0) return Notific.warning('bgrTotalRequired');
    if (submit && !hasApprover) return Notific.warning(proposers ? 'bgrNoApproverFor' : 'bgrNoApprover');
    const body = new FormData();
    if (proposers) body.append('employee_id', String(ownerId));
    body.append('kind', kind);
    body.append('title', title.trim());
    body.append('reason', reason.trim());
    body.append('needed_date', toApiDate(needed) ?? '');
    body.append('currency_id', String(currency.currency_id ?? ''));
    body.append('sub_category_id', String(subId ?? ''));
    body.append('items', JSON.stringify(filled.map((line) => ({ name: line.name.trim(), quantity: num(line.qty), unit: line.unit.trim() || null, unit_price: num(line.price) }))));
    body.append('submit', submit ? '1' : '0');
    body.append('keep_files', JSON.stringify(kept.map((file) => file._uuid)));
    added.forEach((file) => body.append('files', file));
    try {
      setSaving(true);
      const [create, update] = proposers ? ['/budget-request/create', '/budget-request/update'] : ['/budget-request/me', '/budget-request/me'];
      const res = row ? await putApi(`${update}/${idOf(row)}`, body) : await postApi(create, body);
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
    <SettingModal title={t(row ? 'bgrEdit' : 'bgrNew')} hint={t(proposers ? 'bgrFormForHint' : 'bgrFormHint')} icon="fa-file-circle-plus" saving={saving} onClose={onClose} onSubmit={() => save(true)}
      wide keyboard={false} className="is-steps bgr-form is-lines"
      submit={{ label: t('bgrSubmit'), icon: 'fa-paper-plane' }}
      secondary={proposers ? undefined : { label: t('bgrSaveDraft'), icon: 'fa-floppy-disk', onClick: () => save(false) }}
    >
      <Form fluid {...drop.dropProps}>
        {row?.state === 'returned' && row.review_note && (
          <p className="acc-bg-note"><i className="fa-solid fa-rotate-left" /> <span><b>{t('bgrFixThis')}</b> {row.review_note}</span></p>
        )}
        {!hasApprover && <p className="my-form-warn"><i className="fa-solid fa-triangle-exclamation" /> {t(proposers ? 'bgrNoApproverFor' : 'bgrNoApprover')}</p>}
        <FormStep no={1} done={planReady} title={t('bgrStepWhat')} hint={t('bgrStepWhatHint')}>
          {proposers && (
            <AdvanceField label={t('bgrOwner')} required={!row} wide hint={t('bgrOwnerHint')}>
              {row
                ? <BudgetPersonLine person={row.employee} />
                : <OwnerPicker proposers={proposers} value={ownerId} onChange={setOwnerId} invalid={checked && !ownerId} />}
            </AdvanceField>
          )}
          <ChoiceTiles label={t('bgrKind')} value={kind} onChange={setKind} className="is-wide"
            options={(Object.keys(KINDS) as BudgetKind[]).map((key) => ({ value: key, label: t(KINDS[key].label), hint: t(KINDS[key].hint), icon: KINDS[key].icon }))}
          />
          <AdvanceField label={t('bgrTitle')} required wide>
            <Input value={title} onChange={setTitle} maxLength={200} placeholder={t(`bgrTitle_${kind}`)} className={checked && !title.trim() ? 'is-invalid' : ''} />
          </AdvanceField>
          <AdvanceField label={t('bgrNeededDate')} required hint={t('bgrNeededHint')}>
            <DatePicker value={needed} onChange={setNeeded} oneTap block format="dd/MM/yyyy" placeholder="dd/mm/yyyy" />
          </AdvanceField>
          <AdvanceField label={t('accountTypeCurrency')} required>
            <CurrencyPicker value={currencies.find((c) => c.label === code)?.value ?? null} cleanable={false} onChange={(_, option) => option && setCode(option.label)} />
          </AdvanceField>
          <AdvanceField label={t('bgrReason')} required wide>
            <Input as="textarea" rows={3} value={reason} onChange={setReason} maxLength={1000} placeholder={t('bgrReasonPlaceholder')} />
          </AdvanceField>
        </FormStep>

        <FormStep no={2} done={itemsReady} title={t('bgrStepItems')} hint={t('bgrStepItemsHint')} note={total > 0 ? <><i className="fa-solid fa-calculator" /> {money}</> : undefined}>
          <ItemLines lines={lines} onChange={setLines} checked={checked} decimals={decimals} subtotalLabel={t('bgrTotal')} subtotalText={money} />
        </FormStep>

        <FormStep no={3} done={!!subId || !!(kept.length + added.length)} title={t('bgrStepMore')} hint={t('bgrStepMoreHint')}>
          {!!options.subs.length && (
            <AdvanceField label={t('bgrExpenseItem')} wide hint={t('bgrExpenseItemHint')}>
              <SelectPicker block data={options.subs.map((s) => ({ value: s._uuid, label: s.name, category: s.category }))} groupBy="category" value={subId} onChange={setSubId}
                placeholder={t('select')} popupClassName="acc-book-menu" locale={{ searchPlaceholder: t('search') }}
              />
            </AdvanceField>
          )}
          <AdvanceField label={t('bgrQuotes')} wide>
            <FileDropField files={kept} pending={added} dragging={drop.dragging} disabled={saving} note={t('bgrFileNote')} onPick={drop.add}
              onDownload={(file) => openPrivateFile(proposers ? STAFF_FILES : MY_FILES, file as PrivateFile)}
              onRemove={(file) => setKept((list) => list.filter((x) => x._uuid !== file._uuid))}
              onRemovePending={(file) => setAdded((list) => list.filter((x) => x !== file))}
            />
          </AdvanceField>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default BudgetRequestForm;
