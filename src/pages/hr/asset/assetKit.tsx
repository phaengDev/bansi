import { useState } from 'react';
import { Form, Input, Toggle } from 'rsuite';
import moment from 'moment';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { SettingModal } from '../../account/setting/settingKit';
import { HrAvatar } from '../hrKit';
import { payMoney } from '../payroll/payrollApi';
import { periodLabel } from '../attendance/attendanceApi';
import {
  REQUEST_STATUSES, REQ_PENDING, categoryMeta, conditionOf, idOf, type AssetIssue, type AssetPerson, type AssetRequest, type CategoryRef,
} from './assetApi';

export const day = (value: string | null | undefined) => (value ? moment(value).format('DD/MM/YYYY') : '—');

/** ກ່ອງໄອຄອນຂອງປະເພດ (ສີຕາມປະເພດ) — of = ລາຍການ / ຄຳຂໍ ທີ່ມີ category, category_icon */
export const CategoryIcon = ({ of, size = 'md' }: { of: CategoryRef | null | undefined; size?: 'sm' | 'md' }) => {
  const t = useT();
  const meta = categoryMeta(of, t);
  return <span className={`ast-cat-icon acc-tone is-${meta.tone} is-${size}`}><i className={`fa-solid ${meta.icon}`} /></span>;
};

/** ພະນັກງານ: ຮູບ + ຊື່ + ລະຫັດ · ພະແນກ */
export const AssetPersonLine = ({ person, line, small }: { person: AssetPerson | null; /** ໃຕ້ຊື່ (BranchView.lineOf) — ບໍ່ສົ່ງ = ລະຫັດ · ພະແນກ */ line?: string; small?: boolean }) => {
  if (!person) return <span className="hr-person">—</span>;
  return (
    <span className={`hr-person${small ? ' is-small' : ''}`}>
      <HrAvatar url={person.profile_url} name={person.name} size={small ? 'sm' : 'md'} />
      <span>
        <b>{person.name}</b>
        <small className="acc-gl-ref">{line ?? [person.emp_code, person.department].filter(Boolean).join(' · ')}</small>
      </span>
    </span>
  );
};

/** ປ້າຍສະພາບຕອນຮັບຄືນ */
export const ConditionBadge = ({ condition }: { condition: number | null }) => {
  const t = useT();
  const meta = conditionOf(condition);
  if (!meta) return null;
  return <span className={`ast-cond ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ປ້າຍສະຖານະຄຳຂໍ */
export const RequestStatus = ({ status }: { status: number }) => {
  const t = useT();
  const meta = REQUEST_STATUSES[status] ?? REQUEST_STATUSES[REQ_PENDING];
  return <span className={`mv-status ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ຢືນຢັນຮັບໃນ app ແລ້ວ / ຍັງ */
export const ReceivedBadge = ({ at }: { at: string | null }) => {
  const t = useT();
  return at
    ? <span className="ast-recv is-done" title={moment(at).format('DD/MM/YYYY HH:mm')}><i className="fa-solid fa-mobile-screen" /> {t('astReceived')}</span>
    : <span className="ast-recv"><i className="fa-regular fa-clock" /> {t('astNotReceived')}</span>;
};

/** ເງິນຫັກຂອງການຮັບຄືນ: "₭ 1,500,000 · 12/2026" (ຫັກແລ້ວ = ✓); ບໍ່ມີສິດ = ••• */
export const DeductionText = ({ issue }: { issue: AssetIssue }) => {
  const t = useT();
  if (!issue.has_deduction) return null;
  return (
    <span className={`ast-deduct${issue.deducted ? ' is-done' : ''}`}>
      <i className={`fa-solid ${issue.deducted ? 'fa-circle-check' : 'fa-money-check-dollar'}`} />
      {issue.deduction === null ? '•••' : payMoney(issue.deduction, issue.currency)}
      {issue.deduct_period && <small>{t(issue.deducted ? 'astDeductedIn' : 'astDeductIn')} {periodLabel(issue.deduct_period)}</small>}
    </span>
  );
};

/** ອະນຸມັດ / ບໍ່ອະນຸມັດ ຄຳຂໍເບີກ + ໝາຍເຫດ → PUT /asset/request/(approve|reject)/:id */
export const RequestDecideModal = ({ item, approve, onClose, onDone }: {
  item: AssetRequest;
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
      await putApi(`/asset/request/${approve ? 'approve' : 'reject'}/${idOf(item._uuid)}`, { note: note.trim() });
      Notific.success('saveSuccessDone');
      onDone();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <SettingModal title={`${t(approve ? 'leaveApprove' : 'leaveReject')} · ${item.title}`}
      hint={item.employee ? `${item.employee.emp_code} ${item.employee.name}` : undefined}
      icon={approve ? 'fa-check' : 'fa-xmark'} saving={saving} onClose={onClose} onSubmit={submit} compact
      submit={{ label: t(approve ? 'leaveApprove' : 'leaveReject'), icon: approve ? 'fa-check' : 'fa-xmark', danger: !approve }}
    >
      <div className="mv-decide">
        <div className="ast-req-sum">
          <CategoryIcon of={item} />
          <span>
            <b>{item.title}{item.qty > 1 ? ` × ${item.qty}` : ''}</b>
            <small>{categoryMeta(item, t).label}{item.needed_date ? ` · ${t('astNeededBy')} ${day(item.needed_date)}` : ''}</small>
          </span>
        </div>
        {item.reason && <p className="ast-req-reason">“{item.reason}”</p>}
        {approve && <p className="hr-note"><i className="fa-solid fa-circle-info" /> {t('astApproveNote')}</p>}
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

/** ຕັ້ງຄ່າ: ພິມໃບມອບ-ຮັບຊັບສິນ (A5) ຫຼື ບໍ່ — PUT /asset/setting */
export const AssetSettingModal = ({ value, onClose, onSaved }: { value: boolean; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const [on, setOn] = useState(value);
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    try {
      setSaving(true);
      await putApi('/asset/setting', { handover_form: on ? 1 : 0 });
      Notific.success('saveSuccessDone');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <SettingModal title={t('astSettingTitle')} hint={t('astSettingHint')} icon="fa-sliders" saving={saving} onClose={onClose} onSubmit={submit} compact noFields>
      <label className="ast-setting-row">
        <span className="ast-setting-icon"><i className="fa-solid fa-file-signature" /></span>
        <span>
          <b>{t('astHandoverForm')}</b>
          <small>{t('astHandoverFormHint')}</small>
        </span>
        <Toggle checked={on} onChange={setOn} />
      </label>
    </SettingModal>
  );
};
