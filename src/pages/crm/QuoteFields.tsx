import { useMemo, useState } from 'react';
import { DatePicker, Form, Input, NumberInput, SelectPicker } from 'rsuite';
import moment from 'moment';
import { CurrencyPicker } from '../../components/Elements/CurrencyPicker';
import { useEmployees, type EmployeeOption, type OptionOf } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import { ChoiceTiles, FormStep } from '../account/setting/settingKit';
import { amountFormatter } from '../account/gl/glKit';
import { AR, usePartners, type Partner } from '../account/arap/arapApi';
import PartnerPicker from '../account/arap/PartnerPicker';
import { useMyEmployee } from '../account/accountMenus';
import { HrAvatar, employeeLabel } from '../hr/hrKit';
import TaskAssigneePicker from '../hr/task/TaskAssigneePicker';
import type { TaskPerson } from '../hr/task/taskApi';
import { DOC_TYPES, DOC_TYPE_ORDER, personName, useCrmTeams, type Quote, type QuoteTeam } from './crmApi';
import { TeamTag } from './crmKit';
import { validBeforeDate, type QuoteDraft } from './quoteDraft';

/** ໃຊ້ໄດ້ຈັກມື້ (ປຸ່ມດ່ວນ) */
const VALID_DAYS = [7, 15, 30, 60];
/** ກົງກັບ MAX_FOLLOWERS ຂອງ api */
const MAX_FOLLOWERS = 30;
type TeamOption = { value: number; label: string; team: Pick<QuoteTeam, 'name' | 'color' | 'status'> };

/**
 * ແຜງຂໍ້ມູນຕິດຕາມຂອງເອກະສານ (ດ້ານຂ້າງຂອງໜ້າ Excel): 1 ລູກຄ້າ + ຜູ້ຕິດຕໍ່, 2 ປະເພດ / ຫົວຂໍ້ / ວັນທີ,
 * 3 ມູນຄ່າ (ປ້ອນເອງ — ໄວ້ລວມຍອດ), 4 ຜູ້ຮັບຜິດຊອບ + ທີມ + ຜູ້ຕິດຕາມນຳ + ໝາຍເຫດພາຍໃນ.
 * ທີມທີ່ຍັງບໍ່ໄດ້ເລືອກ (ເອກະສານໃໝ່) = ທີມທຳອິດຂອງຜູ້ຮັບຜິດຊອບ (ຄືກັບ api — defaultTeamOf)
 */
