import { useState, type ReactNode } from 'react';
import moment from 'moment';
import { Input } from 'rsuite';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { ReasonModal } from '../../account/setting/settingKit';
import { HrAvatar } from '../hrKit';
import {
  APPRAISAL_STATUSES, AP_WAITING, EXCLUDE_REASONS, SCORE_LABELS, day, gradeLabel, kindOf, personName, rangeText,
  type AiAnalysis, type AppraisalDetail, type Metrics, type PersonRef, type RoundCriterion, type TaskRow,
} from './appraisalApi';

/**
 * ແຖບນ້ຳໜັກ: ສີຂອງແຕ່ລະເກນ + ລວມ (ບໍ່ເທົ່າ 100 = ສີແດງ ແລະ ບອກວ່າຂາດ / ເກີນຈັກ %). children = ປຸ່ມ (ເຊັ່ນ ປັບໃຫ້ຄົບ 100 %).
 * ໃຊ້ຮ່ວມ: ເກນຂອງບໍລິສັດ ແລະ ເກນຂອງຮອບໃໝ່. ອັນທີ່ 0 % ຖືກເຊື່ອງ ແຕ່ຍັງນັບລຳດັບ — ສີຂອງແຕ່ລະເກນຈຶ່ງບໍ່ປ່ຽນ
 */
export const WeightBar = ({ parts, note, children }: { parts: { key: string | number; name: string; weight: number }[]; note?: ReactNode; children?: ReactNode }) => {
  const t = useT();
  const total = parts.reduce((s, p) => s + (Number(p.weight) || 0), 0);
  return (
    <div className={`apr-weight-bar${total === 100 ? ' is-ok' : ' is-bad'}`}>
      <div className="apr-weight-track">
        {parts.map((p) => <span key={p.key} style={Number(p.weight) > 0 ? { width: `${Math.min(100, Number(p.weight))}%` } : { display: 'none' }} title={`${p.name} ${p.weight}%`} />)}
      </div>
      <b>{t('aprTotalWeight')}: {total}%</b>
      {total !== 100 && <small>{t(total < 100 ? 'aprWeightShort' : 'aprWeightOver')} {Math.abs(100 - total)}%</small>}
      {note && <span className="apr-weight-note">{note}</span>}
      {children && <span className="apr-weight-acts">{children}</span>}
    </div>
  );
};

