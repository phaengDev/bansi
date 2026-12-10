import { useState } from 'react';
import { Form, Input } from 'rsuite';
import moment from 'moment';
import { putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { FormStep, SettingModal } from '../account/setting/settingKit';
import { quoteIdOf, quoteMoney, type Quote } from './crmApi';
import { FollowUpDateField } from './crmKit';

export type QuoteAction = 'send' | 'won' | 'lost' | 'hold' | 'reopen';

/**
 * ແຕ່ລະຄຳສັ່ງ: ໄອຄອນ / ຫົວຂໍ້ / ຄຳແນະນຳ, ມື້ນັດ (date: required | optional | none), ເຫດຜົນ (reason), ປຸ່ມອັນຕະລາຍ (danger)
 * ແລະ ເຫດຜົນທີ່ພົບເລື້ອຍ (chips — ກົດແລ້ວຕື່ມໃສ່ຊ່ອງ)
 */
const ACTIONS: Record<QuoteAction, {
  icon: string; title: string; hint: string; submit: string;
  date: 'required' | 'optional' | 'none'; dateLabel?: string; days?: number;
  reason: 'required' | 'optional'; reasonLabel: string; chips?: string[]; danger?: boolean;
}> = {
  send: { icon: 'fa-paper-plane', title: 'crmActSend', hint: 'crmActSendHint', submit: 'crmActSend', date: 'required', dateLabel: 'crmFirstFollowUp', days: 3, reason: 'optional', reasonLabel: 'crmSendNote' },
  won: { icon: 'fa-handshake', title: 'crmActWon', hint: 'crmActWonHint', submit: 'crmActWon', date: 'none', reason: 'optional', reasonLabel: 'crmWonNote' },
  lost: {
    icon: 'fa-circle-xmark', title: 'crmLostTitle', hint: 'crmActLostHint', submit: 'crmLostSubmit', date: 'none', reason: 'required', reasonLabel: 'crmLostReason', danger: true,
    chips: ['crmLostPrice', 'crmLostCompetitor', 'crmLostBudget', 'crmLostNoReply', 'crmLostPostponed'],
  },
  hold: { icon: 'fa-circle-pause', title: 'crmActHold', hint: 'crmActHoldHint', submit: 'crmActHold', date: 'optional', dateLabel: 'crmResumeOn', days: 30, reason: 'optional', reasonLabel: 'crmHoldReason' },
  reopen: { icon: 'fa-rotate-left', title: 'crmActReopen', hint: 'crmActReopenHint', submit: 'crmActReopen', date: 'required', dateLabel: 'crmNextFollowUp', days: 1, reason: 'optional', reasonLabel: 'crmReopenNote' },
};

/** ປ່ຽນສະຖານະໃບສະເໜີລາຄາ (PUT /crm/quote/:id/status) — ສົ່ງແລ້ວ, ປິດໄດ້, ຍົກເລີກ, ພັກຕິດຕາມ, ເປີດຕິດຕາມຄືນ */
const QuoteStatusForm = ({ quote, action, onClose, onSaved }: { quote: Quote; action: QuoteAction; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const cfg = ACTIONS[action];
  const [date, setDate] = useState<Date | null>(() => (cfg.days ? moment().add(cfg.days, 'days').toDate() : null));
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setChecked(true);
    if (cfg.date === 'required' && !date) return Notific.warning('crmPickFollowUp');
    if (cfg.reason === 'required' && !reason.trim()) return Notific.warning('crmReasonRequired');
    try {
      setSaving(true);
      await putApi(`/crm/quote/${quoteIdOf(quote)}/status`, {
        action,
        reason: reason.trim() || null,
        next_follow_up: cfg.date !== 'none' && date ? moment(date).format('YYYY-MM-DD') : null,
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

  const addChip = (key: string) => {
    const text = t(key);
    setReason((prev) => (prev.includes(text) ? prev : prev.trim() ? `${prev.trim()}, ${text}` : text));
  };

  return (
    <SettingModal title={t(cfg.title)} hint={`${quote.quote_no} · ${quote.partner?.name ?? ''} · ${quoteMoney(quote.total, quote.currency?.name)}`} icon={cfg.icon}
      saving={saving} onClose={onClose} onSubmit={submit} keyboard={false} className={`is-steps crm-status-form is-${action}`}
      submit={{ label: t(cfg.submit), icon: cfg.icon, danger: cfg.danger }}
    >
      <Form fluid>
        <FormStep no={1} done={(cfg.date !== 'required' || !!date) && (cfg.reason !== 'required' || !!reason.trim())} title={t(cfg.title)} hint={t(cfg.hint)}>
          {cfg.date !== 'none' && (
            <FollowUpDateField label={t(cfg.dateLabel ?? 'crmNextFollowUp')} value={date} onChange={setDate} required={cfg.date === 'required'} invalid={checked && cfg.date === 'required' && !date} />
          )}
          <div className="is-wide rs-form-group">
            <label className="form-label">{t(cfg.reasonLabel)}{cfg.reason === 'required' && <span className="text-danger">*</span>}</label>
            <Input as="textarea" rows={2} value={reason} onChange={setReason} maxLength={500} className={checked && cfg.reason === 'required' && !reason.trim() ? 'has-error' : ''} />
            {cfg.chips && (
              <div className="acc-arap-chips">
                {cfg.chips.map((key) => <button key={key} type="button" onClick={() => addChip(key)}>{t(key)}</button>)}
              </div>
            )}
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

export default QuoteStatusForm;
