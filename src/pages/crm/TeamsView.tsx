import { useMemo, useState } from 'react';
import { Form, Input, Loader, SelectPicker, Toggle } from 'rsuite';
import { deleteApi, postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useCurrency } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import { SettingModal } from '../account/setting/settingKit';
import { HrAvatar, employeeLabel } from '../hr/hrKit';
import TaskAssigneePicker from '../hr/task/TaskAssigneePicker';
import { TEAM_ACTIVE, TEAM_CLOSED, TEAM_COLORS, namedTotals, personName, type CrmTeam } from './crmApi';
import { AvatarStack, ColorPicks, DropMenu, LoadFailed, MoneyLines, PersonChip } from './crmKit';
import { personOptions, useCrmPeople, withCurrent } from './crmPeople';

/** ກົງກັບ MAX_MEMBERS ຂອງ api (crmTeamController) */
const MAX_MEMBERS = 100;
const teamIdOf = (team: { _uuid: number }) => btoa(String(team._uuid));

/**
 * ສ້າງ / ແກ້ທີມ: ຊື່ + ສີ, ຫົວໜ້າ (ຂ້ອຍ ຫຼື ລູກທີມ — ທີມໃໝ່ = ຂ້ອຍ), ສະມາຊິກ (ລູກທີມເທົ່ານັ້ນ), ລາຍລະອຽດ. ຜູ້ອຳນວຍການຝ່າຍຂາຍ ເລືອກໄດ້ທຸກຄົນໃນບໍລິສັດ. ຄົນເດີມຂອງທີມຮັກສາໄວ້ໄດ້
 */
