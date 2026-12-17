import { useRef, type ReactNode } from 'react';
import moment from 'moment';
import { printElementByFrame } from '../../../utils/Print';
import { useT } from '../../../context/LanguageContext';
import { useCompany } from '../../hr/payroll/payrollApi';
import { useAccountSetting } from '../accountSettings';
import { NationalHeader, companyAddressOf, companyPlaceOf, officialDate } from '../../../components/Elements/OfficialDoc';

/** ພິມສະເພາະໃບ — A4 ຕັ້ງ, ເຊື່ອງປຸ່ມ (.no-print), ເລກໜ້າລຸ່ມກາງ */
export const PRINT_CSS = `
  @page { size: A4 portrait; margin: 14mm 14mm 16mm; @bottom-center { content: counter(page) " / " counter(pages); font-size: 9pt; color: #555; } }
  html, body { background: #fff !important; margin: 0; }
  .no-print { display: none !important; }
  .acc-fs-doc { border: 0 !important; box-shadow: none !important; padding: 0 !important; border-radius: 0 !important; }
  .acc-rp-scroll { overflow: visible !important; }
  .acc-fs-table { min-width: 0 !important; font-size: 11px !important; }
  .acc-fs-table col { width: auto !important; }
  .acc-fs-share-bar { display: none !important; }
  .acc-fs-signs { break-inside: avoid; }
  .acc-fs-pack-item + .acc-fs-pack-item, .acc-fs-letter + .acc-fs-pack-item { break-before: page; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

/** ເສັ້ນໃຫ້ຂຽນຊື່ເອງ (ຍັງບໍ່ໄດ້ຕັ້ງຊື່ຢູ່ ຕັ້ງຄ່າບັນຊີ) */
const BLANK_NAME = '........................................';

/**
 * ບ່ອນເຊັນທ້າຍເອກະສານ (ກົດໝາຍບັນຊີ ມາດຕາ 20: ຫົວໜ້າບັນຊີ ຢັ້ງຢືນ ແລະ ຜູ້ບໍລິຫານ ເຊັນ) — ບ່ອນອອກ + ວັນທີ ("ນະຄອນຫຼວງວຽງຈັນ, ວັນທີ ..."),
 * ຜູ້ສ້າງ = ຜູ້ໃຊ້ທີ່ພິມ, ຊື່ຫົວໜ້າບັນຊີ / ຜູ້ອຳນວຍການ ຈາກ ຕັ້ງຄ່າບັນຊີ → ຕັ້ງຄ່າທົ່ວໄປ (ຫວ່າງ = ເສັ້ນໃຫ້ຂຽນຊື່ເອງ);
 * ຜູ້ອຳນວຍການ ຢູ່ຂວາສຸດ ພ້ອມບ່ອນປະທັບກາ
 */
export const SignatureBlock = () => {
  const t = useT();
  const setting = useAccountSetting();
  const company = useCompany();
  const place = companyPlaceOf(company);
  const signers = [
    { role: t('fsSignPreparer'), name: localStorage.getItem('user_name'), hint: t('fsSignHint') },
    { role: t('fsSignChiefAccountant'), name: setting.chief_accountant, hint: t('fsSignHint') },
    { role: t('fsSignDirector'), name: setting.director, hint: t('fsSignSealHint') },
  ];
  return (
    <div className="acc-fs-signs">
      <p>{place ? `${place}, ` : ''}{t('fsSignDate')} {officialDate(moment(), t)}</p>
      <div>
        {signers.map((s) => (
          <span key={s.role}>
            <b>{s.role}</b>
            <small>{s.hint}</small>
            <i aria-hidden="true" />
            <em>{s.name || BLANK_NAME}</em>
          </span>
        ))}
      </div>
    </div>
  );
};

/** ຫົວໜ່ວຍເງິນເປັນຄຳ: LAK = ກີບ */
const unitText = (unit: string, t: (key: string) => string) => (unit.toUpperCase() === 'LAK' ? t('fsUnitKip') : unit);

/**
 * ຫົວເອກະສານທາງການ (ສົ່ງອອກນອກ / ສົ່ງລັດ): ຫົວປະເທດ, ບໍລິສັດ (ໂລໂກ້ + ຊື່ລາວ/ອັງກິດ + ທີ່ຕັ້ງ + ເລກປະຈຳຕົວຜູ້ເສຍອາກອນ + ໂທ),
 * ຊື່ໃບເຄິ່ງກາງ + ຊ່ວງ, ຫົວໜ່ວຍເງິນຢູ່ຂວາ. ໃຊ້ຮ່ວມກັບ ໜັງສືນຳສົ່ງ
 */
export const OfficialDocHead = ({ title, period, unit, actions }: { title: string; period?: string; unit?: string; actions?: ReactNode }) => {
  const t = useT();
  const company = useCompany();
  const setting = useAccountSetting();
  const address = companyAddressOf(company, t);
  const phones = [company?.phone1, company?.phone2].filter(Boolean).join(', ');
  return (
    <>
      <NationalHeader />
      <header className="acc-fs-doc-org">
        <div className="acc-fs-doc-org-id">
          {company?.logo_url && <img className="acc-fs-doc-logo" src={company.logo_url} alt="" />}
          <span>
            <b>{company?.name_la ?? t('accountAppFinancialStatements')}</b>
            {company?.name_en && <em>{company.name_en}</em>}
            {address && <small>{t('ivpAddress')}: {address}</small>}
            <small>{t('acgTaxId')}: {setting.tax_id || BLANK_NAME}</small>
            {phones && <small>{t('ivpPhone')}: {phones}</small>}
          </span>
        </div>
        {actions}
      </header>
      {title && (
        <div className="acc-fs-doc-heading">
          <h3>{title}</h3>
          {period && <em>{period}</em>}
        </div>
      )}
      {/* ໃບລາຍງານມີເສັ້ນເຂັ້ມກ້ອງຫົວສະເໝີ (ບໍ່ມີຫົວໜ່ວຍ = ເສັ້ນຢ່າງດຽວ); ໜັງສືບໍ່ສົ່ງ unit = ບໍ່ມີເສັ້ນ */}
      {unit !== undefined && <p className="acc-fs-doc-unit">{unit ? `${t('fsUnit')} ${unitText(unit, t)}` : null}</p>}
    </>
  );
};

/**
 * ກອບເອກະສານຂອງໃບລາຍງານການເງິນ — ຫົວທາງການ (ຫົວປະເທດ + ບໍລິສັດ + ຊື່ໃບ + ຫົວໜ່ວຍ) ຫຼື ຫົວຫຍໍ້ (ລາຍງານພາຍໃນ),
 * ປຸ່ມ Excel / ພິມ + ເນື້ອໃນ + ໝາຍເຫດ + ບ່ອນເຊັນ. ພິມສະເພາະກອບນີ້ (ບໍ່ລວມຕົວເລກສະຫຼຸບ ແລະ ກຣາຟທີ່ຢູ່ນອກ)
 */
const StatementDoc = ({ title, period, unit, onExcel, note, children, signatures = true, official = true }: {
  title: string;
  period: string;
  unit: string;
  onExcel?: () => void;
  note?: ReactNode;
  children: ReactNode;
  /** false = ບໍ່ມີບ່ອນເຊັນ (ເຊັ່ນ ລາຍງານພາຍໃນ) */
  signatures?: boolean;
  /** false = ລາຍງານພາຍໃນ (ບໍ່ສົ່ງອອກນອກ) — ຫົວຫຍໍ້ ບໍ່ມີຫົວປະເທດ */
  official?: boolean;
}) => {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  const company = useCompany();
  const setting = useAccountSetting();
  const actions = (
    <span className="acc-rp-actions no-print">
      {onExcel && (
        <button type="button" className="acc-rp-btn" onClick={onExcel}>
          <i className="fa-solid fa-file-excel" /> Excel
        </button>
      )}
      <button type="button" className="acc-rp-btn" onClick={() => ref.current && printElementByFrame(ref.current, PRINT_CSS)}>
        <i className="fa-solid fa-print" /> {t('incomePrintOnly')}
      </button>
    </span>
  );
  return (
    <article ref={ref} className={`acc-fs-doc${official ? ' is-official' : ''}`}>
      {official ? (
        <OfficialDocHead title={title} period={period} unit={unit} actions={actions} />
      ) : (
        <header className="acc-fs-doc-head">
          {company?.logo_url && <img className="acc-fs-doc-logo" src={company.logo_url} alt="" />}
          <span className="acc-fs-doc-title">
            <small>
              {company?.name_la ?? t('accountAppFinancialStatements')}
              {setting.tax_id && <> · {t('acgTaxIdShort')} {setting.tax_id}</>}
            </small>
            <h3>{title}</h3>
            <em>{period}{unit ? ` · ${t('fsUnit')} ${unit}` : ''}</em>
          </span>
          {actions}
        </header>
      )}
      {children}
      {note && <footer className="acc-fs-note">{note}</footer>}
      {signatures && <SignatureBlock />}
    </article>
  );
};

export default StatementDoc;
