import { useState } from 'react';
import { Form, NumberInput } from 'rsuite';
import { putApi } from '../../../utils/configApi';
import { toThousands } from '../../../utils/formater';
import { useT } from '../../../context/LanguageContext';
import { FormSection, SettingModal } from '../../account/setting/settingKit';
import { runSave } from '../../account/setting/settingApi';
import { KIP, type Payroll } from './payrollApi';

/** "21,500" / "21,512.5" — ອັດຕາແລກປ່ຽນ (ສູງສຸດ 4 ຕຳແໜ່ງ ຄືທີ່ backend ເກັບ) */
export const rateText = (rate: unknown) => (Number(rate) || 0).toLocaleString('en-US', { maximumFractionDigits: 4 });

/**
 * ແກ້ອັດຕາແລກປ່ຽນຂອງໃບຮ່າງສະກຸນຕ່າງປະເທດ → PUT /payroll/rate/:id { rate } (ຫວ່າງ = ໃຊ້ອັດຕາຂອງວັນສິ້ນຮອບ ຈາກຕັ້ງຄ່າບັນຊີ);
 * backend ຄິດທຸກແຖວໃໝ່ (ອາກອນ / ປກສ ເປັນກີບ) ແລ້ວສົ່ງໃບໃໝ່ກັບມາ
 */
const PayrollRateModal = ({ payroll, onClose, onSaved }: { payroll: Payroll; onClose: () => void; onSaved: (payroll: Payroll) => void }) => {
  const t = useT();
  const code = payroll.currency?.code ?? '';
  const manual = Number(payroll.fx_rate_manual) === 1;
  const [rate, setRate] = useState<number | null>(manual ? Number(payroll.fx_rate) || null : null);
  const [saving, setSaving] = useState(false);

  const save = (value: number | '') => runSave(async () => {
    const res = await putApi(`/payroll/rate/${btoa(String(payroll._uuid))}`, { rate: value });
    onSaved(res.data.data);
    onClose();
  }, setSaving);

  return (
    <SettingModal compact title={`${t('payFxEdit')} ${code}`} hint={t('payFxEditHint')} icon="fa-coins" saving={saving} onClose={onClose}
      onSubmit={() => save(rate && rate > 0 ? rate : '')}
    >
      <Form fluid>
        <FormSection>
          <div className="rs-form-group is-wide">
            <label className="form-label">{t('payFxRate')} · 1 {code} = ? {t('payFxPer')}</label>
            <NumberInput value={rate} min={0} controls={false} prefix={KIP.symbol} formatter={toThousands}
              placeholder={payroll.fx_rate && !manual ? rateText(payroll.fx_rate) : undefined}
              onChange={(v) => setRate(v === '' || v === null ? null : Math.max(0, Number(String(v).replace(/,/g, '')) || 0))}
            />
          </div>
          {manual && (
            <button type="button" className="acc-rp-btn is-wide pay-fx-auto" disabled={saving} onClick={() => save('')}>
              <i className="fa-solid fa-rotate-left" /> {t('payFxUseAuto')}
            </button>
          )}
        </FormSection>
      </Form>
    </SettingModal>
  );
};

export default PayrollRateModal;
