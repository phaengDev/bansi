import { useMemo, useRef, useState } from 'react';
import { Form, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { CurrencyPicker } from '../../../components/Elements/CurrencyPicker';
import { putApi, postApi } from '../../../utils/configApi';
import { useLangField, useT } from '../../../context/LanguageContext';
import { ChoiceTiles, FormSection, PickerField, SettingModal } from '../setting/settingKit';
import { runSave } from '../setting/settingApi';
import { ACCOUNT_TYPES, CLASS_GROUP, CREDIT, DEBIT, GROUPS, MIXED_CLASS, groupOf, type ChartAccount } from './glApi';
import { accountOptionLabel } from './glKit';

/**
 * ລະຫັດແນະນຳໃຕ້ບັນຊີແມ່:
 * - ຜັງມາດຕະຖານ (ລະຫັດແມ່ + 1 ຕົວເລກ: 10 → 101, 420 → 4201) — ເລກວ່າງທຳອິດ 1…9 ແລ້ວ 0
 * - ຜັງເກົ່າ (ລະຫັດ 4 ຕົວຂຶ້ນໄປ ລົງທ້າຍ 0): ມີລູກແລ້ວ = ລູກໃຫຍ່ສຸດ + 1; ຍັງບໍ່ມີ = ແທນ 0 ທຳອິດທາງທ້າຍດ້ວຍ 1 (1100 → 1110)
 */
const suggestCode = (parent: ChartAccount | undefined, accounts: ChartAccount[]) => {
  if (!parent) return '';
  const taken = new Set(accounts.map((a) => a.account_code));
  const code = parent.account_code;
  if (!/^\d{4,}$/.test(code) || !code.endsWith('0')) {
    for (const digit of '1234567890') if (!taken.has(`${code}${digit}`)) return `${code}${digit}`;
    for (let n = 10; n < 100; n++) if (!taken.has(`${code}${n}`)) return `${code}${n}`;
    return code;
  }
  const siblings = accounts
    .filter((a) => a.parent_id === parent._uuid && /^\d+$/.test(a.account_code))
    .map((a) => Number(a.account_code));
  let next: number;
  if (siblings.length) next = Math.max(...siblings) + 1;
  else {
    const trimmed = code.replace(/0+$/, '');
    next = Number(`${trimmed}1${'0'.repeat(code.length - trimmed.length - 1)}`);
  }
  while (taken.has(String(next))) next += 1;
  return String(next);
};

const ChartAccountForm = ({ data, parentId, accounts, onClose, onSaved }: {
  /** null = ເພີ່ມໃໝ່ */
  data: ChartAccount | null;
  /** ເພີ່ມບັນຊີລູກຂອງບັນຊີຫົວນີ້ */
  parentId?: number | null;
  accounts: ChartAccount[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const lf = useLangField();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const isSystem = Number(data?.is_system) === 1;

  const headers = accounts.filter((a) => Number(a.is_postable) === 0 && a._uuid !== data?._uuid);
  const initialParent = data ? data.parent_id : parentId ?? null;
  const [inputs, setInputs] = useState<any>({
    parent_id: initialParent,
    account_code: data?.account_code ?? suggestCode(headers.find((h) => h._uuid === initialParent), accounts),
    name_la: data?.name_la ?? '',
    name_en: data?.name_en ?? '',
    name_cn: data?.name_cn ?? '',
    currency_id: data?.currency_id ?? null,
    description: data?.description ?? '',
  });
  // ກຸ່ມ (5 ປະເພດ) ເກັບແຍກຈາກລະຫັດ — ເລືອກເອງ, ຍັງບໍ່ເລືອກ = ກຸ່ມຂອງບັນຊີແມ່ → ກຸ່ມຕາມໝວດຂອງລະຫັດ (ໝວດ 5 ຕ້ອງເລືອກ)
  const parentRow = headers.find((h) => h._uuid === inputs.parent_id);
  const code = String(inputs.account_code ?? '').trim();
  const [groupPick, setGroupPick] = useState<number | null>(data ? Number(data.account_group) : null);
  const group = groupPick ?? (parentRow ? Number(parentRow.account_group) : CLASS_GROUP[code[0]] ?? 0);
  // ມີລາຍການ / ຖືກຜູກ / ບັນຊີລະບົບ = ປ່ຽນກຸ່ມບໍ່ໄດ້ (backend ກວດຊ້ຳ)
  const groupLocked = !!data && (isSystem || !!data.lines || !!data.roles?.length);
  const [groupError, setGroupError] = useState(false);
  // ເພີ່ມບັນຊີລູກ → ເອົາໝວດຍ່ອຍຂອງບັນຊີແມ່ເປັນຄ່າເລີ່ມຕົ້ນ
  const [type, setType] = useState<string>(data?.account_type ?? headers.find((h) => h._uuid === initialParent)?.account_type ?? '');
  const [side, setSide] = useState<number | null>(data?.normal_side ?? null);
  const [postable, setPostable] = useState<number>(data ? Number(data.is_postable) : 1);

  const types = group ? ACCOUNT_TYPES[group] : [];
  const typeValue = types.some((x) => x.value === type) ? type : types[0]?.value ?? '';
  const sideValue = side ?? (group ? groupOf(group).side : DEBIT);

  const parentOptions = useMemo(() => headers.map((h) => ({
    value: h._uuid,
    label: `${h.account_code} ${lf(h, 'name')}`,
    code: h.account_code,
    name: lf(h, 'name'),
    group: h.account_group,
  })), [headers, lf]);

  const model = createModel<any>({
    account_code: requiredField(t('inputRequired'), 'string'),
    name_la: requiredField(t('inputRequired'), 'string'),
  });

  const changeParent = (value: number | null) => {
    const parent = headers.find((h) => h._uuid === value);
    setInputs((prev: any) => ({
      ...prev,
      parent_id: value,
      // ຍັງບໍ່ໄດ້ແກ້ລະຫັດເອງ → ແນະນຳລະຫັດໃໝ່ຕາມບັນຊີແມ່
      account_code: data ? prev.account_code : suggestCode(parent, accounts) || prev.account_code,
    }));
    if (parent) setType(parent.account_type);
    // ບັນຊີໃໝ່ → ກຸ່ມຕາມບັນຊີແມ່ໃໝ່ (ຍົກເວັ້ນໝວດ 5 ທີ່ປົນກຸ່ມ — ເກັບທີ່ເລືອກໄວ້)
    if (!data && !String(parent?.account_code ?? '').startsWith(MIXED_CLASS)) {
      setGroupPick(null);
      setSide(null);
    }
  };

  const changeGroup = (value: number) => {
    setGroupPick(value);
    setGroupError(false);
    if (!data) setSide(null);
  };

  const submit = async () => {
    const valid = formRef.current?.check();
    setGroupError(!group);
    if (!valid || !group) return;
    const payload = {
      ...inputs,
      account_code: String(inputs.account_code).trim(),
      account_group: group,
      account_type: typeValue,
      normal_side: sideValue,
      is_postable: postable,
      ...(data ? {} : { status: 1 }),
    };
    const ok = await runSave(
      () => (data ? putApi(`/chart-account/${btoa(String(data._uuid))}`, payload) : postApi('/chart-account/create', payload)),
      setSaving,
    );
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t(data ? 'glAccountEdit' : 'glAccountAdd')} hint={t('glAccountHint')} icon="fa-sitemap"
      saving={saving} onClose={onClose} onSubmit={submit} wide
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <FormSection title={t('glAccountPosition')}
          note={group ? <span className={`acc-gl-group-note acc-tone ${groupOf(group).tone}`}>
            <i className={`fa-solid ${groupOf(group).icon}`} /> {t(groupOf(group).label)}
          </span> : undefined}
        >
          <PickerField name="parent_id" label={t('glParentAccount')} data={parentOptions} required={false} className="is-wide"
            placeholder={t('glNoParent')} onChange={changeParent} renderOption={accountOptionLabel}
            renderValue={(_: unknown, item: any) => accountOptionLabel(_, item)}
          />
        </FormSection>

        <FormSection title={t('acsNames')}>
          <div className="is-wide acs-code-name">
            <InputField name="account_code" label={t('glAccountCode')} placeholder="1011" disabled={isSystem} />
            <InputField name="name_la" label={t('glNameLa')} />
          </div>
          <p className="acc-gl-hint is-wide"><i className="fa-solid fa-circle-info" /> {t('glCodeRule')}</p>
          <InputField name="name_en" label={t('glNameEn')} required={false} />
          <InputField name="name_cn" label={t('glNameCn')} required={false} />
        </FormSection>

        <FormSection title={t('glAccountNature')}>
          <div className="is-wide">
            <ChoiceTiles label={t('glGroup')} value={group || -1} onChange={changeGroup} disabled={groupLocked}
              options={GROUPS.map((g) => ({ value: g.value, label: t(g.label), icon: g.icon }))}
            />
            <p className={`acc-gl-hint${groupError ? ' is-error' : ''}`}>
              <i className={`fa-solid ${groupError ? 'fa-triangle-exclamation' : 'fa-circle-info'}`} />{' '}
              {t(groupError ? 'glGroupRequired' : groupLocked ? 'glGroupLocked' : code.startsWith(MIXED_CLASS) ? 'glGroupMixedHint' : 'glGroupHint')}
            </p>
          </div>
          {group > 0 && (
            <ChoiceTiles className="is-wide" label={t('glAccountType')} value={typeValue} onChange={setType}
              options={types.map((x) => ({ value: x.value, label: t(x.label) }))}
            />
          )}
          <ChoiceTiles label={t('glAccountKind')} value={postable} onChange={setPostable} disabled={isSystem}
            options={[
              { value: 1, label: t('glPostable'), icon: 'fa-pen-to-square', hint: t('glPostableHint') },
              { value: 0, label: t('glHeader'), icon: 'fa-folder-tree', hint: t('glHeaderHint') },
            ]}
          />
          <ChoiceTiles label={t('glNormalSide')} value={sideValue} onChange={setSide}
            options={[
              { value: DEBIT, label: t('glSideDebit'), hint: 'Dr' },
              { value: CREDIT, label: t('glSideCredit'), hint: 'Cr' },
            ]}
          />
        </FormSection>

        <FormSection title={t('acsInfo')}>
          <div className="rs-form-group is-wide">
            <label className="form-label">{t('glCurrencyLock')}</label>
            <CurrencyPicker value={inputs.currency_id} placeholder={t('glAnyCurrency')}
              onChange={(value) => setInputs((prev: any) => ({ ...prev, currency_id: value }))}
            />
          </div>
          <div className="is-wide">
            <InputField name="description" label={t('detail')} accepter={Textarea} rows={2} required={false} />
          </div>
        </FormSection>
      </Form>
    </SettingModal>
  );
};

export default ChartAccountForm;
