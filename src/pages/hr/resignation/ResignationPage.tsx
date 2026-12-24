import { useEffect, useState } from 'react';
import { Loader } from 'rsuite';
import { getApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { SearchBox } from '../../account/setting/settingKit';
import { useBranchView } from '../branch/branchKit';
import { useCanSeeSalary } from '../../account/accountMenus';
import { refreshHrPending } from '../hrPending';
import { fullName } from '../hrApi';
import { RS_APPROVED, RS_DONE, RS_PENDING, type Resignation, type ResignationList } from './resignApi';
import { ResignCard, ResignDecideModal } from './resignKit';
import ResignationForm from './ResignationForm';
import ResignSettingModal from './ResignSettingModal';

type Tab = 'pending' | 'scheduled' | 'done' | 'closed' | 'all';
const TABS: { key: Tab; label: string; match: (r: Resignation) => boolean }[] = [
  { key: 'pending', label: 'mvStatusPending', match: (r) => r.status === RS_PENDING },
  { key: 'scheduled', label: 'rsStatusScheduled', match: (r) => r.status === RS_APPROVED },
  { key: 'done', label: 'rsStatusDone', match: (r) => r.status === RS_DONE },
  { key: 'closed', label: 'mvTabClosed', match: (r) => r.status === 3 || r.status === 4 },
  { key: 'all', label: 'all', match: () => true },
];

/** ໂຫຼດລາຍການການລາອອກ (ທັງໝົດ ຫຼື ຂອງຄົນດຽວ) */
export const useResignations = (employeeId?: number | null) => {
  const [list, setList] = useState<ResignationList | null>(null);
  const [loading, setLoading] = useState(false);
  const reload = async () => {
    try {
      setLoading(true);
      const res = await getApi(`/resignation/fetch${employeeId ? `?employee_id=${employeeId}` : ''}`);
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
  return { list, loading, reload };
};

/** ການກະທຳຂອງບັດ (ອະນຸມັດ / ແກ້ / ຍົກເລີກ) + modal ທີ່ກ່ຽວຂ້ອງ */
export const useResignActions = (reload: () => void) => {
  const t = useT();
  const [editing, setEditing] = useState<Resignation | null | undefined>(undefined);
  const [deciding, setDeciding] = useState<{ item: Resignation; approve: boolean } | null>(null);
  const done = () => {
    reload();
    refreshHrPending();
  };
  const cancel = (r: Resignation) =>
    Notific.confirm(`${t('rsCancelConfirm')} ${r.employee ? fullName(r.employee) : ''}`, async () => {
      try {
        await putApi(`/resignation/cancel/${btoa(String(r._uuid))}`, {});
        Notific.success('saveSuccessDone');
        done();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });
  return {
    editing, setEditing, cancel, done,
    decide: (item: Resignation, approve: boolean) => setDeciding({ item, approve }),
    modals: (employeeId?: number | null) => (
      <>
        {editing !== undefined && <ResignationForm data={editing} employeeId={employeeId} onClose={() => setEditing(undefined)} onSaved={done} />}
        {deciding && <ResignDecideModal {...deciding} onClose={() => setDeciding(null)} onDone={done} />}
      </>
    ),
  };
};

/**
 * ການລາອອກ (ໜ້າຕ່າງຂອງຕົນເອງເທິງ desktop) — ລໍຖ້າອະນຸມັດ / ລໍມື້ສຸດທ້າຍ / ອອກແລ້ວ / ປິດ; ຄຳຂໍຈາກ app ຂຶ້ນໃນນີ້,
 * HR ບັນທຶກແທນ (ລວມທັງເລີກຈ້າງ), ຜູ້ມີສິດອະນຸມັດກົດຢູ່ບັດ (ຫຼື ໃນ app). ຕັ້ງຄ່າ % ເງິນຊົດເຊີຍ / ຈ່າຍຄືນມື້ລາ ຢູ່ປຸ່ມຕັ້ງຄ່າ
 */
const ResignationPage = () => {
  const t = useT();
  const canSeeSalary = useCanSeeSalary();
  const { list, loading, reload } = useResignations();
  const actions = useResignActions(reload);
  const [tab, setTab] = useState<Tab>('pending');
  const [keyword, setKeyword] = useState('');
  const branches = useBranchView();
  const [setting, setSetting] = useState(false);
  const rows = (list?.data ?? []).filter((r) => branches.keep(r.employee?.branch_id));
  const q = keyword.trim().toLowerCase();
  const current = TABS.find((x) => x.key === tab)!;
  const shown = rows.filter((r) => current.match(r)
    && (!q || `${r.employee?.emp_code ?? ''} ${r.employee ? fullName(r.employee) : ''} ${r.kind_name} ${r.reason ?? ''}`.toLowerCase().includes(q)));

  return (
    <div className="acs-page mv-page rsn-page">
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
        {canSeeSalary && (
          <button type="button" className="acc-rp-btn" onClick={() => setSetting(true)}>
            <i className="fa-solid fa-sliders" /> {t('rsSettingTitle')}
          </button>
        )}
        <button type="button" className="acc-class-add" disabled={!canCreate} onClick={() => actions.setEditing(null)}>
          <i className="fa-solid fa-plus" /> {t('rsAdd')}
        </button>
      </div>

      {list && !list.can_approve && tab === 'pending' && rows.some((r) => r.status === RS_PENDING) && (
        <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t('rsNoRightNote')}</p>
      )}

      {!list ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !shown.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-door-open" /><p>{t(tab === 'pending' ? 'rsNonePending' : 'noData')}</p></div>
      ) : (
        <div className={`mv-list${loading ? ' is-refreshing' : ''}`}>
          {shown.map((r) => (
            <ResignCard key={r._uuid} item={r} canApprove={list.can_approve} myEmployeeId={list.my_employee_id} lineOf={branches.lineOf}
              onDecide={actions.decide} onEdit={(x) => actions.setEditing(x)} onCancel={actions.cancel}
            />
          ))}
        </div>
      )}
      {actions.modals()}
      {setting && <ResignSettingModal onClose={() => setSetting(false)} onSaved={reload} />}
    </div>
  );
};

export default ResignationPage;
