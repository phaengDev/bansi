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
import { MOVEMENT_STATUSES, MV_PENDING, isOpen, kindOf, type Movement } from './movementApi';

const day = (value: string | null | undefined) => (value ? moment(value).format('DD/MM/YYYY') : '—');

/** ປ້າຍສະຖານະ */
export const MovementStatus = ({ status }: { status: number }) => {
  const t = useT();
  const meta = MOVEMENT_STATUSES[status] ?? MOVEMENT_STATUSES[MV_PENDING];
  return <span className={`mv-status ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ປ້າຍປະເພດ */
export const MovementKind = ({ kind }: { kind: number }) => {
  const t = useT();
  const meta = kindOf(kind);
  return <span className={`mv-kind is-k${meta.value}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ຕາຕະລາງສິ່ງທີ່ປ່ຽນ: ຊ່ອງ · ເກົ່າ → ໃໝ່ (ເງິນເດືອນທີ່ບໍ່ມີສິດເບິ່ງ = •••) */
export const MovementChanges = ({ movement }: { movement: Movement }) => {
  const t = useT();
  if (!movement.changes.length) return <p className="mv-nochange">{t('mvRecordOnly')}</p>;
  return (
    <ul className="mv-changes">
      {movement.changes.map((c) => (
        <li key={c.field}>
          <span>{c.label}</span>
          <s>{c.from ?? '•••'}</s>
          <i className="fa-solid fa-arrow-right-long" />
          <b>{c.to ?? '•••'}</b>
        </li>
      ))}
    </ul>
  );
};

/**
 * ບັດການເຄື່ອນໄຫວ 1 ລາຍການ — ໜ້າ ການເຄື່ອນໄຫວພະນັກງານ ແລະ ປະຫວັດໃນລາຍລະອຽດພະນັກງານ.
 * actions: ອະນຸມັດ / ບໍ່ອະນຸມັດ (ຜູ້ມີສິດ, ບໍ່ແມ່ນຂອງຕົນເອງ), ແກ້ໄຂ (ລໍຖ້າອະນຸມັດ), ຍົກເລີກ (ຍັງບໍ່ມີຜົນ)
 */
export const MovementCard = ({ movement: m, canApprove, myEmployeeId, showPerson = true, lineOf, readOnly, onDecide, onEdit, onCancel }: {
  movement: Movement;
  canApprove: boolean;
  myEmployeeId: number | null;
  showPerson?: boolean;
  /** ຂໍ້ຄວາມໃຕ້ຊື່ (ລະຫັດ · ພະແນກ · ສາຂາ) */
  lineOf?: BranchView['lineOf'];
  /** ເບິ່ງຢ່າງດຽວ (ຫົວໜ້າສາຂາ) */
  readOnly?: boolean;
  onDecide: (movement: Movement, approve: boolean) => void;
  onEdit: (movement: Movement) => void;
  onCancel: (movement: Movement) => void;
}) => {
  const t = useT();
  const pending = m.status === MV_PENDING;
  const own = !!myEmployeeId && myEmployeeId === m.employee_id;
  return (
    <article className={`mv-card is-s${m.status}`}>
      <header>
        {showPerson && m.employee && (
          <span className="hr-person">
            <HrAvatar url={m.employee.profile_url} name={m.employee.first_name} />
            <span>
              <b>{fullName(m.employee)}</b>
              <small className="acc-gl-ref">
                {lineOf?.(m.employee)}
              </small>
            </span>
          </span>
        )}
        <MovementKind kind={m.kind} />
        <MovementStatus status={m.status} />
      </header>
      <div className="mv-card-body">
        <div className="mv-effective">
          <small>{t('mvEffectiveDate')}</small>
          <b><i className="fa-regular fa-calendar" /> {day(m.effective_date)}</b>
        </div>
        <MovementChanges movement={m} />
      </div>
      {(m.decision_no || m.reason || m.has_file) && (
        <div className="mv-card-doc">
          {m.decision_no && <span><i className="fa-solid fa-hashtag" /> {m.decision_no}</span>}
          {m.has_file && (
            <button type="button" className="acc-rp-btn" onClick={() => downloadWithAuth(`/movement/file/${btoa(String(m._uuid))}`, m.original_name ?? 'decision')}>
              <i className="fa-solid fa-paperclip" /> {m.original_name ?? t('mvFile')}
            </button>
          )}
          {m.reason && <p>{m.reason}</p>}
        </div>
      )}
      <footer>
        <small>
          {t('mvProposedBy')} {m.created_by ?? '—'} · {moment(m.createdAt).format('DD/MM/YYYY')}
          {m.reviewed_by && <> · {t(m.status === 3 ? 'mvRejectedBy' : 'mvApprovedBy')} {m.reviewed_by}</>}
          {m.review_note && <> · “{m.review_note}”</>}
        </small>
        {!readOnly && <span className="mv-actions">
          {pending && canApprove && !own && (
            <>
              <button type="button" className="acc-rp-btn is-primary" onClick={() => onDecide(m, true)}><i className="fa-solid fa-check" /> {t('leaveApprove')}</button>
              <button type="button" className="acc-rp-btn is-danger" onClick={() => onDecide(m, false)}><i className="fa-solid fa-xmark" /> {t('leaveReject')}</button>
            </>
          )}
          {pending && canEdit && <button type="button" className="acc-rp-btn" onClick={() => onEdit(m)}><i className="fa-solid fa-pen" /> {t('edit')}</button>}
          {isOpen(m) && canEdit && <button type="button" className="acc-rp-btn" onClick={() => onCancel(m)}><i className="fa-solid fa-ban" /> {t('cancel')}</button>}
        </span>}
      </footer>
    </article>
  );
};

/** ອະນຸມັດ / ບໍ່ອະນຸມັດ + ໝາຍເຫດ → PUT /movement/(approve|reject)/:id */
export const MovementDecideModal = ({ movement, approve, onClose, onDone }: {
  movement: Movement;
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
      await putApi(`/movement/${approve ? 'approve' : 'reject'}/${btoa(String(movement._uuid))}`, { note: note.trim() });
      Notific.success('saveSuccessDone');
      onDone();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  const future = movement.effective_date > moment().format('YYYY-MM-DD');
  return (
    <SettingModal title={`${t(approve ? 'leaveApprove' : 'leaveReject')} · ${t(kindOf(movement.kind).label)}`}
      hint={movement.employee ? `${movement.employee.emp_code} ${fullName(movement.employee)}` : undefined}
      icon={approve ? 'fa-check' : 'fa-xmark'} saving={saving} onClose={onClose} onSubmit={submit} compact
      submit={{ label: t(approve ? 'leaveApprove' : 'leaveReject'), icon: approve ? 'fa-check' : 'fa-xmark', danger: !approve }}
    >
      <div className="mv-decide">
        <MovementChanges movement={movement} />
        {approve && (
          <p className="hr-note">
            <i className="fa-solid fa-circle-info" /> {t(future ? 'mvApproveFuture' : 'mvApproveNow').replace('{date}', day(movement.effective_date))}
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
