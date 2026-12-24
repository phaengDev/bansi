import { useMemo, useState, type ReactNode } from 'react';
import moment from 'moment';
import { canCreate, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import PartnerLogo from '../account/arap/PartnerLogo';
import {
  ACTIVITY_KINDS, OUTCOMES, QUOTE_STATUS_ORDER, isOpenQuote, isStandardStage, personName, quoteBranch, quoteMoney, sumByCurrency, type GroupBy, type Quote,
} from './crmApi';
import { useBranchName } from '../hr/branch/branchKit';
import { ActivityClock, DocIcon, DocLabel, FileCount, Money, PersonChip, ProjectBadge, StageBadge, TeamBadge } from './crmKit';

/** ລຳດັບຂັ້ນ: ປະເພດກ່ອນ (ຮ່າງ → ຍົກເລີກ) ແລ້ວລຳດັບໃນໂປຣເຈັກ */
const stageOrder = (q: Quote) => QUOTE_STATUS_ORDER.indexOf(q.status) * 1000 + (q.stage?.sort_order ?? 0);

type SortKey = 'no' | 'customer' | 'title' | 'owner' | 'next' | 'stage' | 'total';
const sortValue = (q: Quote, key: SortKey): string | number => {
  switch (key) {
    case 'customer': return q.partner?.name ?? '';
    case 'title': return q.title;
    case 'owner': return personName(q.owner);
    case 'next': return q.next_follow_up ?? '9999';
    case 'stage': return stageOrder(q);
    case 'total': return Number(q.total) || 0;
    default: return q.quote_no;
  }
};

type Group = { key: string; order: string | number; head: ReactNode; rows: Quote[] };

/**
 * ທໍ່ການຂາຍແບບລາຍການ: ກົດຫົວຖັນ = ລຽງ, ຈັດກຸ່ມໄດ້ (ຂັ້ນ / ໂປຣເຈັກ / ທີມ / ຜູ້ຮັບຜິດຊອບ / ລູກຄ້າ / ປະເພດ / ສາຂາ) — ຫົວກຸ່ມບອກຈຳນວນ + ຍອດລວມ ແລະ ພັບໄດ້
 */
const PipelineList = ({ rows, groupBy, withProject, onOpen, onLog }: {
  rows: Quote[];
  groupBy: GroupBy;
  /** ເບິ່ງທຸກໂປຣເຈັກລວມກັນ — ຖັນຂັ້ນບອກໂປຣເຈັກນຳ */
  withProject: boolean;
  onOpen: (id: number, ids: number[]) => void;
  onLog: (q: Quote) => void;
}) => {
  const t = useT();
  const branchName = useBranchName();
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const [closed, setClosed] = useState<string[]>([]);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    return [...rows].sort((a, b) => {
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      const diff = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return (sort.desc ? -diff : diff) || b._uuid - a._uuid;
    });
  }, [rows, sort]);

  const groups = useMemo<Group[] | null>(() => {
    if (!groupBy) return null;
    const map = new Map<string, Group>();
    const manyProjects = new Set(sorted.map((q) => q.project_id)).size > 1;
    const keyOf = (q: Quote): Omit<Group, 'rows'> => {
      switch (groupBy) {
        case 'stage': {
          // ຂັ້ນທີ່ຕັ້ງຊື່ເອງແຍກກຸ່ມຕາມໂປຣເຈັກ; ຂັ້ນມາດຕະຖານ (ຮ່າງ, ປິດໄດ້…) ຂອງທຸກໂປຣເຈັກລວມກັນ
          const own = q.stage && !isStandardStage(q.stage) ? q.stage : null;
          return {
            key: own ? `s${own._uuid}` : `k${q.status}`,
            order: own ? stageOrder(q) : QUOTE_STATUS_ORDER.indexOf(q.status) * 1000,
            head: <><StageBadge status={q.status} stage={own ?? q.stage} solid />{own && manyProjects && <ProjectBadge project={q.project} />}</>,
          };
        }
        case 'project': return { key: `p${q.project_id ?? 0}`, order: q.project?.name ?? '\uffff', head: <ProjectBadge project={q.project} /> };
        case 'team': return { key: `t${q.team?._uuid ?? 0}`, order: q.team?.name ?? '\uffff', head: <TeamBadge team={q.team} showNone /> };
        case 'owner': return { key: `o${q.owner?.employee_id ?? 0}`, order: q.owner ? personName(q.owner) : '\uffff', head: <PersonChip person={q.owner} empty={t('crmNoOwner')} /> };
        case 'customer': return { key: `c${q.partner_id}`, order: q.partner?.name ?? '\uffff', head: <b>{q.partner?.name ?? '—'}</b> };
        case 'branch': {
          const name = q.owner ? branchName(q.owner.branch_id) : null;
          return { key: `b${quoteBranch(q) ?? 'none'}`, order: q.owner ? quoteBranch(q)! : Number.MAX_SAFE_INTEGER, head: name ? <b>{name}</b> : <span className="crm-muted">{t('crmNoOwner')}</span> };
        }
        default: return { key: `d${q.doc?._uuid ?? 0}`, order: q.doc?.sort_order ?? 999, head: <b><DocLabel doc={q.doc} /></b> };
      }
    };
    for (const q of sorted) {
      const g = keyOf(q);
      const found = map.get(g.key);
      if (found) found.rows.push(q);
      else map.set(g.key, { ...g, rows: [q] });
    }
    return [...map.values()].sort((a, b) => (typeof a.order === 'number' && typeof b.order === 'number' ? a.order - b.order : String(a.order).localeCompare(String(b.order))));
  }, [sorted, groupBy, branchName, t]);

  const head = (k: SortKey, label: string, num = false) => (
    <th className={num ? 'is-num' : ''} aria-sort={sort?.key === k ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => setSort(sort?.key !== k ? { key: k, desc: false } : sort.desc ? null : { key: k, desc: true })}>
        {t(label)} {sort?.key === k && <i className={`fa-solid fa-caret-${sort.desc ? 'down' : 'up'}`} />}
      </button>
    </th>
  );

  const open = (id: number) => onOpen(id, (groups ? groups.flatMap((g) => g.rows) : sorted).map((q) => q._uuid));
  const row = (q: Quote) => {
    const last = q.last_activity;
    const kind = last ? ACTIVITY_KINDS[last.kind] : null;
    const outcome = last?.outcome ? OUTCOMES[last.outcome] : null;
    return (
      <tr key={q._uuid} tabIndex={0} onClick={() => open(q._uuid)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && open(q._uuid)}>
        <td className="crm-td-no"><b>{q.quote_no}</b><small>{moment(q.quote_date).format('DD/MM/YYYY')} <FileCount count={q.file_count} /></small></td>
        <td className="crm-td-text">
          <div className="crm-customer">
            <PartnerLogo url={q.partner?.logo_url} name={q.partner?.name} />
            <span><b>{q.partner?.name}</b>{q.contact_name && <small>{q.contact_name}</small>}</span>
          </div>
        </td>
        <td className="crm-td-text"><span><DocIcon doc={q.doc} /> {q.title}</span></td>
        <td className="crm-td-who"><PersonChip person={q.owner} /><TeamBadge team={q.team} /></td>
        <td>
          {isOpenQuote(q.status) && <ActivityClock quote={q} withDate onClick={canCreate || canEdit ? () => onLog(q) : undefined} />}
        </td>
        <td className="crm-td-text is-last">
          {last ? (
            <>
              <span>{kind && <i className={`fa-solid ${kind.icon}`} />} {outcome ? t(outcome.label) : kind ? t(kind.label) : ''} <small>{moment(last.happened_at).format('DD/MM')}</small></span>
              {last.note && <small title={last.note}>{last.note}</small>}
            </>
          ) : <span className="crm-muted">—</span>}
        </td>
        <td className="crm-td-stage"><StageBadge status={q.status} stage={q.stage} />{withProject && <ProjectBadge project={q.project} />}</td>
        <td className="is-num"><Money value={q.total} currency={q.currency?.name} /></td>
      </tr>
    );
  };
  const sums = (list: Quote[]) => sumByCurrency(list).map(([cur, sum]) => quoteMoney(sum, cur)).join(' · ') || '0';

  return (
    <div className="crm-list">
      <table>
        <thead>
          <tr>
            {head('no', 'crmQuoteNo')}
            {head('customer', 'crmCustomer')}
            {head('title', 'crmQuoteTitle')}
            {head('owner', 'crmOwner')}
            {head('next', 'crmNextFollowUp')}
            <th>{t('crmLastFollowUp')}</th>
            {head('stage', 'crmStage')}
            {head('total', 'crmAmount', true)}
          </tr>
        </thead>
        {groups ? groups.map((g) => {
          const shut = closed.includes(g.key);
          return (
            <tbody key={g.key}>
              <tr className="crm-group-row">
                <td colSpan={7}>
                  <button type="button" aria-expanded={!shut} onClick={() => setClosed(shut ? closed.filter((k) => k !== g.key) : [...closed, g.key])}>
                    <i className={`fa-solid fa-caret-${shut ? 'right' : 'down'}`} /> {g.head} <em>{g.rows.length}</em>
                  </button>
                </td>
                <td className="is-num">{sums(g.rows)}</td>
              </tr>
              {!shut && g.rows.map(row)}
            </tbody>
          );
        }) : <tbody>{sorted.map(row)}</tbody>}
        <tfoot>
          <tr><td colSpan={7}>{t('crmRowCount').replace('{n}', String(rows.length))}</td><td className="is-num">{sums(rows)}</td></tr>
        </tfoot>
      </table>
    </div>
  );
};

export default PipelineList;
