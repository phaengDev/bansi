import { useMemo, useState } from 'react';
import { SelectPicker } from 'rsuite';
import { canCreate, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import type { Partner, PartnerContact } from '../account/arap/arapApi';
import ContactDialog from '../account/arap/ContactDialog';
import { ContactChip } from '../account/arap/PartnerContacts';
import { contactPatch, type QuoteDraft } from './quoteDraft';

/** ຕົວເລືອກທີ່ບໍ່ແມ່ນຄົນໃນລາຍຊື່: ເບີກາງຂອງບໍລິສັດ / ຊື່ທີ່ພິມເອງໃນໃບລຸ້ນເກົ່າ */
const COMPANY = 0;
const TYPED = -1;
type Option = { value: number; label: string; name: string; position?: string | null; phone?: string | null; icon?: string; tag?: string };

/**
 * ຜູ້ຕິດຕໍ່ຂອງໃບ: ເລືອກຈາກລາຍຊື່ພະນັກງານຂອງລູກຄ້າ (ຊື່ + ຕຳແໜ່ງ + ເບີໂທ) ຫຼື ເພີ່ມຄົນໃໝ່ — ຢູ່ລຸ່ມ = ໂທ / ສົ່ງອີເມວ / ແກ້ໄຂ.
 * ໃບເກົ່າທີ່ພິມຊື່ໄວ້ເອງ ຍັງສະແດງ ແລະ ກົດດິນສໍ = ບັນທຶກໃສ່ລາຍຊື່ຂອງລູກຄ້າ
 */
const QuoteContact = ({ draft, partner, onChange, onSaved, readOnly }: {
  draft: QuoteDraft;
  /** ລູກຄ້າທີ່ເລືອກ — null = ຍັງບໍ່ເລືອກ ຫຼື ກຳລັງໂຫຼດ */
  partner: Partner | null;
  onChange: (patch: Partial<QuoteDraft>) => void;
  /** ລາຍຊື່ຂອງລູກຄ້າປ່ຽນແລ້ວ — ໂຫຼດຄືນ */
  onSaved: () => Promise<void>;
  readOnly: boolean;
}) => {
  const t = useT();
  /** ກ່ອງທີ່ເປີດຢູ່: contact = ແກ້ຄົນນີ້ (null = ເພີ່ມໃໝ່); typed = ເອົາຊື່ທີ່ພິມໄວ້ໃນໃບເກົ່າໄປໃສ່ລາຍຊື່ */
  const [editing, setEditing] = useState<{ contact: PartnerContact | null; typed: boolean } | null>(null);
  const { contactId, contactName, contactPosition, contactPhone, contactEmail } = draft;

  const contacts = useMemo(() => partner?.contacts ?? [], [partner]);
  /** ໃບເກົ່າບໍ່ມີ contactId — ຊື່ (ແລະ ເບີ) ຄືກັບຄົນໃນລາຍຊື່ = ຄົນນັ້ນ */
  const listed = contacts.find((c) => (contactId
    ? c._uuid === contactId
    : !!contactName && c.name === contactName && (!contactPhone || c.phone === contactPhone)));
  const isCompany = !contactId && !contactName && !!partner && (!!contactPhone || !!contactEmail) && contactPhone === (partner.phone ?? '') && contactEmail === (partner.email ?? '');
  const custom = !listed && !isCompany && !!(contactId || contactName || contactPhone || contactEmail);
  const value = listed?._uuid ?? (isCompany ? COMPANY : custom ? contactId ?? TYPED : null);

  const options = useMemo(() => {
    const option = (id: number, c: Omit<Option, 'value' | 'label'>): Option => ({ ...c, value: id, label: [c.name, c.position, c.phone].filter(Boolean).join(' ') });
    const list = contacts.map((c) => option(c._uuid, { name: c.name, position: c.position, phone: c.phone }));
    if (custom) list.push(option(contactId ?? TYPED, { name: contactName || contactPhone || contactEmail, position: contactPosition, phone: contactName ? contactPhone : '', tag: partner ? t('arapContactGone') : undefined }));
    if (partner?.phone || partner?.email) list.push(option(COMPANY, { name: t('arapContactCompany'), phone: partner.phone || partner.email, icon: 'fa-building' }));
    return list;
  }, [contacts, custom, contactId, contactName, contactPosition, contactPhone, contactEmail, partner, t]);

  const pick = (id: number | null) => {
    if (id === COMPANY) onChange(contactPatch(partner, null));
    else {
      const contact = contacts.find((c) => c._uuid === id);
      if (contact) onChange(contactPatch(partner, contact));
    }
  };
  const saved = async (contact: PartnerContact | null) => {
    await onSaved();
    onChange(contactPatch(partner, contact ?? contacts.find((c) => c._uuid !== contactId) ?? null));
  };

  // ຄົນທີ່ບໍ່ມີເບີຂອງຕົນເອງ — ໂທຜ່ານເບີກາງຂອງບໍລິສັດ
  const phone = contactPhone.trim() || (value !== null ? partner?.phone?.trim() ?? '' : '');
  const viaCompany = !!phone && !contactPhone.trim();
  const email = contactEmail.trim();
  const canChange = !readOnly && !!partner && (listed ? canEdit : canCreate && custom && !contactId);
  const canAdd = !readOnly && !!partner && canCreate;
  const links = (phone || email || canChange || canAdd) && (
    <div className="crm-contact-links">
      {phone && <a href={`tel:${phone}`}><i className="fa-solid fa-phone" /> {phone}{viaCompany && <small> ({t('arapContactCompany')})</small>}</a>}
      {email && <a href={`mailto:${email}`}><i className="fa-solid fa-envelope" /> {email}</a>}
      {canChange && <button type="button" onClick={() => setEditing({ contact: listed ?? null, typed: !listed })}><i className={`fa-solid ${listed ? 'fa-pen' : 'fa-address-book'}`} /> {t(listed ? 'edit' : 'arapContactSaveToList')}</button>}
      {canAdd && <button type="button" className="is-add" onClick={() => setEditing({ contact: null, typed: false })}><i className="fa-solid fa-user-plus" /> {t('arapContactAdd')}</button>}
    </div>
  );

  const note = listed?.description && <p className="crm-contact-note">{listed.description}</p>;

  if (readOnly) {
    const shown = options.find((o) => o.value === value);
    return <>{shown ? <span className="crm-read"><ContactChip name={shown.name} position={shown.position} icon={shown.icon} /></span> : <span className="crm-read">—</span>}{links}{note}</>;
  }
  return (
    <>
      <SelectPicker block cleanable={false} data={options} value={value} onChange={(v) => pick(v as number | null)} disabled={!partner}
        searchable={options.length > 6} placeholder={t(partner ? 'arapContactPick' : 'crmPickCustomer')} popupClassName="acc-book-menu"
        locale={{ noResultsText: t('arapContactsEmpty'), searchPlaceholder: t('search') }}
        renderOption={(_label: unknown, item: unknown) => <ContactChip {...(item as Option)} />}
        renderValue={(_value, item) => item && <ContactChip {...(item as Option)} phone={null} />}
      />
      {links}
      {note}
      {editing && partner && (
        <ContactDialog partner={partner} data={editing.contact} onClose={() => setEditing(null)} onSaved={(contact) => void saved(contact)}
          initial={editing.typed ? { name: contactName, position: contactPosition, phone: contactPhone, email: contactEmail } : undefined}
        />
      )}
    </>
  );
};

export default QuoteContact;
