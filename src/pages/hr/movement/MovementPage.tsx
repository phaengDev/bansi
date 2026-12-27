import { useEffect, useState } from 'react';
import { Loader } from 'rsuite';
import { getApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { SearchBox } from '../../account/setting/settingKit';
import { useBranchView } from '../branch/branchKit';
import { refreshHrPending } from '../hrPending';
import { fullName } from '../hrApi';
import { MV_APPLIED, MV_APPROVED, MV_PENDING, type Movement, type MovementList } from './movementApi';
import { MovementCard, MovementDecideModal } from './movementKit';
import MovementForm from './MovementForm';
import { useDataChanged } from '../../../utils/hook/useDataChanged';

type Tab = 'pending' | 'scheduled' | 'applied' | 'closed' | 'all';
const TABS: { key: Tab; label: string; match: (m: Movement) => boolean }[] = [
  { key: 'pending', label: 'mvStatusPending', match: (m) => m.status === MV_PENDING },
  { key: 'scheduled', label: 'mvStatusScheduled', match: (m) => m.status === MV_APPROVED },
  { key: 'applied', label: 'mvStatusApplied', match: (m) => m.status === MV_APPLIED },
  { key: 'closed', label: 'mvTabClosed', match: (m) => m.status === 3 || m.status === 4 },
  { key: 'all', label: 'all', match: () => true },
];

/** ໂຫຼດລາຍການການເຄື່ອນໄຫວ (ທັງໝົດ ຫຼື ຂອງຄົນດຽວ) — ໃຊ້ຮ່ວມກັນ: ໜ້ານີ້ ແລະ ລາຍລະອຽດພະນັກງານ */
export const useMovements = (employeeId?: number | null) => {
  const [list, setList] = useState<MovementList | null>(null);
  const [loading, setLoading] = useState(false);
  const reload = async () => {
    try {
      setLoading(true);
      const res = await getApi(`/movement/fetch${employeeId ? `?employee_id=${employeeId}` : ''}`);
      setList(res.data);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    reload();
  }, [employeeId]); // eslint-disable-line react-hooks/exhaustive-deps
  useDataChanged('movement', reload);
  return { list, loading, reload };
};

/** ການກະທຳຂອງບັດ (ອະນຸມັດ / ແກ້ / ຍົກເລີກ) + modal ທີ່ກ່ຽວຂ້ອງ — ໃຊ້ຮ່ວມກັນ */
export const useMovementActions = (reload: () => void) => {
  const t = useT();
  const [editing, setEditing] = useState<Movement | null | undefined>(undefined);
  const [deciding, setDeciding] = useState<{ movement: Movement; approve: boolean } | null>(null);
  const done = () => {
    reload();
    refreshHrPending();
  };
  const cancel = (m: Movement) =>
    Notific.confirm(`${t('mvCancelConfirm')} ${m.employee ? fullName(m.employee) : ''}`, async () => {
      try {
        await putApi(`/movement/cancel/${btoa(String(m._uuid))}`, {});
        Notific.success('saveSuccessDone');
        done();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });
  return {
    editing, setEditing, cancel, done,
    decide: (movement: Movement, approve: boolean) => setDeciding({ movement, approve }),
    modals: (employeeId?: number | null) => (
      <>
        {editing !== undefined && <MovementForm data={editing} employeeId={employeeId} onClose={() => setEditing(undefined)} onSaved={done} />}
        {deciding && <MovementDecideModal {...deciding} onClose={() => setDeciding(null)} onDone={done} />}
      </>
    ),
  };
};

/**
 * ການເຄື່ອນໄຫວພະນັກງານ (ໜ້າຕ່າງຂອງຕົນເອງເທິງ desktop) — ລໍຖ້າອະນຸມັດ / ລໍວັນມີຜົນ / ມີຜົນແລ້ວ / ປິດ;
 * HR ສະເໜີ, ຜູ້ມີສິດອະນຸມັດກົດອະນຸມັດຢູ່ບັດ (ຫຼື ໃນ "ຂອງຂ້ອຍ → ອະນຸມັດ" / app)
 */
const MovementPage = () => {
  const t = useT();
  const { list, loading, reload } = useMovements();
  const actions = useMovementActions(reload);
  const [tab, setTab] = useState<Tab>('pending');
  const [keyword, setKeyword] = useState('');
  const branches = useBranchView();
  const rows = (list?.data ?? []).filter((m) => branches.keep(m.employee?.branch_id));
  const q = keyword.trim().toLowerCase();
  const current = TABS.find((x) => x.key === tab)!;
  const shown = rows.filter((m) => current.match(m)
    && (!q || `${m.employee?.emp_code ?? ''} ${m.employee ? fullName(m.employee) : ''} ${m.decision_no ?? ''} ${m.kind_name}`.toLowerCase().includes(q)));

  return (
    <div className="acs-page mv-page">
      <div className="acs-toolbar">
        <div className="acc-type-segment" role="tablist">
          {TABS.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'is-active' : ''} onClick={() => setTab(x.key)}>
              {t(x.label)} <em>{rows.filter(x.match).length}</em>
            </button>
          ))}
        </div>
        {branches.filter}
        <SearchBox value={keyword} onChange={setKeyword} placeholder={t('search')} />
        <button type="button" className="acc-class-add" disabled={!canCreate} onClick={() => actions.setEditing(null)}>
          <i className="fa-solid fa-plus" /> {t('mvAdd')}
        </button>
      </div>

      {list && !list.can_approve && tab === 'pending' && rows.some((m) => m.status === MV_PENDING) && (
        <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t('mvNoRightNote')}</p>
      )}

      {!list ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !shown.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-right-left" /><p>{t(tab === 'pending' ? 'mvNonePending' : 'noData')}</p></div>
      ) : (
        <div className={`mv-list${loading ? ' is-refreshing' : ''}`}>
          {shown.map((m) => (
            <MovementCard key={m._uuid} movement={m} canApprove={list.can_approve} myEmployeeId={list.my_employee_id} lineOf={branches.lineOf}
              onDecide={actions.decide} onEdit={(x) => actions.setEditing(x)} onCancel={actions.cancel}
            />
          ))}
        </div>
      )}
      {actions.modals()}
    </div>
  );
};

export default MovementPage;
