import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Form, NumberInput, SelectPicker, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { postApi, putApi } from '../../../utils/configApi';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { MAX_FILE } from '../../hr/hrApi';
import { ChoiceTiles, SettingModal } from '../setting/settingKit';
import { nextCode, runSave } from '../setting/settingApi';
import { accountOptionLabel, useAccountOptions, useChartAccounts } from '../gl/glKit';
import { AR, KINDS, type Kind, type Partner } from './arapApi';
import PartnerContacts, { blankContact, contactDraftOf, contactsPayload, missesName, type ContactDraft } from './PartnerContacts';
import PartnerLogo from './PartnerLogo';

const TYPES = [
  { value: 1, label: 'arapTypeCustomer', icon: 'fa-user-tie' },
  { value: 2, label: 'arapTypeSupplier', icon: 'fa-truck-field' },
  { value: 3, label: 'arapTypeBoth', icon: 'fa-handshake' },
];
const IMAGE = /^image\/(jpeg|png|webp)$/;
/** ກຳນົດຊຳລະທີ່ໃຊ້ເລື້ອຍ (ມື້) */
const CREDIT_DAYS = [0, 7, 15, 30, 60, 90];

/** ໂລໂກ້: ກົດ ຫຼື ລາກຮູບມາວາງ; ຍັງບໍ່ມີ = ຕົວອັກສອນຫຍໍ້ຂອງຊື່ທີ່ກຳລັງພິມ (ຄືທີ່ຈະເຫັນໃນລາຍການ) */
const LogoField = ({ url, name, onPick, onClear }: { url: string | null; name: string; onPick: (file: File) => void; onClear: () => void }) => {
  const t = useT();
  const [dragging, setDragging] = useState(false);
  const change = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onPick(file);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) onPick(file);
  };
  return (
    <div className="partner-logo-field">
      <label className={`partner-logo-pick${dragging ? ' is-drag' : ''}${url ? ' has-logo' : ''}`} title={t(url ? 'hrPhotoChange' : 'hrCompanyLogoPick')}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}
      >
        <PartnerLogo url={url} name={name} size="lg" />
        <span className="partner-logo-edit"><i className="fa-solid fa-camera" /> {t(url ? 'hrPhotoChange' : 'hrCompanyLogoPick')}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={change} aria-label={t(url ? 'hrPhotoChange' : 'hrCompanyLogoPick')} />
      </label>
      {url ? (
        <button type="button" className="partner-logo-clear" onClick={onClear}><i className="fa-solid fa-trash-can" /> {t('arapLogoRemove')}</button>
      ) : <small>JPG, PNG, WEBP · ≤ 5MB</small>}
    </div>
  );
};

/**
 * ຟອມຄູ່ຄ້າ: ຂໍ້ມູນຂອງບໍລິສັດຢູ່ກ່ອງເທິງ (ໂລໂກ້, ລະຫັດ, ຊື່, ປະເພດ, ເບີໂທ, ອີເມວ, ເລກອາກອນ, ທີ່ຢູ່), ແລ້ວຜູ້ຕິດຕໍ່ (ຫຼາຍຄົນ). ກຳນົດຊຳລະ ແລະ ບັນຊີລູກໜີ້/ເຈົ້າໜີ້ (ບໍ່ເລືອກ = ບັນຊີເລີ່ມຕົ້ນ)
 * ພັບໄວ້ຕອນເພີ່ມໃໝ່ — ຄ່າເລີ່ມຕົ້ນໃຊ້ໄດ້ເລີຍ. ໃຊ້ຮ່ວມ: ລູກໜີ້/ເຈົ້າໜີ້, ລາຍຮັບ-ລາຍຈ່າຍ, CRM
 */