const QuoteFields = ({ draft, onChange, quote, checked }: {
  draft: QuoteDraft;
  onChange: (patch: Partial<QuoteDraft>) => void;
  quote?: Quote | null;
  checked: boolean;
}) => {
  const t = useT();
  const { rows: partners, reload: reloadPartners } = usePartners();
  const employees = useEmployees();
  const me = useMyEmployee();
  const [picking, setPicking] = useState(false);
  const ownerId = draft.ownerId === undefined ? (me?._uuid ?? null) : draft.ownerId;
  const { data: teamData } = useCrmTeams();
  const teams = useMemo(() => teamData?.data ?? [], [teamData]);
  /** ທີມຂອງຜູ້ຮັບຜິດຊອບ (ຫົວໜ້າ ຫຼື ສະມາຊິກ) — id ນ້ອຍສຸດກ່ອນ ຄືກັບ api */
  const autoTeam = useMemo(() => (ownerId
    ? [...teams].sort((a, b) => a._uuid - b._uuid).find((tm) => tm.leader_id === ownerId || tm.members.some((m) => m.employee_id === ownerId))?._uuid ?? null
    : null), [teams, ownerId]);
  const teamId = draft.teamId === undefined ? autoTeam : draft.teamId;
  const teamOptions = useMemo(() => {
    const list: TeamOption[] = teams.map((tm) => ({ value: tm._uuid, label: tm.name, team: tm }));
    // ທີມທີ່ປິດແລ້ວຂອງໃບເດີມ — ຍັງສະແດງ / ຮັກສາໄວ້ໄດ້
    if (quote?.team && !list.some((o) => o.value === quote.team!._uuid)) list.push({ value: quote.team._uuid, label: quote.team.name, team: quote.team });
    return list;
  }, [teams, quote]);

  // ປ່ຽນລູກຄ້າ: ຊ່ອງຜູ້ຕິດຕໍ່ທີ່ວ່າງ ຫຼື ຍັງເປັນຂອງລູກຄ້າເກົ່າ → ເອົາຂອງລູກຄ້າໃໝ່ (ທີ່ພິມເອງບໍ່ແຕະ)
  const pickPartner = (id: number | null, picked: Partner | null) => {
    const before = partners.find((p) => p._uuid === draft.partnerId);
    const swap = (current: string, old: string | null | undefined, next: string | null | undefined) =>
      (!current.trim() || current === (old ?? '') ? next ?? '' : current);
    onChange({
      partnerId: id,
      contactName: swap(draft.contactName, before?.contact_person, picked?.contact_person),
      contactPhone: swap(draft.contactPhone, before?.phone, picked?.phone),
      contactEmail: swap(draft.contactEmail, before?.email, picked?.email),
    });
  };

  const people = useMemo(() => {
    const list: TaskPerson[] = employees.map((e) => ({ employee_id: e._uuid, emp_code: e.emp_code, first_name: e.first_name, last_name: e.last_name, profile_url: e.profile_url ?? null, department: e.department }));
    for (const f of quote?.followers ?? []) if (!list.some((p) => p.employee_id === f.employee_id)) list.push({ ...f, profile_url: f.profile_url ?? null });
    return list;
  }, [employees, quote]);
  const personOf = (id: number) => people.find((p) => p.employee_id === id);
  const ownerOptions = useMemo(() => {
    const list = employees.map((e) => ({ value: e._uuid, label: e.label, employee: e }));
    if (quote?.owner && !list.some((o) => o.value === quote.owner!.employee_id)) {
      const o = quote.owner;
      const label = `${o.emp_code} ${personName(o)}`;
      const employee: OptionOf<EmployeeOption> = { _uuid: o.employee_id, emp_code: o.emp_code, first_name: o.first_name, last_name: o.last_name, profile_url: o.profile_url, department: null, user_id: null, label, value: o.employee_id };
      list.push({ value: o.employee_id, label, employee });
    }
    return list;
  }, [employees, quote]);
  const followers = draft.followerIds.filter((id) => id !== ownerId);
  const validDays = draft.validUntil ? moment(draft.validUntil).startOf('day').diff(moment(draft.quoteDate).startOf('day'), 'days') : null;
  const validBad = validBeforeDate(draft);

  return (
    <Form fluid className="crm-fields">
      <FormStep no={1} done={!!draft.partnerId} title={t('crmStepCustomer')} hint={t('crmStepCustomerHint')}>
        <div className="is-wide rs-form-group">
          <label className="form-label">{t('crmCustomer')}<span className="text-danger">*</span></label>
          <PartnerPicker kind={AR} partners={partners} reload={reloadPartners} value={draft.partnerId} onChange={pickPartner} keepCurrent
            invalid={checked && !draft.partnerId} placeholder={t('crmPickCustomer')}
          />
        </div>
        <div className="is-wide rs-form-group">
          <label className="form-label">{t('crmContactName')}</label>
          <Input value={draft.contactName} onChange={(v) => onChange({ contactName: v })} maxLength={150} />
        </div>
        <div className="rs-form-group">
          <label className="form-label">{t('crmContactPhone')}</label>
          <Input value={draft.contactPhone} onChange={(v) => onChange({ contactPhone: v })} maxLength={50} inputMode="tel" />
        </div>
        <div className="rs-form-group">
          <label className="form-label">{t('crmContactEmail')}</label>
          <Input value={draft.contactEmail} onChange={(v) => onChange({ contactEmail: v })} maxLength={150} type="email" />
        </div>
      </FormStep>

      <FormStep no={2} done={!!draft.title.trim()} title={t('crmStepDoc')} hint={t('crmStepDocHint')}>
        <ChoiceTiles className="is-wide crm-doc-tiles" label={t('crmDocType')} value={draft.docType} onChange={(v) => onChange({ docType: v })}
          options={DOC_TYPE_ORDER.map((v) => ({ value: v, label: t(DOC_TYPES[v].label), icon: DOC_TYPES[v].icon }))}
        />
        <div className="is-wide rs-form-group">
          <label className="form-label">{t('crmQuoteTitle')}<span className="text-danger">*</span></label>
          <Input value={draft.title} onChange={(v) => onChange({ title: v })} maxLength={255} placeholder={t('crmQuoteTitlePlaceholder')}
            className={checked && !draft.title.trim() ? 'has-error' : ''}
          />
        </div>
        <div className="rs-form-group">
          <label className="form-label">{t('crmQuoteDate')}<span className="text-danger">*</span></label>
          <DatePicker value={draft.quoteDate} onChange={(d) => d && onChange({ quoteDate: d })} format="dd/MM/yyyy" cleanable={false} block oneTap />
        </div>
        <div className="rs-form-group">
          <label className="form-label">{t('crmValidUntil')}</label>
          <DatePicker value={draft.validUntil} onChange={(d) => onChange({ validUntil: d })} format="dd/MM/yyyy" block oneTap
            shouldDisableDate={(d) => moment(d).isBefore(moment(draft.quoteDate), 'day')} className={validBad ? 'has-error' : ''}
          />
        </div>
        <div className="is-wide acc-arap-chips" role="group" aria-label={t('crmValidUntil')}>
          {VALID_DAYS.map((n) => (
            <button key={n} type="button" className={validDays === n ? 'is-active' : ''} onClick={() => onChange({ validUntil: moment(draft.quoteDate).add(n, 'days').toDate() })}>
              {n} {t('days')}
            </button>
          ))}
        </div>
        {validBad && <p className="is-wide crm-field-error"><i className="fa-solid fa-triangle-exclamation" /> {t('crmValidBeforeDate')}</p>}
      </FormStep>

      <FormStep no={3} done={Number(draft.total) > 0} title={t('crmStepAmount')} hint={t('crmStepAmountHint')}>
        <div className="rs-form-group crm-amount">
          <label className="form-label">{t('crmAmount')}</label>
          <NumberInput value={draft.total ?? ''} min={0} controls={false} formatter={amountFormatter} placeholder="0"
            onChange={(v) => onChange({ total: v === '' || v === null ? null : Number(v) })}
          />
        </div>
        <div className="rs-form-group">
          <label className="form-label">{t('accountTypeCurrency')}</label>
          <CurrencyPicker value={draft.currencyId} placeholder="LAK" onChange={(v) => onChange({ currencyId: v })} />
        </div>
      </FormStep>

      <FormStep no={4} done={!!ownerId} title={t('crmStepTeam')} hint={t('crmStepTeamHint')}>
        <div className="is-wide rs-form-group">
          <label className="form-label">{t('crmOwner')}</label>
          <SelectPicker block data={ownerOptions} value={ownerId} onChange={(v) => onChange({ ownerId: (v as number | null) ?? null })} placeholder={t('crmOwnerPlaceholder')}
            renderOption={employeeLabel}
            renderValue={employeeLabel}
            popupClassName="acc-book-menu"
          />
        </div>
        <div className="is-wide rs-form-group">
          <label className="form-label">{t('crmTeam')}</label>
          <SelectPicker block data={teamOptions} value={teamId} onChange={(v) => onChange({ teamId: (v as number | null) ?? null })}
            placeholder={t(teams.length ? 'crmNoTeam' : 'crmNoTeamsYet')} searchable={teamOptions.length > 8} popupClassName="acc-book-menu"
            renderMenuItem={(_label: unknown, item: unknown) => <TeamTag team={(item as TeamOption).team} />}
            renderValue={(_value, item) => <TeamTag team={(item as TeamOption | undefined)?.team} />}
          />
          {draft.teamId === undefined && autoTeam && <small className="pay-field-hint">{t('crmTeamAutoHint')}</small>}
        </div>
        <div className="is-wide rs-form-group">
          <label className="form-label">{t('crmFollowers')}</label>
          <div className="task-people">
            {followers.map((id) => {
              const p = personOf(id);
              return (
                <span key={id} className="task-person">
                  <HrAvatar url={p?.profile_url} name={p?.first_name} size="sm" />
                  <b>{p ? personName(p) : `#${id}`}</b>
                  <button type="button" className="task-person-x" aria-label={t('delete')} onClick={() => onChange({ followerIds: draft.followerIds.filter((x) => x !== id) })}>
                    <i className="fa-solid fa-xmark" />
                  </button>
                </span>
              );
            })}
            <button type="button" className={`task-people-add${followers.length ? '' : ' is-empty'}`} title={t('crmAddFollowers')} aria-label={t('crmAddFollowers')} onClick={() => setPicking(true)}>
              <i className="fa-solid fa-plus" />{!followers.length && <span>{t('crmAddFollowers')}</span>}
            </button>
          </div>
          <small className="pay-field-hint">{t('crmFollowersHint')}</small>
        </div>
        <div className="is-wide rs-form-group">
          <label className="form-label"><i className="fa-solid fa-lock" /> {t('crmInternalNote')}</label>
          <Input as="textarea" rows={2} value={draft.note} onChange={(v) => onChange({ note: v })} maxLength={5000} placeholder={t('crmInternalNoteHint')} />
        </div>
      </FormStep>

      {picking && (
        <TaskAssigneePicker people={people.filter((p) => p.employee_id !== ownerId)} value={followers} onChange={(ids) => onChange({ followerIds: ids })} onClose={() => setPicking(false)}
          title={t('crmFollowers')} hint={t('crmFollowersHint')} max={MAX_FOLLOWERS} maxWarning="crmFollowersMax"
        />
      )}
    </Form>
  );
};

export default QuoteFields;
