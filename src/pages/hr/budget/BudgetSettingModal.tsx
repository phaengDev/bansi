import { useEffect, useState } from 'react';
import { Form, Loader, NumberInput } from 'rsuite';
import { putApi } from '../../../utils/configApi';
import { useT } from '../../../context/LanguageContext';
import { Notific } from '../../../utils/Notification';
import { useEmployees } from '../../../utils/selectOption';
import { FormSection, SettingModal, SwitchRow } from '../../account/setting/settingKit';
import { runSave } from '../../account/setting/settingApi';
import { useGetData } from '../attendance/attendanceApi';
import { AdvanceField } from '../payroll/advanceKit';
import TaskAssigneePicker from '../task/TaskAssigneePicker';
import { taskPersonOf } from '../task/taskApi';
import { fullName } from '../hrApi';
import { employeeLabel } from '../hrKit';
import type { BudgetSetting } from './budgetRequestApi';

const Names = ({ people, empty }: { people: { _uuid: number; name: string }[]; empty: string }) => (
  <div className="bgr-names">
    {people.length ? people.map((p) => <span key={p._uuid}><i className="fa-solid fa-user" /> {p.name}</span>) : <em>{empty}</em>}
  </div>
);

/**
 * ຕັ້ງຄ່າສະເໜີງົບ (HR) — ໃຜອະນຸມັດ (ຕິກສິດໃນໜ້າຜູ້ໃຊ້ລະບົບ), ໃຜສະເໜີໄດ້ (ຫົວໜ້າທີ່ມີລູກທີມ = ໄດ້ເອງ ແຕ່ປິດລາຍຄົນໄດ້, ເພີ່ມຄົນອື່ນໄດ້) ແລະ ກຳນົດສະຫຼຸບ
 */
const BudgetSettingModal = ({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const { data } = useGetData<{ data: BudgetSetting }>('/budget-request/setting');
  const setting = data?.data;
  const employees = useEmployees();
  const [days, setDays] = useState<number | null>(null);
  const [extra, setExtra] = useState<number[]>([]);
  const [blocked, setBlocked] = useState<number[]>([]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!setting) return;
    setDays(setting.settle_days);
    setExtra(setting.extra_ids);
    setBlocked(setting.blocked_ids ?? []);
  }, [setting]);

  const headIds = new Set((setting?.heads ?? []).map((h) => h._uuid));
  /** ຫົວໜ້າສະເໜີໄດ້ຢູ່ແລ້ວ — ບໍ່ຕ້ອງເລືອກຊ້ຳ */
  const people = employees.filter((e) => !headIds.has(e._uuid)).map(taskPersonOf);

  const submit = async () => {
    if (!days || days < 1 || days > 90) return Notific.warning('bgrDaysRange');
    if (await runSave(() => putApi('/budget-request/setting', { settle_days: days, extra_ids: extra, blocked_ids: blocked }), setSaving)) {
      onSaved();
      onClose();
    }
  };

  if (picking) {
    return (
      <TaskAssigneePicker people={people} value={extra} onChange={setExtra} onClose={() => setPicking(false)} max={people.length || 1}
        title={t('bgrExtraPeople')} hint={t('bgrExtraPeopleHint')}
      />
    );
  }
  return (
    <SettingModal title={t('bgrSetting')} hint={t('bgrSettingHint')} icon="fa-sliders" saving={saving} onClose={onClose} onSubmit={submit}
      submit={{ label: t('save'), disabled: !setting }}
    >
      {!setting ? <div className="text-center py-4"><Loader content={t('loadingDots')} vertical /></div> : (
        <Form fluid>
          <FormSection title={t('bgrApprovers')}>
            <div className="is-wide">
              <Names people={setting.approvers} empty={t('bgrNoApproverYet')} />
              <p className="bgr-tip"><i className="fa-solid fa-circle-info" /> {t('bgrApproversHint')}</p>
            </div>
          </FormSection>
          <FormSection title={t('bgrProposers')}>
            <div className="is-wide">
              {setting.heads.length ? (
                <div className="bgr-heads">
                  {setting.heads.map((head) => {
                    const on = !blocked.includes(head._uuid);
                    return (
                      <SwitchRow key={head._uuid} checked={on} end size="sm" label={head.name} className={on ? '' : 'is-off'}
                        onChange={(next) => setBlocked((list) => (next ? list.filter((id) => id !== head._uuid) : [...list, head._uuid]))}
                      >
                        {employeeLabel(null, { employee: employees.find((e) => e._uuid === head._uuid) }) ?? <b>{head.name}</b>}
                        {!on && <em>{t('bgrHeadOff')}</em>}
                      </SwitchRow>
                    );
                  })}
                </div>
              ) : <Names people={[]} empty={t('bgrNoHeads')} />}
              <p className="bgr-tip"><i className="fa-solid fa-circle-info" /> {t('bgrProposersHint')}</p>
            </div>
            <div className="is-wide bgr-extra">
              <span><b>{t('bgrExtraPeople')}</b><Names people={extra.map((id) => ({ _uuid: id, name: fullName(employees.find((e) => e._uuid === id)) || `#${id}` }))} empty={t('bgrNoExtra')} /></span>
              <button type="button" className="acc-rp-btn" onClick={() => setPicking(true)}><i className="fa-solid fa-user-plus" /> {t('bgrChoosePeople')}</button>
            </div>
          </FormSection>
          <FormSection title={t('bgrSettle')}>
            <AdvanceField label={t('bgrSettleDays')} required hint={t('bgrSettleDaysHint')}>
              <NumberInput value={days} min={1} max={90} postfix={t('days')} onChange={(v) => setDays(v === '' || v === null ? null : Math.round(Number(v)))} />
            </AdvanceField>
          </FormSection>
        </Form>
      )}
    </SettingModal>
  );
};

export default BudgetSettingModal;
