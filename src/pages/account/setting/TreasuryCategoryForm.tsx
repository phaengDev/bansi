import { useRef, useState } from 'react';
import { Button, Form, Modal, Textarea, Toggle } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { canDelete } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import type { AccountClass } from './AccountClassForm';
import { toneOf } from './accountTone';
import { AutoCodeField, FormStep, PickerField, StatusPill, codeLabel } from './settingKit';
import { nextChildCode } from './settingApi';

/** ປະເພດບັນຊີເງິນຄັງ (tbl_treasury_category) — ລະຫັດທາງການ ເຊັ່ນ 1022, ບໍ່ຜູກສະກຸນເງິນ */
export type TreasuryCategory = {
  _uuid: number;
  typeId: number;
  category_code: string;
  category_name: string;
  description?: string | null;
  status: number;
  types?: AccountClass;
};

/** ລະຫັດທີ່ຜັງບັນຊີໃຊ້ກັບຄວາມໝາຍອື່ນ (1014 ເງິນສົດກຳລັງນຳຝາກ …) — ປະເພດໃໝ່ບໍ່ໄດ້ເລກນີ້ ຍົກເວັ້ນຊື່ດຽວກັນ */
export type ReservedCode = { code: string; name: string };

type Props = {
  /** null = ເພີ່ມໃໝ່ */
  data: TreasuryCategory | null;
  classes: AccountClass[];
  /** ລະຫັດປະເພດທີ່ມີແລ້ວ — ເດົາລະຫັດທີ່ຈະໄດ້ ໃຫ້ກົງກັບ codeType ຂອງ backend */
  usedCodes: string[];
  reserved: ReservedCode[];
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
};

const plain = (s: string) => s.replace(/\s+/g, '');

/** ລະຫັດທີ່ຈະໄດ້ — ກົດດຽວກັບ nextCategoryCode ຂອງ backend: ຊື່ກົງກັບບັນຊີໃນຜັງ = ລະຫັດນັ້ນ, ນອກນັ້ນ = ເລກວ່າງທຳອິດ */
const nextTypeCode = (prefix: string | undefined, name: string, used: string[], reserved: ReservedCode[]) => {
  const own = prefix && reserved.find((r) => r.code.startsWith(prefix) && r.code.length === prefix.length + 1 && plain(r.name) === plain(name));
  return own ? own.code : nextChildCode(prefix, [...used, ...reserved.map((r) => r.code)]);
};

/**
 * ຟອມເພີ່ມ/ແກ້ໄຂ ປະເພດ — POST /treasury-category/create, PUT /treasury-category/:id. ລະຫັດ = ລະຫັດໝວດ + ເລກລຳດັບ
 * (102 → 1021, 1022), ອອກໃຫ້ເອງ ແລະ ປ່ຽນບໍ່ໄດ້. ສະກຸນເງິນເພີ່ມຢູ່ບັດຂອງປະເພດ (AccountTypeForm)
 */
