import { useMemo, useState } from 'react';
import { Loader } from 'rsuite';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { useMyBranches } from '../../account/accountMenus';
import { FilterSelect, SearchBox } from '../../account/setting/settingKit';
import { useBranchView } from '../branch/branchKit';
import { HrAvatar } from '../hrKit';
import AssetItemForm from './AssetItemForm';
import { useAssetActions } from './useAssetActions';
import {
  AssetPersonLine, AssetSettingModal, CategoryIcon, ConditionBadge, DeductionText, ReceivedBadge, RequestStatus, day,
} from './assetKit';
import {
  ISSUE_HOLDING, ISSUE_RETURNED, ITEM_ACTIVE, REQ_APPROVED, REQ_PENDING, availabilityOf, categoryMeta, useAssetIssues,
  useAssetRequests, useAssets, type AssetIssue, type AssetPerson, type AssetRow,
} from './assetApi';

type Tab = 'items' | 'people' | 'requests' | 'history';
type HistoryFilter = 'all' | 'holding' | 'returned' | 'damaged';

const text = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' ').toLowerCase();

/** ຜູ້ຖືຂອງລາຍການ: ຮູບຊ້ອນກັນ (ສູງສຸດ 3) + ຊື່ຄົນທຳອິດ */
const Holders = ({ row }: { row: AssetRow }) => {
  const t = useT();
  const elsewhere = row.held_elsewhere ? `${t('astOtherBranch')}${row.quantity > 1 ? ` × ${row.held_elsewhere}` : ''}` : '';
  if (!row.holders.length) return <span className="ast-holders is-none">{elsewhere || t('astNobody')}</span>;
  const first = row.holders[0];
  return (
    <span className="ast-holders" title={row.holders.map((h) => `${h.employee?.name ?? ''}${h.qty > 1 ? ` × ${h.qty}` : ''}`).join('\n')}>
      <span className="ast-avatars">
        {row.holders.slice(0, 3).map((h) => <HrAvatar key={h.issue_id} url={h.employee?.profile_url} name={h.employee?.name} size="sm" />)}
      </span>
      <span>
        <b>{first.employee?.name ?? '—'}{first.qty > 1 ? ` × ${first.qty}` : ''}</b>
        <small>{row.holders.length > 1 ? t('astMorePeople').replace('{n}', String(row.holders.length - 1)) : `${t('astSince')} ${day(first.issued_date)}`}{elsewhere && ` · ${elsewhere}`}</small>
      </span>
    </span>
  );
};

/**
 * ຊັບສິນ / ອຸປະກອນ (ໜ້າຕ່າງຂອງຕົນເອງເທິງ desktop) — ລາຍການ (ໃຜຖື / ຫວ່າງ), ໃຜຖືຫຍັງ (ແຍກຕາມຄົນ), ຄຳຂໍເບີກຈາກ app,
 * ປະຫວັດການເບີກ-ຮັບຄືນ. ລາຍການຈາກທະບຽນຊັບສົມບັດຄົງທີ່ຂຶ້ນເອງ; ຕັ້ງຄ່າ = ພິມໃບມອບ-ຮັບ A5 ຫຼື ບໍ່
 */
