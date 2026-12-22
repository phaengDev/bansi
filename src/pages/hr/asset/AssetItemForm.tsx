import { useRef, useState } from 'react';
import { DatePicker, Form, Input, NumberInput, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { deleteApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { canDelete } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { ChoiceTiles, FormStep, SettingModal } from '../../account/setting/settingKit';
import { fromApiDate, toApiDate } from '../../account/setting/settingApi';
import { payFormatter } from '../payroll/payrollApi';
import { ASSET_CATEGORIES, ITEM_ACTIVE, ITEM_RETIRED, idOf, type AssetCategory, type AssetRow } from './assetApi';

/**
 * ເພີ່ມ / ແກ້ລາຍການຊັບສິນ (3 ຂັ້ນ) — 1 ປະເພດ, 2 ລາຍລະອຽດ (ຊື່, ລະຫັດ, ເລກເຄື່ອງ, ຈຳນວນ, ລາຄາ, ວັນຊື້), 3 ໝາຍເຫດ + ສະຖານະ.
 * ລາຍການຈາກທະບຽນຊັບສົມບັດຄົງທີ່: ລາຍລະອຽດມາຈາກທະບຽນ (ແກ້ຢູ່ນັ້ນ) — ແກ້ໄດ້ແຕ່ປະເພດ, ໜ່ວຍ, ໝາຍເຫດ, ສະຖານະ
 */
const AssetItemForm = ({ data, onClose, onSaved }: { data: AssetRow | null; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const [category, setCategory] = useState<AssetCategory>(data?.category ?? 'it');
  const [status, setStatus] = useState(data?.status ?? ITEM_ACTIVE);
  const [inputs, setInputs] = useState<any>({
    name: data?.name ?? '',
    code: data?.code ?? '',
    serial_no: data?.serial_no ?? '',
    quantity: data?.quantity ?? 1,
    unit: data?.unit ?? '',
    value: data?.value ?? null,
    purchase_date: fromApiDate(data?.purchase_date) ?? null,
    note: data?.note ?? '',
  });
  const locked = !!data?.from_register;
  const held = data?.held ?? 0;

  const model = createModel<any>({
    name: requiredField(t('inputRequired')),
    quantity: requiredField(t('inputRequired'), 'number'),
  });

  const submit = async () => {
    if (!locked && !formRef.current?.check()) return;
    if (status === ITEM_RETIRED && held > 0) return Notific.warning('astRetireHeld');
    const body = {
      ...inputs,
      category,
      status,
      quantity: Number(inputs.quantity) || 1,
      value: Number(inputs.value) || 0,
      purchase_date: toApiDate(inputs.purchase_date),
    };
    try {
      setSaving(true);
      if (data) await putApi(`/asset/item/${idOf(data._uuid)}`, body);
      else await postApi('/asset/item', body);
      Notific.success('saveSuccessDone');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => data && Notific.confirm(`${t('astDeleteConfirm')} ${data.name}`, async () => {
    try {
      await deleteApi(`/asset/item/${idOf(data._uuid)}`);
      Notific.success('deleteDataSuccess');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  return (
    <SettingModal title={t(data ? 'astEditItem' : 'astAddItem')} hint={t('astItemHint')} icon="fa-laptop" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps ast-form" keyboard={false} wide
      onDelete={data && !locked && canDelete ? remove : undefined}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <FormStep no={1} done title={t('astCategory')} hint={t('astCategoryHint')}>
          <ChoiceTiles className="is-wide ast-cat-tiles" label={t('astCategory')} value={category} onChange={setCategory}
            options={ASSET_CATEGORIES.map((c) => ({ value: c.value, label: t(c.label), icon: c.icon }))}
          />
        </FormStep>

        <FormStep no={2} done={!!String(inputs.name).trim()} title={t('astDetails')} hint={t(locked ? 'astFromRegisterHint' : 'astDetailsHint')}>
          {locked && (
            <p className="is-wide hr-note">
              <i className="fa-solid fa-building" /> {t('astFromRegister')}
            </p>
          )}
          <div className="is-wide">
            <InputField name="name" label={t('astName')} accepter={Input} placeholder={t('astNamePlaceholder')} disabled={locked} />
          </div>
          <InputField name="code" label={t('astCode')} accepter={Input} required={false} disabled={locked} placeholder={t('astCodePlaceholder')} />
          <InputField name="serial_no" label={t('astSerial')} accepter={Input} required={false} disabled={locked} placeholder={t('astSerialPlaceholder')} />
          <InputField name="quantity" label={t('astQuantity')} accepter={NumberInput} {...({ min: Math.max(1, held), step: 1 } as object)} disabled={locked}
            suffix={inputs.unit || t('astUnitDefault')}
          />
          <InputField name="unit" label={t('astUnit')} accepter={Input} required={false} placeholder={t('astUnitPlaceholder')} />
          <InputField name="value" label={t('astValue')} accepter={NumberInput} controls={false} formatter={payFormatter(null)} prefix="₭" required={false} disabled={locked} />
          <InputField name="purchase_date" label={t('astPurchaseDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block required={false} disabled={locked} />
          {held > 0 && (
            <p className="is-wide hr-note">
              <i className="fa-solid fa-user-check" /> {t('astHeldNote').replace('{n}', String(held))}
            </p>
          )}
        </FormStep>

        <FormStep no={3} done={!!String(inputs.note).trim()} title={t('astNoteStep')} hint={t('astNoteStepHint')}>
          <div className="is-wide">
            <InputField name="note" label={t('attNote')} accepter={Textarea} rows={2} required={false} />
          </div>
          {data && (
            <ChoiceTiles className="is-wide" label={t('status')} value={status} onChange={setStatus}
              options={[
                { value: ITEM_ACTIVE, label: t('astInUse'), icon: 'fa-circle-check', hint: t('astInUseHint') },
                { value: ITEM_RETIRED, label: t('astRetired'), icon: 'fa-box-archive', hint: t('astRetiredHint') },
              ]}
            />
          )}
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default AssetItemForm;
