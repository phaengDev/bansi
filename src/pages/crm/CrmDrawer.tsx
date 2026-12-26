import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { Money, MoneyLines, PersonAvatar, StageBadge } from './crmKit';
import { sumByCurrency, type Quote } from './crmApi';

/**
 * ແຖບຂ້າງຂອງ CRM (ລາຍຊື່ໃບຂອງຕົວເລກໃນລາຍງານ, ລາຍລະອຽດລູກຄ້າ): Esc / ກົດນອກ = ປິດ.
 * ຢູ່ໃນກ່ອງທີ່ position: relative + overflow: clip (ແຖບເລື່ອນເຂົ້າຈາກຂວາ)
 */
export const CrmDrawer = ({ label, head, onClose, children }: { label: string; head: ReactNode; onClose: () => void; children: ReactNode }) => {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  // ບໍ່ເລື່ອນໜ້າ — ແຖບຍັງເລື່ອນເຂົ້າຢູ່ (ຢູ່ນອກຂອບ) ຕອນ focus
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    // Esc ໃນກ່ອງທີ່ເປີດທັບແຖບ (ແກ້ຜູ້ຕິດຕໍ່…) ປິດແຕ່ກ່ອງນັ້ນ; ແຖບທີ່ເຊື່ອງຢູ່ຫຼັງຟອມຂອງໃບ ບໍ່ປິດ
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeRef.current?.offsetParent && !(e.target as Element | null)?.closest?.('.rs-modal')) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="crm-drawer-layer">
      <button type="button" className="crm-drawer-backdrop" aria-label={t('close')} tabIndex={-1} onClick={onClose} />
      <aside className="crm-drawer" role="dialog" aria-modal="true" aria-label={label}>
        <header>
          {head}
          <button ref={closeRef} type="button" className="crm-icon-btn" onClick={onClose} aria-label={t('close')}><i className="fa-solid fa-xmark" /></button>
        </header>
        <div className="crm-drawer-body">{children}</div>
      </aside>
    </div>
  );
};

/** ໃບໃນແຖບຂ້າງ — ກົດ = ເປີດໃບ. withCustomer = ຫົວແຖວເປັນຊື່ລູກຄ້າ (ບໍ່ດັ່ງນັ້ນ = ຫົວຂໍ້ຂອງໃບ) */
export const DrawerQuotes = ({ quotes, withCustomer = false, onOpen }: { quotes: Quote[]; withCustomer?: boolean; onOpen: (id: number) => void }) => (
  <ul>
    {quotes.map((q, i) => (
      <li key={q._uuid} style={{ '--i': i } as CSSProperties}>
        <button type="button" onClick={() => onOpen(q._uuid)}>
          <span className="crm-drawer-top">
            <b>{withCustomer ? q.partner?.name ?? '—' : q.title}</b>
            <Money value={q.total} currency={q.currency?.name ?? 'LAK'} />
          </span>
          {withCustomer && <small>{q.quote_no} · {q.title}</small>}
          <span className="crm-drawer-meta">
            <StageBadge status={q.status} stage={q.stage} />
            <small>{!withCustomer && `${q.quote_no} · `}{moment(q.quote_date).format('DD/MM/YYYY')}</small>
            <PersonAvatar person={q.owner} />
          </span>
        </button>
      </li>
    ))}
  </ul>
);

export type DrawerSection = { label: string; ids: number[] };
export type DrawerState = { title: string; sections: DrawerSection[] };

/** ແຖບຂ້າງ: ລາຍຊື່ໃບຂອງຕົວເລກທີ່ກົດ (ຈາກລາຍການທີ່ໜ້າຕ່າງໂຫຼດໄວ້ແລ້ວ) — ກົດໃບ = ເປີດ */
export const QuoteDrawer = ({ state, quotes, onOpen, onClose }: {
  state: DrawerState;
  quotes: Quote[];
  onOpen: (id: number) => void;
  onClose: () => void;
}) => {
  const t = useT();
  const byId = useMemo(() => new Map(quotes.map((q) => [q._uuid, q])), [quotes]);
  const sections = state.sections
    .map((s) => ({ ...s, rows: s.ids.map((id) => byId.get(id)).filter((q): q is Quote => !!q) }))
    .filter((s) => s.rows.length);
  const all = sections.flatMap((s) => s.rows);
  return (
    <CrmDrawer label={state.title} onClose={onClose} head={(
      <span>
        <b>{state.title}</b>
        <small>{all.length} {t('crmQuotesUnit')}</small>
        <MoneyLines totals={sumByCurrency(all)} empty={null} />
      </span>
    )}
    >
      {sections.length ? sections.map((s) => (
        <section key={s.label}>
          {sections.length > 1 && <h5>{s.label} <small>{s.rows.length}</small></h5>}
          <DrawerQuotes quotes={s.rows} withCustomer onOpen={onOpen} />
        </section>
      )) : <p className="crm-empty-line">{t('crmDrawerEmpty')}</p>}
    </CrmDrawer>
  );
};
