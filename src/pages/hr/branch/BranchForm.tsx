import { useRef, useState } from 'react';
import { Form } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { useDistricts, useProvinces } from '../../../utils/selectOption';
import { ChoiceTiles, FormStep, PickerField, SettingModal } from '../../account/setting/settingKit';
import { nextCode, runSave, saveSetting } from '../../account/setting/settingApi';
import { LocationModal, LocationPreview, type CompanyLocationValue } from '../CompanyLocation';
import { WeekDays, WorkTimeFields, toHHmm, toTime, toggleDayOff, daysOffText } from '../workTimeKit';
import { workHours, workTimeText, type Company } from '../hrApi';
import { ownHours, type Branch } from './branchApi';

/**
 * ຟອມສາຂາ (4 ຂັ້ນ) — 1 ຂໍ້ມູນ (ລະຫັດ, ຊື່, ເບີໂທ), 2 ທີ່ຢູ່, 3 ຈຸດສະແກນ (ແຜນທີ່ + ໄລຍະ), 4 ເວລາເຮັດວຽກ:
 * ຕາມບໍລິສັດ ຫຼື ຕັ້ງເອງ (ເວລາເຂົ້າ-ອອກ + ພັກທ່ຽງ) ແລະ ວັນພັກປະຈຳອາທິດ ຕາມບໍລິສັດ ຫຼື ຕັ້ງເອງ
 */
