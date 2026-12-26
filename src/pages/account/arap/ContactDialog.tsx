import { useRef, useState } from 'react';
import { Form, Textarea } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { deleteApi, postApi, putApi } from '../../../utils/configApi';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { SettingModal } from '../setting/settingKit';
import { runSave } from '../setting/settingApi';
import type { Partner, PartnerContact } from './arapApi';

type Fields = Omit<PartnerContact, '_uuid'>;

/**
 * ເພີ່ມ / ແກ້ / ເອົາອອກ ຜູ້ຕິດຕໍ່ 1 ຄົນ ຈາກໃບສະເໜີລາຄາ — ບັນທຶກໃສ່ລາຍຊື່ຂອງລູກຄ້າທັນທີ (ໃບອື່ນຂອງລູກຄ້ານີ້ເລືອກໄດ້ນຳ).
 * ແກ້ທັງລາຍຊື່ = ຟອມຄູ່ຄ້າ (PartnerContacts)
 */
const ContactDialog = ({ partner, data, initial, onClose, onSaved }: {
  partner: Pick<Partner, '_uuid' | 'name'>;
  /** null = ເພີ່ມໃໝ່ */
  data: PartnerContact | null;
  /** ຄ່າຕັ້ງຕົ້ນຕອນເພີ່ມໃໝ່ (ຊື່ທີ່ພິມໄວ້ໃນໃບເກົ່າ) */
  initial?: Partial<Fields>;
  onClose: () => void;
  /** null = ເອົາອອກແລ້ວ */
  onSaved: (contact: PartnerContact | null) => void;
}) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const start = data ?? initial;
  const [inputs, setInputs] = useState<Record<string, any>>({ name: start?.name ?? '', position: start?.position ?? '', phone: start?.phone ?? '', email: start?.email ?? '', description: start?.description ?? '' });
  const model = createModel<any>({ name: requiredField(t('inputRequired'), 'string') });
  const path = data ? `/partner/contact/${btoa(String(data._uuid))}` : `/partner/${btoa(String(partner._uuid))}/contact`;

  const submit = async () => {
    if (!formRef.current?.check()) return;
    let saved: PartnerContact | null = null;
    const ok = await runSave(async () => {
      saved = (await (data ? putApi(path, inputs) : postApi(path, inputs))).data?.data;
    }, setSaving);
    if (!ok) return;
    onSaved(saved);
    onClose();
  };
  const remove = () => Notific.confirm(t('arapContactRemoveConfirm').replace('{n}', data!.name), async () => {
    if (!(await runSave(() => deleteApi(path), setSaving))) return;
    onSaved(null);
    onClose();
  });

  return (
    <SettingModal title={t(data ? 'arapContactEdit' : 'arapContactAdd')} hint={partner.name} icon="fa-address-book" saving={saving} onClose={onClose} onSubmit={submit} compact className="partner-form"
      onDelete={data ? remove : undefined}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <div className="acc-book-grid">
          <InputField name="name" label={t('arapContactName')} icon={<i className="fa-solid fa-user" />} {...{ autoFocus: true, maxLength: 150 }} />
          <InputField name="phone" label={t('phone')} required={false} icon={<i className="fa-solid fa-phone" />} {...{ inputMode: 'tel', maxLength: 50 }} />
          <InputField name="email" label="Email" required={false} icon={<i className="fa-solid fa-envelope" />} {...{ inputMode: 'email', maxLength: 150 }} />
          <InputField name="position" label={t('hrPosition')} required={false} placeholder="arapContactPositionPlaceholder" icon={<i className="fa-solid fa-briefcase" />} {...{ maxLength: 100 }} />
          <div className="is-wide">
            <InputField name="description" label={t('detail')} accepter={Textarea} rows={2} required={false} placeholder="arapContactDetailPlaceholder" {...{ maxLength: 500 }} />
          </div>
        </div>
      </Form>
    </SettingModal>
  );
};

export default ContactDialog;
