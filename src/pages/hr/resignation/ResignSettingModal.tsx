import { useEffect, useState } from 'react';
import { Loader, NumberInput, SelectPicker, Toggle } from 'rsuite';
import { getApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { FormStep, SettingModal } from '../../account/setting/settingKit';
import { useSettingList } from '../../account/setting/settingApi';
import { RESIGN_KINDS, type ResignSetting } from './resignApi';

type LeaveType = { _uuid: number; name: string; status: number };

/** ສະວິດ + ຫົວຂໍ້ + ຄຳອະທິບາຍ (ແບບດຽວກັບ ຕັ້ງຄ່າເງິນເດືອນ) */
const PolicyRow = ({ on, onChange, title, hint }: { on: boolean; onChange: (on: boolean) => void; title: string; hint: string }) => {
  const t = useT();
  return (
    <label className={`is-wide pay-policy-row${on ? ' is-on' : ''}`}>
      <Toggle checked={on} onChange={onChange} disabled={!canEdit} />
      <span>
        <b>{title}</b>
        <small>{hint}</small>
      </span>
      <em>{t(on ? 'rsYes' : 'rsNo')}</em>
    </label>
  );
};

/**
 * ຕັ້ງຄ່າການລາອອກ (ຂອງບໍລິສັດ) — % ເງິນຊົດເຊີຍຕາມເຫດຜົນ (ຄ່າເລີ່ມຕົ້ນຕາມກົດໝາຍແຮງງານ), ອາກອນ / ປກສ ຂອງເງິນຊົດເຊີຍ,
 * ຈ່າຍຄືນມື້ລາພັກທີ່ເຫຼືອ (ປະເພດລາ). ການລາອອກທີ່ຍັງລໍຖ້າ ຄິດຄືນຕອນອະນຸມັດ; ໃບເງິນເດືອນຮ່າງຄິດໃໝ່ທັນທີ
 */
const ResignSettingModal = ({ onClose, onSaved }: { onClose: () => void; onSaved?: () => void }) => {
  const t = useT();
  const [values, setValues] = useState<ResignSetting | null>(null);
  const [saving, setSaving] = useState(false);
  const { rows: leaveTypes } = useSettingList<LeaveType>('/leave-type/fetch');

  useEffect(() => {
    getApi('/resignation/setting')
      .then((res) => setValues(res.data.data))
      .catch((error) => Notific.error(getErrorMessage(error)));
  }, []);

  const set = <K extends keyof ResignSetting>(key: K, value: ResignSetting[K]) => setValues((v) => (v ? { ...v, [key]: value } : v));
  const setRate = (kind: number, rate: number) => setValues((v) => (v ? { ...v, severance_rates: { ...v.severance_rates, [kind]: rate } } : v));

  const submit = async () => {
    if (!values) return;
    if (values.leave_payout && !values.leave_payout_type_id) return Notific.warning('rsPickLeaveType');
    try {
      setSaving(true);
      const res = await putApi('/resignation/setting', values);
      setValues(res.data.data);
      Notific.success('saveSuccessDone');
      onSaved?.();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const types = leaveTypes.filter((lt) => Number(lt.status) === 1 || lt._uuid === values?.leave_payout_type_id)
    .map((lt) => ({ value: lt._uuid, label: lt.name }));

  return (
    <SettingModal title={t('rsSettingTitle')} hint={t('rsSettingHint')} icon="fa-sliders" saving={saving} onClose={onClose} onSubmit={submit}
      className="is-steps rsn-setting" submit={{ label: t('save'), icon: 'fa-check', disabled: !canEdit || !values }}
    >
      {!values ? (
        <div className="text-center py-4"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <>
          <FormStep no={1} done title={t('rsRatesTitle')} hint={t('rsRatesHint')}>
            <div className="is-wide rsn-rates">
              {RESIGN_KINDS.map((k) => {
                const rate = Number(values.severance_rates[k.value]) || 0;
                const preset = Number(values.default_rates[k.value]) || 0;
                return (
                  <div key={k.value} className={`rsn-rate${rate ? ' is-paid' : ''}`}>
                    <span className="mv-kind-opt"><i className={`fa-solid ${k.icon}`} /> {t(k.label)}</span>
                    <NumberInput size="sm" min={0} max={100} step={0.5} value={rate} disabled={!canEdit} postfix="%"
                      onChange={(v) => setRate(k.value, Math.max(0, Math.min(100, Number(v) || 0)))} />
                    <small>{rate === preset ? t('rsRateLaw') : `${t('rsRateLawIs')} ${preset}%`}</small>
                  </div>
                );
              })}
            </div>
            <p className="is-wide pay-field-hint rsn-rates-note"><i className="fa-solid fa-scale-balanced" /> {t('rsRatesNote')}</p>
          </FormStep>

          <FormStep no={2} done title={t('rsTaxTitle')} hint={t('rsTaxHint')}>
            <PolicyRow on={!values.severance_untaxed} onChange={(on) => set('severance_untaxed', !on)} title={t('rsTaxed')} hint={t('rsTaxedHint')} />
            <PolicyRow on={!values.severance_no_sso} onChange={(on) => set('severance_no_sso', !on)} title={t('rsInSso')} hint={t('rsInSsoHint')} />
          </FormStep>

          <FormStep no={3} done={values.leave_payout} title={t('rsLeaveTitle')} hint={t('rsLeaveHint')}>
            <PolicyRow on={values.leave_payout} onChange={(on) => set('leave_payout', on)} title={t('rsLeavePayoutOn')} hint={t('rsLeavePayoutOnHint')} />
            {values.leave_payout && (
              <div className="is-wide">
                <div className="rsn-field">
                  <label className="form-label">{t('rsLeaveType')} <span className="text-danger">*</span></label>
                  <SelectPicker block cleanable={false} searchable={false} data={types} value={values.leave_payout_type_id} disabled={!canEdit}
                    placeholder={t('select')} onChange={(v) => set('leave_payout_type_id', Number(v) || null)} popupClassName="acc-book-menu" />
                  <small className="pay-field-hint">{t('rsLeaveTypeHint')}</small>
                </div>
              </div>
            )}
          </FormStep>
        </>
      )}
    </SettingModal>
  );
};

export default ResignSettingModal;
