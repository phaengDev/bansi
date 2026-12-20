import { useState, type CSSProperties } from 'react';
import moment from 'moment';
import { formatNumber } from '../../utils/configApi';
import { useT } from '../../context/LanguageContext';
import { PlotFrame, niceAxis } from '../account/statements/StatementBits';
import { useCountUp } from '../account/journal/OverviewCharts';
import { PersonAvatar } from './crmKit';
import {
  ACTIVITY_KINDS, QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_WON, USER_KINDS, personName, stageColor, stageName,
  type CrmSummary, type FunnelStep, type SummaryBucket,
} from './crmApi';

/**
 * ກຣາບຂອງແທັບ ລາຍງານການຂາຍ (CrmOverview): ວົງອັດຕາປິດໄດ້, ແນວໂນ້ມ 12 ເດືອນ, ກວຍການຂາຍ, ການຕິດຕາມລາຍອາທິດ.
 * ສີ: ສະເໜີໃໝ່ = ຟ້າ, ປິດໄດ້ = ຂຽວ, ຍົກເລີກ = ແດງ (+ ລາຍຂີດ — ຄົນຕາບອດສີແຍກຈາກຂຽວໄດ້); ທຸກແທ່ງມີ tooltip ແລະ ກົດເບິ່ງລາຍຊື່ໃບໄດ້ (onPick)
 */

