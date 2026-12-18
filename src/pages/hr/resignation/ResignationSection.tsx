import { canCreate } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { RESIGNED, type Employee } from '../hrApi';
import { isOpenResign } from './resignApi';
import { ResignCard } from './resignKit';
import { useResignActions, useResignations } from './ResignationPage';

/**
 * ການລາອອກຂອງພະນັກງານ 1 ຄົນ (ລາຍລະອຽດພະນັກງານ) — ຄຳຂໍ / ການເລີກຈ້າງ ທີ່ຜ່ານມາ + ປຸ່ມບັນທຶກ (ຍັງເຮັດວຽກ ແລະ ບໍ່ມີອັນທີ່ຄ້າງຢູ່);
 * ອະນຸມັດ / ແກ້ / ຍົກເລີກ ໄດ້ຢູ່ບັດຄືກັບໜ້າ ການລາອອກ. ບໍ່ເຄີຍມີ ແລະ ລາອອກແລ້ວ = ບໍ່ສະແດງ
 */
const ResignationSection = ({ employee, onChanged }: { employee: Employee; onChanged: () => void }) => {
  const t = useT();
  const { list, reload } = useResignations(employee._uuid);
  const actions = useResignActions(() => {
    reload();
    onChanged();
  });
  const rows = list?.data ?? [];
  const working = Number(employee.work_status) !== RESIGNED;
  if (!list || (!rows.length && !working)) return null;
  return (
    <section className="hr-profile-block mv-section">
      <header>
        <h6><i className="fa-solid fa-door-open" /> {t('accountAppResignations')}</h6>
        {canCreate && working && !rows.some(isOpenResign) && (
          <button type="button" className="acc-rp-btn" onClick={() => actions.setEditing(null)}>
            <i className="fa-solid fa-plus" /> {t('rsAdd')}
          </button>
        )}
      </header>
      {!rows.length ? (
        <p className="al-empty">{t('rsNoneYet')}</p>
      ) : (
        <div className="mv-list is-compact">
          {rows.map((r) => (
            <ResignCard key={r._uuid} item={r} showPerson={false} canApprove={list.can_approve} myEmployeeId={list.my_employee_id}
              onDecide={actions.decide} onEdit={(x) => actions.setEditing(x)} onCancel={actions.cancel}
            />
          ))}
        </div>
      )}
      {actions.modals(employee._uuid)}
    </section>
  );
};

export default ResignationSection;