/** ປ້າຍສະຖານະ — byHr: ຄົນທີ່ບໍ່ມີຫົວໜ້າ (HR ປະເມີນເອງ) ລໍຖ້າ HR ແທນ "ລໍຫົວໜ້າ" */
export const AppraisalStatus = ({ status, byHr = false }: { status: number; byHr?: boolean }) => {
  const t = useT();
  const meta = APPRAISAL_STATUSES[status] ?? APPRAISAL_STATUSES[AP_WAITING];
  const label = byHr && status === AP_WAITING ? 'aprStatusWaitingHr' : meta.label;
  return <span className={`mv-status ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(label)}</span>;
};

/** ປ້າຍ "ບໍ່ປະເມີນ" (HR ໝາຍໄວ້) */
export const ExcludedPill = () => {
  const t = useT();
  return <span className="mv-status is-cancelled apr-excluded-pill"><i className="fa-solid fa-user-slash" /> {t('aprExcluded')}</span>;
};

const appraisalUrl = (id: number, action: 'exclude' | 'include') => `/appraisal/${btoa(String(id))}/${action}`;

/**
 * ໝາຍ "ບໍ່ປະເມີນ" ພ້ອມເຫດຜົນ (ເລືອກເຫດຜົນທີ່ພົບເລື້ອຍ ຫຼື ພິມເອງ) — ຄະແນນທີ່ມີຢູ່ເກັບໄວ້, ເອົາກັບຄືນໄດ້ຕອນຮອບຍັງເປີດ.
 * ໃຊ້ຮ່ວມ: ແຖວໃນລາຍຊື່ຮອບ ແລະ ແຜ່ນປະເມີນ
 */
export const ExcludeModal = ({ id, person, scored, onClose, onDone }: {
  id: number;
  person: PersonRef | null;
  /** ມີຄະແນນແລ້ວ — ບອກວ່າຄະແນນຍັງເກັບໄວ້ */
  scored?: boolean;
  onClose: () => void;
  onDone: (data: AppraisalDetail) => void;
}) => {
  const t = useT();
  const submit = async (reason: string) => {
    try {
      const res = await putApi(appraisalUrl(id, 'exclude'), { reason });
      Notific.success('aprExcludedDone');
      onDone(res.data.data);
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    }
  };
  return (
    <ReasonModal title={t('aprExclude')} hint={person ? `${person.emp_code} · ${personName(person)}` : undefined} icon="fa-user-slash"
      label={t('aprExcludeReason')} submitLabel={t('aprExclude')} presets={EXCLUDE_REASONS.map((key) => t(key))}
      summary={(
        <p className="hr-note apr-exclude-note">
          <i className="fa-solid fa-circle-info" /> {t(scored ? 'aprExcludeNoteScored' : 'aprExcludeNote')}
        </p>
      )}
      onClose={onClose} onSubmit={submit}
    />
  );
};

/** ເອົາຄົນທີ່ໝາຍ "ບໍ່ປະເມີນ" ກັບມາປະເມີນ — ຄືນຂໍ້ມູນໃໝ່ (ຜິດພາດ = null ແລະ ແຈ້ງແລ້ວ) */
export const restoreAppraisal = async (id: number): Promise<AppraisalDetail | null> => {
  try {
    const res = await putApi(appraisalUrl(id, 'include'), {});
    Notific.success('aprIncludedDone');
    return res.data.data;
  } catch (error) {
    Notific.error(getErrorMessage(error));
    return null;
  }
};

/** ເກຣດ A–E ເປັນວົງ (ບໍ່ມີ = ຂີດ) */
export const GradeBadge = ({ grade, total, size = 'md' }: { grade: string | null; total?: number | null; size?: 'sm' | 'md' | 'lg' }) => {
  const t = useT();
  const label = gradeLabel(grade);
  return (
    <span className={`apr-grade is-${size} is-${(grade ?? 'none').toLowerCase()}`} title={label ? t(label) : undefined}>
      <b>{grade ?? '—'}</b>
      {total !== undefined && size !== 'sm' && <small>{total === null ? '—' : `${total}`}</small>}
    </span>
  );
};

/** ຊື່ + ລະຫັດ + ພະແນກ ຂອງຄົນ */
export const PersonCell = ({ person, sub }: { person: PersonRef | null; sub?: ReactNode }) => {
  if (!person) return <span className="hr-person">—</span>;
  return (
    <span className="hr-person">
      <HrAvatar url={person.profile_url} name={person.first_name} size="sm" />
      <span>
        <b>{personName(person)}</b>
        <small className="acc-gl-ref">{sub ?? `${person.emp_code}${person.department ? ` · ${person.department}` : ''}`}</small>
      </span>
    </span>
  );
};

/** ຕົວເລກ 1 ຊ່ອງ */
const Stat = ({ label, value, unit, tone }: { label: string; value: ReactNode; unit?: string; tone?: 'good' | 'warn' | 'bad' | 'muted' }) => (
  <div className={`apr-stat${tone ? ` is-${tone}` : ''}`}>
    <b>{value}{unit && <small> {unit}</small>}</b>
    <span>{label}</span>
  </div>
);

const RESULT_META: Record<TaskRow['result'], { label: string; tone: string; icon: string }> = {
  done_on_time: { label: 'aprTaskOnTime', tone: 'is-good', icon: 'fa-circle-check' },
  done_late: { label: 'aprTaskLate', tone: 'is-warn', icon: 'fa-clock-rotate-left' },
  overdue: { label: 'aprTaskOverdue', tone: 'is-bad', icon: 'fa-triangle-exclamation' },
  open: { label: 'aprTaskOpen', tone: 'is-muted', icon: 'fa-spinner' },
};

const Section = ({ icon, title, note, children }: { icon: string; title: string; note?: ReactNode; children: ReactNode }) => (
  <section className="apr-section">
    <header>
      <span><i className={`fa-solid ${icon}`} /> {title}</span>
      {note && <small>{note}</small>}
    </header>
    {children}
  </section>
);

/** ລາຍການທີ່ຍາວ — ສະແດງ `limit` ແຖວກ່ອນ ແລ້ວກົດເບິ່ງທັງໝົດ */
const Folded = <T,>({ rows, limit = 5, render }: { rows: T[]; limit?: number; render: (row: T, index: number) => ReactNode }) => {
  const t = useT();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, limit);
  return (
    <>
      <ul className="apr-rows">{shown.map(render)}</ul>
      {rows.length > limit && (
        <button type="button" className="apr-more" onClick={() => setAll(!all)}>
          {all ? t('aprShowLess') : `${t('aprShowAll')} (${rows.length})`}
        </button>
      )}
    </>
  );
};

/**
 * ຂໍ້ມູນຈາກລະບົບ (ບໍ່ແມ່ນ AI): ການເຂົ້າວຽກ, ວຽກທີ່ມອບໝາຍ, ແຜນວຽກ, ການປະຊຸມ (ຍັງບໍ່ມີ), ຜົນຮອບກ່ອນ
 */
export const MetricsPanel = ({ metrics }: { metrics: Metrics | null }) => {
  const t = useT();
  if (!metrics) return <p className="hr-note"><i className="fa-solid fa-circle-info" /> {t('aprNoMetrics')}</p>;
  const a = metrics.attendance;
  const k = metrics.tasks;
  const p = metrics.plans;
  const partial = metrics.period.until < metrics.period.end;
  return (
    <div className="apr-metrics">
      <p className="apr-period">
        <i className="fa-regular fa-calendar" /> {rangeText(metrics.period.start, metrics.period.until)} · {metrics.period.days} {t('payDays')}
        {partial && <em> · {t('aprPartialPeriod')}</em>}
      </p>

      <Section icon="fa-user-clock" title={t('aprKindAttendance')}
        note={a && !a.exempt ? `${t('aprWorkdays')} ${a.workdays} ${t('payDays')}` : undefined}
      >
        {!a ? (
          <p className="apr-none">{t('aprNoData')}</p>
        ) : a.exempt ? (
          <p className="apr-none"><i className="fa-solid fa-user-shield" /> {t('aprExempt')}</p>
        ) : (
          <div className="apr-stats">
            <Stat label={t('aprPresent')} value={a.present_days} unit={t('payDays')} tone="good" />
            <Stat label={t('aprLate')} value={a.late_days} unit={t('payDays')} tone={a.late_days ? 'warn' : 'muted'} />
            <Stat label={t('aprLateMinutes')} value={a.late_minutes + a.early_minutes} unit={t('aprMinutes')} tone={a.late_minutes + a.early_minutes ? 'warn' : 'muted'} />
            <Stat label={t('aprAbsent')} value={a.absent_days} unit={t('payDays')} tone={a.absent_days ? 'bad' : 'muted'} />
            <Stat label={t('aprLeave')} value={a.leave_days + a.unpaid_days} unit={t('payDays')} tone="muted" />
            <Stat label={t('aprOt')} value={a.ot_hours} unit={t('aprHours')} tone={a.ot_hours ? 'good' : 'muted'} />
            <Stat label={t('aprOffdayWork')} value={a.offday_work_days} unit={t('payDays')} tone={a.offday_work_days ? 'good' : 'muted'} />
            <Stat label={t('aprMissedScans')} value={a.missed_scan_requests} tone={a.missed_scan_requests ? 'warn' : 'muted'} />
          </div>
        )}
      </Section>

      <Section icon="fa-list-check" title={t('aprKindTasks')} note={`${t('aprAssigned')} ${k.assigned}`}>
        {!k.assigned ? (
          <p className="apr-none">{t('aprNoTasks')}</p>
        ) : (
          <>
            <div className="apr-stats">
              <Stat label={t('aprTaskOnTime')} value={k.done_on_time} tone="good" />
              <Stat label={t('aprTaskLate')} value={k.done_late} tone={k.done_late ? 'warn' : 'muted'} />
              <Stat label={t('aprTaskOverdue')} value={k.overdue_open} tone={k.overdue_open ? 'bad' : 'muted'} />
              <Stat label={t('aprTaskOpen')} value={k.open_not_due} tone="muted" />
              <Stat label={t('aprAsLead')} value={k.as_lead} tone="muted" />
              <Stat label={t('aprComments')} value={k.comments} tone="muted" />
            </div>
            <Folded rows={k.list} render={(row, i) => {
              const meta = RESULT_META[row.result];
              return (
                <li key={i}>
                  <span className={`apr-chip ${meta.tone}`}><i className={`fa-solid ${meta.icon}`} /> {t(meta.label)}</span>
                  <span className="apr-row-title">{row.title}{row.lead && <i className="fa-solid fa-crown" title={t('aprAsLead')} />}</span>
                  <small>{row.done_on ? day(row.done_on) : row.due_date ? `${t('aprDue')} ${day(row.due_date)}` : `${row.progress}%`}</small>
                </li>
              );
            }} />
          </>
        )}
      </Section>

      <Section icon="fa-calendar-week" title={t('aprKindPlans')} note={`${t('aprPlanned')} ${p.planned}`}>
        {!p.planned ? (
          <p className="apr-none">{t('aprNoPlans')}</p>
        ) : (
          <>
            <div className="apr-stats">
              <Stat label={t('aprPlanDue')} value={p.due} tone="muted" />
              <Stat label={t('aprTaskOnTime')} value={p.done_on_time} tone="good" />
              <Stat label={t('aprTaskOverdue')} value={p.overdue_open} tone={p.overdue_open ? 'bad' : 'muted'} />
              <Stat label={t('aprAvgProgress')} value={p.avg_progress ?? '—'} unit={p.avg_progress === null ? undefined : '%'} tone="muted" />
            </div>
            <Folded rows={p.list} limit={4} render={(row, i) => (
              <li key={i}>
                <span className={`apr-chip ${row.done ? 'is-good' : 'is-muted'}`}>
                  <i className={`fa-solid ${row.done ? 'fa-circle-check' : 'fa-spinner'}`} /> {row.done ? t('aprPlanDone') : `${row.progress}%`}
                </span>
                <span className="apr-row-title">{row.title}</span>
                <small>{day(row.end_date)}</small>
              </li>
            )} />
          </>
        )}
      </Section>

      <Section icon="fa-people-line" title={t('aprKindMeetings')}>
        <p className="apr-none"><i className="fa-solid fa-hourglass-start" /> {t('aprMeetingsSoon')}</p>
      </Section>

      {metrics.chat !== undefined && (
        <Section icon="fa-comments" title={t('aprChat')}>
          {!metrics.chat ? <p className="apr-none">{t('aprNoChat')}</p> : (
            <div className="apr-stats">
              <Stat label={t('aprChatSent')} value={metrics.chat.sent} tone="muted" />
              <Stat label={t('aprChatReceived')} value={metrics.chat.received} tone="muted" />
              <Stat label={t('aprChatDays')} value={metrics.chat.active_days} unit={t('payDays')} tone="muted" />
              <Stat label={t('aprChatReply')} value={metrics.chat.reply_minutes ?? '—'} unit={metrics.chat.reply_minutes === null ? undefined : t('aprMinutes')} tone="muted" />
            </div>
          )}
        </Section>
      )}

      {metrics.previous && (
        <p className="apr-previous">
          <i className="fa-solid fa-clock-rotate-left" /> {t('aprPrevious')}: <b>{metrics.previous.round}</b>
          <GradeBadge grade={metrics.previous.grade} size="sm" /> {metrics.previous.total ?? '—'} / 100
        </p>
      )}
    </div>
  );
};

/** ບົດວິເຄາະຂອງ AI — ແນະນຳເທົ່ານັ້ນ, ຄົນເປັນຜູ້ໃຫ້ຄະແນນ */
export const AiPanel = ({ ai, at, analyzing, canAnalyze, aiOn, onAnalyze }: {
  ai: AiAnalysis | null;
  at: string | null;
  analyzing: boolean;
  canAnalyze: boolean;
  aiOn: boolean;
  onAnalyze: () => void;
}) => {
  const t = useT();
  const list = (items: string[], tone: string, icon: string, title: string) => !!items.length && (
    <div className={`apr-ai-list ${tone}`}>
      <b><i className={`fa-solid ${icon}`} /> {title}</b>
      <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  );
  return (
    <section className={`apr-ai${analyzing ? ' is-busy' : ''}`}>
      <header>
        <span className="apr-ai-title"><i className="fa-solid fa-wand-magic-sparkles" /> {t('aprAiTitle')}</span>
        {at && <small>{moment(at).format('DD/MM/YYYY HH:mm')}</small>}
        {canAnalyze && aiOn && (
          <button type="button" className="acc-rp-btn is-primary" disabled={analyzing} onClick={onAnalyze}>
            <i className={`fa-solid ${analyzing ? 'fa-spinner fa-spin' : ai ? 'fa-rotate' : 'fa-wand-magic-sparkles'}`} />
            {' '}{t(analyzing ? 'aprAnalyzing' : ai ? 'aprReanalyze' : 'aprAnalyze')}
          </button>
        )}
      </header>
      {analyzing && !ai ? (
        <p className="apr-ai-wait"><i className="fa-solid fa-spinner fa-spin" /> {t('aprAnalyzingHint')}</p>
      ) : !ai ? (
        <p className="apr-ai-wait">
          <i className="fa-solid fa-circle-info" /> {t(!aiOn ? 'aprAiOff' : canAnalyze ? 'aprAiEmpty' : 'aprAiNone')}
        </p>
      ) : (
        <>
          <p className="apr-ai-summary">{ai.summary}</p>
          <div className="apr-ai-grid">
            {list(ai.strengths, 'is-good', 'fa-thumbs-up', t('aprStrengths'))}
            {list(ai.weaknesses, 'is-warn', 'fa-triangle-exclamation', t('aprWeaknesses'))}
            {list(ai.advice, 'is-info', 'fa-lightbulb', t('aprAdvice'))}
          </div>
          {ai.chat_notes && <p className="apr-ai-note"><i className="fa-solid fa-comments" /> {t('aprAiChat')}: {ai.chat_notes}</p>}
          {ai.data_notes && <p className="apr-ai-note"><i className="fa-solid fa-database" /> {ai.data_notes}</p>}
        </>
      )}
      <small className="apr-ai-disclaimer"><i className="fa-solid fa-shield-halved" /> {t('aprAiDisclaimer')}</small>
    </section>
  );
};

/** ໃຫ້ຄະແນນ 1 ເກນ: ປຸ່ມ 1–5, ຄຳແນະນຳຈາກຂໍ້ມູນ / AI (ກົດໃຊ້ໄດ້), ໝາຍເຫດ */
export const ScoreRow = ({ criterion, score, note, aiScore, aiReason, editable, onScore, onNote }: {
  criterion: RoundCriterion;
  score: number | null;
  note: string;
  aiScore: number | null;
  aiReason: string | null;
  editable: boolean;
  onScore: (score: number | null) => void;
  onNote: (note: string) => void;
}) => {
  const t = useT();
  const kind = kindOf(criterion.kind);
  const dataScore = criterion.data_score ?? null;
  const noData = criterion.kind !== 'manual' && dataScore === null;
  return (
    <div className={`apr-score${score ? ' is-scored' : ''}`}>
      <div className="apr-score-head">
        <span className="apr-score-name">
          <i className={`fa-solid ${kind.icon}`} />
          <span>
            <b>{criterion.name}</b>
            {criterion.description && <small>{criterion.description}</small>}
          </span>
        </span>
        <em>{criterion.weight}%</em>
      </div>
      <div className="apr-score-pick">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className={score === n ? 'is-on' : ''} disabled={!editable} title={t(SCORE_LABELS[n])}
            onClick={() => onScore(score === n ? null : n)}
          >
            <b>{n}</b>
            <small>{t(SCORE_LABELS[n])}</small>
          </button>
        ))}
      </div>
      <div className="apr-score-hints">
        {dataScore !== null && (
          <button type="button" className="apr-hint is-data" disabled={!editable || score === dataScore} onClick={() => onScore(dataScore)}>
            <i className="fa-solid fa-database" /> {t('aprFromData')} <b>{dataScore}</b>
          </button>
        )}
        {aiScore !== null && aiScore > 0 && (
          <button type="button" className="apr-hint is-ai" disabled={!editable || score === aiScore} onClick={() => onScore(aiScore)}>
            <i className="fa-solid fa-wand-magic-sparkles" /> {t('aprAiSuggests')} <b>{aiScore}</b>
          </button>
        )}
        {noData && <span className="apr-hint is-none"><i className="fa-solid fa-circle-info" /> {t('aprNoDataOptional')}</span>}
      </div>
      {aiReason && <p className="apr-score-reason">{aiReason}</p>}
      {editable ? (
        <Input className="apr-score-note" size="sm" value={note} maxLength={300} placeholder={t('aprNotePlaceholder')} onChange={onNote} />
      ) : note ? (
        <p className="apr-score-reason is-note"><i className="fa-regular fa-comment" /> {note}</p>
      ) : null}
    </div>
  );
};
