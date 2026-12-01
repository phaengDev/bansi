import { useRef, useState } from 'react';
import CurrencyFlag from '../../../components/Elements/CurrencyFlag';
import { CurrencyField } from '../../../components/Elements/CurrencyPicker';
import { useCurrency } from '../../../utils/selectOption';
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
import type { TreasuryCategory } from './TreasuryCategoryForm';
import { toneOf } from './accountTone';
import { AutoCodeField, FormStep, StatusPill } from './settingKit';
import { nextChildCode } from './settingApi';

/** ຊັ້ນສະກຸນເງິນຂອງປະເພດ (tbl_type_treasury) — ເຊັ່ນ 10221 ເງິນຝາກທະນາຄານເປັນເງິນຕາຕ່າງປະເທດ ໂດລາ; ບັນຊີແທ້ຢູ່ພາຍໃຕ້ມັນ */
export type AccountType = {
  _uuid: number;
  typeId: number;
  /** ປະເພດ — null = ຂໍ້ມູນເກົ່າທີ່ຍັງບໍ່ໄດ້ຈັດເຂົ້າປະເພດ */
  categoryId?: number | null;
  currencyId: number;
  treasury_code: string;
  treasury_name: string;
  description?: string;
  status: number;
  currency?: { _id: number; name: string; laos?: string; icon?: string; genus?: string };
  types?: AccountClass;
  category?: TreasuryCategory | null;
};

type Props = {
  /** null = ເພີ່ມສະກຸນເງິນໃໝ່ໃຫ້ `category` */
  data: AccountType | null;
  /** ປະເພດທີ່ສະກຸນເງິນນີ້ຢູ່ (ເພີ່ມໃໝ່ = ຕ້ອງມີ) */
  category: TreasuryCategory | null;
  /** ລະຫັດສະກຸນເງິນທີ່ມີແລ້ວ — ເດົາລະຫັດທີ່ຈະໄດ້ ໃຫ້ກົງກັບ codeType ຂອງ backend */
  usedCodes: string[];
  /** ສະກຸນເງິນທີ່ປະເພດນີ້ມີແລ້ວ (ບໍ່ລວມອັນທີ່ກຳລັງແກ້) — ເລືອກຊ້ຳບໍ່ໄດ້ */
  takenCurrencies: number[];
  /** ຈຳນວນບັນຊີເງິນຄັງທີ່ໃຊ້ສະກຸນເງິນນີ້ — ມີແລ້ວ ປ່ຽນສະກຸນເງິນບໍ່ໄດ້ */
  accountCount: number;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
};

/**
 * ຟອມເພີ່ມ/ແກ້ໄຂ ສະກຸນເງິນຂອງປະເພດ — POST /type-treasury/create, PUT /type-treasury/:id.
 * ລະຫັດ = ລະຫັດປະເພດ + ເລກລຳດັບ (1022 → 10221, 10222), ອອກໃຫ້ເອງ. ຊື່ຕັ້ງໃຫ້ເອງເປັນ "ຊື່ປະເພດ + ສະກຸນເງິນ" ແກ້ໄດ້
 */
