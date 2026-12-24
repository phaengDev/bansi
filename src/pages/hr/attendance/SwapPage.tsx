import { useState } from 'react';
import { Input, Loader } from 'rsuite';
import moment from 'moment';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { refreshHrPending } from '../hrPending';
import { useT } from '../../../context/LanguageContext';
import { fullName } from '../hrApi';
import { HrAvatar } from '../hrKit';
import { useBranchView, type BranchView } from '../branch/branchKit';
import { dayLabel, usePostData } from './attendanceApi';
import { ChainStatusCell, REQ_PENDING, type ChainPerson, type ShiftSwapRequest, type SwapShift } from './requestKit';
import { useHrFeatures } from '../../account/accountSettings';
import { ShiftChip, shiftTimeText } from './shiftKit';
import { SearchBox, SettingModal, YearStepper } from '../../account/setting/settingKit';

type SwapData = {
  year: string;
  data: ShiftSwapRequest[];
  summary: { pending: number; approved: number; rejected: number; cancelled: number };
};

/** ກະ (ປ້າຍສີ + ເວລາ) — null = ມື້ພັກ */
const ShiftText = ({ shift }: { shift: SwapShift | null }) => {
  const t = useT();
  if (!shift) return <span className="swp-shift is-off"><i className="fa-solid fa-mug-hot" /> {t('swpDayOff')}</span>;
  return (
    <span className="swp-shift" title={shift.name}>
      <ShiftChip shift={shift} />
      <small>{shiftTimeText(shift)}</small>
    </span>
  );
};

/** ຄົນ + ກະເດີມ → ກະໃໝ່ (ຫຼັງອະນຸມັດ) */
const SwapSide = ({ person, from, to, tag, lineOf }: { person: ChainPerson | null; from: SwapShift | null; to: SwapShift | null; tag: string; lineOf: BranchView['lineOf'] }) => {
  const t = useT();
  return (
    <div className="swp-side">
      <span className="hr-person">
        <HrAvatar url={person?.profile_url} name={person?.first_name} />
        <span>
          <b>{fullName(person) || '—'}</b>
          <small className="acc-gl-ref">{t(tag)} · {lineOf(person)}</small>
        </span>
      </span>
      <span className="swp-move">
        <ShiftText shift={from} />
        <i className="fa-solid fa-arrow-right" />
        <ShiftText shift={to} />
      </span>
    </div>
  );
};

