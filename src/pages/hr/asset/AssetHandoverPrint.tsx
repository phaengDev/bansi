import { useRef } from 'react';
import { Button, Modal } from 'rsuite';
import moment from 'moment';
import { printElementByFrame } from '../../../utils/Print';
import { useT } from '../../../context/LanguageContext';
import { useCompany } from '../../account/companyStore';
import { ConditionBadge, day } from './assetKit';
import { categoryMeta, type AssetIssue } from './assetApi';

/** ພິມສະເພາະໃບ — A5 ຕັ້ງ (ຮູບແບບດຽວກັບໃບລາພັກ .lv-paper) */
const PRINT_CSS = `
  @page { size: A5 portrait; margin: 8mm; }
  html, body { background: #fff !important; margin: 0; }
  .lv-paper { box-shadow: none !important; border: 0 !important; margin: 0 !important; padding: 0 !important; max-width: none !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

/** ເລກທີ — AS-000123 (ການເບີກທຳອິດຂອງໃບ) */
export const handoverNo = (issue: Pick<AssetIssue, '_uuid'>) => `AS-${String(issue._uuid).padStart(6, '0')}`;

/**
 * ໃບມອບ-ຮັບຊັບສິນ (mode issue) ຫຼື ໃບຮັບຄືນຊັບສິນ (mode return) ໃຫ້ພະນັກງານເຊັນ — ບໍລິສັດ, ເລກທີ, ຂໍ້ມູນພະນັກງານ,
 * ຕາຕະລາງຊັບສິນ (1 ຄົນ ຫຼາຍລາຍການໄດ້), ຄຳໝັ້ນສັນຍາ ແລະ ບ່ອນເຊັນ: ຜູ້ຮັບ / ຜູ້ສົ່ງຄືນ, ຜູ້ມອບ / ຜູ້ຮັບຄືນ (HR), ຫົວໜ້າ.
 * ພິມໄດ້ເມື່ອບໍລິສັດເປີດ "ພິມໃບມອບ-ຮັບຊັບສິນ" (ຕັ້ງຄ່າ)
 */
const AssetHandoverPrint = ({ issues, mode = 'issue', onClose }: { issues: AssetIssue[]; mode?: 'issue' | 'return'; onClose: () => void }) => {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const company = useCompany();
  const first = issues[0];
  const employee = first?.employee ?? null;
  const address = [company?.village, company?.district?.district_name, company?.district?.province?.province_name].filter(Boolean).join(', ');
  const back = mode === 'return';
  const blankDate = `${t('lvPaperDate')} ...... / ...... / ............`;
  const title = t(back ? 'astPaperReturn' : 'astPaperIssue');
  const date = back ? first?.returned_date : issues.map((i) => i.issued_date).sort().pop();

  return (
    <Modal open onClose={onClose} size="sm" className="lv-paper-modal">
      <Modal.Header><Modal.Title>{title} {first ? handoverNo(first) : ''}</Modal.Title></Modal.Header>
      <Modal.Body>
        <div ref={ref} className="lv-paper ast-paper">
          <header className="lv-paper-head">
            {company?.logo_url && <img src={company.logo_url} alt="" />}
            <div>
              <b>{company?.name_la ?? ''}</b>
              {company?.name_en && <em>{company.name_en}</em>}
              <small>{[address, company?.phone1, company?.phone2].filter(Boolean).join(' · ')}</small>
            </div>
          </header>
          <div className="lv-paper-title">
            <h2>{title}</h2>
            <span>{back ? 'ASSET RETURN FORM' : 'ASSET HANDOVER FORM'}</span>
          </div>
          <div className="lv-paper-no">
            <span>{t('lvPaperNo')} <b>{first ? handoverNo(first) : '—'}</b></span>
            <span>{t(back ? 'astReturnedDate' : 'astIssuedDate')} <b>{day(date)}</b></span>
          </div>

          <h3>{t(back ? 'astPaperFrom' : 'astPaperTo')}</h3>
          <dl className="lv-paper-facts is-two">
            <div><dt>{t('lvPaperName')}</dt><dd><b>{employee?.name || '—'}</b></dd></div>
            <div><dt>{t('lvPaperCode')}</dt><dd>{employee?.emp_code ?? '—'}</dd></div>
            <div><dt>{t('hrDepartment')}</dt><dd>{employee?.department ?? '—'}</dd></div>
            <div><dt>{t('hrPosition')}</dt><dd>{employee?.position ?? '—'}</dd></div>
          </dl>

          <h3>{t('astPaperItems')}</h3>
          <table className="ast-paper-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{t('astItem')}</th>
                <th>{t('astSerial')}</th>
                <th className="is-num">{t('astQty')}</th>
                <th>{t(back ? 'astCondition' : 'astPaperState')}</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue, index) => (
                <tr key={issue._uuid}>
                  <td>{index + 1}</td>
                  <td>
                    <b>{issue.item?.name ?? '—'}</b>
                    <small>{[issue.item?.code, issue.item && categoryMeta(issue.item, t).label].filter(Boolean).join(' · ')}</small>
                  </td>
                  <td>{issue.item?.serial_no ?? '—'}</td>
                  <td className="is-num">{issue.qty} {issue.item?.unit ?? ''}</td>
                  <td>{back ? <ConditionBadge condition={issue.return_condition} /> : (issue.issue_note || t('astPaperGood'))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {back && first?.return_note && <p className="ast-paper-note">{first.return_note}</p>}

          <p className="ast-paper-pledge">{t(back ? 'astPledgeReturn' : 'astPledgeIssue')}</p>

          <div className="lv-paper-signs">
            <div>
              <small>{t(back ? 'astSignReturner' : 'astSignReceiver')}</small>
              <span />
              <b>({employee?.name || '...................................'})</b>
              <em>{blankDate}</em>
            </div>
            <div>
              <small>{t(back ? 'astSignHrBack' : 'astSignGiver')}</small>
              <span />
              <b>(...................................)</b>
              <em>{blankDate}</em>
            </div>
            <div>
              <small>{t('lvPaperSignLead')}</small>
              <span />
              <b>(...................................)</b>
              <em>{blankDate}</em>
            </div>
          </div>
          <small className="lv-paper-foot">{t('crPrintedAt')} {moment().format('DD/MM/YYYY HH:mm')} · {localStorage.getItem('user_name') ?? ''}</small>
        </div>
      </Modal.Body>
      <Modal.Footer>
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
        <Button appearance="primary" className="acc-book-btn is-save" onClick={() => ref.current && printElementByFrame(ref.current, PRINT_CSS)}>
          <i className="fa-solid fa-print" /> {t('print')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default AssetHandoverPrint;
