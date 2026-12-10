import { useRef } from 'react';
import { Button, Modal } from 'rsuite';
import moment from 'moment';
import { printElementByFrame } from '../../../utils/Print';
import { useT } from '../../../context/LanguageContext';
import { useCompany } from '../../account/companyStore';
import { fullName } from '../hrApi';
import { AFTERNOON_OFF, MORNING_OFF, PAID_LEAVE } from './attendanceApi';
import { LEAVE_FROM_HR, REQUEST_STATUSES, REQ_APPROVED, REQ_PENDING, rangeLabel, typeLabel, type LeaveRequest } from './requestKit';

/** ພິມສະເພາະໃບລາ — A5 ຕັ້ງ */
const PRINT_CSS = `
  @page { size: A5 portrait; margin: 8mm; }
  html, body { background: #fff !important; margin: 0; }
  .lv-paper { box-shadow: none !important; border: 0 !important; margin: 0 !important; padding: 0 !important; max-width: none !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

/** ເລກທີໃບລາ — LV-000123 */
export const leaveNo = (row: Pick<LeaveRequest, '_uuid'>) => `LV-${String(row._uuid).padStart(6, '0')}`;

/**
 * ໃບລາພັກ (ເຈ້ຍ) ໃຫ້ພະນັກງານເຊັນ — ບໍລິສັດ, ເລກທີ, ຂໍ້ມູນພະນັກງານ, ປະເພດ / ຊ່ວງວັນທີ / ຈຳນວນມື້ / ເງິນເດືອນ / ເຫດຜົນ,
 * ສະຖານະ (ອະນຸມັດເມື່ອໃດ) ແລະ ບ່ອນເຊັນ 3 ຄົນ: ຜູ້ຂໍລາ, ຫົວໜ້າ, ຜູ້ອະນຸມັດ (HR)
 */
const LeavePrint = ({ row, onClose }: { row: LeaveRequest; onClose: () => void }) => {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const company = useCompany();
  const employee = row.employee;
  const address = [company?.village, company?.district?.district_name, company?.district?.province?.province_name].filter(Boolean).join(', ');
  const half = row.half_day === MORNING_OFF ? t('halfMorningOff') : row.half_day === AFTERNOON_OFF ? t('halfAfternoonOff') : null;
  const days = row.half_day ? 0.5 : row.days;
  const state = REQUEST_STATUSES[row.status] ?? REQUEST_STATUSES[REQ_PENDING];
  const reviewed = row.status !== REQ_PENDING && row.reviewedAt;
  const blankDate = `${t('lvPaperDate')} ...... / ...... / ............`;

  return (
    <Modal open onClose={onClose} size="sm" className="lv-paper-modal">
      <Modal.Header><Modal.Title>{t('lvPaper')} {leaveNo(row)}</Modal.Title></Modal.Header>
      <Modal.Body>
        <div ref={ref} className="lv-paper">
          <header className="lv-paper-head">
            {company?.logo_url && <img src={company.logo_url} alt="" />}
            <div>
              <b>{company?.name_la ?? ''}</b>
              {company?.name_en && <em>{company.name_en}</em>}
              <small>{[address, company?.phone1, company?.phone2].filter(Boolean).join(' · ')}</small>
            </div>
          </header>
          <div className="lv-paper-title">
            <h2>{t('lvPaper')}</h2>
            <span>LEAVE FORM</span>
          </div>
          <div className="lv-paper-no">
            <span>{t('lvPaperNo')} <b>{leaveNo(row)}</b></span>
            <span>{t('lvPaperWritten')} <b>{moment(row.createdAt).format('DD/MM/YYYY')}</b></span>
          </div>

          <h3>{t('lvPaperWho')}</h3>
          <dl className="lv-paper-facts is-two">
            <div><dt>{t('lvPaperName')}</dt><dd><b>{fullName(employee) || '—'}</b></dd></div>
            <div><dt>{t('lvPaperCode')}</dt><dd>{employee?.emp_code ?? '—'}</dd></div>
            <div><dt>{t('hrDepartment')}</dt><dd>{employee?.department?.depart_name ?? '—'}</dd></div>
            <div><dt>{t('hrPosition')}</dt><dd>{employee?.position?.position_name ?? '—'}</dd></div>
          </dl>

          <h3>{t('lvPaperWhat')}</h3>
          <dl className="lv-paper-facts">
            <div><dt>{t('leaveType')}</dt><dd><b>{typeLabel(row, t).label}</b> · {t(row.leave_type === PAID_LEAVE ? 'leavePaid' : 'leaveUnpaid')}</dd></div>
            <div><dt>{t('leavePeriod')}</dt><dd><b>{rangeLabel(row)}</b>{half ? ` · ${half}` : ''}</dd></div>
            <div><dt>{t('lvPaperDays')}</dt><dd><b>{days}</b> {t('lvPaperWorkdays')}</dd></div>
            <div><dt>{t('leaveReason')}</dt><dd className="lv-paper-reason">{row.reason}</dd></div>
          </dl>

          <p className={`lv-paper-state ${state.tone}`}>
            <i className={`fa-solid ${state.icon}`} /> {t(state.label)}
            {reviewed && ` · ${moment(row.reviewedAt).format('DD/MM/YYYY')}`}
            {row.status === REQ_APPROVED && row.source === LEAVE_FROM_HR && <em> · {t('lvByHr')}</em>}
            {row.review_note && <small>{row.review_note}</small>}
          </p>

          <div className="lv-paper-signs">
            <div>
              <small>{t('lvPaperSignEmployee')}</small>
              <span />
              <b>({fullName(employee) || '...................................'})</b>
              <em>{blankDate}</em>
            </div>
            <div>
              <small>{t('lvPaperSignLead')}</small>
              <span />
              <b>(...................................)</b>
              <em>{blankDate}</em>
            </div>
            <div>
              <small>{t('lvPaperSignHr')}</small>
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

export default LeavePrint;
