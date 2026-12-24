import { useState, type ReactNode } from 'react';
import { Button, Checkbox, Modal } from 'rsuite';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { DepartmentFilter, SearchBox } from '../../account/setting/settingKit';
import { HrAvatar } from '../hrKit';
import { usePeopleBranches } from '../branch/branchKit';
import { TaskPager, slicePage } from './TaskBits';
import { MAX_TASK_ASSIGNEES, assigneeName, type TaskPerson } from './taskApi';

/**
 * ເລືອກພະນັກງານຫຼາຍຄົນ — ຄົ້ນຫາ, ກັ່ນຕາມສາຂາ (ມີຫຼາຍແຫ່ງ) ແລະ ພະແນກ, ຕິກຫຼາຍຄົນ (ກົດແຖວໄດ້), ຕິກຫົວຕາຕະລາງ = ທຸກຄົນທີ່ກັ່ນໄດ້.
 * ໃຊ້ຮ່ວມ: ຜູ້ຮັບຜິດຊອບວຽກ (onLead = ກົດມົງກຸດຂອງຄົນທີ່ເລືອກແລ້ວ = ຫົວໜ້າວຽກ), ຜູ້ຕິດຕາມໃບສະເໜີລາຄາ (CRM — title/hint/max ຂອງຕົນ),
 * ຜູ້ເຂົ້າປະຊຸມ, ເພີ່ມຄົນເຂົ້າຮອບປະເມີນ (submit = ປຸ່ມບັນທຶກຂອງຕົນ ແທນ "ຕົກລົງ", tagOf = ປ້າຍຂ້າງຊື່).
 * ການເລືອກມີຜົນທັນທີ (ຟອມຍັງບໍ່ບັນທຶກຈົນກວ່າຈະກົດບັນທຶກ)
 */
