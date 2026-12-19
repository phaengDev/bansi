import { useMemo, useState } from 'react';
import { Button, Form, Input, Loader, Modal, SelectPicker, Toggle } from 'rsuite';
import { deleteApi, postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useCurrency, useEmployees } from '../../utils/selectOption';
import { useT } from '../../context/LanguageContext';
import { FormStep, SettingModal } from '../account/setting/settingKit';
import { HrAvatar, employeeLabel } from '../hr/hrKit';
import TaskAssigneePicker from '../hr/task/TaskAssigneePicker';
import type { TaskPerson } from '../hr/task/taskApi';
import { TEAM_ACTIVE, TEAM_CLOSED, TEAM_COLORS, personName, quoteMoney, useCrmTeams, type CrmPerson, type CrmTeam } from './crmApi';
import { PeopleStack } from './crmKit';

/** ກົງກັບ MAX_MEMBERS ຂອງ api (crmTeamController) */
const MAX_MEMBERS = 100;
const teamIdOf = (team: { _uuid: number }) => btoa(String(team._uuid));

/** ສ້າງ / ແກ້ທີມ: 1 ຊື່ + ສີ + ລາຍລະອຽດ, 2 ຫົວໜ້າ + ສະມາຊິກ */
const TeamForm = ({ team, onClose, onSaved }: { team: CrmTeam | null; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const employees = useEmployees();
  const [name, setName] = useState(team?.name ?? '');
  const [color, setColor] = useState(team?.color ?? TEAM_COLORS[0]);
  const [note, setNote] = useState(team?.note ?? '');
  const [leaderId, setLeaderId] = useState<number | null>(team?.leader_id ?? null);
  const [memberIds, setMemberIds] = useState<number[]>(() => team?.members.map((m) => m.employee_id) ?? []);
  const [picking, setPicking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  /** ພະນັກງານທີ່ເຮັດວຽກ + ຄົນເດີມຂອງທີມ (ລາອອກແລ້ວກໍ່ຍັງສະແດງ) */
  const people = useMemo(() => {
    const list: TaskPerson[] = employees.map((e) => ({ employee_id: e._uuid, emp_code: e.emp_code, first_name: e.first_name, last_name: e.last_name, profile_url: e.profile_url ?? null, department: e.department }));
    const extra = [team?.leader, ...(team?.members ?? [])].filter((p): p is CrmPerson => !!p);
    for (const p of extra) if (!list.some((x) => x.employee_id === p.employee_id)) list.push({ ...p, profile_url: p.profile_url ?? null });
    return list;
  }, [employees, team]);
  const personOf = (id: number) => people.find((p) => p.employee_id === id);
  // employeeLabel ອ່ານ item.employee (ຮູບ, ລະຫັດ, ຊື່, ພະແນກ)
  const leaderOptions = useMemo(() => people.map((p) => ({ value: p.employee_id, label: `${p.emp_code} ${personName(p)}`, employee: p })), [people]);
  const members = memberIds.filter((id) => id !== leaderId);

  const submit = async () => {
    setChecked(true);
    if (!name.trim()) return Notific.warning('crmTeamNameRequired');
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
      onClose={onClose} onSubmit={submit} keyboard={false} className="is-steps crm-team-form"
    >
      <Form fluid>
        <FormStep no={1} done={!!name.trim()} title={t('crmTeamStepName')} hint={t('crmTeamStepNameHint')}>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('crmTeamName')}<span className="text-danger">*</span></label>
            <Input value={name} onChange={setName} maxLength={100} placeholder={t('crmTeamNamePlaceholder')} autoFocus className={checked && !name.trim() ? 'has-error' : ''} />
          </div>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('crmTeamColor')}</label>
            <div className="crm-team-colors" role="radiogroup" aria-label={t('crmTeamColor')}>
              {TEAM_COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={color === c ? 'is-active' : ''}
                  style={{ background: c }} onClick={() => setColor(c)}
                >
                  {color === c && <i className="fa-solid fa-check" />}
                </button>
              ))}
            </div>
          </div>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('crmTeamNote')}</label>
            <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={500} placeholder={t('crmTeamNotePlaceholder')} />
          </div>
        </FormStep>

        <FormStep no={2} done={!!leaderId || members.length > 0} title={t('crmTeamStepPeople')} hint={t('crmTeamStepPeopleHint')}>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('crmTeamLeader')}</label>
            <SelectPicker block data={leaderOptions} value={leaderId} onChange={(v) => setLeaderId((v as number | null) ?? null)} placeholder={t('crmTeamLeaderPlaceholder')}
              renderMenuItem={employeeLabel} renderValue={employeeLabel} popupClassName="acc-book-menu"
            />
          </div>
          <div className="is-wide rs-form-group">
            <label className="form-label">{t('crmTeamMembers')} <small className="text-muted">({members.length})</small></label>
            <div className="task-people">
              {members.map((id) => {
                const p = personOf(id);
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
              <button type="button" className={`task-people-add${members.length ? '' : ' is-empty'}`} title={t('crmTeamAddMembers')} aria-label={t('crmTeamAddMembers')} onClick={() => setPicking(true)}>
                <i className="fa-solid fa-plus" />{!members.length && <span>{t('crmTeamAddMembers')}</span>}
              </button>
            </div>
            <small className="pay-field-hint">{t('crmTeamMembersHint')}</small>
          </div>
        </FormStep>
      </Form>

      {picking && (
        <TaskAssigneePicker people={people.filter((p) => p.employee_id !== leaderId)} value={members} onChange={setMemberIds} onClose={() => setPicking(false)}
          title={t('crmTeamMembers')} hint={t('crmTeamMembersHint')} max={MAX_MEMBERS} maxWarning="crmTeamMembersMax"
        />
      )}
    </SettingModal>
  );
};

/**
 * ທີມຂາຍ CRM — ຜູ້ມີເມນູ CRM ສ້າງ / ແກ້ / ປິດ-ເປີດ / ລຶບ ເອງໄດ້ (api: crmTeamController). ທີມທີ່ມີໃບແລ້ວ ລຶບບໍ່ໄດ້ (ປິດແທນ —
 * ໃບເກົ່າຍັງຢູ່ໃນທີມ, ທີມທີ່ປິດເລືອກໃຫ້ໃບໃໝ່ບໍ່ໄດ້). onChanged = ຜູ້ເປີດໂຫຼດລາຍຊື່ທີມ / ໃບຄືນ
 */
const CrmTeams = ({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) => {
  const t = useT();
  const { data, loading, reload } = useCrmTeams(true);
  const currencies = useCurrency();
  const teams = data?.data ?? [];
  const canManage = !!data?.can_manage;
  const [form, setForm] = useState<{ team: CrmTeam | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const curName = (id: string) => (id ? String(currencies.find((c) => String(c.value) === id)?.label ?? 'LAK') : 'LAK');

  const changed = () => {
    reload();
    onChanged();
  };
  const toggle = async (team: CrmTeam) => {
    try {
      setBusy(true);
      await putApi(`/crm/team/${teamIdOf(team)}`, { status: team.status === TEAM_ACTIVE ? TEAM_CLOSED : TEAM_ACTIVE });
      Notific.success('saveSuccessDone');
      changed();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const remove = (team: CrmTeam) => Notific.confirm(`${t('crmTeamDeleteConfirm')} ${team.name}?`, async () => {
    try {
      await deleteApi(`/crm/team/${teamIdOf(team)}`);
      Notific.success('saveSuccessDone');
      changed();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  return (
    <Modal open onClose={onClose} size="md" className="acc-gl-ledger-modal crm-teams">
      <Modal.Header>
        <div className="acc-gl-ledger-head">
          <span className="acc-gl-group-icon acc-tone is-sky"><i className="fa-solid fa-people-group" /></span>
          <span>
            <Modal.Title>{t('crmTeams')}</Modal.Title>
            <small>{t('crmTeamsHint')}</small>
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        {canManage && (
          <div className="crm-teams-bar">
            <button type="button" className="acc-class-add" disabled={!canCreate} onClick={() => setForm({ team: null })}>
              <i className="fa-solid fa-plus" /> {t('crmTeamNew')}
            </button>
          </div>
        )}
        {loading && !data ? (
          <div className="text-center py-4"><Loader size="md" content={t('loadingDots')} vertical /></div>
        ) : !teams.length ? (
          <div className="acc-class-empty">
            <i className="fa-solid fa-people-group" />
            <p>{t('crmNoTeamsYet')}</p>
            <small>{t('crmTeamsEmptyHint')}</small>
          </div>
        ) : (
          <ul className="crm-team-list">
            {teams.map((team) => {
              const totals = Object.entries(team.stats.open_totals).map(([id, sum]) => quoteMoney(sum, curName(id))).join(' · ');
              return (
                <li key={team._uuid} className={team.status === TEAM_ACTIVE ? '' : 'is-off'}>
                  <i className="crm-team-dot" style={{ background: team.color || '#5b6f80' }} />
                  <div className="crm-team-main">
                    <b>{team.name}{team.status === TEAM_CLOSED && <em>{t('crmTeamClosed')}</em>}</b>
                    {team.note && <small>{team.note}</small>}
                    <span className="crm-team-people">
                      {team.leader && (
                        <span className="crm-person" title={t('crmTeamLeader')}>
                          <i className="fa-solid fa-crown" /> <HrAvatar url={team.leader.profile_url} name={team.leader.first_name} size="sm" /> {personName(team.leader)}
                        </span>
                      )}
                      {team.members.length > 0 && <PeopleStack owner={null} followers={team.members} max={6} />}
                      <small>{t('crmTeamMemberCount').replace('{n}', String(team.members.length + (team.leader ? 1 : 0)))}</small>
                    </span>
                  </div>
                  <div className="crm-team-stats">
                    <span><b>{team.stats.open}</b> {t('crmFilterOpen')}</span>
                    <span className="is-good"><b>{team.stats.won_12m}</b> {t('crmTeamWon12m')}</span>
                    {totals && <small>{totals}</small>}
                  </div>
                  {canManage && (
                    <div className="crm-team-tools">
                      <Toggle size="sm" checked={team.status === TEAM_ACTIVE} disabled={!canEdit || busy} onChange={() => toggle(team)}
                        title={t(team.status === TEAM_ACTIVE ? 'crmTeamCloseHint' : 'crmTeamOpenHint')}
                      />
                      <button type="button" className="acc-gl-act" disabled={!canEdit} aria-label={t('edit')} title={t('edit')} onClick={() => setForm({ team })}>
                        <i className="fa-solid fa-pen" />
                      </button>
                      <button type="button" className="acc-gl-act is-danger" disabled={!canDelete || team.stats.quotes > 0} aria-label={t('delete')}
                        title={team.stats.quotes > 0 ? t('crmTeamInUse') : t('delete')} onClick={() => remove(team)}
                      >
                        <i className="fa-solid fa-trash" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
      </Modal.Footer>
      {form && <TeamForm team={form.team} onClose={() => setForm(null)} onSaved={changed} />}
    </Modal>
  );
};

export default CrmTeams;