const AssetPage = () => {
  const t = useT();
  // ຕັ້ງຄ່າໃບມອບ-ຮັບ ເປັນຂອງທັງບໍລິສັດ — admin ຫຼັກເປັນຜູ້ຕັ້ງ
  const limited = !!useMyBranches();
  const assets = useAssets();
  const issues = useAssetIssues();
  const requests = useAssetRequests();
  const reload = () => {
    assets.reload();
    issues.reload();
    requests.reload();
  };
  const list = assets.data;
  const items = list?.data ?? [];
  const handover = !!list?.setting.handover_form;
  const actions = useAssetActions({ items, handover, reload });
  const [tab, setTab] = useState<Tab>('items');
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const branches = useBranchView();
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [showRetired, setShowRetired] = useState(false);
  const [editing, setEditing] = useState<AssetRow | null | undefined>(undefined);
  const [setting, setSetting] = useState(false);
  const q = keyword.trim().toLowerCase();
  /** ປະເພດທີ່ໃຊ້ຢູ່ + ປະເພດທີ່ຖືກລຶບແລ້ວ ແຕ່ລາຍການເກົ່າຍັງໃຊ້ */
  const categoryFilter = useMemo(() => {
    const options = (list?.categories ?? []).map((c) => ({ value: c.key, label: categoryMeta({ category: c.key, category_name: c.name }, t).label }));
    for (const r of items) if (!options.some((o) => o.value === r.category)) options.push({ value: r.category, label: categoryMeta(r, t).label });
    return options;
  }, [list, items, t]);

  const allIssues = (issues.data ?? []).filter((i) => branches.keep(i.employee?.branch_id));
  const holding = allIssues.filter((i) => i.status === ISSUE_HOLDING);
  const allRequests = (requests.data ?? []).filter((r) => branches.keep(r.employee?.branch_id));
  const openRequests = allRequests.filter((r) => r.status === REQ_PENDING || r.status === REQ_APPROVED);

  /** ເລືອກສາຂາ = ລາຍການທີ່ຄົນຂອງສາຂານັ້ນຖືຢູ່ (ຄົນສາຂາອື່ນທີ່ຖືນຳ ນັບເປັນ "ສາຂາອື່ນ") */
  const branchItems = branches.branch === null ? items : items.flatMap((r) => {
    const holders = r.holders.filter((h) => branches.keep(h.employee?.branch_id));
    return holders.length ? [{ ...r, holders, held_elsewhere: r.holders.reduce((n, h) => n + h.qty, 0) - holders.reduce((n, h) => n + h.qty, 0) }] : [];
  });
  const shownItems = branchItems.filter((r) => (showRetired || r.status === ITEM_ACTIVE)
    && (!category || r.category === category)
    && (!q || text(r.name, r.code, r.serial_no, r.note, ...r.holders.map((h) => `${h.employee?.name ?? ''} ${h.employee?.emp_code ?? ''}`)).includes(q)));

  /** ໃຜຖືຫຍັງ: ການເບີກທີ່ຍັງຖືຢູ່ ແຍກຕາມພະນັກງານ (ຖືຫຼາຍອັນກ່ອນ) */
  const byPerson = new Map<number, { person: AssetPerson; issues: AssetIssue[] }>();
  for (const issue of holding) {
    if (!issue.employee) continue;
    const entry = byPerson.get(issue.employee._uuid) ?? { person: issue.employee, issues: [] };
    entry.issues.push(issue);
    byPerson.set(issue.employee._uuid, entry);
  }
  const people = [...byPerson.values()].sort((a, b) => b.issues.length - a.issues.length || a.person.name.localeCompare(b.person.name));
  const shownPeople = people.filter((p) => (!category || p.issues.some((i) => i.item?.category === category))
    && (!q || text(p.person.name, p.person.emp_code, p.person.department, ...p.issues.map((i) => `${i.item?.name ?? ''} ${i.item?.serial_no ?? ''}`)).includes(q)));

  const shownRequests = allRequests.filter((r) => (!category || r.category === category)
    && (!q || text(r.title, r.reason, r.employee?.name, r.employee?.emp_code).includes(q)));

  const historyMatch: Record<HistoryFilter, (i: AssetIssue) => boolean> = {
    all: () => true,
    holding: (i) => i.status === ISSUE_HOLDING,
    returned: (i) => i.status === ISSUE_RETURNED,
    damaged: (i) => i.status === ISSUE_RETURNED && (i.return_condition ?? 1) > 1,
  };
  const shownHistory = allIssues.filter((i) => historyMatch[historyFilter](i)
    && (!category || i.item?.category === category)
    && (!q || text(i.item?.name, i.item?.code, i.item?.serial_no, i.employee?.name, i.employee?.emp_code, i.issue_note, i.return_note).includes(q)));

  const totals = {
    items: branchItems.filter((r) => r.status === ITEM_ACTIVE).length,
    out: holding.reduce((n, i) => n + i.qty, 0),
    free: branchItems.filter((r) => r.status === ITEM_ACTIVE).reduce((n, r) => n + r.available, 0),
    unconfirmed: holding.filter((i) => !i.received_at).length,
  };

  const TABS: { key: Tab; label: string; count?: number; alert?: boolean }[] = [
    { key: 'items', label: 'astTabItems', count: totals.items },
    { key: 'people', label: 'astTabPeople', count: people.length },
    { key: 'requests', label: 'astTabRequests', count: openRequests.length, alert: openRequests.length > 0 },
    { key: 'history', label: 'astTabHistory' },
  ];

  const loading = !list || !issues.data || !requests.data;
  const refreshing = assets.loading || issues.loading || requests.loading;
  const self = list?.self_employee_id ?? null;

  const empty = (icon: string, message: string, action?: { label: string; icon: string; onClick: () => void; disabled?: boolean }) => (
    <div className="acc-class-empty ast-empty">
      <i className={`fa-solid ${icon}`} />
      <p>{message}</p>
      {action && (
        <button type="button" className="acc-rp-btn" disabled={action.disabled} onClick={action.onClick}>
          <i className={`fa-solid ${action.icon}`} /> {action.label}
        </button>
      )}
    </div>
  );

  return (
    <div className="acs-page ast-page">
      <div className="acs-toolbar">
        <div className="acc-type-segment" role="tablist">
          {TABS.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'is-active' : ''} onClick={() => setTab(x.key)}>
              {t(x.label)} {x.count !== undefined && <em className={x.alert ? 'is-alert' : ''}>{x.count}</em>}
            </button>
          ))}
        </div>
        {branches.filter}
        <SearchBox value={keyword} onChange={setKeyword} placeholder={t('astSearch')} />
        <FilterSelect data={categoryFilter} value={category} onChange={setCategory}
          placeholder={t('astAllCategories')} width={170}
        />
        {!limited && (
          <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => setSetting(true)} title={t('astSettingTitle')}>
            <i className="fa-solid fa-sliders" /> {t('astSettingShort')}
          </button>
        )}
        <button type="button" className="acc-rp-btn" disabled={!canCreate} onClick={() => setEditing(null)}>
          <i className="fa-solid fa-plus" /> {t('astAddItem')}
        </button>
        <button type="button" className="acc-class-add" disabled={!canCreate || !items.some((r) => r.available > 0)} onClick={() => actions.issue()}>
          <i className="fa-solid fa-hand-holding-hand" /> {t('astIssue')}
        </button>
      </div>

      {loading ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <div className={`ast-body${refreshing ? ' is-refreshing' : ''}`}>
          {tab === 'items' && (
            <>
              <div className="ast-stats">
                <span><i className="fa-solid fa-boxes-stacked" /><b>{totals.items}</b><small>{t('astStatItems')}</small></span>
                <span className="is-out"><i className="fa-solid fa-user-check" /><b>{totals.out}</b><small>{t('astStatOut')}</small></span>
                <span className="is-free"><i className="fa-solid fa-circle-check" /><b>{totals.free}</b><small>{t('astStatFree')}</small></span>
                <span className={totals.unconfirmed ? 'is-wait' : ''}><i className="fa-regular fa-clock" /><b>{totals.unconfirmed}</b><small>{t('astStatUnconfirmed')}</small></span>
                {items.some((r) => r.status !== ITEM_ACTIVE) && (
                  <label className="ast-retired-toggle">
                    <input type="checkbox" checked={showRetired} onChange={(e) => setShowRetired(e.target.checked)} /> {t('astShowRetired')}
                  </label>
                )}
              </div>
              {!items.length ? empty('fa-laptop', t('astNoItems'), { label: t('astAddItem'), icon: 'fa-plus', onClick: () => setEditing(null), disabled: !canCreate })
                : !shownItems.length ? empty('fa-magnifying-glass', t('rpEmpty'))
                  : (
                    <div className="ast-list">
                      {shownItems.map((r) => {
                        const avail = availabilityOf(r);
                        return (
                          <article key={r._uuid} className={`ast-row${r.status !== ITEM_ACTIVE ? ' is-retired' : ''}`}>
                            <CategoryIcon of={r} />
                            <div className="ast-row-main">
                              <b>{r.name}</b>
                              <small>
                                {[r.code, r.serial_no && `S/N ${r.serial_no}`, categoryMeta(r, t).label].filter(Boolean).join(' · ')}
                                {r.from_register && <em className="ast-reg"><i className="fa-solid fa-building" /> {t('astRegisterChip')}</em>}
                              </small>
                            </div>
                            <Holders row={r} />
                            <span className={`ast-avail is-${avail.key}`}>
                              <i className={`fa-solid ${avail.icon}`} /> {t(avail.label)}
                              {r.quantity > 1 && <b>{r.available}/{r.quantity}</b>}
                            </span>
                            <span className="ast-row-actions">
                              {r.status === ITEM_ACTIVE && r.available > 0 && (
                                <button type="button" className="acc-rp-btn is-primary" disabled={!canCreate} onClick={() => actions.issue({ itemId: r._uuid })}>
                                  <i className="fa-solid fa-hand-holding-hand" /> {t('astIssueShort')}
                                </button>
                              )}
                              {r.holders.length === 1 && (
                                <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => {
                                  const issue = holding.find((i) => i._uuid === r.holders[0].issue_id);
                                  if (issue) actions.returnIssue(issue);
                                }}>
                                  <i className="fa-solid fa-rotate-left" /> {t('astReturnShort')}
                                </button>
                              )}
                              {r.holders.length > 1 && (
                                <button type="button" className="acc-rp-btn" onClick={() => {
                                  setKeyword(r.name);
                                  setTab('people');
                                }}>
                                  <i className="fa-solid fa-users" /> {t('astSeeHolders')}
                                </button>
                              )}
                              <button type="button" className="ast-icon-btn" disabled={!canEdit || r.can_edit === false} onClick={() => setEditing(r)} title={t(r.can_edit === false ? 'astNotMine' : 'edit')} aria-label={t('edit')}>
                                <i className="fa-solid fa-pen" />
                              </button>
                            </span>
                          </article>
                        );
                      })}
                    </div>
                  )}
            </>
          )}

          {tab === 'people' && (
            !people.length ? empty('fa-users', t('astNobodyHolds'), { label: t('astIssue'), icon: 'fa-hand-holding-hand', onClick: () => actions.issue(), disabled: !canCreate })
              : !shownPeople.length ? empty('fa-magnifying-glass', t('rpEmpty'))
                : (
                  <div className="ast-people">
                    {shownPeople.map(({ person, issues: held }) => (
                      <article key={person._uuid} className="ast-person">
                        <header>
                          <AssetPersonLine person={person} line={branches.lineOf(person)} />
                          <em className="ast-count">{t('astHoldsN').replace('{n}', String(held.length))}</em>
                          <span className="ast-row-actions">
                            {handover && (
                              <button type="button" className="acc-rp-btn" onClick={() => actions.print(held)}>
                                <i className="fa-solid fa-print" /> {t('astPrintForm')}
                              </button>
                            )}
                            <button type="button" className="acc-rp-btn" disabled={!canCreate || !person.working} onClick={() => actions.issue({ employeeId: person._uuid })}>
                              <i className="fa-solid fa-plus" /> {t('astIssueMore')}
                            </button>
                          </span>
                        </header>
                        <ul>
                          {held.map((i) => (
                            <li key={i._uuid}>
                              <CategoryIcon of={i.item} size="sm" />
                              <span className="ast-line-main">
                                <b>{i.item?.name ?? '—'}{i.qty > 1 ? ` × ${i.qty}` : ''}</b>
                                <small>{[i.item?.serial_no && `S/N ${i.item.serial_no}`, `${t('astSince')} ${day(i.issued_date)}`, i.issue_note].filter(Boolean).join(' · ')}</small>
                              </span>
                              <ReceivedBadge at={i.received_at} />
                              <span className="ast-row-actions">
                                <button type="button" className="acc-rp-btn" disabled={!canEdit} onClick={() => actions.returnIssue(i)}>
                                  <i className="fa-solid fa-rotate-left" /> {t('astReturnShort')}
                                </button>
                                <button type="button" className="ast-icon-btn" disabled={!canEdit} onClick={() => actions.issue({ data: i })} title={t('edit')} aria-label={t('edit')}>
                                  <i className="fa-solid fa-pen" />
                                </button>
                                <button type="button" className="ast-icon-btn is-danger" disabled={!canDelete} onClick={() => actions.remove(i)} title={t('delete')} aria-label={t('delete')}>
                                  <i className="fa-solid fa-trash" />
                                </button>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>
                )
          )}

          {tab === 'requests' && (
            <>
              {!list!.can_approve && allRequests.some((r) => r.status === REQ_PENDING) && (
                <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t('astNoRightNote')}</p>
              )}
              {!shownRequests.length ? empty('fa-inbox', t(allRequests.length ? 'rpEmpty' : 'astNoRequests'))
                : (
                  <div className="mv-list">
                    {shownRequests.map((r) => {
                      const own = !!self && self === r.employee?._uuid;
                      return (
                        <article key={r._uuid} className={`mv-card ast-req is-s${r.status}`}>
                          <header>
                            <AssetPersonLine person={r.employee} line={branches.lineOf(r.employee)} />
                            <RequestStatus status={r.status} />
                          </header>
                          <div className="ast-req-body">
                            <CategoryIcon of={r} />
                            <span>
                              <b>{r.title}{r.qty > 1 ? ` × ${r.qty}` : ''}</b>
                              <small>{categoryMeta(r, t).label}{r.needed_date ? ` · ${t('astNeededBy')} ${day(r.needed_date)}` : ''}</small>
                            </span>
                          </div>
                          {r.reason && <div className="mv-card-doc"><p>{r.reason}</p></div>}
                          <footer>
                            <small>
                              <i className="fa-solid fa-mobile-screen" /> {t('astRequestedOn')} {day(r.createdAt)}
                              {r.reviewer && <> · {t(r.status === 3 ? 'mvRejectedBy' : 'mvApprovedBy')} {r.reviewer}</>}
                              {r.review_note && <> · “{r.review_note}”</>}
                            </small>
                            <span className="mv-actions">
                              {r.status === REQ_PENDING && list!.can_approve && !own && (
                                <>
                                  <button type="button" className="acc-rp-btn is-primary" onClick={() => actions.decide(r, true)}><i className="fa-solid fa-check" /> {t('leaveApprove')}</button>
                                  <button type="button" className="acc-rp-btn is-danger" onClick={() => actions.decide(r, false)}><i className="fa-solid fa-xmark" /> {t('leaveReject')}</button>
                                </>
                              )}
                              {r.status === REQ_APPROVED && (
                                <button type="button" className="acc-rp-btn is-primary" disabled={!canCreate} onClick={() => actions.issue({ request: r })}>
                                  <i className="fa-solid fa-hand-holding-hand" /> {t('astIssueForRequest')}
                                </button>
                              )}
                            </span>
                          </footer>
                        </article>
                      );
                    })}
                  </div>
                )}
            </>
          )}

          {tab === 'history' && (
            <>
              <div className="acc-type-segment ast-sub-tabs" role="tablist">
                {(['all', 'holding', 'returned', 'damaged'] as HistoryFilter[]).map((key) => (
                  <button key={key} type="button" role="tab" aria-selected={historyFilter === key} className={historyFilter === key ? 'is-active' : ''} onClick={() => setHistoryFilter(key)}>
                    {t(`astHistory_${key}`)} <em>{allIssues.filter(historyMatch[key]).length}</em>
                  </button>
                ))}
              </div>
              {!shownHistory.length ? empty('fa-clock-rotate-left', t(allIssues.length ? 'rpEmpty' : 'astNoHistory'))
                : (
                  <div className="acc-rp-scroll">
                    <table className="acc-fs-table ast-table">
                      <thead>
                        <tr>
                          <th>{t('astItem')}</th>
                          <th>{t('hrEmployee')}</th>
                          <th>{t('astIssuedDate')}</th>
                          <th>{t('astReturnedCol')}</th>
                          <th>{t('astDeductionCol')}</th>
                          <th aria-label={t('action')} />
                        </tr>
                      </thead>
                      <tbody>
                        {shownHistory.map((i) => (
                          <tr key={i._uuid} className="is-line">
                            <td>
                              <span className="ast-cell-item">
                                <CategoryIcon of={i.item} size="sm" />
                                <span>
                                  <b>{i.item?.name ?? '—'}{i.qty > 1 ? ` × ${i.qty}` : ''}</b>
                                  <small>{[i.item?.code, i.item?.serial_no].filter(Boolean).join(' · ')}</small>
                                </span>
                              </span>
                            </td>
                            <td><AssetPersonLine person={i.employee} line={branches.lineOf(i.employee)} small /></td>
                            <td>
                              {day(i.issued_date)}
                              <small className="ast-by">{i.issued_by ?? ''}</small>
                            </td>
                            <td>
                              {i.status === ISSUE_HOLDING ? <ReceivedBadge at={i.received_at} /> : (
                                <>
                                  {day(i.returned_date)} <ConditionBadge condition={i.return_condition} />
                                  {i.return_note && <small className="ast-by">{i.return_note}</small>}
                                </>
                              )}
                            </td>
                            <td><DeductionText issue={i} /></td>
                            <td className="acc-fa-actions">
                              {i.status === ISSUE_HOLDING ? (
                                <button type="button" disabled={!canEdit} onClick={() => actions.returnIssue(i)} title={t('astReturn')} aria-label={t('astReturn')}>
                                  <i className="fa-solid fa-rotate-left" />
                                </button>
                              ) : (
                                <>
                                  <button type="button" disabled={!canEdit || i.deducted} onClick={() => actions.returnIssue(i)} title={t('astEditReturn')} aria-label={t('astEditReturn')}>
                                    <i className="fa-solid fa-pen" />
                                  </button>
                                  <button type="button" disabled={!canEdit || i.deducted} onClick={() => actions.undoReturn(i)} title={t('astUndoReturn')} aria-label={t('astUndoReturn')}>
                                    <i className="fa-solid fa-arrow-rotate-left" />
                                  </button>
                                </>
                              )}
                              {handover && (
                                <button type="button" onClick={() => actions.print([i], i.status === ISSUE_RETURNED ? 'return' : 'issue')} title={t('astPrintForm')} aria-label={t('astPrintForm')}>
                                  <i className="fa-solid fa-print" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </>
          )}
        </div>
      )}
      {actions.modals}
      {editing !== undefined && <AssetItemForm data={editing} items={items} categories={list?.categories ?? []} onClose={() => setEditing(undefined)} onSaved={reload} />}
      {setting && list && <AssetSettingModal value={handover} onClose={() => setSetting(false)} onSaved={assets.reload} />}
    </div>
  );
};

export default AssetPage;
