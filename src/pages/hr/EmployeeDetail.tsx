import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, DatePicker, Modal } from 'rsuite';
import moment from 'moment';
import { getApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import { useAccountMenus, useCanSeeSalary, useMyBranches } from '../account/accountMenus';
import SalaryHistorySection from './SalaryHistorySection';
import { AllowanceSection } from './payroll/allowanceKit';
import { WelfareSection } from './payroll/welfareKit';
import MovementSection from './movement/MovementSection';
import ResignationSection from './resignation/ResignationSection';
import AssetSection from './asset/AssetSection';
import {
  DEFAULT_APP_PASSWORD, GENDERS, RESIGNED, WORKING, fullName, type Employee, type EmployeeSummary,
} from './hrApi';
import { HrAvatar, WorkStatusPill } from './hrKit';
import { DocumentSection, ExtraInfo, ResumeSection, SkillSection } from './EmployeeProfile';
import { LeaveQuotaSection } from './LeaveQuotaSection';
import { ReportLineBox } from './org/OrgBits';
import { buildOrgTree, useOrgData } from './org/orgModel';
import { useHrFeatures } from '../account/accountSettings';
import { useShifts } from '../../utils/selectOption';
import { useBranchName } from './branch/branchKit';
import { ShiftChip, shiftTimeText } from './attendance/shiftKit';
import { AttModeTag } from './attendance/attendanceKit';
import { isKip, payMoney, usePayMoney } from './payroll/payrollApi';
import { CurrencyChip } from './payroll/payCurrencyKit';
import { ImportedTag, MissingNote, employeeMissing } from './employeeMissing';

const showDate = (value: string | null) => (value ? moment(value, 'YYYY-MM-DD').format('DD/MM/YYYY') : '—');

/** PUT ສະເພາະ work_status + end_date (backend ໃຊ້ຄ່າເດີມຂອງຖັນທີ່ບໍ່ສົ່ງ); ລາອອກ = backend ປິດບັນຊີຜູ້ໃຊ້ທີ່ຜູກໄວ້ */
const saveWorkStatus = async (employee: Employee, status: number, endDate: Date | null) => {
  const body = new FormData();
  body.append('work_status', String(status));
  body.append('end_date', endDate ? moment(endDate).format('YYYY-MM-DD') : '');
  const res = await putApi(`/employee/${btoa(String(employee._uuid))}`, body);
  return (res.data?.data ?? employee) as Employee;
};

/** ກ່ອງລາອອກ — ເລືອກວັນລາອອກ (ຕັ້ງແຕ່ວັນເຂົ້າວຽກ) ແລ້ວຢືນຢັນ */
const ResignModal = ({ employee, summary, onClose, onSaved }: {
  employee: Employee;
  summary: EmployeeSummary | null;
  onClose: () => void;
  onSaved: (saved: Employee) => void;
}) => {
  const t = useT();
  // ສະກຸນເງິນເດືອນຂອງຄົນນີ້ (ເງິນເດືອນ, ເງິນເບີກ) — ບໍ່ມີສິດເງິນເດືອນ = api ບໍ່ສົ່ງ (ບໍ່ສະແດງຢູ່ແລ້ວ)
  const fx = usePayMoney(employee.pay_currency);
  const [date, setDate] = useState<Date | null>(new Date());
  const [saving, setSaving] = useState(false);
  const linkedUser = employee.user && Number(employee.user.status) === 1 ? employee.user : null;

  const submit = async () => {
    if (!date) return;
    try {
      setSaving(true);
      const saved = await saveWorkStatus(employee, RESIGNED, date);
      Notific.success('saveSuccessDone');
      onSaved(saved);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} size="xs" className="acc-lock-modal hr-resign">
      <Modal.Body>
        <div className="acc-lock">
          <span className="hr-resign-icon"><i className="fa-solid fa-door-open" /></span>
          <h4>{t('hrResign')}</h4>
          <p>{employee.emp_code} · {fullName(employee)}</p>
          <label className="hr-resign-field">
            <span>{t('hrEndDate')}</span>
            <DatePicker value={date} onChange={setDate} oneTap format="dd/MM/yyyy" block placement="bottomStart"
              shouldDisableDate={(day) => !!employee.start_date && moment(day).isBefore(moment(employee.start_date, 'YYYY-MM-DD'), 'day')}
            />
          </label>
          {linkedUser && (
            <div className="hr-note is-warn">
              <i className="fa-solid fa-user-lock" /> {t('hrResignCloseUser')} ({linkedUser.user_name})
            </div>
          )}
          {!!summary?.advance_balance && (
            <div className="hr-note is-warn">
              <i className="fa-solid fa-hand-holding-dollar" /> {t('hrResignAdvance')} {fx.money(summary.advance_balance)}
            </div>
          )}
          {!!summary?.pending && (
            <div className="hr-note"><i className="fa-solid fa-ban" /> {t('hrResignPending')} ({summary.pending})</div>
          )}
          <div className="acc-lock-actions">
            <Button appearance="default" className="acc-lock-btn is-cancel" onClick={onClose}>{t('cancel')}</Button>
            <Button appearance="primary" className="acc-lock-btn is-danger" loading={saving} disabled={!date} onClick={submit}>
              <i className="fa-solid fa-door-open" /> {t('hrResignConfirm')}
            </Button>
          </div>
        </div>
      </Modal.Body>
    </Modal>
  );
};

/** ໄລຍະເວລາ (ປີ ເດືອນ) ຈາກວັນທີ ຮອດ ມື້ນີ້ ຫຼື ວັນທີສິ້ນສຸດ */
const spanText = (from: string | null, to: string | null, t: (key: string) => string) => {
  if (!from) return '';
  const end = to ? moment(to, 'YYYY-MM-DD') : moment();
  const months = end.diff(moment(from, 'YYYY-MM-DD'), 'months');
  if (months < 0) return '';
  const years = Math.floor(months / 12);
  return [years && `${years} ${t('hrYears')}`, months % 12 && `${months % 12} ${t('hrMonths')}`].filter(Boolean).join(' ') || `< 1 ${t('hrMonths')}`;
};

/**
 * ລາຍລະອຽດພະນັກງານ — ຂໍ້ມູນທັງໝົດ, ບັນຊີຜູ້ໃຊ້ທີ່ຜູກ ແລະ ເອກະສານຄັດຕິດ (ອັບໂຫຼດ ≤ 5 ໄຟລ໌ × 5MB, ດາວໂຫຼດຜ່ານ API ທີ່ login ແລ້ວ, ລຶບ).
 * ປ່ຽນສະຖານະຢູ່ນີ້: ລາອອກ (ເລືອກວັນລາອອກ) / ກັບເຂົ້າວຽກ (ລ້າງວັນລາອອກ)
 */
const EmployeeDetail = ({ employee: initial, onClose, onEdit, onChanged, onOpenEmployee }: {
  employee: Employee;
  onClose: () => void;
  /** ສົ່ງຂໍ້ມູນລ່າສຸດ (ຫຼັງອັບໂຫຼດ / ລາອອກ) ໄປຟອມແກ້ໄຂ */
  onEdit: (employee: Employee) => void;
  /** ເອກະສານ / ສະຖານະປ່ຽນ — ໃຫ້ລາຍການໂຫຼດຄືນ */
  onChanged: () => void;
  /** ກົດຫົວໜ້າ / ລູກທີມ → ເປີດລາຍລະອຽດຄົນນັ້ນ */
  onOpenEmployee?: (id: number) => void;
}) => {
  const t = useT();
  /** ບໍ່ມີສິດເມນູເງິນເດືອນ = ບໍ່ສະແດງເງິນເດືອນ, ເງິນເບີກຄ້າງ ແລະ ເງິນເດືອນງວດລ່າສຸດ (API ສົ່ງ null) */
  const canSeeSalary = useCanSeeSalary();
  const features = useHrFeatures();
  const shifts = useShifts(features.shifts);
  const branchName = useBranchName();
  const [employee, setEmployee] = useState(initial);
  // ສະກຸນເງິນເດືອນຂອງຄົນນີ້ (ເງິນເດືອນ, ເງິນເບີກ) — ບໍ່ມີສິດເງິນເດືອນ = api ບໍ່ສົ່ງ (ບໍ່ສະແດງຢູ່ແລ້ວ)
  const fx = usePayMoney(employee.pay_currency);
  const [tab, setTab] = useState<'info' | 'profile' | 'docs'>('info');
  /** ບັນທຶກປະຫວັດ/ທັກສະ/ເອກະສານແລ້ວ — ໃຊ້ຂໍ້ມູນລ່າສຸດຈາກເຊີບເວີ ແລະ ໃຫ້ລາຍການໂຫຼດຄືນ */
  const saved = (next: Employee | undefined) => {
    if (next) setEmployee(next);
    onChanged();
  };
  /** ບັນຊີຂອງສາຂາ ໃຊ້ສ່ວນຂອງເມນູອື່ນໄດ້ ສະເພາະເມນູທີ່ຕົນໄດ້ຮັບ (API ກວດຄືກັນ); ບໍ່ມີເມນູ ການເຄື່ອນໄຫວ = ເບິ່ງປະຫວັດຢ່າງດຽວ */
  const limited = !!useMyBranches();
  const myMenus = useAccountMenus();
  const opens = (id: string) => !limited || myMenus.some((menu) => menu.id === id);
  const [resigning, setResigning] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [summary, setSummary] = useState<EmployeeSummary | null>(null);
  const resigned = Number(employee.work_status) === RESIGNED;
  const gender = GENDERS.find((g) => g.value === Number(employee.gender));
  const address = [employee.village, employee.district?.district_name, employee.district?.province?.province_name].filter(Boolean).join(', ');
  const org = useOrgData();
  const orgTree = useMemo(() => buildOrgTree(org.data), [org.data]);

  // ສະຫຼຸບຂ້າມໂມດູນ — ເປັນສ່ວນເສີມ ໂຫຼດບໍ່ໄດ້ກໍ່ບໍ່ສະແດງ
  useEffect(() => {
    let alive = true;
    getApi(`/employee/summary/${btoa(String(employee._uuid))}`)
      .then((res) => alive && setSummary(res.data?.data ?? null))
      .catch(() => alive && setSummary(null));
    return () => {
      alive = false;
    };
  }, [employee._uuid, employee.work_status]);

  /** ລະຫັດຜ່ານ app ກັບເປັນຄ່າເລີ່ມຕົ້ນ — ພະນັກງານລືມລະຫັດ (ຍັງບໍ່ມີ OTP) */
  const resetAppPassword = () => Notific.confirm(`${t('hrAppPasswordResetConfirm')} ${DEFAULT_APP_PASSWORD}`, async () => {
    try {
      setResetting(true);
      const res = await putApi(`/employee/app-password/${btoa(String(employee._uuid))}`);
      if (res.data?.data) setEmployee(res.data.data);
      Notific.success('hrAppPasswordResetDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setResetting(false);
    }
  });

  /** ສຳເນົາເລກບັນຊີ (ບໍ່ມີຂີດ) ໄປວາງໃນແອັບທະນາຄານຕອນໂອນເງິນເດືອນ */
  const copyAccount = (accountNo: string) => {
    navigator.clipboard?.writeText(accountNo.replace(/[\s-]/g, ''))
      .then(() => Notific.success('hrCopied'))
      .catch(() => Notific.error('hrCopyFailed'));
  };

  /** ກັບເຂົ້າວຽກ — ລ້າງວັນລາອອກ; ບັນຊີຜູ້ໃຊ້ທີ່ຖືກປິດ ຕ້ອງເປີດເອງຢູ່ໜ້າຜູ້ໃຊ້ */
  const reinstate = () =>
    Notific.confirm(`${t('hrReinstateConfirm')} ${employee.emp_code} ${fullName(employee)}`, async () => {
      try {
        setEmployee(await saveWorkStatus(employee, WORKING, null));
        Notific.success('saveSuccessDone');
        onChanged();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });

  /** [label, ຄ່າ, ກວ້າງເຕັມແຖວ] */
  const fixedShift = shifts.find((s) => s._uuid === employee.shift_id);
  const rows: [string, ReactNode, boolean?][] = [
    ['hrDepartment', employee.department?.depart_name ?? '—'],
    ['hrPosition', employee.position?.position_name ?? '—'],
    ...(features.branches ? [['hrBranch', <>
      {branchName(employee.branch_id) ?? '—'}
      {Number(employee.scan_any_branch) === 1 && <small> · {t('hrScanAnyBranchShort')}</small>}
    </>] as [string, ReactNode, boolean?]] : []),
    ...(features.shifts ? [['hrFixedShift', fixedShift
      ? <><ShiftChip shift={fixedShift} /> {fixedShift.name} <small>{shiftTimeText(fixedShift)}</small></>
      : t('hrNoShift')] as [string, ReactNode, boolean?]] : []),
    // ຮູບແບບການເຂົ້າວຽກ — ສະແດງສະເພາະຄົນທີ່ HR ຍົກເວັ້ນ
    ...(Number(employee.attendance_mode) ? [['amField', <AttModeTag mode={employee.attendance_mode} />] as [string, ReactNode, boolean?]] : []),
    ['hrStartDate', <>{showDate(employee.start_date)} <small>{spanText(employee.start_date, employee.end_date, t)}</small></>],
    ...(employee.end_date ? [['hrEndDate', showDate(employee.end_date)] as [string, ReactNode, boolean?]] : []),
    ...(canSeeSalary ? [['hrBasicSalary', <>{employee.basic_salary ? fx.money(employee.basic_salary) : '—'}{!isKip(fx.cur) && <> <CurrencyChip currency={fx.cur} /></>}</>] as [string, ReactNode, boolean?]] : []),
    ...(canSeeSalary && employee.basic_salary ? [['hrAnnualSalary', <>{fx.money(Number(employee.basic_salary) * 12)} <small>× 12</small></>] as [string, ReactNode, boolean?]] : []),
    ['hrGender', gender ? <><i className={`fa-solid ${gender.icon}`} /> {t(gender.label)}</> : '—'],
    ['hrBirthday', <>{showDate(employee.birthday)} <small>{employee.birthday ? `${moment().diff(moment(employee.birthday), 'years')} ${t('hrYears')}` : ''}</small></>],
    ['hrPhone', employee.phone || '—'],
    ['hrAppLogin', (
      <span className="hr-app-login">
        <span>
          <b><i className="fa-solid fa-mobile-screen" /> {employee.phone || '—'}</b>
          <small className={Number(employee.must_change_password) === 1 ? 'is-warn' : 'is-ok'}>
            {Number(employee.must_change_password) === 1 ? `${t('hrAppDefaultPassword')} ${DEFAULT_APP_PASSWORD}` : t('hrAppPasswordChanged')}
          </small>
        </span>
        {canEdit && (
          <button type="button" className="acc-rp-btn" disabled={resetting} onClick={resetAppPassword}>
            <i className={`fa-solid ${resetting ? 'fa-spinner fa-spin' : 'fa-key'}`} /> {t('hrAppPasswordReset')}
          </button>
        )}
      </span>
    ), true],
    ['hrEmail', employee.email || '—'],
    ['hrAddress', address || '—'],
    ['hrAccount', employee.user
      ? <><i className="fa-solid fa-user-shield" /> {employee.user.user_name} · {employee.user.phones}{Number(employee.user.status) !== 1 ? ` (${t('inactive')})` : ''}</>
      : t('hrNoAccount')],
    ['hrSalaryAccount', employee.bank && employee.bank_account_no ? (
      <span className="hr-bank-account">
        {employee.bank.url ? <img src={employee.bank.url} alt="" /> : <i className="fa-solid fa-building-columns" />}
        <span>
          <b>{employee.bank.abbr} · {employee.bank_account_no}</b>
          {employee.bank_account_name && <small>{employee.bank_account_name}</small>}
        </span>
        <button type="button" className="acc-gl-act" title={t('hrCopy')} aria-label={t('hrCopy')} onClick={() => copyAccount(employee.bank_account_no!)}>
          <i className="fa-regular fa-copy" />
        </button>
      </span>
    ) : t('hrNoSalaryAccount'), true],
  ];

  return (
    <Modal open onClose={onClose} size="md" className="acc-gl-ledger-modal hr-detail">
      <Modal.Header>
        <div className="acc-gl-ledger-head">
          <HrAvatar url={employee.profile_url} name={employee.first_name} size="lg" />
          <span>
            <Modal.Title>{fullName(employee)} <WorkStatusPill status={employee.work_status} /></Modal.Title>
            <small>{employee.emp_code}{employee.position ? ` · ${employee.position.position_name}` : ''} <ImportedTag at={employee.imported_at} /></small>
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        <div className="acc-type-segment hr-detail-tabs" role="tablist">
          {([['info', 'fa-id-card', 'hrTabInfo', null], ['profile', 'fa-timeline', 'hrTabProfile', employee.resumes.length + employee.skills.length],
            ['docs', 'fa-paperclip', 'hrDocuments', employee.documents.length]] as const).map(([key, icon, label, count]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>
              <i className={`fa-solid ${icon}`} /> {t(label)} {count ? <em>{count}</em> : null}
            </button>
          ))}
        </div>

        {tab === 'info' && <>
        {/* ຍັງຂາດຫຍັງ (ຄົນທີ່ເຮັດວຽກຢູ່) — ກົດ ແກ້ໄຂ = ເປີດຟອມ */}
        <MissingNote missing={employeeMissing(employee, canSeeSalary)} onEdit={canEdit ? () => onEdit(employee) : undefined} />
        <dl className="hr-info">
          {rows.map(([label, value, wide]) => (
            <div key={label} className={wide ? 'is-wide' : undefined}><dt>{t(label)}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {employee.description && <p className="acc-arap-desc">{employee.description}</p>}

        {/* ຫົວໜ້າສາຍງານ ແລະ ລູກທີມ — ກົດຊື່ = ເບິ່ງລາຍລະອຽດຄົນນັ້ນ */}
        {!resigned && orgTree.byPerson.has(employee._uuid) && (
          <section className="org-line-section">
            <h6><i className="fa-solid fa-sitemap" /> {t('hrReportLine')}</h6>
            <ReportLineBox tree={orgTree} personId={employee._uuid} onOpen={onOpenEmployee} />
          </section>
        )}

        {summary && (
          <div className="hr-summary">
            {canSeeSalary && (
              <>
                <span className={summary.advance_balance ? 'is-due' : ''}>
                  <small><i className="fa-solid fa-hand-holding-dollar" /> {t('advBalance')}</small>
                  <b>{fx.money(summary.advance_balance)}</b>
                </span>
                <span>
                  <small><i className="fa-solid fa-money-check-dollar" /> {t('hrLastPayroll')}</small>
                  <b>{summary.last_payroll ? payMoney(summary.last_payroll.net, summary.last_payroll.currency ?? fx.cur) : '—'}</b>
                  {summary.last_payroll && <em>{moment(`${summary.last_payroll.period}-01`).format('MM/YYYY')}</em>}
                </span>
              </>
            )}
            {summary.leave.filter((l) => l.max_per_year).slice(0, 2).map((l) => (
              <span key={l._uuid}>
                <small><i className="fa-solid fa-plane-departure" /> {l.name} {summary.year}</small>
                <b>{l.remaining} / {l.max_per_year}</b>
                <em>{t('lvBalanceLeft')}</em>
              </span>
            ))}
            {!!summary.pending && (
              <span>
                <small><i className="fa-solid fa-hourglass-half" /> {t('hrPendingRequests')}</small>
                <b>{summary.pending}</b>
              </span>
            )}
          </div>
        )}

        {/* ສິດວັນລາພັກ (HR ຕັ້ງສະເພາະຄົນໄດ້) */}
        {!resigned && <LeaveQuotaSection employee={employee} />}

        {/* ການເຄື່ອນໄຫວ (ເລື່ອນຕຳແໜ່ງ, ຍ້າຍ, ປັບເງິນເດືອນ — ມີຜູ້ອະນຸມັດ) + ສະເໜີໃໝ່ */}
        <MovementSection employee={employee} onChanged={onChanged} readOnly={!opens('movements')} />

        {/* ການລາອອກ / ເລີກຈ້າງ (ມື້ສຸດທ້າຍ, ເງິນຊົດເຊີຍ) — ມີຜູ້ອະນຸມັດ */}
        {opens('resignations') && <ResignationSection employee={employee} onChanged={onChanged} />}

        {/* ຊັບສິນ / ອຸປະກອນ ທີ່ຖືຢູ່ (ເບີກ / ຮັບຄືນ) */}
        <AssetSection employee={employee} />

        {/* ເງິນອຸດໜູນ, ສະຫວັດດີການ ແລະ ປະຫວັດເງິນເດືອນ — ສະເພາະຜູ້ມີສິດເມນູເງິນເດືອນ */}
        {canSeeSalary && <AllowanceSection employeeId={employee._uuid} employeeName={`${employee.emp_code} ${fullName(employee)}`} />}
        {canSeeSalary && <WelfareSection employeeId={employee._uuid} employeeName={`${employee.emp_code} ${fullName(employee)}`} />}
        {canSeeSalary && <SalaryHistorySection employee={employee} />}

        <ExtraInfo employee={employee} />
        </>}

        {tab === 'profile' && <>
          <ResumeSection employee={employee} onSaved={saved} />
          <SkillSection employee={employee} onSaved={saved} />
        </>}

        {tab === 'docs' && <DocumentSection employee={employee} onSaved={saved} />}
      </Modal.Body>
      <Modal.Footer>
        {resigned ? (
          <button type="button" className="acc-rp-btn hr-status-btn" disabled={!canEdit} onClick={reinstate}>
            <i className="fa-solid fa-rotate-left" /> {t('hrReinstate')}
          </button>
        ) : (
          <button type="button" className="acc-rp-btn is-danger hr-status-btn" disabled={!canEdit} onClick={() => setResigning(true)}>
            <i className="fa-solid fa-door-open" /> {t('hrResign')}
          </button>
        )}
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
        <Button appearance="primary" className="acc-book-btn is-save" disabled={!canEdit} onClick={() => onEdit(employee)}>
          <i className="fa-solid fa-pen" /> {t('edit')}
        </Button>
      </Modal.Footer>

      {resigning && (
        <ResignModal employee={employee} summary={summary} onClose={() => setResigning(false)}
          onSaved={(saved) => {
            setEmployee(saved);
            setResigning(false);
            onChanged();
          }}
        />
      )}
    </Modal>
  );
};

export default EmployeeDetail;