const TeamDialog = ({ team, onClose, onSaved }: { team: CrmTeam | null; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const { ready, all, everyone, self, owners, staff } = useCrmPeople();
  const membersHint = !ready || all ? 'crmTeamMembersHint' : everyone ? 'crmTeamMembersAnyone' : 'crmTeamMembersOwn';
  const [name, setName] = useState(team?.name ?? '');
  const [color, setColor] = useState(team?.color ?? TEAM_COLORS[0]);
  const [note, setNote] = useState(team?.note ?? '');
  /** undefined = ຍັງບໍ່ໄດ້ເລືອກ (ທີມໃໝ່ → ຂ້ອຍ) */
  const [picked, setLeaderId] = useState<number | null | undefined>(team ? team.leader_id : undefined);
  const [memberIds, setMemberIds] = useState<number[]>(() => team?.members.map((m) => m.employee_id) ?? []);
  const [picking, setPicking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  const leaderOptions = useMemo(() => personOptions(withCurrent(owners, [team?.leader]), t), [owners, team, t]);
  const leaderId = picked === undefined ? self : picked;
  const members = memberIds.filter((id) => id !== leaderId);
  const staffList = useMemo(() => withCurrent(staff, team?.members ?? []), [staff, team]);
  const candidates = staffList.filter((p) => p.employee_id !== leaderId);

  const submit = async () => {
    setChecked(true);
    if (!name.trim()) return Notific.warning('crmTeamNameRequired');
    if (ready && !all && !leaderId) return Notific.warning('crmTeamLeaderPlaceholder');
    try {
      setSaving(true);
      const body = { name: name.trim(), color, note: note.trim() || null, leader_id: leaderId, member_ids: members };
      if (team) await putApi(`/crm/team/${teamIdOf(team)}`, body);
      else await postApi('/crm/team/create', body);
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
    <SettingModal title={t(team ? 'crmTeamEdit' : 'crmTeamNew')} hint={t('crmTeamFormHint')} icon="fa-people-group" saving={saving}
      onClose={onClose} onSubmit={submit} keyboard={false} compact className="crm-team-dialog"
    >
      <Form fluid>
        <div className="crm-field">
          <label>{t('crmTeamStepName')}<span className="text-danger"> *</span></label>
          <Input value={name} onChange={setName} maxLength={100} placeholder={t('crmTeamNamePlaceholder')} autoFocus className={checked && !name.trim() ? 'has-error' : ''} />
          <ColorPicks colors={TEAM_COLORS} value={color} onChange={setColor} />
        </div>
        <div className="crm-field">
          <label>{t('crmTeamLeader')}{!all && <span className="text-danger"> *</span>}</label>
          <SelectPicker block data={leaderOptions} groupBy={all ? undefined : 'group'} value={leaderId} onChange={(v) => setLeaderId((v as number | null) ?? null)} placeholder={t('crmTeamLeaderPlaceholder')}
            cleanable={all} loading={!ready} renderOption={employeeLabel} renderValue={employeeLabel} popupClassName="acc-book-menu"
          />
        </div>
        <div className="crm-field">
          <label>{t('crmTeamMembers')} <small className="crm-muted">({members.length})</small></label>
          <div className="task-people">
            {members.map((id) => {
              const p = staffList.find((x) => x.employee_id === id);
              return (
                <span key={id} className="task-person">
                  <HrAvatar url={p?.profile_url} name={p?.first_name} size="sm" />
                  <b>{p ? personName(p) : `#${id}`}</b>
                  <button type="button" className="task-person-x" aria-label={t('delete')} onClick={() => setMemberIds(memberIds.filter((x) => x !== id))}>
                    <i className="fa-solid fa-xmark" />
                  </button>
                </span>
              );
            })}
            {candidates.length > 0 && (
              <button type="button" className={`task-people-add${members.length ? '' : ' is-empty'}`} title={t('crmTeamAddMembers')} aria-label={t('crmTeamAddMembers')} onClick={() => setPicking(true)}>
                <i className="fa-solid fa-plus" />{!members.length && <span>{t('crmTeamAddMembers')}</span>}
              </button>
            )}
          </div>
          <small className="crm-row-hint">{t(ready && !staff.length ? 'crmTeamNoStaff' : membersHint)}</small>
        </div>
        <div className="crm-field">
          <label>{t('crmTeamNote')}</label>
          <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={500} placeholder={t('crmTeamNotePlaceholder')} />
        </div>
      </Form>
      {picking && (
        <TaskAssigneePicker people={candidates} value={members} onChange={setMemberIds} onClose={() => setPicking(false)}
          title={t('crmTeamMembers')} hint={t(membersHint)} max={MAX_MEMBERS} maxWarning="crmTeamMembersMax"
        />
      )}
    </SettingModal>
  );
};

/**
 * ທີມຂາຍ (ບັດ): ຫົວໜ້າ + ສະມາຊິກ, ໃບທີ່ເປີດ + ຍອດ, ປິດໄດ້ 12 ເດືອນ, ປຸ່ມເປີດທໍ່ການຂາຍຂອງທີມ.
 * ເຫັນທີມຂອງຕົນ ແລະ ຂອງລູກທີມ; ຜູ້ມີເມນູ CRM ສ້າງໄດ້ (canManage), ແກ້ / ປິດ-ເປີດ / ລຶບ = ຫົວໜ້າທີມ (can_edit) (api: crmTeamController). ທີມທີ່ມີໃບແລ້ວ ລຶບບໍ່ໄດ້ — ປິດແທນ
 */
const TeamsView = ({ teams, loading, failed, canManage, onPipeline, onChanged }: {
  /** ລວມທີມທີ່ປິດ */
  teams: CrmTeam[];
  loading: boolean;
  /** ໂຫຼດບໍ່ໄດ້ ແລະ ຍັງບໍ່ມີຂໍ້ມູນ */
  failed: boolean;
  canManage: boolean;
  onPipeline: (team: CrmTeam) => void;
  onChanged: () => void;
}) => {
  const t = useT();
  const currencies = useCurrency();
  const [dialog, setDialog] = useState<{ team: CrmTeam | null } | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const curName = (id: string) => (id ? String(currencies.find((c) => String(c.value) === id)?.label ?? 'LAK') : 'LAK');
  const closedCount = teams.filter((tm) => tm.status === TEAM_CLOSED).length;
  const shown = teams.filter((tm) => showClosed || tm.status !== TEAM_CLOSED);

  const run = async (job: () => Promise<unknown>) => {
    try {
      await job();
      Notific.success('saveSuccessDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  };
  const toggle = (team: CrmTeam) => run(() => putApi(`/crm/team/${teamIdOf(team)}`, { status: team.status === TEAM_ACTIVE ? TEAM_CLOSED : TEAM_ACTIVE }));
  const remove = (team: CrmTeam) => Notific.confirm(`${t('crmTeamDeleteConfirm')} ${team.name}?`, () => void run(() => deleteApi(`/crm/team/${teamIdOf(team)}`)));

  return (
    <div className="crm-teams">
      <div className="crm-cp">
        {canManage && <button type="button" className="crm-btn is-primary" disabled={!canCreate} onClick={() => setDialog({ team: null })}><i className="fa-solid fa-plus" /> {t('crmTeamNew')}</button>}
        <p className="crm-cp-hint">{t('crmTeamsHint')}</p>
        {closedCount > 0 && (
          <label className="crm-cp-right crm-switch"><Toggle size="sm" checked={showClosed} onChange={setShowClosed} /> {t('crmShowClosedTeams').replace('{n}', String(closedCount))}</label>
        )}
      </div>
      <div className="crm-teams-body">
        {loading && !teams.length ? (
          <div className="crm-blank"><Loader size="md" content={t('loadingDots')} vertical /></div>
        ) : failed ? <LoadFailed onRetry={onChanged} /> : !shown.length ? (
          <div className="crm-blank">
            <i className="fa-solid fa-people-group" />
            <p>{t('crmNoTeamsYet')}</p>
            <small>{t('crmTeamsEmptyHint')}</small>
            {canManage && canCreate && <button type="button" className="crm-btn is-primary" onClick={() => setDialog({ team: null })}><i className="fa-solid fa-plus" /> {t('crmTeamNew')}</button>}
          </div>
        ) : (
          <div className="crm-team-grid">
            {shown.map((team) => {
              const closed = team.status === TEAM_CLOSED;
              return (
                <article key={team._uuid} className={`crm-team-card${closed ? ' is-closed' : ''}`} style={{ '--team': team.color || '#5b6f80' } as React.CSSProperties}>
                  <header>
                    <h4>{team.name}{closed && <em>{t('crmTeamClosed')}</em>}</h4>
                    {team.can_edit && (
                      <DropMenu label={t('crmMoreActions')} items={[
                        canEdit ? { key: 'edit', icon: 'fa-pen', label: t('crmTeamEdit'), onClick: () => setDialog({ team }) } : null,
                        canEdit ? {
                          key: 'toggle', icon: closed ? 'fa-lock-open' : 'fa-lock', label: t(closed ? 'crmTeamOpenHint' : 'crmTeamCloseBtn'), hint: t(closed ? 'crmTeamOpenHint' : 'crmTeamCloseHint'), onClick: () => void toggle(team),
                        } : null,
                        null,
                        canDelete ? {
                          key: 'delete', icon: 'fa-trash-can', label: t('delete'), danger: true, disabled: team.stats.quotes > 0, hint: team.stats.quotes > 0 ? t('crmTeamInUse') : undefined, onClick: () => remove(team),
                        } : null,
                      ]} />
                    )}
                  </header>
                  {team.note && <p className="crm-team-note">{team.note}</p>}
                  <dl>
                    <div><dt>{t('crmFilterOpen')}</dt><dd>{team.stats.open}</dd></div>
                    <div><dt>{t('crmTeamWon12m')}</dt><dd className="is-good">{team.stats.won_12m}</dd></div>
                    <div className="is-wide"><dt>{t('crmOpenValue')}</dt><dd><MoneyLines totals={namedTotals(team.stats.open_totals, curName)} /></dd></div>
                  </dl>
                  <div className="crm-team-people">
                    {team.leader ? <span title={t('crmTeamLeader')}><i className="fa-solid fa-crown" /> <PersonChip person={team.leader} /></span> : <span className="crm-muted">{t('crmNoLeader')}</span>}
                    <AvatarStack people={team.members} max={5} />
                  </div>
                  <footer>
                    <button type="button" className="crm-btn" onClick={() => onPipeline(team)}><i className="fa-solid fa-bars-progress" /> {t('crmPipeline')}</button>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>
      {dialog && <TeamDialog team={dialog.team} onClose={() => setDialog(null)} onSaved={onChanged} />}
    </div>
  );
};

export default TeamsView;
