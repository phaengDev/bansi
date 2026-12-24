import { useState } from 'react';
import { Form, Input } from 'rsuite';
import moment from 'moment';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { SettingModal } from '../../account/setting/settingKit';
import { HrAvatar } from '../hrKit';
import type { BranchView } from '../branch/branchKit';
import { downloadWithAuth, fullName } from '../hrApi';
import { payMoney } from '../payroll/payrollApi';
import { periodLabel } from '../attendance/attendanceApi';
import { RESIGN_STATUSES, RS_PENDING, isOpenResign, resignKindOf, type Resignation } from './resignApi';

const day = (value: string | null | undefined) => (value ? moment(value).format('DD/MM/YYYY') : '—');

/** ປ້າຍສະຖານະ */
export const ResignStatus = ({ status }: { status: number }) => {
  const t = useT();
  const meta = RESIGN_STATUSES[status] ?? RESIGN_STATUSES[RS_PENDING];
  return <span className={`mv-status ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ປ້າຍເຫດຜົນ (ບໍລິສັດເລີກຈ້າງ = ສີແດງ) */
export const ResignKind = ({ kind }: { kind: number }) => {
  const t = useT();
  const meta = resignKindOf(kind);
  return <span className={`mv-kind rsn-kind${meta.company ? ' is-company' : ''}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ສະຫຼຸບເງິນທີ່ຈະໄດ້ຕອນອອກ (ເງິນຊົດເຊີຍ, ມື້ລາຈ່າຍຄືນ, ເງິນເດືອນງວດທີ່ເຂົ້າ) — ບໍ່ມີສິດເງິນເດືອນ = ••• */
export const ResignSettlement = ({ r }: { r: Resignation }) => {
  const t = useT();
  const amount = r.severance_amount;
  return (
    <ul className="mv-changes rsn-settle">
      <li>
        <span>{t('rsSeverance')}</span>
        <b className={amount ? 'is-money' : 'is-none'}>
          {amount === null ? '•••' : amount ? payMoney(amount, r.currency) : t('rsNoSeverance')}
        </b>
        <small>
          {r.severance_manual ? t('rsManual') : `${r.severance_rate}% × ${r.severance_months} ${t('rsMonths')}`}
        </small>
      </li>
      <li>
        <span>{t('rsLeavePayout')}</span>
        <b>{r.leave_manual ? `${r.leave_days} ${t('payDays')}` : t('rsLeaveAuto')}</b>
        <small>{r.leave_manual ? t('rsManual') : r.leave_days ? `≈ ${r.leave_days} ${t('payDays')}` : ''}</small>
      </li>
      <li>
        <span>{t('rsPayInto')}</span>
        <b>{t('accountAppPayroll')} {periodLabel(r.pay_period)}</b>
        <small />
      </li>
    </ul>
  );
};

/**
 * ບັດການລາອອກ 1 ລາຍການ — ອະນຸມັດ / ບໍ່ອະນຸມັດ (ຜູ້ມີສິດ, ບໍ່ແມ່ນຂອງຕົນເອງ), ແກ້ໄຂ + ຍົກເລີກ (ຍັງບໍ່ຈົບ;
 * ອະນຸມັດແລ້ວ = ສະເພາະຜູ້ມີສິດອະນຸມັດ — backend ກວດ)
 */
export const ResignCard = ({ item: r, canApprove, myEmployeeId, showPerson = true, lineOf, onDecide, onEdit, onCancel }: {
  item: Resignation;
  canApprove: boolean;
  myEmployeeId: number | null;
  showPerson?: boolean;
  /** ຂໍ້ຄວາມໃຕ້ຊື່ (ລະຫັດ · ພະແນກ · ສາຂາ) */
  lineOf?: BranchView['lineOf'];
  onDecide: (item: Resignation, approve: boolean) => void;
  onEdit: (item: Resignation) => void;
  onCancel: (item: Resignation) => void;
}) => {
  const t = useT();
  const pending = r.status === RS_PENDING;
  const own = !!myEmployeeId && myEmployeeId === r.employee_id;
  const mayChange = isOpenResign(r) && canEdit && (pending || canApprove);
  return (
    <article className={`mv-card rsn-card is-s${r.status}`}>
      <header>
        {showPerson && r.employee && (
          <span className="hr-person">
            <HrAvatar url={r.employee.profile_url} name={r.employee.first_name} />
            <span>
              <b>{fullName(r.employee)}</b>
              <small className="acc-gl-ref">
                {lineOf?.(r.employee)}
              </small>
            </span>
          </span>
        )}
        <ResignKind kind={r.kind} />
        <ResignStatus status={r.status} />
      </header>
      <div className="mv-card-body">
        <div className="mv-effective rsn-lastday">
          <small>{t('rsLastDay')}</small>
          <b><i className="fa-regular fa-calendar-xmark" /> {day(r.last_day)}</b>
          {r.source === 1 && <em><i className="fa-solid fa-mobile-screen" /> {t('rsFromApp')}</em>}
        </div>
        <ResignSettlement r={r} />
      </div>
      {!!r.assets_held && r.status !== 3 && r.status !== 4 && (
        <p className="hr-note is-warn rsn-assets">
          <i className="fa-solid fa-laptop" /> {t('rsAssetsHeld').replace('{n}', String(r.assets_held))}
        </p>
      )}
      {(r.reason || r.has_file) && (
        <div className="mv-card-doc">
          {r.has_file && (
            <button type="button" className="acc-rp-btn" onClick={() => downloadWithAuth(`/resignation/file/${btoa(String(r._uuid))}`, r.original_name ?? 'resignation')}>
              <i className="fa-solid fa-paperclip" /> {r.original_name ?? t('rsFile')}
            </button>
          )}
          {r.reason && <p>{r.reason}</p>}
        </div>
      )}
      <footer>
        <small>
          {r.source === 1 ? t('rsRequestedOn') : `${t('rsRecordedBy')} ${r.created_by ?? '—'} ·`} {day(r.notice_date ?? r.createdAt)}
          {r.reviewed_by && <> · {t(r.status === 3 ? 'mvRejectedBy' : 'mvApprovedBy')} {r.reviewed_by}</>}
          {r.review_note && <> · “{r.review_note}”</>}
        </small>
        <span className="mv-actions">
          {pending && canApprove && !own && (
            <>
              <button type="button" className="acc-rp-btn is-primary" onClick={() => onDecide(r, true)}><i className="fa-solid fa-check" /> {t('leaveApprove')}</button>
              <button type="button" className="acc-rp-btn is-danger" onClick={() => onDecide(r, false)}><i className="fa-solid fa-xmark" /> {t('leaveReject')}</button>
            </>
          )}
          {mayChange && <button type="button" className="acc-rp-btn" onClick={() => onEdit(r)}><i className="fa-solid fa-pen" /> {t('edit')}</button>}
          {mayChange && <button type="button" className="acc-rp-btn" onClick={() => onCancel(r)}><i className="fa-solid fa-ban" /> {t('cancel')}</button>}
        </span>
      </footer>
    </article>
  );
};

/** ອະນຸມັດ / ບໍ່ອະນຸມັດ + ໝາຍເຫດ → PUT /resignation/(approve|reject)/:id */
export const ResignDecideModal = ({ item, approve, onClose, onDone }: {
  item: Resignation;
  approve: boolean;
  onClose: () => void;
  onDone: () => void;
}) => {
  const t = useT();
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    try {
      setSaving(true);
      await putApi(`/resignation/${approve ? 'approve' : 'reject'}/${btoa(String(item._uuid))}`, { note: note.trim() });
      Notific.success('saveSuccessDone');
      onDone();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  const past = item.last_day < moment().format('YYYY-MM-DD');
  return (
    <SettingModal title={`${t(approve ? 'leaveApprove' : 'leaveReject')} · ${t(resignKindOf(item.kind).label)}`}
      hint={item.employee ? `${item.employee.emp_code} ${fullName(item.employee)}` : undefined}
      icon={approve ? 'fa-check' : 'fa-xmark'} saving={saving} onClose={onClose} onSubmit={submit} compact
      submit={{ label: t(approve ? 'leaveApprove' : 'leaveReject'), icon: approve ? 'fa-check' : 'fa-xmark', danger: !approve }}
    >
      <div className="mv-decide">
        <ResignSettlement r={item} />
        {approve && (
          <p className="hr-note">
            <i className="fa-solid fa-circle-info" /> {t(past ? 'rsApproveNow' : 'rsApproveFuture').replace('{date}', day(item.last_day))}
          </p>
        )}
        <Form fluid>
          <Form.Group>
            <Form.Label className="form-label">{t('attNote')}</Form.Label>
            <Input as="textarea" rows={2} value={note} onChange={setNote} placeholder={t(approve ? 'mvNoteOptional' : 'mvRejectReason')} />
          </Form.Group>
        </Form>
      </div>
    </SettingModal>
  );
};