const BranchForm = ({ data, codes, company, onClose, onSaved }: {
  data: Branch | null;
  /** ລະຫັດທີ່ມີແລ້ວ — ອອກລະຫັດຕໍ່ໄປໃຫ້ */
  codes: string[];
  /** ເວລາຂອງບໍລິສັດ (ສະແດງເປັນຄ່າຕັ້ງຕົ້ນ) */
  company: Company | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const provinces = useProvinces();
  const [saving, setSaving] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [location, setLocation] = useState<CompanyLocationValue>({
    lat: data?.latitude ?? null,
    lng: data?.longitude ?? null,
    radius: data?.scan_radius ?? company?.scan_radius ?? 50,
  });
  const [customHours, setCustomHours] = useState(!!data && ownHours(data));
  const [lunch, setLunch] = useState(data ? !!data.break_start && !!data.break_end : !!company?.break_start);
  const [customDays, setCustomDays] = useState(!!data && data.days_off !== null);
  const [daysOff, setDaysOff] = useState<number[]>(data?.days_off ?? company?.days_off ?? [6, 0]);
  const [inputs, setInputs] = useState<any>({
    branch_code: data?.branch_code ?? nextCode('BR-', codes, 2),
    name: data?.name ?? '',
    phone: data?.phone ?? '',
    province_id: data?.district?.province_id ?? null,
    district_id: data?.district_id ?? null,
    village: data?.village ?? '',
    work_start: toTime(data?.work_start ?? company?.work_start, '08:00'),
    work_end: toTime(data?.work_end ?? company?.work_end, '17:00'),
    break_start: toTime(data?.break_start ?? company?.break_start, '12:00'),
    break_end: toTime(data?.break_end ?? company?.break_end, '13:00'),
  });
  const districts = useDistricts(inputs.province_id);
  const model = createModel<any>({
    branch_code: requiredField(t('inputRequired'), 'string'),
    name: requiredField(t('inputRequired'), 'string'),
  });

  const handleChange = (next: any) => {
    if (next.province_id !== inputs.province_id) next = { ...next, district_id: null };
    setInputs(next);
  };

  const toggleDay = (day: number) => {
    const next = toggleDayOff(daysOff, day);
    if (!next) return Notific.warning('hrCompanyNeedWorkday');
    setDaysOff(next);
  };

  const start = toHHmm(inputs.work_start);
  const end = toHHmm(inputs.work_end);
  const breakStart = lunch ? toHHmm(inputs.break_start) : '';
  const breakEnd = lunch ? toHHmm(inputs.break_end) : '';
  const pinned = location.lat !== null && location.lng !== null;
  const companyTime = company ? workTimeText(company.work_start, company.work_end, company.break_start, company.break_end, t('hrLunchBreak')) : '';
  const companyDays = company ? daysOffText(company.days_off, t) || t('brNoDayOff') : '';

  const submit = async () => {
    if (!formRef.current?.check()) return;
    if (inputs.province_id && !inputs.district_id) return Notific.warning('hrCompanyDistrictRequired');
    if (customHours) {
      if (!start || !end || end <= start) return Notific.warning('hrCompanyTimeOrder');
      if (lunch && !(start < breakStart && breakStart < breakEnd && breakEnd < end)) return Notific.warning('hrLunchOrder');
    }
    const payload = {
      branch_code: String(inputs.branch_code).trim().toUpperCase(),
      name: String(inputs.name).trim(),
      phone: String(inputs.phone ?? '').trim(),
      district_id: inputs.district_id || null,
      village: String(inputs.village ?? '').trim(),
      latitude: location.lat ?? '',
      longitude: location.lng ?? '',
      scan_radius: location.radius,
      own_hours: customHours ? 1 : 0,
      work_start: start,
      work_end: end,
      break_start: breakStart,
      break_end: breakEnd,
      own_days_off: customDays ? 1 : 0,
      days_off: daysOff.join(','),
      ...(data ? {} : { status: 1, sort: codes.length + 1 }),
    };
    if (await runSave(() => saveSetting('/branch', data?._uuid, payload), setSaving)) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t(data ? 'brEdit' : 'brAdd')} hint={t('brFormHint')} icon="fa-code-branch" saving={saving}
      onClose={onClose} onSubmit={submit} className="is-steps hr-branch-modal" keyboard={false} wide
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={handleChange}>
        <FormStep no={1} done={!!String(inputs.name).trim()} title={t('brInfo')} hint={t('brInfoHint')}>
          <div className="is-wide acs-code-name">
            <InputField name="branch_code" label={t('code')} className="acc-book-upper" />
            <InputField name="name" label={t('brName')} placeholder={t('brNamePlaceholder')} icon={<i className="fa-solid fa-code-branch" />} />
          </div>
          <div className="is-wide">
            <InputField name="phone" label={t('hrCompanyPhone1')} required={false} icon={<i className="fa-solid fa-phone" />} placeholder="021 xxx xxx" />
          </div>
        </FormStep>

        <FormStep no={2} done={!!inputs.district_id} title={t('hrAddress')} hint={t('brAddressHint')}>
          <PickerField name="province_id" label={t('hrProvince')} data={provinces} required={false} placeholder={t('select')} />
          <PickerField name="district_id" label={t('hrDistrict')} data={districts} required={!!inputs.province_id}
            placeholder={inputs.province_id ? t('select') : t('hrPickProvinceFirst')} disabled={!inputs.province_id}
          />
          <div className="is-wide">
            <InputField name="village" label={t('hrVillage')} required={false} icon={<i className="fa-solid fa-location-dot" />} />
          </div>
        </FormStep>

        <FormStep no={3} done={pinned} title={t('brScanPoint')} hint={t('brScanPointHint')}
          note={pinned ? <><i className="fa-solid fa-circle-dot" /> {t('hrCompanyRadiusNote')} {location.radius} {t('hrMeters')}</> : undefined}
        >
          <div className="is-wide">
            <LocationPreview {...location}>
              <button type="button" className="acc-rp-btn is-primary" onClick={() => setMapOpen(true)}>
                <i className="fa-solid fa-map-location-dot" /> {t(pinned ? 'hrCompanyEditLocation' : 'hrCompanyPickOnMap')}
              </button>
            </LocationPreview>
          </div>
        </FormStep>

        <FormStep no={4} done title={t('hrCompanyWorkTime')} hint={t('brWorkTimeHint')}
          note={customHours && workHours(start, end, breakStart, breakEnd) > 0
            ? <><i className="fa-solid fa-clock" /> {workHours(start, end, breakStart, breakEnd)} {t('hrCompanyHoursPerDay')}</> : undefined}
        >
          <ChoiceTiles<number>
            className="is-wide"
            label={t('brHours')}
            value={customHours ? 1 : 0}
            onChange={(value) => setCustomHours(value === 1)}
            options={[
              { value: 0, label: t('brSameAsCompany'), icon: 'fa-building', hint: companyTime },
              { value: 1, label: t('brOwnHours'), icon: 'fa-clock', hint: t('brOwnHoursHint') },
            ]}
          />
          {customHours && <WorkTimeFields hasBreak={lunch} onBreak={setLunch} />}
          <ChoiceTiles<number>
            className="is-wide"
            label={t('hrCompanyDaysOff')}
            value={customDays ? 1 : 0}
            onChange={(value) => setCustomDays(value === 1)}
            options={[
              { value: 0, label: t('brSameAsCompany'), icon: 'fa-building', hint: companyDays },
              { value: 1, label: t('brOwnDaysOff'), icon: 'fa-calendar-week', hint: t('brOwnDaysOffHint') },
            ]}
          />
          {customDays && (
            <div className="is-wide">
              <WeekDays daysOff={daysOff} onToggle={toggleDay} />
            </div>
          )}
        </FormStep>
      </Form>

      {mapOpen && (
        <LocationModal value={location} applyLabel={t('ok')} onClose={() => setMapOpen(false)}
          onApply={(next) => {
            setLocation(next);
            setMapOpen(false);
          }}
        />
      )}
    </SettingModal>
  );
};

export default BranchForm;
