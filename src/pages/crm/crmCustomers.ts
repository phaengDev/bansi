import type { Partner } from '../account/arap/arapApi';
import { QUOTE_LOST, QUOTE_WON, isOpenQuote, type CrmPerson, type Quote } from './crmApi';

/** ລູກຄ້າ 1 ລາຍ + ໃບຂອງລາວ — ນັບສະເພາະໃບທີ່ຂ້ອຍເຫັນໄດ້ (ໜ້າຕ່າງໂຫຼດໄວ້ແລ້ວ) */
export type CustomerRow = {
  partner: Partner;
  quotes: Quote[];
  open: Quote[];
  won: Quote[];
  lost: Quote[];
  /** ໃບທີ່ນັດຕິດຕາມໄວສຸດ */
  next: Quote | null;
  /** ໃບທີ່ຫາກໍ່ຕິດຕາມລ່າສຸດ (last_activity ບໍ່ແມ່ນ null) */
  last: Quote | null;
  /** ຜູ້ຮັບຜິດຊອບຂອງໃບທີ່ເປີດຢູ່ (ບໍ່ມີ = ຂອງທຸກໃບ) */
  owners: CrmPerson[];
};

const lastAt = (q: Quote) => q.last_activity?.happened_at ?? '';

export const customerRows = (partners: Partner[], quotes: Quote[]): CustomerRow[] => {
  const byPartner = new Map<number, Quote[]>();
  for (const q of quotes) byPartner.set(q.partner_id, [...(byPartner.get(q.partner_id) ?? []), q]);
  return partners.map((partner) => {
    const own = byPartner.get(partner._uuid) ?? [];
    const open = own.filter((q) => isOpenQuote(q.status));
    const planned = open.filter((q) => q.next_follow_up).sort((a, b) => a.next_follow_up!.localeCompare(b.next_follow_up!));
    const touched = own.filter((q) => q.last_activity).sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
    const owners = new Map((open.length ? open : own).flatMap((q) => (q.owner ? [[q.owner.employee_id, q.owner] as const] : [])));
    return {
      partner, quotes: own, open, won: own.filter((q) => q.status === QUOTE_WON), lost: own.filter((q) => q.status === QUOTE_LOST),
      next: planned[0] ?? null, last: touched[0] ?? null, owners: [...owners.values()],
    };
  });
};

const isActive = (r: CustomerRow) => Number(r.partner.status) === 1;

/** ຕົວກັ່ນ — closed (ລູກຄ້າທີ່ປິດແລ້ວ) ບໍ່ຢູ່ໃນອັນອື່ນ ແລະ ເຫັນສະເພາະເມື່ອມີ */
export type CustomerFilter = 'all' | 'open' | 'won' | 'none' | 'closed';
export const CUSTOMER_FILTERS: { key: CustomerFilter; label: string; icon: string; test: (r: CustomerRow) => boolean }[] = [
  { key: 'all', label: 'all', icon: 'fa-building', test: isActive },
  { key: 'open', label: 'crmCustomerHasOpen', icon: 'fa-folder-open', test: (r) => isActive(r) && r.open.length > 0 },
  { key: 'won', label: 'crmCustomerBought', icon: 'fa-handshake', test: (r) => isActive(r) && r.won.length > 0 },
  { key: 'none', label: 'crmCustomerNoQuote', icon: 'fa-seedling', test: (r) => isActive(r) && !r.quotes.length },
  { key: 'closed', label: 'inactive', icon: 'fa-lock', test: (r) => !isActive(r) },
];

/** ຄົ້ນຫາ: ລະຫັດ, ຊື່, ເບີ, ອີເມວ, ທີ່ຢູ່, ເລກອາກອນ, ຜູ້ຕິດຕໍ່ທຸກຄົນ, ຜູ້ຮັບຜິດຊອບ */
export const customerText = ({ partner: p, owners }: CustomerRow) => [
  p.partner_code, p.name, p.phone, p.email, p.address, p.tax_number,
  ...p.contacts.flatMap((c) => [c.name, c.position, c.phone, c.email, c.description]),
  ...owners.flatMap((o) => [o.first_name, o.last_name]),
].filter(Boolean).join(' ').toLowerCase();
