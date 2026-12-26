import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { exportExcel } from '../../utils/exportHelpers';
import { canCreate, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import { useMyBranches } from '../account/accountMenus';
import { AR, isPartnerOf, usePartners, type Partner } from '../account/arap/arapApi';
import { PartnerForm } from '../account/arap/PartnerForm';
import PartnerLogo from '../account/arap/PartnerLogo';
import { GlNotReady } from '../account/gl/glKit';
import { ACTIVITY_KINDS, personName, sumByCurrency, type Quote } from './crmApi';
import { CUSTOMER_FILTERS, customerRows, customerText, type CustomerFilter, type CustomerRow } from './crmCustomers';
import CustomerDrawer from './CustomerDrawer';
import { ActivityClock, AvatarStack, DropMenu, LoadFailed, MoneyLines, SortTh, type Sort } from './crmKit';
import { mainContactPatch, type QuoteDraft } from './quoteDraft';

type SortKey = 'name' | 'next' | 'last' | 'open' | 'won';
const sortValue = (r: CustomerRow, key: SortKey): string | number => {
  switch (key) {
    case 'next': return r.next?.next_follow_up ?? '9999';
    case 'last': return r.last?.last_activity?.happened_at ?? '';
    case 'open': return r.open.length;
    case 'won': return r.won.length;
    default: return r.partner.name;
  }
};
/** ເບີທີ່ໂທຫາກ່ອນ: ຜູ້ຕິດຕໍ່ຫຼັກ → ເບີບໍລິສັດ */
const phoneOf = (p: Partner) => p.contacts[0]?.phone || p.phone || null;

/**
 * ລູກຄ້າທັງໝົດ (ລາຍຊື່ດຽວກັບລູກໜີ້): ຜູ້ຕິດຕໍ່, ໃຜຮັບຜິດຊອບ, ນັດ / ຕິດຕາມລ່າສຸດ, ຈຳນວນໃບ + ມູນຄ່າ. ກົດແຖວ = ແຖບຂ້າງ (CustomerDrawer).
 * ທຸກຄົນທີ່ມີເມນູ CRM ເຫັນລູກຄ້າທຸກລາຍ (ຄືກັບຕອນເລືອກລູກຄ້າໃນໃບ) ແຕ່ຕົວເລກມາຈາກໃບທີ່ຕົນເຫັນໄດ້ເທົ່ານັ້ນ
 */
const CustomersView = ({ quotes, top, shown: visible, onOpen, onNew, onLog }: {
  quotes: Quote[];
  /** ຜູ້ດູແລລະບົບ — ເຫັນທຸກໃບ (ບໍ່ຕ້ອງບອກວ່າຕົວເລກນັບສະເພາະຂອງຕົນ) */
  top: boolean;
  /** ແທັບນີ້ຢູ່ໜ້າຈໍ — false = ມີຟອມຂອງໃບເປີດທັບຢູ່ */
  shown: boolean;
  onOpen: (id: number, ids: number[]) => void;
  onNew: (initial: Partial<QuoteDraft>) => void;
  onLog: (q: Quote) => void;
}) => {
  const t = useT();
  // ບັນຊີຂອງສາຂາ: ເພີ່ມລູກຄ້າ + ຜູ້ຕິດຕໍ່ໄດ້ ແຕ່ແກ້ຂໍ້ມູນບໍລິສັດບໍ່ໄດ້ (api branchAccess)
  const limited = !!useMyBranches();
  const { rows: partners, loading, notReady, failed, reload } = usePartners();
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [keyword, setKeyword] = useState('');
  const [sort, setSort] = useState<Sort<SortKey>>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Partner | null | undefined>(undefined);
  const close = useCallback(() => setOpenId(null), []);

  // ກັບມາຈາກຟອມຂອງໃບ — ລູກຄ້າ / ຜູ້ຕິດຕໍ່ ອາດຖືກເພີ່ມຢູ່ໃນນັ້ນ
  const was = useRef(visible);
  useEffect(() => {
    if (visible && !was.current) void reload();
    was.current = visible;
  }, [visible, reload]);

  const rows = useMemo(() => customerRows(partners.filter((p) => isPartnerOf(AR, p)), quotes), [partners, quotes]);
  const words = keyword.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? rows.filter((r) => words.every((w) => customerText(r).includes(w))) : rows;
  const filters = CUSTOMER_FILTERS.map((f) => ({ ...f, rows: found.filter(f.test) })).filter((f) => f.key !== 'closed' || f.key === filter || rows.some(f.test));
  const listed = filters.find((f) => f.key === filter)!.rows;
  const shown = sort ? [...listed].sort((a, b) => {
    const x = sortValue(a, sort.key);
    const y = sortValue(b, sort.key);
    const diff = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return (sort.desc ? -diff : diff) || a.partner.partner_code.localeCompare(b.partner.partner_code, undefined, { numeric: true });
  }) : listed;
  const current = openId === null ? undefined : rows.find((r) => r.partner._uuid === openId);
  const canLog = canCreate || canEdit;

  const exportRows = () => {
    const currencies = [...new Set(shown.flatMap((r) => sumByCurrency(r.open).map(([cur]) => cur)))];
    exportExcel(shown.map((r) => {
      const [main, ...others] = r.partner.contacts;
      const open = new Map(sumByCurrency(r.open));
      return {
        [t('code')]: r.partner.partner_code,
        [t('crmCustomer')]: r.partner.name,
        [t('arapCompanyPhone')]: r.partner.phone ?? '',
        Email: r.partner.email ?? '',
        [t('arapTaxNumber')]: r.partner.tax_number ?? '',
        [t('address')]: r.partner.address ?? '',
        [t('arapContactMain')]: main?.name ?? '',
        [t('hrPosition')]: main?.position ?? '',
        [`${t('phone')} (${t('arapContactMain')})`]: main?.phone ?? '',
        [`Email (${t('arapContactMain')})`]: main?.email ?? '',
        [`${t('detail')} (${t('arapContactMain')})`]: main?.description ?? '',
        [t('crmContactsOther')]: others.map((c) => [c.name, c.position, c.phone, c.email, c.description].filter(Boolean).join(' · ')).join('\n'),
        [t('crmOwner')]: r.owners.map(personName).join(', '),
        [t('crmNextFollowUp')]: r.next ? moment(r.next.next_follow_up).format('DD/MM/YYYY') : '',
        [t('crmLastFollowUp')]: r.last ? moment(r.last.last_activity!.happened_at).format('DD/MM/YYYY') : '',
        [t('crmFilterOpen')]: r.open.length,
        [t('crmStatusWon')]: r.won.length,
        ...Object.fromEntries(currencies.map((cur) => [`${t('crmOpenValue')} (${cur})`, open.get(cur) ?? 0])),
      };
    }), `customers_${moment().format('YYYY-MM-DD')}`, t('crmCustomersAll'));
  };

  const line = (r: CustomerRow) => {
    const p = r.partner;
    const main = p.contacts[0];
    const phone = phoneOf(p);
    const last = r.last?.last_activity;
    const kind = last ? ACTIVITY_KINDS[last.kind] : null;
    const open = () => setOpenId(p._uuid);
    return (
      <tr key={p._uuid} tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && open()}>
        <td className="crm-td-text is-name">
          <div className="crm-customer"><PartnerLogo url={p.logo_url} name={p.name} /><span><b title={p.name}>{p.name}</b><small>{p.partner_code}</small></span></div>
        </td>
        <td className="crm-td-text">
          {main ? (
            <>
              <span>{main.name}{p.contacts.length > 1 && <em className="crm-more" title={t('arapContactsCount').replace('{n}', String(p.contacts.length))}>+{p.contacts.length - 1}</em>}</span>
              {main.position && <small>{main.position}</small>}
            </>
          ) : <span className="crm-muted">—</span>}
        </td>
        <td>{phone ? <a className="crm-tel" href={`tel:${phone}`} aria-label={phone} onClick={(e) => e.stopPropagation()}><i className="fa-solid fa-phone" /> <span>{phone}</span></a> : <span className="crm-muted">—</span>}</td>
        <td className="is-extra">{r.owners.length ? <AvatarStack people={r.owners} max={3} /> : <span className="crm-muted">—</span>}</td>
        <td className="is-extra">{r.next && <ActivityClock quote={r.next} withDate onClick={canLog ? () => onLog(r.next!) : undefined} />}</td>
        <td className="crm-td-text is-extra">
          {last ? <><span>{kind && <i className={`fa-solid ${kind.icon}`} />} {kind && t(kind.label)}</span><small>{moment(last.happened_at).format('DD/MM/YYYY')}</small></> : <span className="crm-muted">—</span>}
        </td>
        <td className="is-num is-extra">{r.open.length || <span className="crm-muted">—</span>}</td>
        <td className="is-num is-extra">{r.won.length || <span className="crm-muted">—</span>}</td>
        <td className="is-num is-extra"><MoneyLines totals={sumByCurrency(r.open)} empty={<span className="crm-muted">—</span>} /></td>
      </tr>
    );
  };
  const head = (key: SortKey, label: string, className = '') => <SortTh sortKey={key} sort={sort} onSort={setSort} className={className}>{t(label)}</SortTh>;
  const addButton = canCreate && <button type="button" className="crm-btn is-primary" onClick={() => setEditing(null)}><i className="fa-solid fa-plus" /> {t('crmCustomerNew')}</button>;

  if (notReady) return <GlNotReady />;
  return (
    <div className="crm-customers">
      <div className="crm-cp">
        {addButton}
        <div className="crm-chips" role="group" aria-label={t('crmFilters')}>
          {filters.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} className={filter === f.key ? 'is-active' : ''} onClick={() => setFilter(f.key)}>
              <i className={`fa-solid ${f.icon}`} /> {t(f.label)} <b>{f.rows.length}</b>
            </button>
          ))}
        </div>
        <div className="crm-search">
          <div className="crm-search-box">
            <i className="fa-solid fa-magnifying-glass" />
            <input type="search" value={keyword} placeholder={t('crmCustomerSearch')} aria-label={t('crmCustomerSearch')} onChange={(e) => setKeyword(e.target.value)} />
          </div>
        </div>
        <div className="crm-cp-right">
          <DropMenu icon="fa-gear" label={t('crmMoreActions')} items={[
            { key: 'excel', icon: 'fa-file-excel', label: t('crmExportExcel'), disabled: !shown.length, onClick: exportRows },
            { key: 'reload', icon: 'fa-rotate', label: t('crmReload'), onClick: () => void reload() },
          ]} />
        </div>
      </div>
      {loading && !partners.length ? (
        <div className="crm-blank"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : failed && !partners.length ? <LoadFailed onRetry={reload} /> : !rows.length ? (
        <div className="crm-blank"><i className="fa-solid fa-building-user" /><p>{t('crmCustomersEmpty')}</p><small>{t('crmCustomersEmptyHint')}</small>{addButton}</div>
      ) : !shown.length ? (
        <div className="crm-blank">
          <i className="fa-solid fa-filter-circle-xmark" />
          <p>{t('crmCustomersNoMatch')}</p>
          <button type="button" className="crm-btn" onClick={() => { setKeyword(''); setFilter('all'); }}>{t('crmClearFilters')}</button>
        </div>
      ) : (
        <div className="crm-list is-customers">
          <table>
            <thead>
              <tr>
                {head('name', 'crmCustomer')}
                <th>{t('arapContactPerson')}</th>
                <th className="is-phone">{t('phone')}</th>
                <th className="is-extra">{t('crmOwner')}</th>
                {head('next', 'crmNextFollowUp', 'is-extra')}
                {head('last', 'crmLastFollowUp', 'is-extra')}
                {head('open', 'crmFilterOpen', 'is-num is-extra')}
                {head('won', 'crmStatusWon', 'is-num is-extra')}
                <th className="is-num is-extra">{t('crmOpenValue')}</th>
              </tr>
            </thead>
            <tbody>{shown.map(line)}</tbody>
          </table>
        </div>
      )}
      {!top && rows.length > 0 && <p className="crm-customers-note"><i className="fa-solid fa-circle-info" /> {t('crmCustomersMine')}</p>}
      {current && (
        <CustomerDrawer key={current.partner._uuid} row={current} onClose={close} onChanged={() => void reload()} onOpen={(id) => onOpen(id, [...current.open, ...current.won, ...current.lost].map((q) => q._uuid))}
          onEdit={canEdit && !limited ? () => setEditing(current.partner) : undefined}
          onNew={canCreate && Number(current.partner.status) === 1 ? () => onNew({ partnerId: current.partner._uuid, ...mainContactPatch(current.partner) }) : undefined}
        />
      )}
      {editing !== undefined && (
        <PartnerForm kind={AR} data={editing} partners={partners} onClose={() => setEditing(undefined)}
          onSaved={(created) => {
            void reload();
            // ລູກຄ້າໃໝ່ = ເປີດແຖບຂ້າງຂອງລາວເລີຍ (ສ້າງໃບຕໍ່ໄດ້)
            if (created) setOpenId(created._uuid);
          }}
        />
      )}
    </div>
  );
};

export default CustomersView;
