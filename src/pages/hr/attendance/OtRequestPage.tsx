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
import { useBranchView } from '../branch/branchKit';
import { OT_KINDS, dayLabel, hoursText, usePostData } from './attendanceApi';
import { KindPill, TimeField } from './attendanceKit';
import { ChainStatusCell, OT_BEFORE, OT_TIMINGS, REQ_PENDING, type OtRequest } from './requestKit';
import { SearchBox, SettingModal, YearStepper } from '../../account/setting/settingKit';

type OtRequestData = {
  year: string;
  data: OtRequest[];
  summary: { pending: number; approved: number; rejected: number; cancelled: number };
};

/** ນາທີ "HH:mm" → ຊົ່ວໂມງ (ເລີກ ≤ ເລີ່ມ = ຂ້າມທ່ຽງຄືນ) — ຄືກັບ backend */
const hoursOf = (start: string | null, end: string | null) => {
  if (!start || !end || start === end) return 0;
  const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
  let diff = minutes(end) - minutes(start);
  if (diff <= 0) diff += 24 * 60;
  return Math.round((diff / 60) * 100) / 100;
};

/** ຂໍກ່ອນ / ແຈ້ງຫຼັງ */
const TimingTag = ({ timing }: { timing: number }) => {
  const t = useT();
  const meta = OT_TIMINGS[timing] ?? OT_TIMINGS[OT_BEFORE];
  return <span className={`otr-timing${timing === OT_BEFORE ? '' : ' is-after'}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>;
};

/** ສະແກນຂອງມື້ OT — ແຈ້ງຫຼັງເຮັດ ແຕ່ບໍ່ມີສະແກນ = ເຕືອນ */
const ScanCell = ({ row }: { row: OtRequest }) => {
  const t = useT();
  if (row.scan) return <span className="otr-scan"><i className="fa-solid fa-fingerprint" /> {row.scan.in ?? '—'} – {row.scan.out ?? '—'}</span>;
  if (row.timing !== OT_BEFORE && row.status === REQ_PENDING) return <span className="otr-scan is-none"><i className="fa-solid fa-triangle-exclamation" /> {t('otrNoScan')}</span>;
  return <span className="acc-gl-ref">—</span>;
};

/**
 * ອະນຸມັດ (ປັບເວລາ / ປະເພດໄດ້ — ລະບົບບັນທຶກ OT ໃຫ້ ຈ່າຍຕາມອັດຕາ) ຫຼື ປະຕິເສດ + ໝາຍເຫດ.
 * ຂໍ້ມູນສະແກນຂອງມື້ນັ້ນຢູ່ຂ້າງເວລາທີ່ຂໍ ໃຫ້ທຽບກ່ອນອະນຸມັດ
 */
const ReviewModal = ({ row, mode, onClose, onSaved }: {
  row: OtRequest;
  mode: 'approve' | 'reject';
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const approve = mode === 'approve';
  const [note, setNote] = useState('');
  const [start, setStart] = useState<string | null>(row.start_time);
  const [end, setEnd] = useState<string | null>(row.end_time);
  const [kind, setKind] = useState(row.kind);
  const [saving, setSaving] = useState(false);
  const employee = row.employee;
  const hours = hoursOf(start, end);
  const changed = start !== row.start_time || end !== row.end_time;

  const submit = async () => {
    if (approve && (!start || !end)) return Notific.warning('otTimeRequired');
    if (approve && !hours) return Notific.warning('otTimeSame');
    try {
      setSaving(true);
      const id = btoa(String(row._uuid));
      const body = approve ? { note: note.trim(), start_time: start, end_time: end, kind } : { note: note.trim() };
      const res = await putApi(`/overtime/request/${approve ? 'approve' : 'reject'}/${id}`, body);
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
      hint={t(approve ? 'otrApproveHint' : 'otrRejectHint')}
      icon={approve ? 'fa-circle-check' : 'fa-circle-xmark'}
      saving={saving}
      onClose={onClose}
      onSubmit={submit}
      className={`lv-review-modal otr-review${approve ? '' : ' is-reject'}`}
      submit={{ label: t(approve ? 'leaveApprove' : 'leaveReject'), icon: approve ? 'fa-check' : 'fa-xmark', danger: !approve }}
    >
      <div className="lv-review">
        <div className="lv-review-person">
          <HrAvatar url={employee?.profile_url} name={employee?.first_name} />
          <span>
            <b>{fullName(employee) || '—'}</b>
            <small>
              {[employee?.emp_code, employee?.department?.depart_name, employee?.position?.position_name].filter(Boolean).join(' · ')}
            </small>
          </span>
          <TimingTag timing={row.timing} />
        </div>

        <div className="lv-review-facts">
          <span>
            <i className="fa-regular fa-calendar" />
            <small>{t('date')}</small>
            <b>{dayLabel(row.work_date)}</b>
          </span>
          <span>
            <i className="fa-solid fa-business-time" />
            <small>{t('otrAsked')}</small>
            <b>{row.start_time} – {row.end_time}</b>
            <em>{hoursText(row.hours, t)}</em>
          </span>
          <span>
            <i className="fa-solid fa-fingerprint" />
            <small>{t('otrScanOfDay')}</small>
            <b>{row.scan ? `${row.scan.in ?? '—'} – ${row.scan.out ?? '—'}` : row.timing === OT_BEFORE ? '—' : t('otrNoScan')}</b>
          </span>
        </div>

        <div className="lv-review-reason">
          <small><i className="fa-solid fa-quote-left" /> {t('leaveReason')}</small>
          <p>{row.reason || '—'}</p>
        </div>

        {approve && (
          <>
            <div className="otr-times">
              <div className="lv-review-field">
                <label>{t('otStart')}</label>
                <TimeField value={start} onChange={setStart} cleanable={false} />
              </div>
              <div className="lv-review-field">
                <label>{t('otEnd')}</label>
                <TimeField value={end} onChange={setEnd} cleanable={false} />
              </div>
              <div className="ot-hours">
                <small>{t('otHours')}</small>
                <b>{hours ? hoursText(hours, t) : '—'}</b>
                {changed && <em>{t('otrChanged')}</em>}
              </div>
            </div>
            <div className="lv-review-field">
              <label>{t('otKind')}</label>
              <div className="ot-kinds" role="radiogroup">
                {Object.entries(OT_KINDS).map(([value, meta]) => {
                  const on = kind === Number(value);
                  return (
                    <button key={value} type="button" role="radio" aria-checked={on} className={`ot-kind ${meta.tone}${on ? ' is-on' : ''}`}
                      onClick={() => setKind(Number(value))}
                    >
                      <i className={`fa-solid ${meta.icon}`} />
                      <span>{t(meta.label)}</span>
                    </button>
                  );
                })}
              </div>
              <small className="ot-help"><i className="fa-solid fa-wand-magic-sparkles" /> {t('otrKindHint')}</small>
            </div>
          </>
        )}

        <div className="lv-review-field">
          <label>{t('leaveReviewNote')}</label>
          <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={255} placeholder={t('leaveReviewNotePlaceholder')} />
        </div>
      </div>
    </SettingModal>
  );
};

/**
 * ຄຳຂໍ OT ຈາກ app — ພະນັກງານຂໍກ່ອນເຮັດ ຫຼື ແຈ້ງຫຼັງເຮັດແລ້ວ (POST /overtime/me/request) → ຫົວໜ້າທີມ → HR.
 * HR ອະນຸມັດ = ລະບົບບັນທຶກ OT ລົງລາຍການ OT (ຈ່າຍຕາມອັດຕາ) ແລະ ເງິນເດືອນຮ່າງ; ຄຳຂໍທີ່ລໍຫົວໜ້າທີມ ຍັງຕັດສິນບໍ່ໄດ້
 */
const OtRequestPage = () => {
  const t = useT();
  const [year, setYear] = useState(moment().year());
  /** 0 = ທັງໝົດ */
  const [status, setStatus] = useState(REQ_PENDING);
  const [keyword, setKeyword] = useState('');
  const [reviewing, setReviewing] = useState<{ row: OtRequest; mode: 'approve' | 'reject' } | null>(null);
  const branches = useBranchView();
  const { data, loading, reload: reloadList } = usePostData<OtRequestData>('/overtime/request/fetch', { year, status, ...branches.body });
  const reload = () => {
    reloadList();
    refreshHrPending();
  };

  const rows = data?.data ?? [];
  const summary = data?.summary ?? { pending: 0, approved: 0, rejected: 0, cancelled: 0 };
  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((r) => !q || `${r.employee?.emp_code ?? ''} ${fullName(r.employee)} ${r.reason}`.toLowerCase().includes(q));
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
      <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t('otrNote')}</p>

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
            <div className="acc-class-empty"><i className="fa-solid fa-business-time" /><p>{t('noData')}</p></div>
          ) : (
            <div className="acc-gl-group">
              <div className="acc-rp-scroll">
                <table className="acc-gl-table hr-table att-table otr-table">
                  <thead>
                    <tr>
                      <th>{t('hrEmployee')}</th>
                      <th>{t('date')}</th>
                      <th>{t('otrTime')}</th>
                      <th>{t('otKind')}</th>
                      <th>{t('otrScanOfDay')}</th>
                      <th>{t('leaveReason')}</th>
                      <th>{t('status')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r._uuid}>
                        <td>
                          <span className="hr-person">
                            <HrAvatar url={r.employee?.profile_url} name={r.employee?.first_name} />
                            <span>
                              <b>{fullName(r.employee) || '—'}</b>
                              <small className="acc-gl-ref">
                                {branches.lineOf(r.employee)}
                              </small>
                            </span>
                          </span>
                        </td>
                        <td>
                          <b>{dayLabel(r.work_date)}</b>
                          <TimingTag timing={r.timing} />
                          <small className="acc-gl-ref d-block">{t('leaveRequestedAt')} {moment(r.createdAt).format('DD/MM/YYYY HH:mm')}</small>
                        </td>
                        <td className="ot-time">
                          <b>{r.start_time} – {r.end_time}</b>
                          <small>{hoursText(r.hours, t)}</small>
                        </td>
                        <td><KindPill kind={r.kind} /></td>
                        <td><ScanCell row={r} /></td>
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

      {reviewing && <ReviewModal row={reviewing.row} mode={reviewing.mode} onClose={() => setReviewing(null)} onSaved={reload} />}
    </div>
  );
};

export default OtRequestPage;
