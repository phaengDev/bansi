import { useState } from 'react';
import { canCreate, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import type { PartnerContact } from '../account/arap/arapApi';
import ContactDialog from '../account/arap/ContactDialog';
import { ContactChip } from '../account/arap/PartnerContacts';
import PartnerLogo from '../account/arap/PartnerLogo';
import { sumByCurrency } from './crmApi';
import type { CustomerRow } from './crmCustomers';
import { CrmDrawer, DrawerQuotes } from './CrmDrawer';
import { MoneyLines } from './crmKit';

/** ລາຍລະອຽດລູກຄ້າ: ຂໍ້ມູນບໍລິສັດ, ຜູ້ຕິດຕໍ່ (ໂທ / ອີເມວ / ເພີ່ມ / ແກ້), ໃບທີ່ຂ້ອຍເຫັນໄດ້ + ຍອດແຍກສະກຸນ */
const CustomerDrawer = ({ row, onEdit, onNew, onOpen, onChanged, onClose }: {
  row: CustomerRow;
  /** ບໍ່ສົ່ງ = ແກ້ຂໍ້ມູນບໍລິສັດບໍ່ໄດ້ (ບໍ່ມີສິດ / ບັນຊີຂອງສາຂາ) */
  onEdit?: () => void;
  /** ບໍ່ສົ່ງ = ສ້າງໃບບໍ່ໄດ້ */
  onNew?: () => void;
  onOpen: (id: number) => void;
  /** ຜູ້ຕິດຕໍ່ປ່ຽນແລ້ວ — ໂຫຼດລາຍຊື່ຄືນ */
  onChanged: () => void;
  onClose: () => void;
}) => {
  const t = useT();
  const { partner: p, quotes, open, won, lost } = row;
  /** undefined = ປິດຢູ່, null = ເພີ່ມຄົນໃໝ່ */
  const [contact, setContact] = useState<PartnerContact | null | undefined>(undefined);
  const info = [
    { icon: 'fa-phone', label: t('arapCompanyPhone'), value: p.phone, href: `tel:${p.phone}` },
    { icon: 'fa-envelope', label: 'Email', value: p.email, href: `mailto:${p.email}` },
    { icon: 'fa-receipt', label: t('arapTaxNumber'), value: p.tax_number },
    { icon: 'fa-location-dot', label: t('address'), value: p.address },
    { icon: 'fa-note-sticky', label: t('detail'), value: p.description },
  ].filter((x) => x.value?.trim());
  const groups = [{ label: 'crmFilterOpen', rows: open }, { label: 'crmStatusWon', rows: won }, { label: 'crmStatusLost', rows: lost }].filter((g) => g.rows.length);

  return (
    <CrmDrawer label={p.name} onClose={onClose} head={(
      <div className="crm-customer-head">
        <span className="crm-customer-logo"><PartnerLogo url={p.logo_url} name={p.name} size="md" /></span>
        <span><b>{p.name}</b><small>{p.partner_code}{Number(p.status) !== 1 && ` · ${t('inactive')}`}</small></span>
      </div>
    )}
    >
      {(onNew || onEdit) && (
        <div className="crm-customer-actions">
          {onNew && <button type="button" className="crm-btn is-primary" onClick={onNew}><i className="fa-solid fa-plus" /> {t('crmNewQuote')}</button>}
          {onEdit && <button type="button" className="crm-btn" onClick={onEdit}><i className="fa-solid fa-pen" /> {t('edit')}</button>}
        </div>
      )}
      {info.length > 0 && (
        <dl className="crm-customer-info">
          {info.map((x) => (
            <div key={x.icon}><dt><i className={`fa-solid ${x.icon}`} /> {x.label}</dt><dd>{x.href ? <a href={x.href}>{x.value}</a> : x.value}</dd></div>
          ))}
        </dl>
      )}

      <section>
        <h5>{t('arapContactPerson')} <small>{p.contacts.length}</small>
          {canCreate && <button type="button" className="crm-btn is-small" onClick={() => setContact(null)}><i className="fa-solid fa-user-plus" /> {t('arapContactAdd')}</button>}
        </h5>
        {p.contacts.length ? (
          <div className="crm-customer-people">
            {p.contacts.map((c) => (
              <div key={c._uuid}>
                <ContactChip name={c.name} position={c.position} />
                {canEdit && <button type="button" className="crm-btn is-small is-icon" title={t('edit')} aria-label={`${t('edit')} ${c.name}`} onClick={() => setContact(c)}><i className="fa-solid fa-pen" /></button>}
                {(c.phone || c.email) && (
                  <span className="crm-contact-links">
                    {c.phone && <a href={`tel:${c.phone}`}><i className="fa-solid fa-phone" /> {c.phone}</a>}
                    {c.email && <a href={`mailto:${c.email}`}><i className="fa-solid fa-envelope" /> {c.email}</a>}
                  </span>
                )}
                {c.description && <p className="crm-contact-note">{c.description}</p>}
              </div>
            ))}
          </div>
        ) : <p className="crm-empty-line">{t('arapContactsEmpty')}</p>}
      </section>

      {quotes.length > 0 && (
        <dl className="crm-customer-sums">
          <div><dt>{t('crmOpenValue')}</dt><dd><MoneyLines totals={sumByCurrency(open)} /></dd></div>
          <div><dt>{t('crmWonValue')}</dt><dd className="is-good"><MoneyLines totals={sumByCurrency(won)} /></dd></div>
        </dl>
      )}
      {groups.length ? groups.map((g) => (
        <section key={g.label}>
          <h5>{t(g.label)} <small>{g.rows.length}</small></h5>
          <DrawerQuotes quotes={g.rows} onOpen={onOpen} />
        </section>
      )) : <p className="crm-empty-line"><i className="fa-solid fa-file-signature" /> {t('crmCustomerNoQuote')}</p>}

      {contact !== undefined && <ContactDialog partner={p} data={contact} onClose={() => setContact(undefined)} onSaved={onChanged} />}
    </CrmDrawer>
  );
};

export default CustomerDrawer;
