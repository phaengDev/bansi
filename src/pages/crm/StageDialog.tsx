import { useState } from 'react';
import { Input } from 'rsuite';
import moment from 'moment';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { SettingModal } from '../account/setting/settingKit';
import FileDropField, { useFileDrop } from '../hr/FileDrop';
import {
  MAX_QUOTE_FILE, MAX_QUOTE_UPLOAD, isStandardStage, moveQuote, quoteMoney, stageName, uploadQuoteFiles, type CrmStage, type Quote, type QuoteAction,
} from './crmApi';
import { refreshCrmDue } from './crmDue';
import { DueDateField, StageBadge } from './crmKit';

/**
 * ແຕ່ລະແບບຂອງການຍ້າຍ: ຫົວຂໍ້ / ຄຳແນະນຳ, ມື້ນັດ (required | optional | none + ຈັກມື້ເລີ່ມຕົ້ນ), ເຫດຜົນ (reason),
 * ປຸ່ມອັນຕະລາຍ (danger) ແລະ ເຫດຜົນທີ່ພົບເລື້ອຍ (chips — ກົດແລ້ວຕື່ມໃສ່ຊ່ອງ)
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

/**
 * ຖາມກ່ອນຍ້າຍໃບໄປຂັ້ນ stage — ຈາກແຖບຂັ້ນຂອງຟອມ ຫຼື ລາກບັດໃນ kanban ໄປຖັນອື່ນ. action = moveKind (ຍ້າຍ "direct" ບໍ່ຜ່ານກ່ອງນີ້).
 * ຂັ້ນທີ່ບໍລິສັດຕັ້ງຊື່ເອງ: ຫົວຂໍ້ ແລະ ປຸ່ມເປັນກາງ (ຍ້າຍໄປ "ຊື່ຂັ້ນ") — ບໍ່ເວົ້າວ່າ "ສົ່ງໃຫ້ລູກຄ້າແລ້ວ" ຖ້າຂັ້ນນັ້ນແມ່ນຢ່າງອື່ນ.
 * ຮ່າງ → ກຳລັງຕິດຕາມ ແນບໄຟລ໌ທີ່ສົ່ງໄດ້ໃນກ່ອງນີ້ເລີຍ. ທຸກການຍ້າຍ api ບັນທຶກໃສ່ເສັ້ນທາງຂອງໃບ (ຂັ້ນເກົ່າ → ຂັ້ນໃໝ່, ເຫດຜົນ, ໃຜ, ເມື່ອໃດ)
 */
const StageDialog = ({ quote, stage, action, onClose, onSaved }: {
  quote: Pick<Quote, '_uuid' | 'quote_no' | 'status' | 'stage' | 'partner' | 'total' | 'currency' | 'file_count'>;
  stage: CrmStage;
  action: QuoteAction;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const cfg = ACTIONS[action];
  const own = !isStandardStage(stage);
  const sentLike = action === 'send' && !own;
  const icon = action === 'send' && own ? 'fa-arrow-right' : cfg.icon;
  const [date, setDate] = useState<Date | null>(() => (cfg.days ? moment().add(cfg.days, 'days').toDate() : null));
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const drop = useFileDrop({
    saved: 0, pending: files, max: MAX_QUOTE_UPLOAD, maxWarning: 'crmFilesMax', maxSize: MAX_QUOTE_FILE, sizeWarning: 'crmFileSize', disabled: saving,
    onAdd: (added) => setFiles([...files, ...added]),
  });

  const submit = async () => {
    setChecked(true);
    if (cfg.date === 'required' && !date) return Notific.warning('crmPickFollowUp');
    if (cfg.reason === 'required' && !reason.trim()) return Notific.warning('crmReasonRequired');
    try {
      setSaving(true);
      if (files.length) {
        await uploadQuoteFiles(quote._uuid, files);
        // ອັບແລ້ວ — ຍ້າຍຂັ້ນບໍ່ສຳເລັດແລ້ວກົດໃໝ່ ບໍ່ອັບຊ້ຳ
        setFiles([]);
      }
      await moveQuote(quote, stage, {
        reason: reason.trim() || null,
        next_follow_up: cfg.date !== 'none' && date ? moment(date).format('YYYY-MM-DD') : null,
      });
      Notific.success('saveSuccessDone');
      refreshCrmDue();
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
    <SettingModal title={own ? t('crmMoveToStage').replace('{s}', stageName(stage, stage.status, t)) : t(cfg.title)} hint={[quote.quote_no, quote.partner?.name, Number(quote.total) > 0 ? quoteMoney(quote.total, quote.currency?.name) : null].filter(Boolean).join(' · ')}
      icon={icon} saving={saving} onClose={onClose} onSubmit={submit} keyboard={false} compact className={`crm-stage-dialog is-${action}`}
      submit={{ label: t(own ? 'crmMoveSubmit' : cfg.submit), icon, danger: cfg.danger }}
    >
      <div className="crm-stage-move" aria-label={t('crmJourney')}>
        <StageBadge status={quote.status} stage={quote.stage} />
        <i className="fa-solid fa-arrow-right-long" />
        <StageBadge status={stage.status} stage={stage} solid />
      </div>
      {(action !== 'send' || sentLike) && <p className="crm-dialog-hint">{t(cfg.hint)}</p>}
      {cfg.date !== 'none' && (
        <DueDateField label={t((action === 'send' && !sentLike) || !cfg.dateLabel ? 'crmNextFollowUp' : cfg.dateLabel)} value={date} onChange={setDate} required={cfg.date === 'required'}
          invalid={checked && cfg.date === 'required' && !date}
        />
      )}
      {action === 'send' && (
        <div className="crm-field" {...drop.dropProps}>
          <label>{t('crmTabFiles')}{!!quote.file_count && <small className="crm-muted"> · {t('crmFilesHave').replace('{n}', String(quote.file_count))}</small>}</label>
          <FileDropField files={[]} pending={files} dragging={drop.dragging} busy={saving && !!files.length} note={t('crmFileNote')} onPick={drop.add} onDownload={() => undefined}
            onRemovePending={(file) => setFiles(files.filter((f) => f !== file))}
          />
        </div>
      )}
      <div className="crm-field">
        <label>{t(action === 'send' && !sentLike ? 'crmReopenNote' : cfg.reasonLabel)}{cfg.reason === 'required' && <span className="text-danger"> *</span>}</label>
        <Input as="textarea" rows={3} value={reason} onChange={setReason} maxLength={500} autoFocus={cfg.reason === 'required'}
          className={checked && cfg.reason === 'required' && !reason.trim() ? 'has-error' : ''}
        />
        {cfg.chips && (
          <div className="crm-chips">
            {cfg.chips.map((key) => <button key={key} type="button" onClick={() => addChip(key)}>{t(key)}</button>)}
          </div>
        )}
      </div>
    </SettingModal>
  );
};

export default StageDialog;