/** ອະນຸມັດ (ຕາຕະລາງກະຂອງທັງສອງປ່ຽນ) ຫຼື ປະຕິເສດ + ໝາຍເຫດ */
const ReviewModal = ({ row, mode, lineOf, onClose, onSaved }: {
  row: ShiftSwapRequest;
  mode: 'approve' | 'reject';
  lineOf: BranchView['lineOf'];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const approve = mode === 'approve';
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    try {
      setSaving(true);
      const res = await putApi(`/swap/${approve ? 'approve' : 'reject'}/${btoa(String(row._uuid))}`, { note: note.trim() });
      Notific.success(res.data?.message ?? 'saveSuccessDone');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal
      title={t(approve ? 'leaveApprove' : 'leaveReject')}
      hint={t(approve ? 'swpApproveHint' : 'swpRejectHint')}
      icon={approve ? 'fa-circle-check' : 'fa-circle-xmark'}
      saving={saving}
      onClose={onClose}
      onSubmit={submit}
      className={`lv-review-modal swp-review${approve ? '' : ' is-reject'}`}
      submit={{ label: t(approve ? 'leaveApprove' : 'leaveReject'), icon: approve ? 'fa-check' : 'fa-xmark', danger: !approve }}
    >
      <div className="lv-review">
        <div className="lv-review-facts">
          <span>
            <i className="fa-regular fa-calendar" />
            <small>{t('date')}</small>
            <b>{dayLabel(row.work_date)}</b>
          </span>
        </div>
        <div className="swp-pair">
          <SwapSide person={row.employee} from={row.my_shift} to={row.partner_shift} tag="swpRequester" lineOf={lineOf} />
          <SwapSide person={row.partner} from={row.partner_shift} to={row.my_shift} tag="swpPartner" lineOf={lineOf} />
        </div>
        <div className="lv-review-reason">
          <small><i className="fa-solid fa-quote-left" /> {t('leaveReason')}</small>
          <p>{row.reason || '—'}</p>
        </div>
        <div className="lv-review-field">
          <label>{t('leaveReviewNote')}</label>
          <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={255} placeholder={t('leaveReviewNotePlaceholder')} />
        </div>
      </div>
    </SettingModal>
  );
};

/**
 * ຄຳຂໍແລກກະ ຈາກ app — ພະນັກງານແລກກະກັບເພື່ອນ (ມື້ດຽວກັນ, ສາຂາດຽວກັນ) ຫຼື ໃຫ້ເພື່ອນທີ່ພັກມາແທນ →
 * ເພື່ອນຕອບຮັບ → ຫົວໜ້າທີມ → HR. ອະນຸມັດ = ຕາຕະລາງກະຂອງທັງສອງປ່ຽນເອງ (ສະເພາະບໍລິສັດທີ່ໃຊ້ກະ)
 */
const SwapPage = () => {
  const t = useT();
  const branchesOn = useHrFeatures().branches;
  const [year, setYear] = useState(moment().year());
  const [status, setStatus] = useState(REQ_PENDING);
  const [keyword, setKeyword] = useState('');
  const [reviewing, setReviewing] = useState<{ row: ShiftSwapRequest; mode: 'approve' | 'reject' } | null>(null);
  const branches = useBranchView();
  const { data, loading, reload: reloadList } = usePostData<SwapData>('/swap/fetch', { year, status, ...branches.body });
  const reload = () => {
    reloadList();
    refreshHrPending();
  };

  const rows = data?.data ?? [];
  const summary = data?.summary ?? { pending: 0, approved: 0, rejected: 0, cancelled: 0 };
  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((r) => !q || [r.employee, r.partner].some((p) => `${p?.emp_code ?? ''} ${fullName(p)}`.toLowerCase().includes(q))
    || r.reason.toLowerCase().includes(q));
  const tabs = [
    { key: REQ_PENDING, label: 'leaveStatusPending', value: summary.pending },
    { key: 2, label: 'leaveStatusApproved', value: summary.approved },
    { key: 3, label: 'leaveStatusRejected', value: summary.rejected },
    { key: 4, label: 'leaveStatusCancelled', value: summary.cancelled },
    { key: 0, label: 'all', value: summary.pending + summary.approved + summary.rejected + summary.cancelled },
  ];

  return (
    <div className="acc-rp att-page">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <div className="att-nav">
            <YearStepper year={year} onChange={setYear} max={moment().year() + 1} />
          </div>
          <div className="acc-rp-actions">
            <button type="button" className="acc-rp-btn" onClick={reload} disabled={loading}><i className="fa-solid fa-rotate-right" /></button>
          </div>
        </div>
      </div>
      <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t('swpNote')}{branchesOn && ` ${t('swpNoteBranch')}`}</p>

      {!data ? (
        <div className="text-center py-5">
          {loading ? <Loader size="md" content={t('loadingDots')} vertical /> : <p className="acc-gl-ref">{t('noData')}</p>}
        </div>
      ) : (
        <div className={`acc-rp-body${loading ? ' is-refreshing' : ''}`}>
          <div className="att-toolbar">
            <div className="acc-type-segment" role="tablist">
              {tabs.map((tab) => (
                <button key={tab.key} type="button" role="tab" aria-selected={status === tab.key} className={status === tab.key ? 'is-active' : ''} onClick={() => setStatus(tab.key)}>
                  {t(tab.label)} <em>{tab.value}</em>
                </button>
              ))}
            </div>
            <div className="att-toolbar-tools">
              {branches.filter}
              <SearchBox value={keyword} onChange={setKeyword} placeholder={t('search')} />
            </div>
          </div>

          {!shown.length ? (
            <div className="acc-class-empty"><i className="fa-solid fa-people-arrows" /><p>{t('noData')}</p></div>
          ) : (
            <div className="acc-gl-group">
              <div className="acc-rp-scroll">
                <table className="acc-gl-table hr-table att-table swp-table">
                  <thead>
                    <tr>
                      <th>{t('date')}</th>
                      <th>{t('swpWho')}</th>
                      <th>{t('leaveReason')}</th>
                      <th>{t('status')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r._uuid}>
                        <td>
                          <b>{dayLabel(r.work_date)}</b>
                          <small className="acc-gl-ref d-block">{t('leaveRequestedAt')} {moment(r.createdAt).format('DD/MM/YYYY HH:mm')}</small>
                        </td>
                        <td>
                          <SwapSide person={r.employee} from={r.my_shift} to={r.partner_shift} tag="swpRequester" lineOf={branches.lineOf} />
                          <SwapSide person={r.partner} from={r.partner_shift} to={r.my_shift} tag="swpPartner" lineOf={branches.lineOf} />
                        </td>
                        <td className="att-note">{r.reason}</td>
                        <td><ChainStatusCell row={r} /></td>
                        <td className="lv-actions">
                          {r.stage === 'hr' && canEdit && (
                            <>
                              <button type="button" className="lv-act is-approve" onClick={() => setReviewing({ row: r, mode: 'approve' })}>
                                <i className="fa-solid fa-check" /> {t('leaveApprove')}
                              </button>
                              <button type="button" className="lv-act is-reject" title={t('leaveReject')} onClick={() => setReviewing({ row: r, mode: 'reject' })}>
                                <i className="fa-solid fa-xmark" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {reviewing && <ReviewModal row={reviewing.row} mode={reviewing.mode} lineOf={branches.lineOf} onClose={() => setReviewing(null)} onSaved={reload} />}
    </div>
  );
};

export default SwapPage;