const AccountTypeForm = ({ data, category, usedCodes, takenCurrencies, accountCount, onClose, onSaved, onDelete }: Props) => {
  const t = useT();
  const currencies = useCurrency();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const [inputs, setInputs] = useState<any>({
    currencyId: data?.currencyId ?? null,
    treasury_name: data?.treasury_name ?? '',
    description: data?.description ?? '',
  });
  /** ຊື່ຍັງຕັ້ງໃຫ້ເອງຢູ່ (ຜູ້ໃຊ້ຍັງບໍ່ໄດ້ພິມເອງ) — ປ່ຽນສະກຸນເງິນ ຊື່ກໍ່ປ່ຽນຕາມ */
  const [autoName, setAutoName] = useState(!data);
  const [active, setActive] = useState(data ? Number(data.status) === 1 : true);
  const cat = data?.category ?? category;

  const model = createModel<any>({
    currencyId: requiredField(t('selectRequired'), 'number'),
    treasury_name: requiredField(t('inputRequired'), 'string'),
  });

  const tone = toneOf(cat?.types?.type_code ?? data?.types?.type_code ?? '');
  const currency = currencies.find((c) => Number(c.value) === Number(inputs.currencyId));
  const name = String(inputs.treasury_name ?? '').trim();
  const code = data ? data.treasury_code : nextChildCode(cat?.category_code, usedCodes);
  const defaultName = (currencyId: number | null) => {
    const c = currencies.find((x) => Number(x.value) === Number(currencyId));
    return cat && c ? `${cat.category_name} ${c.laos || c.label}` : '';
  };

  const onChange = (next: any) => {
    if (next.treasury_name !== inputs.treasury_name) setAutoName(false);
    if (autoName && next.currencyId !== inputs.currencyId) next = { ...next, treasury_name: defaultName(next.currencyId) };
    setInputs(next);
  };

  const handleSubmit = async () => {
    if (!formRef.current?.check()) return;
    try {
      setSaving(true);
      const body = { currencyId: inputs.currencyId, treasury_name: inputs.treasury_name, description: inputs.description, status: active ? 1 : 0 };
      if (data) await putApi(`/type-treasury/${btoa(String(data._uuid))}`, body);
      else await postApi('/type-treasury/create', { ...body, categoryId: cat?._uuid });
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
          <span className="acc-book-modal-icon"><i className={`fa-solid ${data ? 'fa-pen-to-square' : 'fa-coins'}`} /></span>
          <span>
            <Modal.Title>{data ? t('trCurEdit') : t('trCurAdd')}</Modal.Title>
            <small>{t('trCurFormHint')}</small>
          </span>
        </div>
      </Modal.Header>

      <Modal.Body>
        <div className="acc-book-layout">
          <aside className="acc-book-aside">
            <span className="acc-book-aside-label">{t('accountTypePreview')}</span>
            <div className={`acc-tone ${tone}`}>
              <article className={`acc-type-card is-preview${active ? '' : ' is-off'}`}>
                <div className="acc-type-card-top">
                  <span className="acc-type-card-code">{code || '····'}</span>
                  <StatusPill active={active} />
                </div>
                <h4 className={name ? '' : 'is-placeholder'}>{name || t('trCurNamePlaceholder')}</h4>
                <p className="acc-type-card-desc">{inputs.description || '—'}</p>
                <div className="acc-type-card-info">
                  <div>
                    <small><i className="fa-solid fa-folder-tree" /> {t('trCatLabel')}</small>
                    {cat ? <b title={cat.category_name}>{cat.category_code} · {cat.category_name}</b> : <em>{t('notSpecified')}</em>}
                  </div>
                  <div>
                    <small><i className="fa-solid fa-coins" /> {t('accountTypeCurrency')}</small>
                    {currency ? <b><CurrencyFlag icon={currency.icon} currency={currency.label} /> {currency.label}</b> : <em>{t('notSpecified')}</em>}
                  </div>
                </div>
              </article>
            </div>
            <label className={`acc-book-status${active ? ' is-on' : ''}`}>
              <span><b>{active ? t('active') : t('inactive')}</b><small>{t('status')}</small></span>
              <Toggle checked={active} onChange={setActive} />
            </label>
          </aside>

          <Form fluid ref={formRef} model={model} formValue={inputs} onChange={onChange} className="acc-book-main">
            <FormStep no={1} done={!!cat} title={t('trCurStepCategory')} hint={t('trCurCodeAuto')}>
              <div className="acc-trc-parent">
                <small>{t('trCatLabel')}</small>
                {cat ? <b><span className="acc-type-card-code">{cat.category_code}</span> {cat.category_name}</b> : <em>{t('notSpecified')}</em>}
              </div>
              <AutoCodeField label={t('trCurCode')} code={code} locked={!!data} tone={tone}
                autoText={t('accountTypeCodeAutoShort')} lockedText={t('accountTypeCodeLocked')}
              />
            </FormStep>
            <FormStep no={2} done={!!inputs.currencyId && !!name} title={t('accountTypeStepInfo')} hint={t('accountTypeStepInfoHint')}>
              <CurrencyField name="currencyId" label={t('accountTypeCurrency')} cleanable={false}
                exclude={takenCurrencies} disabled={!!data && accountCount > 0}
              />
              <InputField name="treasury_name" label={t('name')} placeholder={t('trCurNamePlaceholder')} icon={<i className="fa-solid fa-tag" />} />
              {!!data && accountCount > 0 && (
                <p className="acc-trc-note is-wide"><i className="fa-solid fa-lock" /> {t('trCurLocked').replace('{n}', String(accountCount))}</p>
              )}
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

export default AccountTypeForm;
