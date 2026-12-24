import { useEffect, useRef, useState } from 'react';
import { useT } from '../../context/LanguageContext';
import { GROUP_OPTIONS, PIPELINE_FILTERS, TEAM_CLOSED, type CrmTeam, type GroupBy, type PipelineFilter } from './crmApi';

/** ສິ່ງທີ່ກຳລັງກັ່ນຢູ່ (ຕົວກັ່ນກຸ່ມດຽວກັນ = ຫຼື, ຄົນລະກຸ່ມ = ແລະ) */
export type PipelineQuery = { keyword: string; filters: PipelineFilter[]; teams: (number | 'none')[]; branches: number[]; groupBy: GroupBy };

const toggled = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/**
 * ຊ່ອງຄົ້ນຫາແບບ Odoo: ຕົວກັ່ນທີ່ເລືອກເປັນປ້າຍຢູ່ໃນຊ່ອງ (✕ = ເອົາອອກ, Backspace ຕອນຊ່ອງວ່າງ = ເອົາອັນສຸດທ້າຍອອກ),
 * ປຸ່ມ ▾ = ແຜງ ຕົວກັ່ນ / ຈັດກຸ່ມ / ທີມ / ສາຂາ
 */
const PipelineSearch = ({ query, onChange, teams, branches }: {
  query: PipelineQuery;
  onChange: (query: PipelineQuery) => void;
  teams: CrmTeam[];
  /** ສາຂາໃຫ້ເລືອກ — ວ່າງ = ບໍ່ມີຫົວຂໍ້ສາຂາ */
  branches: { value: number; label: string }[];
}) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const patch = (next: Partial<PipelineQuery>) => onChange({ ...query, ...next });
  const teamName = (id: number | 'none') => (id === 'none' ? t('crmNoTeam') : teams.find((tm) => tm._uuid === id)?.name ?? `#${id}`);
  const or = ` ${t('crmOr')} `;
  const facets: { key: string; icon: string; text: string; clear: () => void }[] = [
    ...[...new Set(PIPELINE_FILTERS.map((f) => f.group))].flatMap((group) => {
      const on = PIPELINE_FILTERS.filter((f) => f.group === group && query.filters.includes(f.key));
      return on.length ? [{
        key: group, icon: 'fa-filter', text: on.map((f) => t(f.label)).join(or),
        clear: () => patch({ filters: query.filters.filter((k) => !on.some((f) => f.key === k)) }),
      }] : [];
    }),
    ...(query.teams.length ? [{ key: 'teams', icon: 'fa-people-group', text: query.teams.map(teamName).join(or), clear: () => patch({ teams: [] }) }] : []),
    ...(query.branches.length ? [{ key: 'branches', icon: 'fa-code-branch', text: branches.filter((b) => query.branches.includes(b.value)).map((b) => b.label).join(or), clear: () => patch({ branches: [] }) }] : []),
    ...(query.groupBy ? [{ key: 'groupBy', icon: 'fa-layer-group', text: t(GROUP_OPTIONS.find((g) => g.key === query.groupBy)?.label ?? ''), clear: () => patch({ groupBy: null }) }] : []),
  ];
  const option = (key: string, on: boolean, icon: string, label: string, pick: () => void) => (
    <button key={key} type="button" role="menuitemcheckbox" aria-checked={on} className={on ? 'is-on' : ''} onClick={pick}>
      <i className={`fa-solid ${on ? 'fa-check' : icon}`} /> {label}
    </button>
  );

  return (
    <div className={`crm-search${open ? ' is-open' : ''}`} ref={ref} onKeyDown={(e) => e.key === 'Escape' && open && (e.stopPropagation(), setOpen(false))}>
      <div className="crm-search-box">
        <i className="fa-solid fa-magnifying-glass" />
        {facets.map((f) => (
          <span key={f.key} className="crm-facet">
            <i className={`fa-solid ${f.icon}`} /><span>{f.text}</span>
            <button type="button" title={t('crmRemoveFilter')} aria-label={`${t('crmRemoveFilter')} ${f.text}`} onClick={f.clear}><i className="fa-solid fa-xmark" /></button>
          </span>
        ))}
        <input type="search" value={query.keyword} placeholder={facets.length ? '' : t('crmSearch')} aria-label={t('crmSearch')} onChange={(e) => patch({ keyword: e.target.value })}
          onKeyDown={(e) => e.key === 'Backspace' && !query.keyword && facets.length > 0 && facets[facets.length - 1].clear()}
        />
        <button type="button" className="crm-search-toggle" title={t('crmFilters')} aria-label={t('crmFilters')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <i className={`fa-solid fa-caret-${open ? 'up' : 'down'}`} />
        </button>
      </div>
      {open && (
        <div className="crm-search-panel" role="menu">
          <section>
            <h6><i className="fa-solid fa-filter" /> {t('crmFilters')}</h6>
            {PIPELINE_FILTERS.map((f, i) => (
              <div key={f.key} className={i > 0 && PIPELINE_FILTERS[i - 1].group !== f.group ? 'is-split' : ''}>
                {option(f.key, query.filters.includes(f.key), f.icon, t(f.label), () => patch({ filters: toggled(query.filters, f.key) }))}
              </div>
            ))}
          </section>
          <section>
            <h6><i className="fa-solid fa-layer-group" /> {t('crmGroupBy')}</h6>
            {GROUP_OPTIONS.filter((g) => g.key !== 'branch' || branches.length > 0).map((g) => option(g.key, query.groupBy === g.key, g.icon, t(g.label), () => patch({ groupBy: query.groupBy === g.key ? null : g.key })))}
          </section>
          <section>
            <h6><i className="fa-solid fa-people-group" /> {t('crmTeam')}</h6>
            {teams.filter((tm) => tm.status !== TEAM_CLOSED || query.teams.includes(tm._uuid)).map((tm) => (
              option(`t${tm._uuid}`, query.teams.includes(tm._uuid), 'fa-circle', tm.name, () => patch({ teams: toggled(query.teams, tm._uuid) }))
            ))}
            {option('none', query.teams.includes('none'), 'fa-circle-minus', t('crmNoTeam'), () => patch({ teams: toggled(query.teams, 'none' as const) }))}
            {branches.length > 0 && <h6 className="is-next"><i className="fa-solid fa-code-branch" /> {t('hrBranch')}</h6>}
            {branches.map((b) => option(`b${b.value}`, query.branches.includes(b.value), 'fa-circle', b.label, () => patch({ branches: toggled(query.branches, b.value) })))}
          </section>
        </div>
      )}
    </div>
  );
};

export default PipelineSearch;
