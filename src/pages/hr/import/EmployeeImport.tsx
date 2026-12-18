import { useRef, useState } from 'react';
import { Button, Form } from 'rsuite';
import { saveAs } from 'file-saver';
import { postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { exportExcel } from '../../../utils/exportHelpers';
import { useDepartments, useProvinces } from '../../../utils/selectOption';
import { useT } from '../../../context/LanguageContext';
import { AttachmentPicker, FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import type { ImportRow } from './readEmployeeFile';
import type { ImportCheck, ImportDone } from './importApi';

/** ສະແດງແຖວທີ່ຜິດໃນໜ້າຕ່າງສູງສຸດເທົ່ານີ້ — ທັງໝົດດາວໂຫລດເປັນ Excel */
const SHOW_ERRORS = 200;
/** "ລໍຈັດພະແນກ" (ລະບົບສ້າງໃຫ້) */
const PENDING = 0;

/**
 * ນຳເຂົ້າພະນັກງານຈາກ Excel — 1) ດາວໂຫລດແບບຟອມ (ດຽວກັນທຸກບໍລິສັດ) 2) ເລືອກໄຟລ໌ + ພະແນກ 3) ກວດ (server) ແລ້ວນຳເຂົ້າແຖວທີ່ຖືກ.
 * ຟອມເພີ່ມທີລະຄົນຍັງໃຊ້ໄດ້ຄືເກົ່າ. ນຳເຂົ້າແລ້ວ ໜ້າລາຍການເລືອກຄົນເຫຼົ່ານັ້ນໄວ້ ໃຫ້ຕັ້ງພະແນກ/ຕຳແໜ່ງ… ຫຼາຍຄົນພ້ອມກັນຕໍ່
 */
const EmployeeImport = ({ onClose, onImported }: { onClose: () => void; onImported: (done: ImportDone) => void }) => {
  const t = useT();
  const provinces = useProvinces();
  const departments = useDepartments();
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [form, setForm] = useState<{ department_id: number }>({ department_id: PENDING });
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  /** ການກວດຫຼ້າສຸດ — ຜົນຂອງການກວດເກົ່າ (ໄຟລ໌ / ພະແນກ ກ່ອນໜ້າ) ບໍ່ໃຫ້ທັບ */
  const checkSeq = useRef(0);
  const departmentId = form.department_id;

  // ອ່ານໄຟລ໌ໄດ້ ຫຼື ປ່ຽນພະແນກ → ໃຫ້ server ກວດທຸກແຖວ (ບໍ່ບັນທຶກ)
  const runCheck = async (list: ImportRow[], department: number) => {
    const seq = ++checkSeq.current;
    setChecking(true);
    setReadError(null);
    try {
      const res = await postApi<{ data: ImportCheck }>('/employee/import/check', { rows: list, department_id: department || null });
      if (seq === checkSeq.current) setCheck(res.data.data);
    } catch (error) {
      if (seq !== checkSeq.current) return;
      setCheck(null);
      setReadError(getErrorMessage(error));
    } finally {
      if (seq === checkSeq.current) setChecking(false);
    }
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    try {
      const { buildEmployeeTemplate, TEMPLATE_FILE } = await import('./employeeTemplate');
      const buffer = await buildEmployeeTemplate(provinces);
      saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${TEMPLATE_FILE}.xlsx`);
      setDownloaded(true);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setDownloading(false);
    }
  };

  const pick = async (next: File) => {
    setFile(next);
    setRows(null);
    setCheck(null);
    setReadError(null);
    setReading(true);
    try {
      const { readEmployeeFile } = await import('./readEmployeeFile');
      const result = await readEmployeeFile(next);
      if ('error' in result) setReadError(t(`impRead_${result.error}`));
      else {
        setRows(result.rows);
        runCheck(result.rows, departmentId);
      }
    } catch {
      setReadError(t('impRead_broken'));
    } finally {
      setReading(false);
    }
  };
  const clear = () => {
    checkSeq.current++;
    setChecking(false);
    setFile(null);
    setRows(null);
    setCheck(null);
    setReadError(null);
  };

  const bad = check ? check.total - check.valid : 0;
  const badRows = check?.rows.filter((r) => r.errors.length) ?? [];
  const ready = !!check && check.valid > 0 && !check.plan_error && !checking && !reading;

  const downloadErrors = () => exportExcel(badRows.map((r) => ({
    [t('impRowNo')]: r.row,
    [t('hrFirstName')]: [r.first_name, r.last_name].filter(Boolean).join(' '),
    [t('hrPhone')]: r.phone,
    [t('impProblem')]: r.errors.join(' · '),
  })), 'employee_import_errors', t('impErrorsTitle'));

  const run = async () => {
    setSaving(true);
    try {
      const res = await postApi<{ data: ImportDone }>('/employee/import', { rows, department_id: departmentId || null });
      Notific.success(t('impDone').replace('{n}', String(res.data.data.created)));
      onImported(res.data.data);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  const submit = () => {
    if (!ready || !check) return;
    if (bad) Notific.confirm(t('impSkipConfirm').replace('{bad}', String(bad)).replace('{n}', String(check.valid)), run);
    else run();
  };

  const departmentOptions = [{ value: PENDING, label: t('impPendingDept') }, ...departments];

  return (
    <SettingModal title={t('impTitle')} hint={t('impHint')} icon="fa-file-import" saving={saving} onClose={onClose} onSubmit={submit}
      className="is-steps emi-modal" keyboard={false} wide
      submit={{ label: t('impSubmit').replace('{n}', String(check?.valid ?? 0)), icon: 'fa-file-import', disabled: !ready }}
    >
      <Form fluid formValue={form} onChange={(value) => {
        const next = value as { department_id: number };
        if (rows && next.department_id !== departmentId) runCheck(rows, next.department_id);
        setForm(next);
      }}>
        <FormStep no={1} done={downloaded || !!file} title={t('impStepTemplate')} hint={t('impStepTemplateHint')}>
          <div className="is-wide emi-template">
            <span className="emi-template-icon"><i className="fa-solid fa-file-excel" /></span>
            <span className="emi-template-text">
              <b>{t('impTemplateName')}</b>
              <small>{t('impTemplateFields')}</small>
              <small className="is-muted"><i className="fa-solid fa-circle-info" /> {t('impTemplateLater')}</small>
            </span>
            <Button appearance="primary" className="emi-template-btn" loading={downloading} disabled={!provinces.length} onClick={downloadTemplate}>
              <i className="fa-solid fa-download" /> {t('impDownload')}
            </Button>
          </div>
        </FormStep>

        <FormStep no={2} done={!!rows} title={t('impStepFile')} hint={t('impStepFileHint')}>
          <div className="emi-file">
            <span className="form-label">{t('impFile')}<span className="text-danger">*</span></span>
            <AttachmentPicker file={file} onPick={pick} onClear={clear} accept=".xlsx" hint={t('impFileHint')} icon="fa-file-excel" />
          </div>
          <PickerField name="department_id" label={t('impDepartment')} data={departmentOptions} cleanable={false}
            searchable={departmentOptions.length > 8} placeholder={t('select')} />
          <small className="is-wide emi-dept-note"><i className="fa-solid fa-circle-info" /> {t('impDepartmentNote')}</small>
        </FormStep>

        <FormStep no={3} done={ready} title={t('impStepCheck')} hint={t('impStepCheckHint')}>
          {(reading || checking) && (
            <p className="is-wide emi-wait"><i className="fa-solid fa-spinner fa-spin" /> {t(reading ? 'impReading' : 'impChecking')}</p>
          )}
          {!reading && readError && <p className="is-wide emi-alert is-bad"><i className="fa-solid fa-triangle-exclamation" /> {readError}</p>}
          {!file && !readError && <p className="is-wide emi-wait is-idle"><i className="fa-solid fa-arrow-up" /> {t('impPickFirst')}</p>}
          {check && !checking && !reading && (
            <>
              <div className="is-wide emi-stats">
                <span className="emi-stat"><b>{check.total.toLocaleString('en-US')}</b><small>{t('impRowsInFile')}</small></span>
                <span className="emi-stat is-good"><b>{check.valid.toLocaleString('en-US')}</b><small>{t('impReady')}</small></span>
                <span className={`emi-stat${bad ? ' is-bad' : ''}`}><b>{bad.toLocaleString('en-US')}</b><small>{t('impToFix')}</small></span>
                {check.seats && <span className="emi-stat is-plan"><b>{check.seats.left.toLocaleString('en-US')}</b><small>{t('impSeatsLeft')}</small></span>}
              </div>
              {check.plan_error && <p className="is-wide emi-alert is-bad"><i className="fa-solid fa-box" /> {check.plan_error}</p>}
              {!!check.valid && (
                <p className="is-wide emi-alert is-info">
                  <i className="fa-solid fa-sitemap" /> {t('impIntoDept').replace('{dept}', check.department.name)}
                  {check.department.created && <> · {t('impDeptCreated')}</>}
                </p>
              )}
              {!bad && !!check.valid && <p className="is-wide emi-alert is-good"><i className="fa-solid fa-circle-check" /> {t('impAllGood')}</p>}
              {!!bad && (
                <div className="is-wide emi-errors">
                  <header>
                    <span><b>{t('impErrorsTitle')}</b><small>{t('impErrorsHint')}</small></span>
                    <button type="button" className="acc-rp-btn" onClick={downloadErrors}><i className="fa-solid fa-file-excel" /> Excel</button>
                  </header>
                  <div className="emi-errors-scroll">
                    <table>
                      <thead>
                        <tr><th>{t('impRowNo')}</th><th>{t('hrFirstName')}</th><th>{t('hrPhone')}</th><th>{t('impProblem')}</th></tr>
                      </thead>
                      <tbody>
                        {badRows.slice(0, SHOW_ERRORS).map((r) => (
                          <tr key={r.row}>
                            <td className="is-num">{r.row}</td>
                            <td>{[r.first_name, r.last_name].filter(Boolean).join(' ') || '—'}</td>
                            <td>{r.phone || '—'}</td>
                            <td><ul>{r.errors.map((e) => <li key={e}>{e}</li>)}</ul></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {badRows.length > SHOW_ERRORS && <small className="emi-more">{t('impMoreErrors').replace('{n}', String(badRows.length - SHOW_ERRORS))}</small>}
                </div>
              )}
            </>
          )}
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default EmployeeImport;