const TreasuryCategoryForm = ({ data, classes, usedCodes, reserved, onClose, onSaved, onDelete }: Props) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const [inputs, setInputs] = useState<any>({
    typeId: data?.typeId ?? null,
    category_name: data?.category_name ?? '',
    description: data?.description ?? '',
  });
  const [active, setActive] = useState(data ? Number(data.status) === 1 : true);

  const model = createModel<any>({
    typeId: requiredField(t('selectRequired'), 'number'),
    category_name: requiredField(t('inputRequired'), 'string'),
  });

  const classOptions = classes.map((c) => ({
    label: `${c.type_code} ${c.type_name}`, value: c._uuid, code: c.type_code, name: c.type_name, tone: toneOf(c.type_code),
  }));
  const cls = classes.find((c) => c._uuid === inputs.typeId) ?? data?.types;
  const tone = toneOf(cls?.type_code ?? '');
  const name = String(inputs.category_name ?? '').trim();
  const code = data ? data.category_code : nextTypeCode(cls?.type_code, name, usedCodes, reserved);

  const handleSubmit = async () => {
    if (!formRef.current?.check()) return;
    try {
      setSaving(true);
      const body = { category_name: inputs.category_name, description: inputs.description, status: active ? 1 : 0 };
      if (data) await putApi(`/treasury-category/${btoa(String(data._uuid))}`, body);
      else await postApi('/treasury-category/create', { ...body, typeId: inputs.typeId });
      Notific.success('saveSuccessDone');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} size="lg" className="acc-book-modal is-steps is-type">
      <Modal.Header>
        <div className="acc-book-modal-head">
          <span className="acc-book-modal-icon"><i className={`fa-solid ${data ? 'fa-pen-to-square' : 'fa-folder-tree'}`} /></span>
          <span>
            <Modal.Title>{data ? t('trCatEdit') : t('trCatAdd')}</Modal.Title>
            <small>{t('trCatFormHint')}</small>
          </span>
        </div>
      </Modal.Header>

      <Modal.Body>
        <div className="acc-book-layout">
          <aside className="acc-book-aside">
            <span className="acc-book-aside-label">{t('accountTypePreview')}</span>
            <div className={`acc-tone ${tone}`}>
              <article className={`acc-type-card acc-trc-card is-preview${active ? '' : ' is-off'}${cls ? '' : ' is-blank'}`}>
                <div className="acc-type-card-top">
                  <span className="acc-type-card-code">{code || '····'}</span>
                  <StatusPill active={active} />
                </div>
                <h4 className={name ? '' : 'is-placeholder'}>{name || t('trCatNamePlaceholder')}</h4>
                <p className="acc-type-card-desc">{inputs.description || '—'}</p>
                <p className="acc-trc-empty"><i className="fa-solid fa-coins" /> {t('trCatCurrencyLater')}</p>
              </article>
            </div>
            <label className={`acc-book-status${active ? ' is-on' : ''}`}>
              <span><b>{active ? t('active') : t('inactive')}</b><small>{t('status')}</small></span>
              <Toggle checked={active} onChange={setActive} />
            </label>
          </aside>

          <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs} className="acc-book-main">
            <FormStep no={1} done={!!cls} title={t('accountTypeStepClass')} hint={t('trCatCodeAuto')}>
              <PickerField name="typeId" label={t('accountSetAccountClass')} data={classOptions}
                disabled={!!data} cleanable={false} placeholder={t('select')} renderOption={codeLabel} renderValue={codeLabel}
              />
              <AutoCodeField label={t('trCatCode')} code={code} locked={!!data} tone={tone}
                autoText={t('accountTypeCodeAutoShort')} lockedText={t('accountTypeCodeLocked')}
              />
            </FormStep>
            <FormStep no={2} done={!!name} title={t('trCatStepInfo')} hint={t('trCatStepInfoHint')}>
              <div className="is-wide">
                <InputField name="category_name" label={t('name')} placeholder={t('trCatNamePlaceholder')} icon={<i className="fa-solid fa-tag" />} />
              </div>
              <div className="is-wide">
                <InputField name="description" label={t('detail')} accepter={Textarea} rows={3} required={false} />
              </div>
            </FormStep>
          </Form>
        </div>
      </Modal.Body>

      <Modal.Footer>
        {onDelete && (
          <Button appearance="default" className="acc-book-btn is-delete" disabled={!canDelete} onClick={onDelete}>
            <i className="fa-solid fa-trash" /> {t('delete')}
          </Button>
        )}
        <span className="acc-book-footnote"><span className="text-danger">*</span> {t('requiredFieldsNote')}</span>
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('cancel')}</Button>
        <Button appearance="primary" className="acc-book-btn is-save" loading={saving} onClick={handleSubmit}>
          <i className="fa-solid fa-check" /> {t('save')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default TreasuryCategoryForm;
