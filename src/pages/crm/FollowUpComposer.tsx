import { useState } from 'react';
import { DatePicker, Input, Modal } from 'rsuite';
import moment from 'moment';
import { postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import {
  ACTIVITY_KINDS, OUTCOMES, QUOTE_DRAFT, QUOTE_ON_HOLD, quoteIdOf,
  type Quote, type QuoteActivity, type UserKind,
} from './crmApi';
import { refreshCrmDue } from './crmDue';

/** ການຕິດຕາມ (ບໍ່ລວມ "ໝາຍເຫດ" — ມີປຸ່ມຂອງມັນເອງ) */
const CONTACT_KINDS: UserKind[] = ['call', 'meeting', 'visit', 'message', 'email'];
const NEXT_DAYS = [1, 3, 7, 14, 30];

/**
 * ບ່ອນຂຽນໃນ chatter (ແບບ Odoo "Log note / Schedule activity" ໃນແບບຂອງເຮົາ):
 * mode log = ການຕິດຕາມ (ແບບໃດ, ລາຍລະອຽດ, ຜົນ, ເມື່ອໃດ, ນັດເທື່ອໜ້າ — ຮ່າງ + ນັດມື້ = ສົ່ງໃຫ້ລູກຄ້າແລ້ວ);
 * mode note = ໝາຍເຫດພາຍໃນ (kind note — ບໍ່ແຕະມື້ນັດ).
 * activity = ແກ້ລາຍການເດີມ (PUT /crm/activity/:id); ມື້ນັດແກ້ໄດ້ສະເພາະລາຍການລ່າສຸດຂອງໃບທີ່ຍັງເປີດ (nextEditable)
 */
const FollowUpComposer = ({ quote, mode, activity, nextEditable = true, onSaved, onCancel }: {
  quote: Pick<Quote, '_uuid' | 'status'>;
  mode: 'log' | 'note';
  activity?: QuoteActivity | null;
  nextEditable?: boolean;
  onSaved: () => void;
  onCancel: () => void;
}) => {
  const t = useT();
  const isNote = mode === 'note';
  const [kind, setKind] = useState<UserKind>(() => (activity && CONTACT_KINDS.includes(activity.kind as UserKind) ? activity.kind as UserKind : 'call'));
  const [note, setNote] = useState(activity?.note ?? '');
  const [outcome, setOutcome] = useState<number>(() => (activity ? activity.outcome ?? 0 : 2));
  const [happened, setHappened] = useState<Date>(() => (activity ? new Date(activity.happened_at) : new Date()));
  const [next, setNext] = useState<Date | null>(() => {
    if (activity) return activity.next_follow_up ? moment(activity.next_follow_up).toDate() : null;
    return moment().add(quote.status === QUOTE_ON_HOLD ? 7 : 3, 'days').toDate();
  });
  const [saving, setSaving] = useState(false);
  const [checked, setChecked] = useState(false);

  const submit = async () => {
    setChecked(true);
    if (!note.trim()) return Notific.warning(isNote ? 'crmNoteTextRequired' : 'crmNoteRequired');
    try {
      setSaving(true);
      const body = isNote
        ? { kind: 'note', note: note.trim(), outcome: activity?.outcome ?? null, happened_at: moment(happened).toISOString() }
        : {
          kind,
          note: note.trim(),
          outcome: outcome || null,
          happened_at: moment(happened).toISOString(),
          ...(nextEditable ? { next_follow_up: next ? moment(next).format('YYYY-MM-DD') : null } : {}),
        };
      if (activity) await putApi(`/crm/activity/${btoa(String(activity._uuid))}`, body);
      else await postApi(`/crm/quote/${quoteIdOf(quote)}/activity`, body);
      Notific.success('saveSuccessDone');
      if (!isNote) refreshCrmDue();
      onSaved();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`crm-composer is-${mode}`} onKeyDown={(e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void submit();
      }
    }}
    >
      {!isNote && (
        <div className="crm-chips is-kinds" role="radiogroup" aria-label={t('crmFollowKind')}>
          {CONTACT_KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'is-active' : ''} onClick={() => setKind(k)}>
              <i className={`fa-solid ${ACTIVITY_KINDS[k].icon}`} /> {t(ACTIVITY_KINDS[k].label)}
            </button>
          ))}
        </div>
      )}
      <Input as="textarea" rows={isNote ? 3 : 4} value={note} onChange={setNote} maxLength={2000} autoFocus
        placeholder={t(isNote ? 'crmNotePlaceholder' : 'crmFollowNotePlaceholder')} className={checked && !note.trim() ? 'has-error' : ''}
      />
      {!isNote && (
        <>
          <div className="crm-composer-row">
            <span className="crm-composer-label">{t('crmOutcome')}</span>
            <div className="crm-chips" role="radiogroup" aria-label={t('crmOutcome')}>
              {Object.entries(OUTCOMES).map(([value, o]) => (
                <button key={value} type="button" role="radio" aria-checked={outcome === Number(value)}
                  className={`${o.tone}${outcome === Number(value) ? ' is-active' : ''}`}
                  onClick={() => setOutcome(outcome === Number(value) ? 0 : Number(value))}
                >
                  <i className={`fa-solid ${o.icon}`} /> {t(o.label)}
                </button>
              ))}
            </div>
          </div>
          <div className="crm-composer-row">
            <span className="crm-composer-label">{t('crmWhen')}</span>
            <DatePicker value={happened} onChange={(d) => d && setHappened(d)} format="dd/MM/yyyy HH:mm" cleanable={false} size="sm"
              shouldDisableDate={(d) => moment(d).isAfter(moment(), 'day')} placement="autoVerticalStart"
            />
          </div>
          {nextEditable ? (
            <div className="crm-composer-row is-next">
              <span className="crm-composer-label"><i className="fa-regular fa-bell" /> {t('crmStepNext')}</span>
              <div className="crm-due-picker">
                <DatePicker block value={next} onChange={setNext} format="dd/MM/yyyy" oneTap size="sm" placeholder={t('crmPickDate')}
                  shouldDisableDate={(d) => moment(d).isBefore(moment(), 'day')} placement="autoVerticalStart"
                />
                <div className="crm-chips">
                  <button type="button" className={!next ? 'is-active' : ''} onClick={() => setNext(null)}>{t('crmNoNext')}</button>
                  {NEXT_DAYS.map((days) => {
                    const at = moment().add(days, 'days');
                    return (
                      <button key={days} type="button" className={next && at.isSame(next, 'day') ? 'is-active' : ''} onClick={() => setNext(at.toDate())}>
                        {days === 1 ? t('crmTomorrow') : `+${days} ${t('days')}`}
                      </button>
                    );
                  })}
                </div>
              </div>
              <small className="crm-composer-hint">
                {next
                  ? t(quote.status === QUOTE_DRAFT ? 'crmStepNextDraftHint' : 'crmStepNextHint')
                  : t('crmNoNextNote')}
              </small>
            </div>
          ) : (
            <small className="crm-composer-hint"><i className="fa-solid fa-lock" /> {t('crmNextLockedHint')}</small>
          )}
        </>
      )}
      <div className="crm-composer-actions">
        <button type="button" className="crm-btn is-primary" disabled={saving} onClick={submit}>
          <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-check'}`} /> {t(activity ? 'save' : isNote ? 'crmPostNote' : 'crmLogFollowUp')}
        </button>
        <button type="button" className="crm-btn" onClick={onCancel}>{t('cancel')}</button>
        <small className="crm-composer-keys">Ctrl + Enter</small>
      </div>
    </div>
  );
};

/** ບັນທຶກການຕິດຕາມຈາກບັດ kanban / ລາຍການ (ບໍ່ຕ້ອງເປີດຟອມຂອງໃບ) */
export const FollowUpModal = ({ quote, onClose, onSaved }: {
  quote: Pick<Quote, '_uuid' | 'status' | 'quote_no' | 'title' | 'partner'>;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  return (
    <Modal open onClose={onClose} size="sm" keyboard={false} className="crm-composer-modal">
      <Modal.Header>
        <Modal.Title><i className="fa-solid fa-phone-volume" /> {t('crmLogFollowUp')}</Modal.Title>
        <small>{[quote.quote_no, quote.partner?.name, quote.title].filter(Boolean).join(' · ')}</small>
      </Modal.Header>
      <Modal.Body>
        <FollowUpComposer quote={quote} mode="log" onCancel={onClose} onSaved={() => { onSaved(); onClose(); }} />
      </Modal.Body>
    </Modal>
  );
};

export default FollowUpComposer;
