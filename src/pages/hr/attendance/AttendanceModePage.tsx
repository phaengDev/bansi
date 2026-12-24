import { useState } from 'react';
import { Form, SelectPicker } from 'rsuite';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useEmployees } from '../../../utils/selectOption';
import { useT } from '../../../context/LanguageContext';
import { CardAction, ChoiceTiles, FormStep, ListState, MetaChip, SettingCard, SettingModal, SettingToolbar } from '../../account/setting/settingKit';
import { useSettingList } from '../../account/setting/settingApi';
import { fullName, type EmployeeRef } from '../hrApi';
import { employeeLabel } from '../hrKit';
import { useBranchView } from '../branch/branchKit';
import { ATT_MODES, ATT_NO_DEDUCT, ATT_NO_SCAN, ATT_NORMAL } from './attendanceApi';

/** ແຖວຂອງ GET /employee/attendance-mode — ຄົນທີ່ HR ຍົກເວັ້ນ (ຍັງເຮັດວຽກ) */
type ExemptPerson = EmployeeRef & {
  gender?: number;
  attendance_mode: number;
  position?: { _uuid: number; position_name: string } | null;
};

/** ສີຂອງບັດ / ປ້າຍຕາມຮູບແບບ */
const CARD_TONE: Record<number, string> = { [ATT_NO_SCAN]: 'is-sky', [ATT_NO_DEDUCT]: 'is-gold' };

const saveMode = (employeeId: number, mode: number) => putApi(`/employee/attendance-mode/${btoa(String(employeeId))}`, { mode });

/**
 * ເພີ່ມ / ປ່ຽນ ຮູບແບບການເຂົ້າວຽກຂອງ 1 ຄົນ — 1 ເລືອກພະນັກງານ (ແກ້ໄຂ = ລັອກຄົນ), 2 ບໍ່ຕ້ອງສະແກນ ຫຼື ສະແກນແຕ່ບໍ່ຫັກເງິນ
 */
