import type { ReactNode } from 'react';
import moment from 'moment';

/** ຊິ້ນສ່ວນຂອງໜ້າ "ວຽກຈາກ HR" ໃນ ບັນທຶກບັນຊີປະຈຳວັນ (ຈ່າຍເງິນເດືອນ, ເງິນເບີກ / ຮັບຄືນ) */

/** "ຊື່ຜູ້ໃຊ້ · 04/12/2026 10:30" */
export const byWhen = (name: string | null | undefined, at: string | null | undefined) =>
  [name, at ? moment(at).format('DD/MM/YYYY HH:mm') : ''].filter(Boolean).join(' · ') || '—';

/** ສ່ວນໜຶ່ງຂອງໜ້າ: ໄອຄອນ + ຫົວຂໍ້ + ຈຳນວນ, ເຄື່ອງມືທາງຂວາ (ເຊັ່ນ ເລືອກປີ) */
export const DeskSection = ({ icon, title, count, tools, children }: {
  icon: string;
  title: string;
  /** ຈຳນວນທີ່ລໍຖ້າ (ສີແດງ) — 0 = ບໍ່ສະແດງ */
  count?: number;
  tools?: ReactNode;
  children: ReactNode;
}) => (
  <section className="acc-desk-section">
    <header>
      <h4><i className={`fa-solid ${icon}`} /> {title}{!!count && <em>{count}</em>}</h4>
      {tools}
    </header>
    {children}
  </section>
);

export const DeskEmpty = ({ text }: { text: string }) => (
  <p className="acc-desk-empty"><i className="fa-solid fa-circle-check" /> {text}</p>
);

/** ວຽກໜຶ່ງທີ່ລໍຖ້າບັນຊີ: ໄອຄອນ, ແມ່ນຫຍັງ, ໃຜສົ່ງມາ, ຈຳນວນເງິນ ແລະ ປຸ່ມ */
export const DeskItem = ({ tone, icon, title, detail, by, label, amount, children }: {
  tone: 'violet' | 'gold' | 'emerald';
  icon: string;
  title: ReactNode;
  detail: ReactNode;
  by: ReactNode;
  /** ປ້າຍເທິງຈຳນວນເງິນ */
  label: string;
  amount: string;
  children: ReactNode;
}) => (
  <li>
    <span className={`acc-desk-item-icon is-${tone}`}><i className={`fa-solid ${icon}`} /></span>
    <span className="acc-desk-item-text">
      <b>{title}</b>
      <small>{detail}</small>
      <small className="acc-desk-by">{by}</small>
    </span>
    <span className="acc-desk-amount"><small>{label}</small><b>₭ {amount}</b></span>
    <span className="acc-desk-actions">{children}</span>
  </li>
);
