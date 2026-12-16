import { useState } from 'react';
import { DatePicker, Form, Input } from 'rsuite';
import moment from 'moment';
import { putApi } from '../../../utils/configApi';
import { useT } from '../../../context/LanguageContext';
import { FormSection, SettingModal } from '../../account/setting/settingKit';
import { runSave } from '../../account/setting/settingApi';
import { periodLabel } from '../attendance/attendanceApi';
import { cycleOfPeriod, type Payroll, usePayMoney } from './payrollApi';

/**
 * ຈ່າຍເງິນເດືອນ ຂອງບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ (useHrPays) — HR ຢືນຢັນຈົບເລີຍ: ບໍ່ເລືອກບັນຊີ, ບໍ່ລົງບັນຊີ, ບໍ່ບັນທຶກລາຍຈ່າຍ;
 * ເຫຼືອແຕ່ປະຫວັດການຈ່າຍ ແລະ ແຈ້ງພະນັກງານ. ບໍລິສັດທີ່ມີບັນຊີໃຊ້ PayrollPayModal
 */
const PayrollHrPayModal = ({ payroll, onClose, onPaid }: { payroll: Payroll; onClose: () => void; onPaid: (payroll: Payroll) => void }) => {
  const t = useT();
  const fx = usePayMoney(payroll.currency);
  const [saving, setSaving] = useState(false);
  const periodStart = moment(cycleOfPeriod(payroll.period, 0, payroll).start);
  const [date, setDate] = useState(new Date());
  const [description, setDescription] = useState(`${t('payPaySalary')} ${periodLabel(payroll.period)}`);

  const submit = () => runSave(async () => {
    const res = await putApi(`/payroll/pay/${btoa(String(payroll._uuid))}`, { pay_date: moment(date).format('YYYY-MM-DD'), description });
    onPaid(res.data.data);
    onClose();
  }, setSaving);

  return (
    <SettingModal title={`${t('payPaySalary')} ${periodLabel(payroll.period)}`} hint={t('payPayHrHint')} icon="fa-money-bill-transfer"
      saving={saving} onClose={onClose} onSubmit={submit} submit={{ label: t('payConfirmPay'), icon: 'fa-check' }}
    >
      <Form fluid>
        <div className="pay-pay-total">
          <span>
            <small>{t('payNetTotal')}</small>
            <b>{fx.money(payroll.total_net)}</b>
          </span>
          <em><i className="fa-solid fa-users" /> {payroll.employees} {t('hrPeople')}</em>
        </div>
        <FormSection>
          <div className="rs-form-group">
            <label className="form-label">{t('payDate')}<span className="text-danger">*</span></label>
            <DatePicker value={date} onChange={(d) => d && setDate(d)} oneTap format="dd/MM/yyyy" block cleanable={false}
              shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day') || moment(d).isBefore(periodStart, 'day')}
            />
          </div>
          <div className="rs-form-group">
            <label className="form-label">{t('payDescription')}</label>
            <Input value={description} onChange={setDescription} maxLength={255} />
          </div>
          {!payroll.complete && <p className="is-wide acc-bg-note is-warn"><i className="fa-solid fa-hourglass-half" /> {t('payIncompleteMonth')}</p>}
        </FormSection>
      </Form>
    </SettingModal>
  );
};

export default PayrollHrPayModal;