const AttendanceModeForm = ({ person, taken, onClose, onSaved }: {
  person: ExemptPerson | null;
  taken: Set<number>;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const employees = useEmployees();
  const [employeeId, setEmployeeId] = useState<number | null>(person?._uuid ?? null);
  const [mode, setMode] = useState(person?.attendance_mode ?? ATT_NO_SCAN);
  const [saving, setSaving] = useState(false);
  const options = employees
    .filter((e) => e._uuid === person?._uuid || !taken.has(e._uuid))
    .map((e) => ({ value: e._uuid, label: e.label, employee: e }));

  const submit = async () => {
    if (!employeeId) return Notific.warning('amPickPerson');
    try {
      setSaving(true);
      await saveMode(employeeId, mode);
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
    <SettingModal title={t(person ? 'amEdit' : 'amAdd')} hint={t('amFormHint')} icon="fa-user-tie" saving={saving}
      onClose={onClose} onSubmit={submit} wide className="is-steps" submit={{ label: t('save'), icon: 'fa-check' }}
    >
      <Form fluid>
        <FormStep no={1} done={!!employeeId} title={t('amStepWho')} hint={t('amStepWhoHint')}>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('hrEmployee')} <span className="text-danger">*</span></label>
            <SelectPicker block data={options} value={employeeId} onChange={(v) => setEmployeeId((v as number | null) ?? null)}
              placeholder={t('select')} disabled={!!person} cleanable={false} popupClassName="acc-book-menu"
              renderOption={employeeLabel} renderValue={employeeLabel} locale={{ searchPlaceholder: t('search'), noResultsText: t('noData') }}
            />
          </div>
        </FormStep>
        <FormStep no={2} done title={t('amStepMode')} hint={t('amStepModeHint')}>
          <ChoiceTiles className="is-wide" label={t('amField')} value={mode} onChange={setMode}
            options={[ATT_NO_SCAN, ATT_NO_DEDUCT].map((value) => ({
              value, label: t(ATT_MODES[value].label), icon: ATT_MODES[value].icon, hint: t(`${ATT_MODES[value].label}Short`),
            }))}
          />
          <p className="is-wide my-form-note"><i className={`fa-solid ${ATT_MODES[mode].icon}`} /> {t(ATT_MODES[mode].hint)}</p>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

/**
 * ຍົກເວັ້ນລາຍຄົນ — HR ເລືອກເອງວ່າໃຜບໍ່ຕ້ອງສະແກນ (ຫົວໜ້າ / ຜູ້ບໍລິຫານ) ຫຼື ສະແກນແຕ່ບໍ່ຫັກເງິນ; ຄົນອື່ນທັງໝົດຕ້ອງສະແກນຕາມປົກກະຕິ.
 * ລະບົບບໍ່ເດົາຈາກຕຳແໜ່ງ ເພາະແຕ່ລະບໍລິສັດຕ່າງກັນ. ມີຜົນກັບເດືອນທີ່ຍັງບໍ່ຈ່າຍ; ລາບໍ່ໄດ້ເງິນຍັງຫັກ
 */
const AttendanceModePage = () => {
  const t = useT();
  const { rows, loading, reload } = useSettingList<ExemptPerson>('/employee/attendance-mode');
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<ExemptPerson | null | undefined>(undefined);
  const branches = useBranchView();
  const q = keyword.trim().toLowerCase();
  const inBranch = rows.filter((r) => branches.keep(r.branch_id));
  const shown = inBranch.filter((r) => !q || `${r.emp_code} ${fullName(r)} ${r.department?.depart_name ?? ''}`.toLowerCase().includes(q));
  const countOf = (mode: number) => inBranch.filter((r) => Number(r.attendance_mode) === mode).length;

  const restore = (row: ExemptPerson) =>
    Notific.confirm(`${t('amRestoreConfirm')} ${fullName(row)}`, async () => {
      try {
        await saveMode(row._uuid, ATT_NORMAL);
        Notific.success('saveSuccessDone');
        reload();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });

  return (
    <div className="acs-page">
      <SettingToolbar
        stats={[
          { label: t('amNoScan'), value: countOf(ATT_NO_SCAN) },
          { label: t('amNoDeduct'), value: countOf(ATT_NO_DEDUCT), tone: 'gold' },
        ]}
        keyword={keyword}
        onKeyword={setKeyword}
        addLabel={t('amAdd')}
        onAdd={() => setEditing(null)}
        canAdd={canEdit}
      >
        {branches.filter}
      </SettingToolbar>
      <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t('amNote')}</p>

      {!loading && !rows.length ? (
        <div className="acc-class-empty att-mode-empty">
          <i className="fa-solid fa-fingerprint" />
          <p>{t('amEmpty')}</p>
          <small>{t('amEmptyHint')}</small>
        </div>
      ) : (
        <ListState loading={loading} empty={!shown.length} icon="fa-user-tie">
          <div className="acs-grid">
            {shown.map((r) => {
              const meta = ATT_MODES[Number(r.attendance_mode)] ?? ATT_MODES[ATT_NO_SCAN];
              return (
                <SettingCard
                  key={r._uuid}
                  tone={CARD_TONE[Number(r.attendance_mode)] ?? 'is-sky'}
                  badge={<i className={`fa-solid ${meta.icon}`} />}
                  title={fullName(r)}
                  subtitle={[branches.lineOf(r), r.position?.position_name].filter(Boolean).join(' · ')}
                  meta={<MetaChip icon={meta.icon} tone={Number(r.attendance_mode) === ATT_NO_DEDUCT ? 'gold' : undefined}>{t(meta.label)}</MetaChip>}
                  pill={<span className={`att-mode-tag ${meta.tone}`}>{t(`${meta.label}Short`)}</span>}
                  active
                  canEdit={canEdit}
                  onEdit={() => setEditing(r)}
                  actions={<CardAction text icon="fa-fingerprint" label={t('amRestore')} disabled={!canEdit} onClick={() => restore(r)} />}
                />
              );
            })}
          </div>
        </ListState>
      )}

      {editing !== undefined && (
        <AttendanceModeForm person={editing} taken={new Set(rows.map((r) => r._uuid))} onClose={() => setEditing(undefined)} onSaved={reload} />
      )}
    </div>
  );
};

export default AttendanceModePage;