const TaskAssigneePicker = ({ people, value, lead = null, onChange, onLead, onClose, title, hint, max = MAX_TASK_ASSIGNEES, maxWarning = 'taskAssigneeMax', tagOf, note, submit }: {
  people: TaskPerson[];
  value: number[];
  lead?: number | null;
  onChange: (ids: number[]) => void;
  /** ບໍ່ສົ່ງ = ບໍ່ມີມົງກຸດ (ບໍ່ມີຫົວໜ້າ) */
  onLead?: (id: number) => void;
  onClose: () => void;
  /** ຫົວຂໍ້ / ຄຳແນະນຳຂອງກ່ອງ (ຂໍ້ຄວາມທີ່ແປແລ້ວ) — ບໍ່ສົ່ງ = ຂອງຜູ້ຮັບຜິດຊອບວຽກ */
  title?: string;
  hint?: string;
  max?: number;
  /** key ຂອງຄຳເຕືອນເມື່ອເລືອກເກີນ max */
  maxWarning?: string;
  /** ປ້າຍຂ້າງຊື່ຂອງແຕ່ລະຄົນ (ເຊັ່ນ "ບໍ່ປະເມີນ") */
  tagOf?: (person: TaskPerson) => ReactNode;
  /** ແຖວບອກຂໍ້ມູນເທິງລາຍຊື່ (ເຊັ່ນ ຈຳນວນຄົນທີ່ບໍ່ສະແດງ) */
  note?: ReactNode;
  /** ປຸ່ມບັນທຶກແທນ "ຕົກລົງ" (+ ປຸ່ມຍົກເລີກ) — ກົດບໍ່ໄດ້ເມື່ອຍັງບໍ່ເລືອກໃຜ */
  submit?: { label: string; icon: string; saving?: boolean; onSubmit: () => void };
}) => {
  const t = useT();
  const [keyword, setKeyword] = useState('');
  const [department, setDepartment] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const branches = usePeopleBranches(people, () => setPage(1));

  const departments = [...new Map(people.filter((p) => p.department).map((p) => [p.department!._uuid, p.department!])).values()];
  const q = keyword.trim().toLowerCase();
  const shown = people.filter((p) => (!department || p.department?._uuid === department) && branches.keep(p)
    && (!q || `${p.emp_code} ${assigneeName(p)}`.toLowerCase().includes(q)));
  const { rows, current } = slicePage(shown, page, pageSize);
  const shownIds = shown.map((p) => p.employee_id);
  const selectedShown = shownIds.filter((id) => value.includes(id)).length;
  const filtered = !!q || !!department || branches.branch !== null;

  const select = (ids: number[]) => {
    if (ids.length > max) return Notific.warning(maxWarning);
    onChange(ids);
  };
  const toggle = (id: number) => select(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const toggleShown = () => select(selectedShown === shownIds.length
    ? value.filter((id) => !shownIds.includes(id))
    : [...value, ...shownIds.filter((id) => !value.includes(id))]);
  const filterBy = (apply: () => void) => {
    apply();
    setPage(1);
  };

  return (
    <Modal open onClose={onClose} size="sm" className="acc-gl-ledger-modal task-picker">
      <Modal.Header>
        <div className="acc-gl-ledger-head">
          <span className="acc-gl-group-icon acc-tone is-violet"><i className="fa-solid fa-user-plus" /></span>
          <span>
            <Modal.Title>{title ?? t('taskAssignees')}</Modal.Title>
            <small>{hint ?? t('taskAssigneeHint')}</small>
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        <div className="task-picker-tools">
          <SearchBox grow value={keyword} onChange={(v) => filterBy(() => setKeyword(v))} placeholder={t('taskPickerSearch')} />
          {branches.filter}
          <DepartmentFilter departments={departments} value={department} onChange={(v) => filterBy(() => setDepartment(v))} width={200} />
        </div>
        {note && <p className="task-picker-note">{note}</p>}
        <div className="task-picker-count">
          <span>{t('hrEmployee')} {shown.length} {t('taskPersons')}</span>
          {filtered && <button type="button" onClick={() => filterBy(() => { setKeyword(''); setDepartment(null); branches.clear(); })}>{t('taskPickerClear')}</button>}
        </div>
        {!shown.length ? (
          <div className="acc-class-empty"><i className="fa-solid fa-user-slash" /><p>{t('noData')}</p></div>
        ) : (
          <div className="acc-gl-group">
            <div className="acc-rp-scroll">
              <table className="acc-gl-table hr-table task-pick-table">
                <thead>
                  <tr>
                    <th className="task-col-check">
                      <Checkbox checked={selectedShown === shownIds.length} indeterminate={selectedShown > 0 && selectedShown < shownIds.length} onChange={toggleShown} />
                    </th>
                    <th>{t('code')}</th>
                    <th>{t('hrEmployee')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => {
                    const on = value.includes(p.employee_id);
                    const isLead = on && p.employee_id === lead;
                    return (
                      <tr key={p.employee_id} className={`is-click${on ? ' is-selected' : ''}`} onClick={() => toggle(p.employee_id)}>
                        <td className="task-col-check" onClick={(e) => e.stopPropagation()}>
                          <Checkbox checked={on} onChange={() => toggle(p.employee_id)} />
                        </td>
                        <td><span className="acc-gl-ref">{p.emp_code}</span></td>
                        <td>
                          <span className="hr-person">
                            <span className={`task-avatar${Number(p.work_status) === 2 ? ' is-resigned' : ''}`}>
                              {on && onLead && (
                                <button type="button" className={`task-crown-btn${isLead ? ' is-on' : ''}`} title={t(isLead ? 'taskLead' : 'taskMakeLead')} aria-label={t('taskMakeLead')} aria-pressed={isLead}
                                  onClick={(e) => { e.stopPropagation(); onLead(p.employee_id); }}
                                >
                                  <i className="fa-solid fa-crown" />
                                </button>
                              )}
                              <HrAvatar url={p.profile_url} name={p.first_name} />
                            </span>
                            <span>
                              <b>{assigneeName(p)}{tagOf?.(p)}</b>
                              <small className="acc-gl-ref">{Number(p.work_status) === 2 ? t('hrResigned') : [p.department?.depart_name, branches.nameOf(p)].filter(Boolean).join(' · ')}</small>
                            </span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {shown.length > 10 && <TaskPager total={shown.length} page={current} pageSize={pageSize} onPage={setPage} onPageSize={(n) => filterBy(() => setPageSize(n))} />}
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <span className="task-picker-picked"><i className="fa-solid fa-user-check" /> {t('taskSelected')} {value.length} {t('taskPersons')}</span>
        {submit ? (
          <>
            <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('cancel')}</Button>
            <Button appearance="primary" className="acc-book-btn is-save" loading={submit.saving} disabled={!value.length} onClick={submit.onSubmit}>
              <i className={`fa-solid ${submit.icon}`} /> {submit.label}
            </Button>
          </>
        ) : (
          <Button appearance="primary" className="acc-book-btn is-save" onClick={onClose}>{t('ok')}</Button>
        )}
      </Modal.Footer>
    </Modal>
  );
};

export default TaskAssigneePicker;
