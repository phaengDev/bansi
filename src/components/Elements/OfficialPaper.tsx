import { useRef, type ReactNode } from 'react';
import { Button, Modal } from 'rsuite';
import moment from 'moment';
import { printElementByFrame } from '../../utils/Print';
import { useT } from '../../context/LanguageContext';
import { useCompany } from '../../pages/account/companyStore';
import { NationalHeader, companyAddressOf, companyPlaceOf, officialDate } from './OfficialDoc';

/** A4 ຕັ້ງ; ແຖວຕາຕະລາງ ແລະ ບ່ອນເຊັນ ບໍ່ຂາດກາງໜ້າ; pageLabel = ເລກທີເອກະສານ + ໜ້າ 1/2 ຢູ່ລຸ່ມຂວາທຸກໜ້າ */
const printCss = (pageLabel?: string) => `
  @page { size: A4 portrait; margin: 14mm 14mm 16mm; ${pageLabel ? `@bottom-right { content: "${pageLabel} · " counter(page) "/" counter(pages); color: #5b6a76; font-size: 9px; }` : ''} }
  html, body { background: #fff !important; margin: 0; }
  .doc-paper { box-shadow: none !important; border: 0 !important; margin: 0 !important; padding: 0 !important; max-width: none !important; font-size: var(--paper-font, 12.5px) !important; line-height: 1.45 !important; }
  .doc-paper td, .doc-paper th { padding: 3px 8px !important; }
  .doc-paper tr, .doc-paper ul li, .doc-paper-end { break-inside: avoid; }
  .doc-paper h3 { break-after: avoid; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

/** ບ່ອນເຊັນ 1 ຄົນ: ໜ້າທີ່, ບ່ອນວ່າງ, (ຊື່) — ບໍ່ຮູ້ຊື່ = ຈຸດໃຫ້ຂຽນ, ວັນທີໃຫ້ຂຽນ */
export const PaperSign = ({ label, hint, name }: { label: string; hint?: string; name?: string | null }) => {
  const t = useT();
  return (
    <div>
      <b>{t(label)}</b>
      {hint && <i>{t(hint)}</i>}
      <span />
      <small>({name || '........................................'})</small>
      <em>{t('lvPaperDate')} ...... / ...... / ............</em>
    </div>
  );
};

/** ທ້າຍໃບ: ໝາຍເຫດ (ຖ້າມີ) — ພິມເມື່ອໃດ, ໂດຍໃຜ */
export const PaperFoot = ({ note }: { note?: string | false }) => {
  const t = useT();
  return (
    <small className="doc-paper-foot">
      {note && `${note} — `}
      {t('crPrintedAt')} {[moment().format('DD/MM/YYYY HH:mm'), localStorage.getItem('user_name')].filter(Boolean).join(' · ')}
    </small>
  );
};

/**
 * ເອກະສານທາງການ A4 ໃຊ້ຮ່ວມ (ບົດບັນທຶກກອງປະຊຸມ, ໃບສະເໜີງົບ): ກ່ອງເບິ່ງກ່ອນພິມ + ປຸ່ມພິມ, ຫົວປະເທດ, ໂລໂກ້ + ຊື່ + ທີ່ຕັ້ງບໍລິສັດ,
 * ເລກທີ + ວັນທີ, ຊື່ເອກະສານ. ເນື້ອໃນ = children (ທ້າຍສຸດໃສ່ .doc-paper-end ທີ່ມີ .doc-paper-signs + PaperFoot)
 */
const OfficialPaper = ({ title, subtitle, tag, number, date, dateLabel, className = '', numbered = false, onClose, children }: {
  title: string;
  subtitle: string;
  /** ປ້າຍໃຕ້ຊື່ ເຊັ່ນ "ສະບັບຮ່າງ" */
  tag?: string | null | false;
  number: string;
  date: string;
  /** "ວັນທີອອກ" — ບໍ່ໃສ່ = "ນະຄອນຫຼວງວຽງຈັນ, ວັນທີ …" */
  dateLabel?: string;
  className?: string;
  /** ພິມເລກທີ + ເລກໜ້າ ຢູ່ລຸ່ມທຸກໜ້າ */
  numbered?: boolean;
  onClose: () => void;
  children: ReactNode;
}) => {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const company = useCompany();
  const place = companyPlaceOf(company);

  return (
    <Modal open onClose={onClose} size="md" className="doc-paper-modal">
      <Modal.Header><Modal.Title>{title} {number}</Modal.Title></Modal.Header>
      <Modal.Body>
        <div ref={ref} className={`doc-paper ${className}`.trim()}>
          <NationalHeader />
          <header className="doc-paper-head">
            <div>
              {company?.logo_url && <img src={company.logo_url} alt="" />}
              <span>
                <b>{company?.name_la ?? ''}</b>
                <small>{companyAddressOf(company, t)}</small>
              </span>
            </div>
            <div>
              <span>{t('lvPaperNo')} <b>{number}</b></span>
              {dateLabel
                ? <span>{dateLabel} <b>{officialDate(date, t)}</b></span>
                : <span>{place ? `${place}, ` : ''}{t('lvPaperDate')} {officialDate(date, t)}</span>}
            </div>
          </header>
          <div className="doc-paper-title">
            <h2>{title}</h2>
            <p>{subtitle}</p>
            {tag && <em>{tag}</em>}
          </div>
          {children}
        </div>
      </Modal.Body>
      <Modal.Footer>
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
        <Button appearance="primary" className="acc-book-btn is-save" onClick={() => ref.current && printElementByFrame(ref.current, printCss(numbered ? number : undefined))}>
          <i className="fa-solid fa-print" /> {t('print')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default OfficialPaper;
