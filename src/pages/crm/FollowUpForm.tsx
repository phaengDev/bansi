import { useState } from 'react';
import { DatePicker, Form, Input } from 'rsuite';
import moment from 'moment';
import { postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { ChoiceTiles, FormStep, SettingModal } from '../account/setting/settingKit';
import { ACTIVITY_KINDS, OUTCOMES, QUOTE_DRAFT, QUOTE_ON_HOLD, USER_KINDS, quoteIdOf, type Quote, type QuoteActivity, type UserKind } from './crmApi';
import { FollowUpDateField } from './crmKit';

/**
 * ບັນທຶກການຕິດຕາມ (POST /crm/quote/:id/activity) — 1 ລາຍລະອຽດ (ຕ້ອງຂຽນທຸກຄັ້ງ: ຄຸຍຫຍັງ, ລູກຄ້າຕອບແນວໃດ),
 * 2 ຕິດຕາມແບບໃດ (ໂທ, ນັດພົບ…) + ເມື່ອໃດ + ຜົນ, 3 ນັດຕິດຕາມເທື່ອໜ້າ (ມື້ນັ້ນແຈ້ງເຕືອນເຈົ້າຂອງ + ຜູ້ຕິດຕາມ).
 * ໃບທີ່ເປັນຮ່າງ + ນັດມື້ = ສົ່ງໃຫ້ລູກຄ້າແລ້ວ.
 * activity = ແກ້ລາຍການທີ່ບັນທຶກແລ້ວ (PUT /crm/activity/:id); ມື້ນັດແກ້ໄດ້ສະເພາະລາຍການລ່າສຸດຂອງໃບທີ່ຍັງເປີດ (nextEditable)
 */
const FollowUpForm = ({ quote, activity, nextEditable = true, onClose, onSaved }: {
  quote: Quote;
  activity?: QuoteActivity;
  nextEditable?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const [kind, setKind] = useState<UserKind>(() => (activity && USER_KINDS.includes(activity.kind as UserKind) ? activity.kind as UserKind : 'call'));
  const [happened, setHappened] = useState<Date>(() => (activity ? new Date(activity.happened_at) : new Date()));
  const [outcome, setOutcome] = useState<number>(() => (activity ? activity.outcome ?? 0 : 2));
  const [note, setNote] = useState(activity?.note ?? '');
  const [next, setNext] = useState<Date | null>(() => {
    if (activity) return activity.next_follow_up ? moment(activity.next_follow_up).toDate() : null;
    return moment().add(quote.status === QUOTE_ON_HOLD ? 7 : 3, 'days').toDate();
  });
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!note.trim()) return Notific.warning('crmNoteRequired');
    try {
      setSaving(true);
      const body = {
        kind,
        outcome: outcome || null,
        note: note.trim() || null,
        happened_at: moment(happened).toISOString(),
        ...(nextEditable ? { next_follow_up: next ? moment(next).format('YYYY-MM-DD') : null } : {}),
      };
      if (activity) await putApi(`/crm/activity/${btoa(String(activity._uuid))}`, body);
      else await postApi(`/crm/quote/${quoteIdOf(quote)}/activity`, body);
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
    <SettingModal title={t(activity ? 'crmEditFollowUp' : 'crmLogFollowUp')} hint={`${quote.quote_no} · ${quote.partner?.name ?? ''}`}
      icon={activity ? 'fa-pen-to-square' : 'fa-phone-volume'} saving={saving}
      onClose={onClose} onSubmit={submit} wide keyboard={false} className="is-steps" submit={{ label: t('save'), icon: 'fa-check' }}
    >
      <Form fluid>
        <FormStep no={1} done={!!note.trim()} title={t('crmStepDetails')} hint={t('crmStepDetailsHint')}>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('crmFollowNote')} <span className="text-danger">*</span></label>
            <Input as="textarea" rows={5} value={note} onChange={setNote} maxLength={2000} placeholder={t('crmFollowNotePlaceholder')} autoFocus />
          </div>
        </FormStep>

        <FormStep no={2} done title={t('crmStepHow')} hint={t('crmStepHowHint')}>
          <ChoiceTiles className="is-wide" label={t('crmFollowKind')} value={kind} onChange={setKind}
            options={USER_KINDS.map((k) => ({ value: k, label: t(ACTIVITY_KINDS[k].label), icon: ACTIVITY_KINDS[k].icon }))}
          />
          <div className="rs-form-group">
            <label className="form-label">{t('crmWhen')}</label>
            <DatePicker value={happened} onChange={(d) => d && setHappened(d)} format="dd/MM/yyyy HH:mm" cleanable={false} block
              shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day')}
            />
          </div>
          <ChoiceTiles className="is-wide" label={t('crmOutcome')} value={outcome} onChange={setOutcome}
            options={Object.entries(OUTCOMES).map(([value, o]) => ({ value: Number(value), label: t(o.label), icon: o.icon }))}
          />
        </FormStep>

        {nextEditable ? (
          <FormStep no={3} done={!!next} title={t('crmStepNext')} hint={t(quote.status === QUOTE_DRAFT ? 'crmStepNextDraftHint' : 'crmStepNextHint')}>
            <FollowUpDateField label={t('crmNextFollowUp')} value={next} onChange={setNext} />
            {!next && <p className="is-wide my-form-note"><i className="fa-regular fa-bell-slash" /> {t('crmNoNextNote')}</p>}
          </FormStep>
        ) : (
          <FormStep no={3} done title={t('crmStepNext')} hint={t('crmNextLockedHint')}>
            <p className="is-wide my-form-note">
              <i className="fa-regular fa-calendar" /> {next ? `${t('crmNextFollowUp')}: ${moment(next).format('DD/MM/YYYY')}` : t('crmNoNextSet')}
            </p>
          </FormStep>
        )}
      </Form>
    </SettingModal>
  );
};

export default FollowUpForm;