export type OnPick = (title: string, ids: number[]) => void;
const order = (i: number): CSSProperties => ({ '--i': i } as CSSProperties);
const cols = (n: number): CSSProperties => ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` });
/** ຍອດຂອງສະກຸນທີ່ເລືອກ */
export const amountIn = (b: { totals: Record<string, number> } | undefined, currency: string) => b?.totals[currency] ?? 0;

const readPref = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const value = localStorage.getItem(key) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
};
const writePref = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ບໍ່ບັນທຶກກໍ່ບໍ່ເປັນຫຍັງ
  }
};

/** ວົງອັດຕາປິດໄດ້ — ຂຽວ = ປິດໄດ້, ແດງ = ຍົກເລີກ (ຍັງບໍ່ມີໃບປິດ = ວົງເທົາ); ແຕ້ມຮອບຕອນເປີດ */
export const WinRing = ({ rate, won, lost }: { rate: number | null; won: number; lost: number }) => {
  const t = useT();
  const shown = useCountUp(rate ?? 0, 1100);
  const r = 32;
  const c = 2 * Math.PI * r;
  return (
    <span className={`crm-ring${won + lost ? '' : ' is-none'}`} role="img" aria-label={`${t('crmKpiWinRate')} ${rate ?? '—'}% · ${t('crmStatusWon')} ${won} · ${t('crmStatusLost')} ${lost}`}>
      <svg viewBox="0 0 80 80" aria-hidden>
        <circle className="is-track" cx="40" cy="40" r={r} />
        {won + lost > 0 && <circle className="is-value" cx="40" cy="40" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} />}
      </svg>
      <b>{rate === null ? '—' : `${Math.round(shown)}%`}</b>
    </span>
  );
};

type Series = 'created' | 'won' | 'lost';
const SERIES: { key: Series; label: string; tone: string }[] = [
  { key: 'created', label: 'crmTrendNew', tone: 'is-new' },
  { key: 'won', label: 'crmStatusWon', tone: 'is-won' },
  { key: 'lost', label: 'crmStatusLost', tone: 'is-lost' },
];
const MEASURES = ['value', 'count'] as const;
type Measure = (typeof MEASURES)[number];

/** ແນວໂນ້ມ 12 ເດືອນ: ແທ່ງ 3 ອັນຕໍ່ເດືອນ (ສະເໜີໃໝ່ / ປິດໄດ້ / ຍົກເລີກ) — ມູນຄ່າ (ສະກຸນທີ່ເລືອກ) ຫຼື ຈຳນວນໃບ */
export const TrendChart = ({ trend, currency, curLabel, onPick }: {
  trend: CrmSummary['trend'];
  currency: string;
  curLabel: string;
  onPick: OnPick;
}) => {
  const t = useT();
  const [measure, setMeasure] = useState<Measure>(() => readPref('crmTrendMeasure', MEASURES, 'value'));
  const valueOf = (b: SummaryBucket) => (measure === 'count' ? b.count : amountIn(b, currency));
  const n = trend.length;
  const axis = niceAxis(0, Math.max(1, ...trend.flatMap((m) => SERIES.map((s) => valueOf(m[s.key])))));
  const labels = trend.map((m) => moment(`${m.month}-01`).format('MM/YY'));
  const thisMonth = moment().format('YYYY-MM');
  const firstFuture = trend.findIndex((m) => m.month > thisMonth);
  const empty = !trend.some((m) => SERIES.some((s) => m[s.key].count));
  const show = (v: number) => (measure === 'count' ? `${v} ${t('crmQuotesUnit')}` : `${formatNumber(v)} ${curLabel}`);
  const pickMeasure = (next: Measure) => {
    setMeasure(next);
    writePref('crmTrendMeasure', next);
  };
  return (
    <>
      <header>
        <b><i className="fa-solid fa-chart-column" /> {t('crmTrendTitle')}</b>
        <small>{measure === 'value' ? curLabel : t('crmTrendCount')}</small>
        <span className="crm-panel-tools">
          <span className="crm-legend">
            {SERIES.map((s) => <span key={s.key} className={s.tone}><i /> {t(s.label)}</span>)}
          </span>
          <span className="acc-type-segment crm-mini-switch" role="tablist" aria-label={t('crmTrendTitle')}>
            {MEASURES.map((m) => (
              <button key={m} type="button" role="tab" aria-selected={measure === m} className={measure === m ? 'is-active' : ''} onClick={() => pickMeasure(m)}>
                {t(m === 'value' ? 'crmTrendValue' : 'crmTrendCount')}
              </button>
            ))}
          </span>
        </span>
      </header>
      {empty ? <p className="crm-empty-line"><i className="fa-solid fa-chart-column" /> {t('crmTrendEmpty')}</p> : (
        <PlotFrame ticks={axis.ticks} labels={labels} future={firstFuture < 0 ? undefined : firstFuture} height={210}>
          <div className="crm-trend" style={cols(n)}>
            {trend.map((m, i) => (
              <span key={m.month} className={`crm-trend-month${i >= n / 2 ? ' is-late' : ''}`} style={order(i)}>
                {SERIES.map((s) => {
                  const b = m[s.key];
                  const v = valueOf(b);
                  const tip = `${t(s.label)} · ${moment(`${m.month}-01`).format('MM/YYYY')}: ${show(v)}${measure === 'value' ? ` (${b.count} ${t('crmQuotesUnit')})` : ''}`;
                  return (
                    <button key={s.key} type="button" className={`crm-trend-bar ${s.tone}`} data-tip={tip} aria-label={tip} disabled={!b.count}
                      style={{ height: v ? `max(3px, ${(v / axis.max) * 100}%)` : 0 }}
                      onClick={() => onPick(`${t(s.label)} · ${moment(`${m.month}-01`).format('MM/YYYY')}`, b.ids)}
                    />
                  );
                })}
              </span>
            ))}
          </div>
        </PlotFrame>
      )}
    </>
  );
};

/** ຂັ້ນຂອງກວຍ (ທຸກໂປຣເຈັກ) → ຄຳແປ + ສີ + ໄອຄອນ */
const STEPS: Record<string, { label: string; color: string; icon: string }> = {
  created: { label: 'crmFunnelCreated', color: '#64748b', icon: 'fa-file-circle-plus' },
  sent: { label: 'crmFunnelSent', color: '#1d7fc4', icon: 'fa-paper-plane' },
  contacted: { label: 'crmFunnelContacted', color: '#0f9fb5', icon: 'fa-phone-volume' },
  won: { label: 'crmStatusWon', color: '#12a06c', icon: 'fa-handshake' },
};
const stepIcon = (status: number) => (status === QUOTE_DRAFT ? 'fa-file-pen' : status === QUOTE_FOLLOWING ? 'fa-phone-volume' : status === QUOTE_WON ? 'fa-handshake' : 'fa-circle');

/** ກວຍການຂາຍ — ແທ່ງກາງ ກວ້າງຕາມສ່ວນຂອງຂັ້ນທຳອິດ, ລະຫວ່າງຂັ້ນບອກ % ທີ່ໄປຕໍ່ */
export const Funnel = ({ steps, onPick }: { steps: FunnelStep[]; onPick: OnPick }) => {
  const t = useT();
  const first = steps[0]?.count ?? 0;
  if (!first) return <p className="crm-empty-line"><i className="fa-solid fa-filter" /> {t('crmFunnelEmpty')}</p>;
  return (
    <ol className="crm-funnel">
      {steps.map((s, i) => {
        const base = STEPS[s.key];
        const label = s.stage ? stageName(s.stage, s.status, t) : t(base?.label ?? 'crmStage');
        const color = s.stage ? stageColor(s.stage, s.status) : base?.color ?? '#64748b';
        const share = s.count / first;
        const before = i ? steps[i - 1].count : 0;
        return (
          <li key={s.key} style={{ ...order(i), '--step': color } as CSSProperties}>
            {i > 0 && (
              <span className="crm-funnel-rate" title={t('crmFunnelNext')}>
                <i className="fa-solid fa-arrow-turn-down" /> {before ? Math.round((s.count * 100) / before) : 0}%
              </span>
            )}
            <button type="button" disabled={!s.count} onClick={() => onPick(label, s.ids)}
              aria-label={`${label}: ${s.count} (${Math.round(share * 100)}%)`}
            >
              <span className="crm-funnel-name"><i className={`fa-solid ${base?.icon ?? stepIcon(s.status)}`} /> {label}</span>
              <span className="crm-funnel-track"><span className="crm-funnel-bar" style={{ width: s.count ? `${Math.max(share * 100, 4)}%` : 0 }} /></span>
              <span className="crm-funnel-num"><b>{s.count}</b><small>{Math.round(share * 100)}%</small></span>
            </button>
          </li>
        );
      })}
    </ol>
  );
};

/** ສີ 0–4 ຂອງຊ່ອງ: ສ່ວນຂອງຄ່າສູງສຸດ */
const levelOf = (n: number, max: number) => (n ? Math.min(4, Math.max(1, Math.ceil((n / max) * 4))) : 0);

/** ການຕິດຕາມລາຍອາທິດ (12 ອາທິດ) ຂອງແຕ່ລະຄົນ — ສີເຂັ້ມ = ຫຼາຍ; ທ້າຍແຖວ = ລວມ + ແຍກປະເພດ */
export const ActivityHeat = ({ heat }: { heat: CrmSummary['heat'] }) => {
  const t = useT();
  const rows = heat.rows.slice(0, 12);
  if (!rows.length) return <p className="crm-empty-line"><i className="fa-solid fa-mug-hot" /> {t('crmHeatEmpty')}</p>;
  const max = Math.max(1, ...rows.flatMap((r) => r.counts));
  const thisWeek = moment().isoWeekday(1).format('YYYY-MM-DD');
  return (
    <div className="crm-heat" style={{ '--weeks': heat.weeks.length } as CSSProperties}>
      <span />
      {heat.weeks.map((w, i) => <span key={w} className={`crm-heat-week${w === thisWeek ? ' is-now' : ''}`}>{i % 2 === (heat.weeks.length - 1) % 2 ? moment(w).format('DD/MM') : ''}</span>)}
      <span />
      {rows.map((r, row) => (
        <div key={r.person?.employee_id ?? `row-${row}`} className="crm-heat-row">
          <span className="crm-heat-who"><PersonAvatar person={r.person} /> <b>{personName(r.person) || t('crmNoOwner')}</b></span>
          {r.counts.map((n, i) => {
            const tip = `${t('crmWeekOf').replace('{d}', moment(heat.weeks[i]).format('DD/MM'))}: ${n}`;
            return <i key={heat.weeks[i]} className={`crm-heat-cell is-l${levelOf(n, max)}${i >= heat.weeks.length / 2 ? ' is-late' : ''}`} style={order(row + i)} data-tip={tip} aria-label={tip} tabIndex={n ? 0 : -1} />;
          })}
          <span className="crm-heat-sum">
            <b>{r.total}</b>
            {USER_KINDS.filter((k) => r.kinds[k]).slice(0, 3).map((k) => (
              <small key={k} title={t(ACTIVITY_KINDS[k].label)}><i className={`fa-solid ${ACTIVITY_KINDS[k].icon}`} /> {r.kinds[k]}</small>
            ))}
          </span>
        </div>
      ))}
      <span className="crm-heat-scale" aria-hidden>
        {t('crmHeatLess')} {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`crm-heat-cell is-l${l}`} />)} {t('crmHeatMore')}
      </span>
    </div>
  );
};
