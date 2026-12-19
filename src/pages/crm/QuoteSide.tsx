import { useMemo, useState } from 'react';
import moment from 'moment';
import { deleteApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useEmployees } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import { HrAvatar } from '../hr/hrKit';
import TaskAssigneePicker from '../hr/task/TaskAssigneePicker';
import type { TaskPerson } from '../hr/task/taskApi';
import {
  ACTIVITY_KINDS, DOC_TYPES, OUTCOMES, QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_LOST, QUOTE_ON_HOLD, QUOTE_STATUSES, QUOTE_WON, isOpenQuote, personName,
  authorOf, quoteIdOf, quoteMoney, stagePeriods, type Quote, type QuoteActivity,
} from './crmApi';
import { FollowUpBadge, TeamTag } from './crmKit';
import { StageHeader, StageStrip } from './QuoteJourney';
import FollowUpForm from './FollowUpForm';
import QuoteStatusForm, { type QuoteAction } from './QuoteStatusForm';

const MAX_FOLLOWERS = 30;
const SYSTEM_KINDS = ['create', 'send', 'status'];
/** ປະຫວັດ: ແບ່ງຕາມຂັ້ນ (ເສັ້ນທາງ) ຫຼື ລຽງຕາມເວລາ — ຈື່ຄ່າທີ່ເລືອກລ່າສຸດ */
type HistoryView = 'stage' | 'time';
const HISTORY_KEY = 'crmHistoryView';
const readHistoryView = (): HistoryView => {
  try {
    return localStorage.getItem(HISTORY_KEY) === 'time' ? 'time' : 'stage';
  } catch {
    return 'stage';
  }
};

/** ແກ້ໄຂພາຍຫຼັງ — ຕອນບັນທຶກ createdAt = updatedAt */
const editedAt = (a: QuoteActivity) =>
  (a.createdAt && a.updatedAt && moment(a.updatedAt).isAfter(a.createdAt, 'second') ? moment(a.updatedAt) : null);

/** ແຖວໜຶ່ງຂອງປະຫວັດ — ການຕິດຕາມ (ໂທ, ພົບ…) ຫຼື ການປ່ຽນສະຖານະ */
const ActivityItem = ({ a, onEdit, onDelete }: { a: QuoteActivity; onEdit?: () => void; onDelete?: () => void }) => {
  const t = useT();
  const kind = ACTIVITY_KINDS[a.kind] ?? ACTIVITY_KINDS.note;
  const outcome = a.outcome ? OUTCOMES[a.outcome] : null;
  const status = a.status ? QUOTE_STATUSES[a.status] : null;
  const edited = editedAt(a);
  return (
    <li className={`crm-act${SYSTEM_KINDS.includes(a.kind) ? ' is-system' : ''}`}>
      <span className={`crm-act-icon${status ? ` acc-tone ${status.tone}` : ''}`}><i className={`fa-solid ${status && a.kind === 'status' ? status.icon : kind.icon}`} /></span>
      <div>
        <header>
          <b>{a.kind === 'status' && status ? t(status.label) : t(kind.label)}</b>
          {outcome && <span className={`crm-outcome ${outcome.tone}`}><i className={`fa-solid ${outcome.icon}`} /> {t(outcome.label)}</span>}
          {(onEdit || onDelete) && (
            <span className="crm-act-tools">
              {onEdit && (
                <button type="button" className="crm-act-edit" title={t('edit')} aria-label={t('edit')} onClick={onEdit}>
                  <i className="fa-solid fa-pen" />
                </button>
              )}
              {onDelete && (
                <button type="button" className="crm-act-del" title={t('delete')} aria-label={t('delete')} onClick={onDelete}>
                  <i className="fa-solid fa-trash-can" />
                </button>
              )}
            </span>
          )}
        </header>
        <small className="crm-act-meta">
          {moment(a.happened_at).format('DD/MM/YYYY HH:mm')}{authorOf(a) ? ` · ${authorOf(a)}` : ''}
          {edited && <span className="crm-act-edited" title={edited.format('DD/MM/YYYY HH:mm')}> · {t('crmEdited')}</span>}
        </small>
        {a.note && <p>{a.note}</p>}
        {a.next_follow_up && <small className="crm-act-next"><i className="fa-regular fa-calendar" /> {t('crmNextFollowUp')}: {moment(a.next_follow_up).format('DD/MM/YYYY')}</small>}
      </div>
    </li>
  );
};

