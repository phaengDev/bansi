import { useEffect, useMemo, useState } from 'react';
import { Checkbox } from 'rsuite';
import moment from 'moment';
import { deleteApi, getApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { exportExcel } from '../../utils/exportHelpers';
import { useT } from '../../context/LanguageContext';
import { useCanSeeSalary, useMyBranches } from '../account/accountMenus';
import { DepartmentFilter, ListState, SettingToolbar } from '../account/setting/settingKit';
import { GENDERS, RESIGNED, WORKING, fullName, useHrList, type Employee } from './hrApi';
import { HrAvatar, WorkStatusPill } from './hrKit';
import { useBranchView } from './branch/branchKit';
import { payAmount, usePayCurrency } from './payroll/payrollApi';
import { CurrencyChip, sameCurrency } from './payroll/payCurrencyKit';
import EmployeeForm from './EmployeeForm';
import EmployeeDetail from './EmployeeDetail';
import EmployeeImport from './import/EmployeeImport';
import BulkEditModal from './import/BulkEditModal';
import { useRequestedEmployeesTab, type ExpiringItem } from './hrPending';
import { ImportedTag, MissingChip, employeeMissing, useMissingText, type MissingKey } from './employeeMissing';

type StatusFilter = 'working' | 'resigned' | 'all' | 'expiring' | 'incomplete';

/** ປ້າຍເອກະສານໃກ້ໝົດອາຍຸ — ຊື່ (dict key) ຕາມປະເພດ */
const EXPIRY_LABEL: Record<ExpiringItem['kind'], string> = {
  contract: 'expContract', probation: 'expProbation', id_card: 'expIdCard', passport: 'expPassport',
};

const showDate = (value: string | null) => (value ? moment(value, 'YYYY-MM-DD').format('DD/MM/YYYY') : '—');

/**
 * ພະນັກງານ — ລາຍການ (ກັ່ນຕາມສາຂາ / ພະແນກ / ສະຖານະ / ຄຳຄົ້ນ), ເພີ່ມ/ແກ້ໄຂ, ລາຍລະອຽດ + ເອກະສານ, Excel.
 * ເພີ່ມໄດ້ 2 ທາງ: ຟອມທີລະຄົນ ຫຼື ນຳເຂົ້າຈາກ Excel (ຫຼາຍພັນຄົນ); ຕິກເລືອກຫຼາຍຄົນ → ຕັ້ງພະແນກ / ຕຳແໜ່ງ / ກະ… ພ້ອມກັນ.
 * ລຶບໄດ້ສະເພາະຄົນທີ່ບໍ່ມີບັນຊີຜູ້ໃຊ້ (ຄົນທີ່ອອກແລ້ວ ໃຫ້ຕັ້ງເປັນລາອອກແທນການລຶບ)
 */
const EmployeePage = () => {
  const t = useT();
  const canSeeSalary = useCanSeeSalary();
  // ເງິນເດືອນເປັນສະກຸນຂອງແຕ່ລະຄົນ — ຄົນທີ່ບໍ່ແມ່ນສະກຸນຫຼັກ ມີປ້າຍສະກຸນ
  const company = usePayCurrency();
  const { rows, extra, loading, reload } = useHrList<Employee>('/employee/fetch');
  /** ເອກະສານ / ສັນຍາ ໃກ້ໝົດອາຍຸ (ຄົນທີ່ເຮັດວຽກຢູ່) — ກົດຈາກ "ຕ້ອງຕິດຕາມ" ໃນ desktop = ເປີດແຖບນີ້ */
  const [expiring, setExpiring] = useState<ExpiringItem[]>([]);
  useEffect(() => {
    let alive = true;
    getApi('/employee/expiring')
      .then((res) => alive && setExpiring(res.data?.data ?? []))
      .catch(() => alive && setExpiring([]));
    return () => {
      alive = false;
    };
  }, [rows]);
  const expiryOf = useMemo(() => {
    const map = new Map<number, ExpiringItem[]>();
    expiring.forEach((item) => map.set(item.employee_id, [...(map.get(item.employee_id) ?? []), item]));
    return map;
  }, [expiring]);
  /** ສິ່ງທີ່ແຕ່ລະຄົນ (ທີ່ເຮັດວຽກຢູ່) ຍັງຂາດ — ແຖບ "ຍັງບໍ່ຄົບ" + ປ້າຍໃຕ້ຊື່ */
  const missingOf = useMemo(() => {
    const map = new Map<number, MissingKey[]>();
    rows.forEach((r) => {
      const missing = employeeMissing(r, canSeeSalary);
      if (missing.length) map.set(r._uuid, missing);
    });
    return map;
  }, [rows, canSeeSalary]);
  const missingText = useMissingText();
  // ນຳເຂົ້າ Excel ແລະ ແກ້ຫຼາຍຄົນພ້ອມກັນ = ສະເພາະ admin ຫຼັກ (ຫົວໜ້າສາຂາແກ້ເທື່ອລະຄົນ)
  const limited = !!useMyBranches();
  const canBulk = canEdit && !limited;
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<StatusFilter>('working');
  useRequestedEmployeesTab(setStatus);
  const [department, setDepartment] = useState<number | null>(null);
  const branches = useBranchView();
  const [editing, setEditing] = useState<Employee | null | undefined>(undefined);
  const [viewing, setViewing] = useState<Employee | null>(null);
  const [importing, setImporting] = useState(false);
  /** ຄົນທີ່ຕິກເລືອກ (ຄ້າງໄວ້ເຖິງປ່ຽນຕົວກັ່ນ) — ແກ້ໄຂຫຼາຍຄົນພ້ອມກັນ */
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [onlySelected, setOnlySelected] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  /** ຫາກໍນຳເຂົ້າ N ຄົນ — ແຖບເລືອກບອກໃຫ້ຕັ້ງພະແນກ / ຕຳແໜ່ງ ຕໍ່ */
  const [imported, setImported] = useState<number | null>(null);

  const departments = [...new Map(rows.filter((r) => r.department).map((r) => [r.department_id, r.department!])).values()]
    .sort((a, b) => a.depart_name.localeCompare(b.depart_name));
  const q = keyword.trim().toLowerCase();
  /** ຄົນຂອງສາຂາທີ່ເລືອກ — ຕົວເລກເທິງ ແລະ ແຖບ ນັບຈາກຊຸດນີ້ */
  const inBranch = rows.filter((r) => branches.keep(r.branch_id));
  const incomplete = inBranch.filter((r) => missingOf.has(r._uuid)).length;
  // "ສະເພາະທີ່ເລືອກ" ແທນຕົວກັ່ນສະຖານະ / ພະແນກ / ສາຂາ (ຄຳຄົ້ນຍັງໃຊ້ໄດ້)
  const shown = (onlySelected ? rows : inBranch).filter((r) =>
    (onlySelected
      ? selected.has(r._uuid)
      : (status === 'all' || (status === 'expiring' ? expiryOf.has(r._uuid)
        : status === 'incomplete' ? missingOf.has(r._uuid)
        : status === 'working' ? Number(r.work_status) === WORKING : Number(r.work_status) === RESIGNED))
        && (!department || r.department_id === department))
    && (!q || `${r.emp_code} ${fullName(r)} ${r.phone ?? ''} ${r.email ?? ''} ${r.position?.position_name ?? ''} ${r.bank_account_no ?? ''}`.toLowerCase().includes(q)));
  const working = inBranch.filter((r) => Number(r.work_status) === WORKING).length;
  const selectedRows = rows.filter((r) => selected.has(r._uuid));
  const shownPicked = shown.filter((r) => selected.has(r._uuid)).length;
  const toggleOne = (id: number) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const toggleShown = (on: boolean) => setSelected((prev) => {
    const next = new Set(prev);
    shown.forEach((r) => (on ? next.add(r._uuid) : next.delete(r._uuid)));
    return next;
  });
  const clearSelection = () => {
    setSelected(new Set());
    setOnlySelected(false);
    setImported(null);
  };

  const remove = (row: Employee) =>
    Notific.confirm(`${t('hrEmployeeDeleteConfirm')} ${row.emp_code} ${fullName(row)}`, async () => {
      try {
        await deleteApi(`/employee/${btoa(String(row._uuid))}`);
        Notific.success('acsDeleted');
        reload();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });

  const exportRows = () => {
    exportExcel(shown.map((r) => ({
      [t('hrEmployeeCode')]: r.emp_code,
      [t('hrFirstName')]: r.first_name,
      [t('hrLastName')]: r.last_name ?? '',
      [t('hrGender')]: t(GENDERS.find((g) => g.value === Number(r.gender))?.label ?? ''),
      [t('hrBirthday')]: showDate(r.birthday),
      [t('hrPhone')]: r.phone ?? '',
      [t('hrEmail')]: r.email ?? '',
      ...branches.column(r.branch_id),
      [t('hrDepartment')]: r.department?.depart_name ?? '',
      [t('hrPosition')]: r.position?.position_name ?? '',
      [t('hrStartDate')]: showDate(r.start_date),
      [t('hrEndDate')]: showDate(r.end_date),
      ...(canSeeSalary ? { [t('hrBasicSalary')]: r.basic_salary, [t('hrPayCurrency')]: r.pay_currency?.code ?? '' } : {}),
      [t('hrBank')]: r.bank ? `${r.bank.abbr} ${r.bank.name_la}` : '',
      [t('hrBankAccountNo')]: r.bank_account_no ?? '',
      [t('hrBankAccountName')]: r.bank_account_name ?? '',
      [t('hrAddress')]: [r.village, r.district?.district_name, r.district?.province?.province_name].filter(Boolean).join(', '),
      [t('hrWorkStatus')]: t(Number(r.work_status) === RESIGNED ? 'hrResigned' : 'hrWorking'),
      [t('hrMissingColumn')]: missingText(missingOf.get(r._uuid) ?? []),
      [t('hrSourceColumn')]: r.imported_at ? `Excel ${moment(r.imported_at).format('DD/MM/YYYY')}` : t('hrSourceForm'),
    })), `employees_${moment().format('YYYY-MM-DD')}`, t('hrEmployees'));
  };

  const statuses: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'working', label: 'hrWorking', count: working },
    { key: 'resigned', label: 'hrResigned', count: inBranch.length - working },
    { key: 'all', label: 'all', count: inBranch.length },
    ...(missingOf.size || status === 'incomplete' ? [{ key: 'incomplete' as StatusFilter, label: 'hrIncomplete', count: incomplete }] : []),
    ...(expiryOf.size || status === 'expiring' ? [{ key: 'expiring' as StatusFilter, label: 'hrExpiring', count: inBranch.filter((r) => expiryOf.has(r._uuid)).length }] : []),
  ];
  /** "ອີກ 5 ມື້" / "ມື້ນີ້" / "ໝົດແລ້ວ 3 ມື້" */
  const daysText = (days: number) => (days < 0 ? t('expOverdue').replace('{n}', String(-days)) : days === 0 ? t('expToday') : t('expIn').replace('{n}', String(days)));

  return (
    <div className="acs-page">
      <SettingToolbar
        stats={[
          { label: t('hrEmployees'), value: inBranch.length },
          { label: t('hrWorking'), value: working, tone: 'green' },
        ]}
        keyword={keyword}
        onKeyword={setKeyword}
        addLabel={t('hrEmployeeAdd')}
        onAdd={() => setEditing(null)}
        canAdd={canCreate}
      >
        <div className="acc-type-segment" role="tablist">
          {statuses.map((s) => (
            <button key={s.key} type="button" role="tab" aria-selected={status === s.key} className={status === s.key ? 'is-active' : ''} onClick={() => setStatus(s.key)}>
              {t(s.label)} <em>{s.count}</em>
            </button>
          ))}
        </div>
        {branches.filter}
        <DepartmentFilter departments={departments} value={department} onChange={setDepartment} />
        <button type="button" className="acc-rp-btn" onClick={exportRows} disabled={!shown.length}>
          <i className="fa-solid fa-file-excel" /> Excel
        </button>
        {canCreate && !limited && (
          <button type="button" className="acc-rp-btn emi-open" onClick={() => setImporting(true)}>
            <i className="fa-solid fa-file-import" /> {t('impOpen')}
          </button>
        )}
      </SettingToolbar>

      {selected.size > 0 && (
        <div className={`emb-bar${imported ? ' is-imported' : ''}`}>
          <span className="emb-bar-count">
            <i className={`fa-solid ${imported ? 'fa-file-import' : 'fa-square-check'}`} />
            <span>
              <b>{t('bulkSelected').replace('{n}', String(selected.size))}</b>
              {imported && <small>{t('bulkImportedHint').replace('{n}', String(imported))}</small>}
            </span>
          </span>
          <label className="emb-bar-only">
            <Checkbox checked={onlySelected} onChange={(_, on) => setOnlySelected(on)}>{t('bulkOnlySelected')}</Checkbox>
          </label>
          <button type="button" className="acc-rp-btn" onClick={clearSelection}><i className="fa-solid fa-xmark" /> {t('bulkClear')}</button>
          <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setBulkOpen(true)}>
            <i className="fa-solid fa-users-gear" /> {t('bulkOpen')}
          </button>
        </div>
      )}

      <ListState loading={loading && !rows.length} empty={!shown.length} icon="fa-id-card">
        <div className="acc-gl-group">
          <div className="acc-rp-scroll">
            <table className="acc-gl-table hr-table">
              <thead>
                <tr>
                  {canBulk && (
                    <th className="emb-check">
                      <Checkbox checked={!!shown.length && shownPicked === shown.length} indeterminate={shownPicked > 0 && shownPicked < shown.length}
                        onChange={(_, on) => toggleShown(on)} title={t('bulkPickShown')} />
                    </th>
                  )}
                  <th>{t('hrEmployee')}</th>
                  <th>{t('hrDepartment')} / {t('hrPosition')}</th>
                  <th>{t('hrPhone')}</th>
                  <th>{t('hrStartDate')}</th>
                  {canSeeSalary && <th className="is-num">{t('hrBasicSalary')}</th>}
                  <th>{t('hrAccount')}</th>
                  <th>{t('status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r._uuid} className={`is-click${Number(r.work_status) === RESIGNED ? ' is-reversed' : ''}${selected.has(r._uuid) ? ' is-picked' : ''}`} onClick={() => setViewing(r)}>
                    {canBulk && (
                      <td className="emb-check" onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={selected.has(r._uuid)} onChange={() => toggleOne(r._uuid)} />
                      </td>
                    )}
                    <td>
                      <span className="hr-person">
                        <HrAvatar url={r.profile_url} name={r.first_name} />
                        <span>
                          <b>{fullName(r)}</b>
                          <small className="acc-gl-ref">
                            {r.emp_code}{r.documents.length ? <> · <i className="fa-solid fa-paperclip" /> {r.documents.length}</> : null}
                            <ImportedTag at={r.imported_at} />
                          </small>
                          {/* ຍັງຂາດຫຍັງ — ກົດ = ເປີດຟອມແກ້ໄຂຄົນນີ້ */}
                          <MissingChip missing={missingOf.get(r._uuid) ?? []} onClick={canEdit ? () => setEditing(r) : undefined} />
                          {expiryOf.get(r._uuid)?.map((item) => (
                            <span key={item.kind} className={`hr-expiry-chip${item.days < 0 ? ' is-over' : item.days <= 7 ? ' is-soon' : ''}`}>
                              <i className="fa-solid fa-hourglass-end" /> {t(EXPIRY_LABEL[item.kind])} {moment(item.date).format('DD/MM/YYYY')} · {daysText(item.days)}
                            </span>
                          ))}
                        </span>
                      </span>
                    </td>
                    <td>
                      {r.department?.depart_name ?? '—'}
                      <small className="acc-gl-ref">{[r.position?.position_name, branches.nameIn(r.branch_id)].filter(Boolean).join(' · ')}</small>
                    </td>
                    <td>{r.phone || '—'}</td>
                    <td>{showDate(r.start_date)}</td>
                    {canSeeSalary && (
                      <td className="is-num">
                        {r.basic_salary ? payAmount(r.basic_salary, r.pay_currency ?? company) : '—'}
                        {r.pay_currency && !sameCurrency(r.pay_currency, company) && <> <CurrencyChip currency={r.pay_currency} /></>}
                        {r.bank && r.bank_account_no
                          ? <small className="acc-gl-ref"><i className="fa-solid fa-building-columns" /> {r.bank.abbr} · {r.bank_account_no}</small>
                          : <small className="acc-gl-ref is-bad">{t('hrNoSalaryAccount')}</small>}
                      </td>
                    )}
                    <td>
                      {r.user
                        ? <span className={`acs-chip${Number(r.user.status) === 1 ? ' is-green' : ''}`}><i className="fa-solid fa-user-shield" /> {r.user.user_name}</span>
                        : <span className="acc-gl-ref">—</span>}
                    </td>
                    <td><WorkStatusPill status={r.work_status} /></td>
                    <td className="acc-gl-tree-actions" onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="acc-gl-act" disabled={!canEdit} title={t('edit')} onClick={() => setEditing(r)}>
                        <i className="fa-solid fa-pen" />
                      </button>
                      <button type="button" className="acc-gl-act is-danger" disabled={!canDelete || !!r.user}
                        title={r.user ? t('hrDeleteHasUser') : t('delete')} onClick={() => remove(r)}
                      >
                        <i className="fa-solid fa-trash" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </ListState>

      {editing !== undefined && (
        <EmployeeForm data={editing} nextCode={extra.next_code as string | undefined} onClose={() => setEditing(undefined)}
          onSaved={(saved) => {
            reload();
            // ເພີ່ມໃໝ່ແລ້ວ ເປີດລາຍລະອຽດໃຫ້ອັບໂຫຼດເອກະສານຕໍ່ໄດ້ເລີຍ
            if (!editing && saved) setViewing(saved);
          }}
        />
      )}
      {importing && (
        <EmployeeImport onClose={() => setImporting(false)}
          onImported={(done) => {
            setImporting(false);
            reload();
            // ເລືອກຄົນທີ່ຫາກໍນຳເຂົ້າໄວ້ ແລະ ສະແດງສະເພາະພວກເຂົາ — ຕັ້ງພະແນກ / ຕຳແໜ່ງ… ຕໍ່ໄດ້ເລີຍ
            setSelected(new Set(done.ids));
            setOnlySelected(true);
            setImported(done.created);
          }}
        />
      )}
      {bulkOpen && <BulkEditModal employees={selectedRows} onClose={() => setBulkOpen(false)} onSaved={reload} />}
      {viewing && (
        <EmployeeDetail key={viewing._uuid} employee={viewing} onClose={() => setViewing(null)} onChanged={reload}
          onOpenEmployee={(id) => {
            const next = rows.find((r) => r._uuid === id);
            if (next) setViewing(next);
          }}
          onEdit={(current) => {
            setEditing(current);
            setViewing(null);
          }}
        />
      )}
    </div>
  );
};

export default EmployeePage;
