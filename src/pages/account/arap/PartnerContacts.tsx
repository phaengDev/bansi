import { useState } from 'react';
import { Input } from 'rsuite';
import { useT } from '../../../context/LanguageContext';
import type { PartnerContact } from './arapApi';
import PartnerLogo from './PartnerLogo';

/** 1 ແຖວໃນຟອມຄູ່ຄ້າ — key ໄວ້ໃຫ້ React (ຄົນໃໝ່ຍັງບໍ່ມີ _uuid) */
export type ContactDraft = { key: string; _uuid?: number; name: string; position: string; phone: string; email: string; description: string };

let serial = 0;
export const blankContact = (): ContactDraft => ({ key: `n${++serial}`, name: '', position: '', phone: '', email: '', description: '' });
export const contactDraftOf = (c: PartnerContact): ContactDraft => ({
  key: `c${c._uuid}`, _uuid: c._uuid, name: c.name, position: c.position ?? '', phone: c.phone ?? '', email: c.email ?? '', description: c.description ?? '',
});
const filled = (c: ContactDraft) => [c.name, c.position, c.phone, c.email, c.description].some((v) => v.trim());
/** ມີຂໍ້ມູນແຕ່ບໍ່ມີຊື່ — ບັນທຶກບໍ່ໄດ້ */
export const missesName = (c: ContactDraft) => filled(c) && !c.name.trim();
/** ຄ່າທີ່ສົ່ງໄປ api (ແຖວຫວ່າງບໍ່ນັບ; ຄົນທຳອິດ = ຜູ້ຕິດຕໍ່ຫຼັກ) */
export const contactsPayload = (list: ContactDraft[]) => list.filter(filled).map(({ key: _key, ...contact }) => contact);

/** ຄົນ 1 ຄົນໃນ picker: ຕົວອັກສອນຫຍໍ້ + ຊື່ + ຕຳແໜ່ງ + ເບີໂທ */
export const ContactChip = ({ name, position, phone, icon, tag }: { name: string; position?: string | null; phone?: string | null; icon?: string; tag?: string }) => (
  <span className="partner-contact-chip">
    {icon ? <span className="partner-contact-icon"><i className={`fa-solid ${icon}`} /></span> : <PartnerLogo name={name} size="xs" />}
    <span>
      <b>{name}</b>
      {position && <em>{position}</em>}
      {phone && <small>{phone}</small>}
      {tag && <mark>{tag}</mark>}
    </span>
  </span>
);

/**
 * ຜູ້ຕິດຕໍ່ຂອງຄູ່ຄ້າໃນຟອມ — ເພີ່ມໄດ້ຫຼາຍຄົນ. ແຕ່ລະຄົນ: ຊື່ / ເບີໂທ + ອີເມວ / ຕຳແໜ່ງ / ລາຍລະອຽດ + ປຸ່ມເພີ່ມຄົນຕໍ່ໄປ (ຢູ່ຄົນສຸດທ້າຍ).
 * ດາວ = ຜູ້ຕິດຕໍ່ຫຼັກ (ຂຶ້ນເປັນຄົນທຳອິດ — ໃບສະເໜີລາຄາໃໝ່ເລືອກຄົນນີ້ກ່ອນ)
 */
const PartnerContacts = ({ rows, onChange, checked }: {
  rows: ContactDraft[];
  onChange: (rows: ContactDraft[]) => void;
  /** ກົດບັນທຶກແລ້ວ — ຊ່ອງຊື່ທີ່ຂາດເປັນສີແດງ */
  checked: boolean;
}) => {
  const t = useT();
  /** ຄົນທີ່ຫາກໍ່ກົດເພີ່ມ — ພິມຊື່ໄດ້ເລີຍ */
  const [added, setAdded] = useState<string | null>(null);
  const set = (key: string, patch: Partial<ContactDraft>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const makeMain = (row: ContactDraft) => onChange([row, ...rows.filter((r) => r !== row)]);
  const add = () => {
    const row = blankContact();
    setAdded(row.key);
    onChange([...rows, row]);
  };
  const field = (row: ContactDraft, name: Exclude<keyof ContactDraft, 'key' | '_uuid'>, label: string, max: number, props: object = {}) => (
    <label className={`is-${name}`}>
      <span>{t(label)}{name === 'name' && <i className="text-danger"> *</i>}</span>
      <Input value={row[name]} onChange={(v) => set(row.key, { [name]: v })} maxLength={max} aria-label={t(label)} {...props} />
    </label>
  );
  const addButton = <button type="button" className="acc-arap-quick-add" onClick={add}><i className="fa-solid fa-user-plus" /> {t('arapContactAdd')}</button>;

  return (
    <div className="partner-contacts">
      {rows.map((row, i) => (
        <div key={row.key} className={`partner-contact${i === 0 ? ' is-main' : ''}`} role="group" aria-label={row.name || t('arapContactPerson')}>
          <button type="button" className="partner-contact-star" aria-pressed={i === 0} title={t(i === 0 ? 'arapContactMain' : 'arapContactMakeMain')}
            aria-label={t(i === 0 ? 'arapContactMain' : 'arapContactMakeMain')} onClick={() => i > 0 && makeMain(row)}
          >
            <i className={`fa-${i === 0 ? 'solid' : 'regular'} fa-star`} />
          </button>
          {field(row, 'name', 'arapContactName', 150, { autoFocus: row.key === added, className: checked && missesName(row) ? 'has-error' : '' })}
          {field(row, 'phone', 'phone', 50, { inputMode: 'tel' })}
          {field(row, 'email', 'Email', 150, { inputMode: 'email' })}
          {field(row, 'position', 'hrPosition', 100, { placeholder: t('arapContactPositionPlaceholder') })}
          <div className="partner-contact-last">
            {field(row, 'description', 'detail', 500, { as: 'textarea', rows: 1, placeholder: t('arapContactDetailPlaceholder') })}
            {i === rows.length - 1 && addButton}
          </div>
          {(rows.length > 1 || filled(row)) && (
            <button type="button" className="partner-contact-remove" title={t('delete')} aria-label={`${t('delete')} ${row.name}`} onClick={() => onChange(rows.filter((r) => r !== row))}>
              <i className="fa-solid fa-trash-can" />
            </button>
          )}
        </div>
      ))}
      {!rows.length && addButton}
    </div>
  );
};

export default PartnerContacts;