/**
 * ແຜງຂ້າງຂອງເອກະສານ (ເປີດເບິ່ງ): ມື້ນັດ + ບັນທຶກການຕິດຕາມ, ປຸ່ມປ່ຽນສະຖານະ, ລູກຄ້າ / ວັນທີ / ມູນຄ່າ / ທີມ,
 * ເສັ້ນທາງ (ຢູ່ແຕ່ລະຂັ້ນດົນປານໃດ) ແລະ ປະຫວັດ — ແບ່ງຕາມຂັ້ນ (ການຕິດຕາມທີ່ເກີດໃນແຕ່ລະຂັ້ນ) ຫຼື ລຽງຕາມເວລາ.
 * ການຕິດຕາມ ແລະ ສະຖານະ ເປັນກ່ອງນ້ອຍ (FollowUpForm, QuoteStatusForm) — ເນື້ອໃນ Excel ຢູ່ທາງຊ້າຍ
 */
const QuoteSide = ({ quote, onChanged }: { quote: Quote; onChanged: () => void }) => {
  const t = useT();
  const employees = useEmployees();
  const [logging, setLogging] = useState(false);
  const [editing, setEditing] = useState<QuoteActivity | null>(null);
  const [action, setAction] = useState<QuoteAction | null>(null);
  const [picking, setPicking] = useState<number[] | null>(null);
  const [historyView, setHistoryViewState] = useState<HistoryView>(readHistoryView);
  const setHistoryView = (view: HistoryView) => {
    setHistoryViewState(view);
    try {
      localStorage.setItem(HISTORY_KEY, view);
    } catch {
      // ບໍ່ມີ storage
    }
  };
  const stages = quote.stages ?? [];
  const activities = quote.activities ?? [];
  const periods = useMemo(() => stagePeriods(quote.stages ?? [], quote.activities ?? [], SYSTEM_KINDS), [quote.stages, quote.activities]);
  const byStage = historyView === 'stage' && periods.length > 0;
  const status = quote.status;
  const open = isOpenQuote(status);
  const cur = quote.currency?.name;
  const myUser = Number(localStorage.getItem('userid')) || 0;
  const doc = DOC_TYPES[quote.doc_type] ?? DOC_TYPES[1];
  /** ລາຍການສຸດທ້າຍທີ່ບັນທຶກ (ລວມການປ່ຽນສະຖານະ) — ມື້ນັດຂອງໃບມາຈາກອັນນີ້ */
  const lastId = Math.max(0, ...(quote.activities ?? []).map((a) => a._uuid));

  const people = useMemo(() => {
    const list: TaskPerson[] = employees.map((e) => ({ employee_id: e._uuid, emp_code: e.emp_code, first_name: e.first_name, last_name: e.last_name, profile_url: e.profile_url ?? null, department: e.department }));
    for (const f of quote.followers) if (!list.some((p) => p.employee_id === f.employee_id)) list.push({ ...f, profile_url: f.profile_url ?? null });
    return list.filter((p) => p.employee_id !== quote.owner_id);
  }, [employees, quote]);

  const saveFollowers = async (ids: number[]) => {
    const before = quote.followers.map((f) => f.employee_id).sort().join(',');
    if ([...ids].sort().join(',') === before) return;
    try {
      await putApi(`/crm/quote/${quoteIdOf(quote)}/followers`, { employee_ids: ids });
      Notific.success('saveSuccessDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  };

  const removeActivity = (a: QuoteActivity) => {
    Notific.confirm(t('crmDeleteActivityConfirm'), async () => {
      try {
        await deleteApi(`/crm/activity/${btoa(String(a._uuid))}`);
        onChanged();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });
  };

  return (
    <div className="crm-side">
      <div className={`crm-next${quote.overdue ? ' is-late' : quote.due ? ' is-today' : ''}`}>
        <small>{t(status === QUOTE_ON_HOLD ? 'crmResumeOn' : 'crmNextFollowUp')}</small>
        {[QUOTE_FOLLOWING, QUOTE_ON_HOLD].includes(status) && quote.next_follow_up
          ? <FollowUpBadge date={quote.next_follow_up} hold={status === QUOTE_ON_HOLD} />
          : <span className="crm-due is-none">{t(status === QUOTE_DRAFT ? 'crmNotSentYet' : open ? 'crmNoFollowUp' : 'crmClosed')}</span>}
        {open && (
          // ບ່ອນຂຽນທີ່ເຫັນໄດ້ທັນທີ — ກົດ = ຟອມບັນທຶກການຕິດຕາມ (ລາຍລະອຽດຢູ່ຂັ້ນທຳອິດ)
          <button type="button" className="crm-write" disabled={!canCreate && !canEdit} onClick={() => setLogging(true)}>
            <i className="fa-regular fa-pen-to-square" />
            <span><b>{t('crmLogFollowUp')}</b>{t('crmWriteFollowUp')}</span>
          </button>
        )}
      </div>

      <div className="crm-side-actions">
        {status === QUOTE_DRAFT && (
          <button type="button" className="acc-rp-btn is-send" disabled={!canEdit} onClick={() => setAction('send')}><i className="fa-solid fa-paper-plane" /> {t('crmActSend')}</button>
        )}
        {open && <button type="button" className="acc-rp-btn is-won" disabled={!canEdit} onClick={() => setAction('won')}><i className="fa-solid fa-handshake" /> {t('crmActWon')}</button>}
        {status === QUOTE_FOLLOWING && <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => setAction('hold')}><i className="fa-solid fa-circle-pause" /> {t('crmActHold')}</button>}
        {open && <button type="button" className="acc-rp-btn is-danger" disabled={!canEdit} onClick={() => setAction('lost')}><i className="fa-solid fa-circle-xmark" /> {t('crmActLost')}</button>}
        {[QUOTE_ON_HOLD, QUOTE_WON, QUOTE_LOST].includes(status) && (
          <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => setAction('reopen')}><i className="fa-solid fa-rotate-left" /> {t('crmActReopen')}</button>
        )}
      </div>

      {quote.status_reason && [QUOTE_WON, QUOTE_LOST, QUOTE_ON_HOLD].includes(status) && (
        <p className={`crm-reason acc-tone ${QUOTE_STATUSES[status].tone}`}><i className={`fa-solid ${QUOTE_STATUSES[status].icon}`} /> {quote.status_reason}</p>
      )}

      <dl className="crm-facts">
        <div className="is-wide"><dt>{t('crmCustomer')}</dt><dd><b>{quote.partner?.name}</b><small>{quote.partner?.partner_code}</small></dd></div>
        <div className="is-wide">
          <dt>{t('crmContact')}</dt>
          <dd>
            <b>{quote.contact_name || quote.partner?.contact_person || '—'}</b>
            <small>
              {(quote.contact_phone || quote.partner?.phone) && <a href={`tel:${quote.contact_phone || quote.partner?.phone}`}><i className="fa-solid fa-phone" /> {quote.contact_phone || quote.partner?.phone}</a>}
              {(quote.contact_email || quote.partner?.email) && <span> · {quote.contact_email || quote.partner?.email}</span>}
            </small>
          </dd>
        </div>
        <div><dt>{t('crmDocType')}</dt><dd><b><i className={`fa-solid ${doc.icon}`} /> {t(doc.label)}</b></dd></div>
        <div><dt>{t('crmAmount')}</dt><dd><b className="crm-total">{Number(quote.total) > 0 ? quoteMoney(quote.total, cur) : '—'}</b></dd></div>
        <div><dt>{t('crmQuoteDate')}</dt><dd><b>{moment(quote.quote_date).format('DD/MM/YYYY')}</b></dd></div>
        <div><dt>{t('crmValidUntil')}</dt><dd><b>{quote.valid_until ? moment(quote.valid_until).format('DD/MM/YYYY') : '—'}</b></dd></div>
        <div className="is-wide"><dt>{t('crmTeam')}</dt><dd><b><TeamTag team={quote.team} showNone /></b></dd></div>
        <div className="is-wide">
          <dt>{t('crmOwner')}</dt>
          <dd>
            {quote.owner ? (
              <span className="crm-person"><HrAvatar url={quote.owner.profile_url} name={quote.owner.first_name} size="sm" /> {personName(quote.owner)}</span>
            ) : <span className="text-muted">{t('crmNoOwner')}</span>}
          </dd>
        </div>
        <div className="is-wide">
          <dt>{t('crmFollowers')}</dt>
          <dd className="crm-followers">
            {quote.followers.map((f) => (
              <span key={f.employee_id} className="crm-person"><HrAvatar url={f.profile_url} name={f.first_name} size="sm" /> {personName(f)}</span>
            ))}
            <button type="button" className="crm-follow-edit" disabled={!canEdit} onClick={() => setPicking(quote.followers.map((f) => f.employee_id))}>
              <i className="fa-solid fa-user-plus" /> {t(quote.followers.length ? 'crmEditFollowers' : 'crmAddFollowers')}
            </button>
          </dd>
        </div>
      </dl>
      {quote.note && <div className="crm-note is-internal"><b><i className="fa-solid fa-lock" /> {t('crmInternalNote')}</b><p>{quote.note}</p></div>}

      {stages.length > 0 && (
        <>
          <h4>{t('crmJourney')}</h4>
          <StageStrip stages={stages} />
        </>
      )}

      <h4 className="crm-history-head">
        {t('crmHistory')} <small>{activities.filter((a) => !byStage || !SYSTEM_KINDS.includes(a.kind)).length}</small>
        {periods.length > 0 && (
          <span className="acc-type-segment crm-history-view" role="tablist" aria-label={t('crmHistory')}>
            {(['stage', 'time'] as HistoryView[]).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={historyView === v} className={historyView === v ? 'is-active' : ''} onClick={() => setHistoryView(v)}>
                {t(v === 'stage' ? 'crmHistoryByStage' : 'crmHistoryByTime')}
              </button>
            ))}
          </span>
        )}
      </h4>
      {byStage ? (
        <div className="crm-stages">
          {periods.map(({ stage, activities: acts }) => (
            <section key={stage._uuid} className={`crm-stage${stage.current ? ' is-current' : ''}`}>
              <StageHeader stage={stage} count={acts.length} />
              {acts.length > 0 && (
                <ul className="crm-acts">
                  {acts.map((a) => (
                    <ActivityItem key={a._uuid} a={a}
                      onEdit={a.user_id === myUser && (canCreate || canEdit) ? () => setEditing(a) : undefined}
                      onDelete={a.user_id === myUser || canDelete ? () => removeActivity(a) : undefined}
                    />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      ) : (
        <ul className="crm-acts">
          {activities.map((a) => (
            <ActivityItem key={a._uuid} a={a}
              onEdit={!SYSTEM_KINDS.includes(a.kind) && a.user_id === myUser && (canCreate || canEdit) ? () => setEditing(a) : undefined}
              onDelete={!SYSTEM_KINDS.includes(a.kind) && (a.user_id === myUser || canDelete) ? () => removeActivity(a) : undefined}
            />
          ))}
        </ul>
      )}

      {logging && <FollowUpForm quote={quote} onClose={() => setLogging(false)} onSaved={onChanged} />}
      {editing && (
        <FollowUpForm quote={quote} activity={editing} nextEditable={open && editing._uuid === lastId}
          onClose={() => setEditing(null)} onSaved={onChanged}
        />
      )}
      {action && <QuoteStatusForm quote={quote} action={action} onClose={() => setAction(null)} onSaved={onChanged} />}
      {picking && (
        <TaskAssigneePicker people={people} value={picking} onChange={setPicking}
          onClose={() => {
            void saveFollowers(picking);
            setPicking(null);
          }}
          title={t('crmFollowers')} hint={t('crmFollowersHint')} max={MAX_FOLLOWERS} maxWarning="crmFollowersMax"
        />
      )}
    </div>
  );
};

export default QuoteSide;
