import { useMemo, useRef, useState } from 'react';
import { DatePicker, Form, Input, NumberInput, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { deleteApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { canDelete, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { useMyBranches } from '../../account/accountMenus';
import { ChoiceTiles, FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import { fromApiDate, toApiDate } from '../../account/setting/settingApi';
import { payFormatter } from '../payroll/payrollApi';
import AssetCategoryDialog from './AssetCategoryDialog';
import { CategoryIcon } from './assetKit';
import {
  ITEM_ACTIVE, ITEM_RETIRED, categoryMeta, categoryRef, codeSeries, freeSeriesStart, idOf, type AssetCategoryView, type AssetRow, type CategoryRef,
} from './assetApi';

/** ກົງກັບ BULK_MAX ຂອງ api (POST /asset/item/bulk) */
const BULK_MAX = 200;
/** ປະເພດທີ່ປົກກະຕິມີເລກເຄື່ອງຂອງແຕ່ລະອັນ — ເພີ່ມໃໝ່ເລີ່ມແບບ "ແຍກແຕ່ລະເຄື່ອງ" */
const EACH_BY_DEFAULT = ['it', 'phone', 'vehicle', 'tool'];
type Mode = 'count' | 'each';

/** ປະເພດໃນລາຍການເລືອກ: ໄອຄອນ + ຊື່ */
const CategoryOption = ({ of }: { of: CategoryRef }) => {
  const t = useT();
  return (
    <span className="ast-cat-opt">
      <CategoryIcon of={of} size="sm" />
      <span>{categoryMeta(of, t).label}</span>
    </span>
  );
};

/**
 * ເພີ່ມ / ແກ້ລາຍການຊັບສິນ — 1 ປະເພດ (+ ຈັດການປະເພດຂອງບໍລິສັດ) ແລະ ວິທີບັນທຶກ, 2 ລາຍລະອຽດ, 3 ເຄື່ອງແຕ່ລະອັນ (ແຍກແຕ່ລະເຄື່ອງ), 4 ໝາຍເຫດ + ສະຖານະ.
 * ແຍກແຕ່ລະເຄື່ອງ: ຈຳນວນ N + ລະຫັດເຄື່ອງທຳອິດ → N ລາຍການ (ລະຫັດຕໍ່ກັນ IT-001, IT-002…, ລະບຸ S/N ແຕ່ລະອັນໄດ້) — ຮູ້ວ່າໃຜຖືເຄື່ອງໃດ.
 * ລະຫັດຊ້ຳກັບລາຍການອື່ນບໍ່ໄດ້ (server ກວດອີກຮອບ). ລາຍການຈາກທະບຽນຊັບສົມບັດຄົງທີ່: ແກ້ໄດ້ແຕ່ປະເພດ, ໜ່ວຍ, ໝາຍເຫດ, ສະຖານະ
 */
const AssetItemForm = ({ data, items, categories, onClose, onSaved }: {
  data: AssetRow | null;
  /** ລາຍການທັງໝົດຂອງບໍລິສັດ (ກວດລະຫັດຊ້ຳ) */
  items: AssetRow[];
  categories: AssetCategoryView[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  // ປະເພດເປັນຂອງທັງບໍລິສັດ — ບັນຊີຂອງສາຂາເລືອກໄດ້ ແຕ່ແກ້ລາຍການບໍ່ໄດ້
  const limited = !!useMyBranches();
  const [cats, setCats] = useState(categories);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const firstKey = cats.some((c) => c.key === 'it') ? 'it' : cats[0]?.key ?? 'other';
  const [status, setStatus] = useState(data?.status ?? ITEM_ACTIVE);
  const [inputs, setInputs] = useState<any>({
    category: data?.category ?? firstKey,
    name: data?.name ?? '',
    code: data?.code ?? '',
    serial_no: data?.serial_no ?? '',
    quantity: data?.quantity ?? 1,
    unit: data?.unit ?? '',
    value: data?.value ?? null,
    purchase_date: fromApiDate(data?.purchase_date) ?? null,
    note: data?.note ?? '',
  });
  /** null = ຍັງບໍ່ໄດ້ເລືອກເອງ (ຕາມປະເພດ) */
  const [pickedMode, setPickedMode] = useState<Mode | null>(null);
  const [serials, setSerials] = useState<string[]>([]);
  const locked = !!data?.from_register;
  const held = data?.held ?? 0;

  const mode: Mode = data ? 'count' : pickedMode ?? (EACH_BY_DEFAULT.includes(inputs.category) ? 'each' : 'count');
  const qty = Math.max(1, Math.floor(Number(inputs.quantity) || 1));
  /** ແຍກແຕ່ລະເຄື່ອງ ຫຼາຍກວ່າ 1 = ສ້າງຫຼາຍລາຍການເທື່ອດຽວ */
  const bulk = mode === 'each' && qty > 1;
  const startCode = String(inputs.code ?? '').trim();

  /** ລະຫັດທີ່ລາຍການອື່ນໃຊ້ແລ້ວ (ຕົວພິມນ້ອຍ — server ກວດແບບບໍ່ສົນຕົວພິມ) */
  const taken = useMemo(
    () => new Set(items.filter((r) => r._uuid !== data?._uuid && r.code).map((r) => String(r.code).trim().toLowerCase())),
    [items, data],
  );
  const codes = useMemo(() => (bulk && startCode ? codeSeries(startCode, Math.min(qty, BULK_MAX)) : []), [bulk, startCode, qty]);
  /** ແກ້ລາຍການ: ກວດສະເພາະເມື່ອປ່ຽນລະຫັດ (ຄື server — ລະຫັດຊ້ຳເກົ່າກ່ອນມີການກວດ ຍັງບັນທຶກອື່ນໄດ້) */
  const codeChanged = startCode.toLowerCase() !== String(data?.code ?? '').trim().toLowerCase();
  const takenCodes = bulk ? codes.filter((c) => taken.has(c.toLowerCase())) : startCode && codeChanged && taken.has(startCode.toLowerCase()) ? [startCode] : [];
  const freeStart = takenCodes.length && bulk ? freeSeriesStart(startCode, codes.length, taken) : null;

  const options = useMemo(() => {
    const list = cats.map((c) => ({ value: c.key, label: categoryMeta(categoryRef(c), t).label, ref: categoryRef(c) }));
    // ປະເພດເດີມຂອງລາຍການຖືກລຶບແລ້ວ — ຍັງເລືອກໄວ້ໄດ້
    if (data && !list.some((o) => o.value === data.category)) list.push({ value: data.category, label: categoryMeta(data, t).label, ref: data });
    return list;
  }, [cats, data, t]);

  const model = createModel<any>({
    category: requiredField(t('inputRequired')),
    name: requiredField(t('inputRequired')),
    quantity: requiredField(t('inputRequired'), 'number'),
    ...(bulk ? { code: requiredField(t('astFirstCodeRequired')) } : {}),
  });

  const onCategoriesSaved = (saved: AssetCategoryView[], added: AssetCategoryView | null) => {
    setCats(saved);
    onSaved();
    if (added) setInputs({ ...inputs, category: added.key });
    else if (!saved.some((c) => c.key === inputs.category) && inputs.category !== data?.category) setInputs({ ...inputs, category: data?.category ?? saved[0]?.key ?? 'other' });
  };

  const submit = async () => {
    if (!locked && !formRef.current?.check()) return;
    if (status === ITEM_RETIRED && held > 0) return Notific.warning('astRetireHeld');
    if (bulk && qty > BULK_MAX) return Notific.warning(t('astBulkMax').replace('{n}', String(BULK_MAX)));
    if (!locked && takenCodes.length) return Notific.warning(t('astCodeTaken').replace('{code}', takenCodes.slice(0, 3).join(', ')));
    const body = {
      ...inputs,
      status,
      quantity: bulk ? 1 : qty,
      value: Number(inputs.value) || 0,
      purchase_date: toApiDate(inputs.purchase_date),
    };
    try {
      setSaving(true);
      if (data) await putApi(`/asset/item/${idOf(data._uuid)}`, body);
      else if (bulk) {
        const { code: _code, serial_no: _serial, quantity: _qty, ...common } = body;
        await postApi('/asset/item/bulk', { ...common, units: codes.map((code, i) => ({ code, serial_no: serials[i]?.trim() || null })) });
      } else await postApi('/asset/item', body);
      Notific.success(bulk ? t('astBulkSaved').replace('{n}', String(codes.length)) : 'saveSuccessDone');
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

  const unit = inputs.unit || t('astUnitDefault');
  const codeTakenNote = takenCodes.length > 0 && (
    <p className="is-wide ast-code-warn" role="alert">
      <i className="fa-solid fa-triangle-exclamation" />
      <span>{t('astCodeTaken').replace('{code}', takenCodes.slice(0, 3).join(', ') + (takenCodes.length > 3 ? ` +${takenCodes.length - 3}` : ''))}</span>
      {freeStart && (
        <button type="button" className="acc-rp-btn" onClick={() => setInputs({ ...inputs, code: freeStart })}>
          <i className="fa-solid fa-wand-magic-sparkles" /> {t('astStartAt').replace('{code}', freeStart)}
        </button>
      )}
    </p>
  );

  return (
    <SettingModal title={t(data ? 'astEditItem' : 'astAddItem')} hint={t('astItemHint')} icon="fa-laptop" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps ast-form" keyboard={false} wide
      onDelete={data && !locked && canDelete ? remove : undefined}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <FormStep no={1} done={!!inputs.category} title={t(data ? 'astCategory' : 'astCategoryMode')} hint={t(data ? 'astCategoryHint' : 'astCategoryModeHint')}>
          <PickerField name="category" label={t('astCategory')} data={options} cleanable={false} searchable={options.length > 8}
            renderOption={(_: unknown, item: any) => <CategoryOption of={item.ref} />}
            renderValue={(_: unknown, item: any) => item && <CategoryOption of={item.ref} />}
            open={pickerOpen} onOpen={() => setPickerOpen(true)} onClose={() => setPickerOpen(false)}
            renderExtraFooter={canEdit && !limited ? () => (
              <button type="button" className="acc-sub-create" onClick={() => { setPickerOpen(false); setManaging(true); }}>
                <i className="fa-solid fa-pen" /> {t('astCategoriesEdit')}
              </button>
            ) : undefined}
          />
          {!data && (
            <ChoiceTiles className="is-wide" label={t('astMode')} value={mode} onChange={setPickedMode}
              options={[
                { value: 'each', label: t('astModeEach'), icon: 'fa-barcode', hint: t('astModeEachHint') },
                { value: 'count', label: t('astModeCount'), icon: 'fa-boxes-stacked', hint: t('astModeCountHint') },
              ]}
            />
          )}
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
          <InputField name="quantity" label={t(mode === 'each' ? 'astUnits' : 'astQuantity')} accepter={NumberInput}
            {...({ min: Math.max(1, held), max: mode === 'each' ? BULK_MAX : undefined, step: 1 } as object)} disabled={locked} suffix={unit}
          />
          <InputField name="code" label={t(bulk ? 'astFirstCode' : 'astCode')} accepter={Input} required={bulk} disabled={locked} placeholder={t('astCodePlaceholder')}
            className={takenCodes.length ? 'has-error' : undefined}
          />
          {codeTakenNote}
          {!bulk && <InputField name="serial_no" label={t('astSerial')} accepter={Input} required={false} disabled={locked} placeholder={t('astSerialPlaceholder')} />}
          <InputField name="unit" label={t('astUnit')} accepter={Input} required={false} placeholder={t('astUnitPlaceholder')} />
          <InputField name="value" label={t('astValue')} accepter={NumberInput} controls={false} formatter={payFormatter(null)} prefix="₭" required={false} disabled={locked} />
          <InputField name="purchase_date" label={t('astPurchaseDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block required={false} disabled={locked} />
          {held > 0 && (
            <p className="is-wide hr-note">
              <i className="fa-solid fa-user-check" /> {t('astHeldNote').replace('{n}', String(held))}
            </p>
          )}
        </FormStep>

        {bulk && (
          <FormStep no={3} done={codes.length > 0 && !takenCodes.length} title={t('astUnitsStep')} hint={t('astUnitsStepHint').replace('{n}', String(Math.min(qty, BULK_MAX)))}>
            {qty > BULK_MAX && <p className="is-wide ast-code-warn"><i className="fa-solid fa-triangle-exclamation" /> <span>{t('astBulkMax').replace('{n}', String(BULK_MAX))}</span></p>}
            {codes.length ? (
              <div className="is-wide ast-units">
                <table>
                  <thead>
                    <tr><th>#</th><th>{t('astCode')}</th><th>{t('astSerial')} <small>{t('astOptional')}</small></th></tr>
                  </thead>
                  <tbody>
                    {codes.map((code, i) => {
                      const clash = taken.has(code.toLowerCase());
                      return (
                        <tr key={i} className={clash ? 'is-taken' : ''}>
                          <td>{i + 1}</td>
                          <td><b>{code}</b>{clash && <small><i className="fa-solid fa-circle-exclamation" /> {t('astCodeUsed')}</small>}</td>
                          <td>
                            <Input size="sm" value={serials[i] ?? ''} maxLength={100} placeholder={t('astSerialPlaceholder')} aria-label={`${t('astSerial')} ${code}`}
                              onChange={(v) => { const next = [...serials]; next[i] = v; setSerials(next); }}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="is-wide hr-note"><i className="fa-solid fa-barcode" /> {t('astFirstCodeFirst')}</p>
            )}
          </FormStep>
        )}

        <FormStep no={bulk ? 4 : 3} done={!!String(inputs.note).trim()} title={t('astNoteStep')} hint={t('astNoteStepHint')}>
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
      {managing && <AssetCategoryDialog categories={cats} onClose={() => setManaging(false)} onSaved={onCategoriesSaved} />}
    </SettingModal>
  );
};

export default AssetItemForm;
