import { useState } from 'react';
import { DatePicker, Form, Input } from 'rsuite';
import moment from 'moment';
import { postApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { ChoiceTiles, FormStep, SettingModal } from '../account/setting/settingKit';
import { ACTIVITY_KINDS, OUTCOMES, QUOTE_DRAFT, QUOTE_ON_HOLD, USER_KINDS, quoteIdOf, type Quote, type UserKind } from './crmApi';
import { FollowUpDateField } from './crmKit';

/**
 * ບັນທຶກການຕິດຕາມ (POST /crm/quote/:id/activity) — 1 ຕິດຕາມແບບໃດ (ໂທ, ນັດພົບ…) + ເມື່ອໃດ, 2 ຜົນ + ລາຍລະອຽດ,
 * 3 ນັດຕິດຕາມເທື່ອໜ້າ (ມື້ນັ້ນແຈ້ງເຕືອນເຈົ້າຂອງ + ຜູ້ຕິດຕາມ). ໃບທີ່ເປັນຮ່າງ + ນັດມື້ = ສົ່ງໃຫ້ລູກຄ້າແລ້ວ
 */
const FollowUpForm = ({ quote, onClose, onSaved }: { quote: Quote; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const [kind, setKind] = useState<UserKind>('call');
  const [happened, setHappened] = useState<Date>(new Date());
  const [outcome, setOutcome] = useState<number>(2);
  const [note, setNote] = useState('');
  const [next, setNext] = useState<Date | null>(() => moment().add(quote.status === QUOTE_ON_HOLD ? 7 : 3, 'days').toDate());
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!note.trim() && !outcome) return Notific.warning('crmNoteRequired');
    try {
      setSaving(true);
      await postApi(`/crm/quote/${quoteIdOf(quote)}/activity`, {
        kind,
        outcome,
        note: note.trim() || null,
        happened_at: moment(happened).toISOString(),
        next_follow_up: next ? moment(next).format('YYYY-MM-DD') : null,
      });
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
    <SettingModal title={t('crmLogFollowUp')} hint={`${quote.quote_no} · ${quote.partner?.name ?? ''}`} icon="fa-phone-volume" saving={saving}
      onClose={onClose} onSubmit={submit} wide keyboard={false} className="is-steps" submit={{ label: t('save'), icon: 'fa-check' }}
    >
      <Form fluid>
        <FormStep no={1} done title={t('crmStepHow')} hint={t('crmStepHowHint')}>
          <ChoiceTiles className="is-wide" label={t('crmFollowKind')} value={kind} onChange={setKind}
            options={USER_KINDS.map((k) => ({ value: k, label: t(ACTIVITY_KINDS[k].label), icon: ACTIVITY_KINDS[k].icon }))}
          />
          <div className="rs-form-group">
            <label className="form-label">{t('crmWhen')}</label>
            <DatePicker value={happened} onChange={(d) => d && setHappened(d)} format="dd/MM/yyyy HH:mm" cleanable={false} block
              shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day')}
            />
          </div>
        </FormStep>

        <FormStep no={2} done={!!note.trim() || !!outcome} title={t('crmStepResult')} hint={t('crmStepResultHint')}>
          <ChoiceTiles className="is-wide" label={t('crmOutcome')} value={outcome} onChange={setOutcome}
            options={Object.entries(OUTCOMES).map(([value, o]) => ({ value: Number(value), label: t(o.label), icon: o.icon }))}
          />
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('crmFollowNote')}</label>
            <Input as="textarea" rows={3} value={note} onChange={setNote} maxLength={2000} placeholder={t('crmFollowNotePlaceholder')} />
          </div>
        </FormStep>

        <FormStep no={3} done={!!next} title={t('crmStepNext')} hint={t(quote.status === QUOTE_DRAFT ? 'crmStepNextDraftHint' : 'crmStepNextHint')}>
          <FollowUpDateField label={t('crmNextFollowUp')} value={next} onChange={setNext} />
          {!next && <p className="is-wide my-form-note"><i className="fa-regular fa-bell-slash" /> {t('crmNoNextNote')}</p>}
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default FollowUpForm;