export const PartnerForm = ({ kind, data, initialName = '', partners, onClose, onSaved }: {
  kind: Kind;
  data: Partner | null;
  /** ຊື່ຕັ້ງຕົ້ນຕອນເພີ່ມໃໝ່ — ຊື່ທີ່ພິມເອງໃນຟອມລາຍຮັບ/ລາຍຈ່າຍ */
  initialName?: string;
  partners: Partner[];
  onClose: () => void;
  /** created = ແຖວໃໝ່ທີ່ຫາກໍ່ສ້າງ (ຟອມໃບບິນໃຊ້ເລືອກໃຫ້ທັນທີ) */
  onSaved: (created?: Partner) => void;
}) => {
  const t = useT();
  const { rows: accounts } = useChartAccounts();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const [type, setType] = useState<number>(data?.partner_type ?? kind);
  const [creditDays, setCreditDays] = useState<number>(data?.credit_days ?? 30);
  const [receivable, setReceivable] = useState<number | null>(data?.receivable_account_id ?? null);
  const [payable, setPayable] = useState<number | null>(data?.payable_account_id ?? null);
  const [showTerms, setShowTerms] = useState(!!data);
  /** file = ໂລໂກ້ໃໝ່; url = ຮູບທີ່ສະແດງ (null = ບໍ່ມີ / ລຶບແລ້ວ) */
  const [logo, setLogo] = useState<{ file: File | null; url: string | null }>({ file: null, url: data?.logo_url ?? null });
  const [inputs, setInputs] = useState<any>({
    partner_code: data?.partner_code ?? nextCode(kind === AR ? 'C' : 'S', partners.map((p) => p.partner_code)),
    name: data?.name ?? initialName,
    phone: data?.phone ?? '',
    email: data?.email ?? '',
    tax_number: data?.tax_number ?? '',
    address: data?.address ?? '',
    description: data?.description ?? '',
  });
  const [contacts, setContacts] = useState<ContactDraft[]>(() => (data ? data.contacts.map(contactDraftOf) : [blankContact()]));
  const [checked, setChecked] = useState(false);
  const arOptions = useAccountOptions(accounts, (a) => Number(a.account_group) === 1);
  const apOptions = useAccountOptions(accounts, (a) => Number(a.account_group) === 2);

  // ຮູບຕົວຢ່າງ (blob:) ຄືນໜ່ວຍຄວາມຈຳ ເມື່ອປ່ຽນຮູບ ຫຼື ປິດຟອມ
  const preview = logo.file ? logo.url : null;
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const pickLogo = (file: File) => {
    if (!IMAGE.test(file.type)) return Notific.warning('hrPhotoType');
    if (file.size > MAX_FILE) return Notific.warning('incomeFileSize');
    setLogo({ file, url: URL.createObjectURL(file) });
  };

  const model = createModel<any>({
    partner_code: requiredField(t('inputRequired'), 'string'),
    name: requiredField(t('inputRequired'), 'string'),
  });

  const submit = async () => {
    setChecked(true);
    if (!formRef.current?.check()) return;
    if (contacts.some(missesName)) return Notific.warning('arapContactNameRequired');
    const body = new FormData();
    const values = {
      ...inputs,
      contacts: JSON.stringify(contactsPayload(contacts)),
      partner_type: type,
      credit_days: creditDays,
      receivable_account_id: type === 2 ? null : receivable,
      payable_account_id: type === 1 ? null : payable,
      ...(data ? {} : { status: 1 }),
      ...(data?.logo_url && !logo.url ? { remove_logo: 1 } : {}),
    };
    for (const [key, value] of Object.entries(values)) body.append(key, String(value ?? ''));
    if (logo.file) body.append('logo', logo.file);
    let created: Partner | undefined;
    const ok = await runSave(async () => {
      if (data) return putApi(`/partner/${btoa(String(data._uuid))}`, body);
      const res = await postApi('/partner/create', body);
      created = res.data?.data;
      return res;
    }, setSaving);
    if (ok) {
      onSaved(created);
      onClose();
    }
  };

  // ລູກຄ້າ ຫຼື ຜູ້ສະໜອງຢ່າງດຽວ = ມີຊ່ອງບັນຊີດຽວ → ເຕັມແຖວ (ບໍ່ໃຫ້ເຄິ່ງຂວາຫວ່າງ); ທັງສອງ = ຄູ່ກັນຄົນລະເຄິ່ງ
  const accountPicker = (label: string, options: typeof arOptions, value: number | null, onChange: (id: number | null) => void) => (
    <div className={`rs-form-group${type === 3 ? '' : ' is-wide'}`}>
      <label className="form-label">{t(label)}</label>
      <SelectPicker block data={options} value={value} onChange={(v) => onChange(v as number | null)} placeholder={t('glUseDefault')}
        renderOption={accountOptionLabel} renderValue={(_, item) => accountOptionLabel(_, item)} popupClassName="acc-book-menu"
      />
    </div>
  );
  const icon = (name: string) => <i className={`fa-solid ${name}`} />;

  return (
    <SettingModal title={t(data ? 'arapPartnerEdit' : 'arapPartnerAdd')} hint={t('arapPartnerHint')} icon={KINDS[kind].partnerIcon}
      saving={saving} onClose={onClose} onSubmit={submit} keyboard={false} wide className="partner-form"
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <div className="partner-form-hero">
          <LogoField url={logo.url} name={inputs.name} onPick={pickLogo} onClear={() => setLogo({ file: null, url: null })} />
          <div className="partner-form-main">
            <div className="acs-code-name">
              <InputField name="partner_code" label={t('code')} className="acc-book-upper" />
              <InputField name="name" label={t('arapPartnerName')} placeholder="arapNamePlaceholder" {...{ autoFocus: !data }} />
            </div>
            <ChoiceTiles label={t('arapPartnerType')} value={type} onChange={setType} options={TYPES.map((x) => ({ value: x.value, label: t(x.label), icon: x.icon }))} />
          </div>
          <div className="acc-book-grid partner-form-company">
            <InputField name="phone" label={t('arapCompanyPhone')} required={false} icon={icon('fa-phone')} {...{ inputMode: 'tel' }} />
            <InputField name="email" label="Email" required={false} icon={icon('fa-envelope')} {...{ inputMode: 'email' }} />
            <InputField name="tax_number" label={t('arapTaxNumber')} required={false} icon={icon('fa-receipt')} />
            <InputField name="address" label={t('address')} required={false} icon={icon('fa-location-dot')} />
          </div>
        </div>

        <section className="partner-form-section">
          <header><i className="fa-solid fa-users" /> <span>{t('arapContactPerson')}</span><em>{t('arapContactsHint')}</em></header>
          <PartnerContacts rows={contacts} onChange={setContacts} checked={checked} />
        </section>

        <section className="partner-form-section">
          <button type="button" className="partner-form-toggle" aria-expanded={showTerms} onClick={() => setShowTerms(!showTerms)}>
            <i className="fa-solid fa-calendar-check" /> <span>{t('arapTerms')}</span>
            <em>{creditDays > 0 ? `${creditDays} ${t('days')}` : t('arapCreditNow')}</em>
            <i className={`fa-solid fa-chevron-${showTerms ? 'up' : 'down'}`} />
          </button>
          {showTerms && (
            <div className="acc-book-grid">
              <div className="rs-form-group is-wide">
                <label className="form-label">{t('arapCreditDays')}</label>
                <div className="partner-credit">
                  <div className="partner-credit-days" role="group" aria-label={t('arapCreditDays')}>
                    {CREDIT_DAYS.map((n) => (
                      <button key={n} type="button" aria-pressed={creditDays === n} className={creditDays === n ? 'is-active' : ''} onClick={() => setCreditDays(n)}>
                        {n ? `${n} ${t('days')}` : t('arapCreditNow')}
                      </button>
                    ))}
                  </div>
                  <NumberInput value={creditDays} min={0} onChange={(v) => setCreditDays(Math.max(0, Number(v) || 0))} postfix={t('days')} aria-label={t('arapCreditDays')} />
                </div>
              </div>
              {type !== 2 && accountPicker('arapReceivableAccount', arOptions, receivable, setReceivable)}
              {type !== 1 && accountPicker('arapPayableAccount', apOptions, payable, setPayable)}
              <div className="is-wide">
                <InputField name="description" label={t('detail')} accepter={Textarea} rows={2} required={false} />
              </div>
            </div>
          )}
        </section>
      </Form>
    </SettingModal>
  );
};
