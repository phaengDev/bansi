import { useMemo, useRef, useState } from 'react';
import { DatePicker, Form, NumberInput, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import moment from 'moment';
import { postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useT } from '../../../context/LanguageContext';
import { useEmployees } from '../../../utils/selectOption';
import { FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import { fromApiDate, toApiDate } from '../../account/setting/settingApi';
import { employeeLabel } from '../hrKit';
import { CategoryIcon, day } from './assetKit';
import { ITEM_ACTIVE, categoryOf, idOf, type AssetIssue, type AssetRequest, type AssetRow } from './assetApi';

/** ລາຍການໃນ picker — ໄອຄອນປະເພດ + ຊື່ + ລະຫັດ / ເລກເຄື່ອງ + ຈຳນວນທີ່ຫວ່າງ */
const itemLabel = (_: unknown, item: any) => item?.row && (
  <span className="ast-item-opt">
    <CategoryIcon category={item.row.category} size="sm" />
    <span>
      <b>{item.row.name}</b>
      <small>{[item.row.code, item.row.serial_no].filter(Boolean).join(' · ') || item.cat}</small>
    </span>
    <em className={item.row.available ? '' : 'is-none'}>{item.free}</em>
  </span>
);

/**
 * ເບີກຊັບສິນໃຫ້ພະນັກງານ (2 ຂັ້ນ) — 1 ຊັບສິນ (ສະເພາະທີ່ຫວ່າງ), 2 ພະນັກງານ + ຈຳນວນ + ວັນທີ + ໝາຍເຫດ.
 * ຈາກຄຳຂໍທີ່ອະນຸມັດແລ້ວ: ພະນັກງານ = ຜູ້ຂໍ (ປ່ຽນບໍ່ໄດ້). ແກ້ການເບີກ (ຍັງຖືຢູ່): ປ່ຽນໄດ້ແຕ່ຈຳນວນ / ວັນທີ / ໝາຍເຫດ.
 * ບັນທຶກແລ້ວ → ພະນັກງານໄດ້ຮັບແຈ້ງເຕືອນໃນ app ໃຫ້ກົດຢືນຢັນຮັບ
 */
const AssetIssueForm = ({ items, data, itemId, employeeId, request, onClose, onSaved }: {
  items: AssetRow[];
  /** ແກ້ການເບີກທີ່ມີແລ້ວ */
  data?: AssetIssue | null;
  itemId?: number | null;
  employeeId?: number | null;
  request?: AssetRequest | null;
  onClose: () => void;
  onSaved: (issue: AssetIssue | null) => void;
}) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const employees = useEmployees();
  const [saving, setSaving] = useState(false);
  const [inputs, setInputs] = useState<any>({
    item_id: data?.item?._uuid ?? itemId ?? null,
    employee_id: data?.employee?._uuid ?? request?.employee?._uuid ?? employeeId ?? null,
    qty: data?.qty ?? request?.qty ?? 1,
    issued_date: fromApiDate(data?.issued_date) ?? new Date(),
    note: data?.issue_note ?? '',
  });

  const options = useMemo(() => items
    .filter((r) => r.status === ITEM_ACTIVE && (r.available > 0 || r._uuid === data?.item?._uuid || r._uuid === itemId))
    .map((r) => ({
      value: r._uuid,
      label: `${r.name} ${r.code ?? ''} ${r.serial_no ?? ''}`,
      row: r,
      cat: t(categoryOf(r.category).label),
      free: `${t('astFree')} ${r.available}/${r.quantity}`,
      group: t(categoryOf(r.category).label),
    })), [items, data, itemId, t]);
  const people = useMemo(() => employees.map((e) => ({ value: e._uuid, label: e.label, employee: e })), [employees]);
  const picked = items.find((r) => r._uuid === inputs.item_id) ?? null;
  // ແກ້ການເບີກ: ຈຳນວນເດີມຂອງການເບີກນີ້ນັບເປັນຫວ່າງ
  const max = picked ? picked.available + (data && data.item?._uuid === picked._uuid ? data.qty : 0) : 1;

  const model = createModel<any>({
    item_id: requiredField(t('selectRequired'), 'number'),
    employee_id: requiredField(t('selectRequired'), 'number'),
    issued_date: requiredField(t('selectRequired'), 'date'),
  });

  const submit = async () => {
    if (!formRef.current?.check()) return;
    const qty = Math.floor(Number(inputs.qty) || 1);
    if (qty < 1 || qty > max) return Notific.warning(t('astQtyMax').replace('{n}', String(max)));
    const body = {
      item_id: inputs.item_id, employee_id: inputs.employee_id, qty, issued_date: toApiDate(inputs.issued_date), note: String(inputs.note ?? '').trim(),
      ...(request ? { request_id: request._uuid } : {}),
    };
    try {
      setSaving(true);
      const res = data ? await putApi(`/asset/issue/${idOf(data._uuid)}`, body) : await postApi('/asset/issue', body);
      Notific.success(data ? 'saveSuccessDone' : 'astIssued');
      onSaved(res.data?.data ?? null);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t(data ? 'astEditIssue' : 'astIssue')} hint={t('astIssueHint')} icon="fa-hand-holding-hand" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps ast-form" keyboard={false} wide
      submit={{ label: t(data ? 'save' : 'astIssueSubmit'), icon: 'fa-hand-holding-hand' }}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        {request && (
          <div className="ast-req-banner">
            <CategoryIcon category={request.category} />
            <span>
              <small>{t('astFromRequest')}</small>
              <b>{request.title}{request.qty > 1 ? ` × ${request.qty}` : ''}</b>
              <em>{request.employee?.name}{request.needed_date ? ` · ${t('astNeededBy')} ${day(request.needed_date)}` : ''}</em>
            </span>
          </div>
        )}
        <FormStep no={1} done={!!inputs.item_id} title={t('astWhichItem')} hint={t('astWhichItemHint')}>
          <div className="is-wide">
            <PickerField name="item_id" label={t('astItem')} data={options} groupBy="group" placeholder={t('select')} cleanable={false}
              disabled={!!data} renderOption={itemLabel} renderValue={(_: unknown, item: any) => itemLabel(_, item)}
              locale={{ noResultsText: t('astNoFree') }}
            />
          </div>
          {!options.length && <p className="is-wide hr-note is-warn"><i className="fa-solid fa-box-open" /> {t('astNoFree')}</p>}
          {picked?.note && <p className="is-wide hr-note"><i className="fa-solid fa-note-sticky" /> {picked.note}</p>}
        </FormStep>

        <FormStep no={2} done={!!inputs.employee_id && !!inputs.issued_date} title={t('astToWhom')} hint={t('astToWhomHint')}>
          <div className="is-wide">
            <PickerField name="employee_id" label={t('hrEmployee')} data={people} placeholder={t('select')} cleanable={false}
              disabled={!!data || !!request || !!employeeId} renderOption={employeeLabel} renderValue={employeeLabel}
            />
          </div>
          <InputField name="qty" label={t('astQty')} accepter={NumberInput} {...({ min: 1, max, step: 1 } as object)}
            disabled={max <= 1 && Number(inputs.qty) <= 1} suffix={picked?.unit || t('astUnitDefault')}
          />
          <InputField name="issued_date" label={t('astIssuedDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false}
            shouldDisableDate={(date: Date) => moment(date).isAfter(moment(), 'day')}
          />
          <div className="is-wide">
            <InputField name="note" label={t('astIssueNote')} accepter={Textarea} rows={2} required={false} placeholder={t('astIssueNotePlaceholder')} />
          </div>
          {!data && <p className="is-wide hr-note"><i className="fa-solid fa-mobile-screen" /> {t('astConfirmInApp')}</p>}
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default AssetIssueForm;
