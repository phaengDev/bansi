import { canCreate } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { RESIGNED, type Employee } from '../hrApi';
import { MovementCard } from './movementKit';
import { useMovementActions, useMovements } from './MovementPage';

/**
 * ການເຄື່ອນໄຫວຂອງພະນັກງານ 1 ຄົນ (ລາຍລະອຽດພະນັກງານ) — ປະຫວັດ (ໃໝ່ສຸດກ່ອນ) + ປຸ່ມສະເໜີໃໝ່;
 * ອະນຸມັດ / ແກ້ / ຍົກເລີກ ໄດ້ຢູ່ບັດຄືກັບໜ້າ ການເຄື່ອນໄຫວພະນັກງານ
 */
const MovementSection = ({ employee, onChanged, readOnly }: { employee: Employee; onChanged: () => void; readOnly?: boolean }) => {
  const t = useT();
  const { list, reload } = useMovements(employee._uuid);
  const actions = useMovementActions(() => {
    reload();
    onChanged();
  });
  const rows = list?.data ?? [];
  if (readOnly && !rows.length) return null;
  return (
    <section className="hr-profile-block mv-section">
      <header>
        <h6><i className="fa-solid fa-right-left" /> {t('accountAppMovements')}</h6>
        {canCreate && !readOnly && Number(employee.work_status) !== RESIGNED && (
          <button type="button" className="acc-rp-btn" onClick={() => actions.setEditing(null)}>
            <i className="fa-solid fa-plus" /> {t('mvAdd')}
          </button>
        )}
      </header>
      {!rows.length ? (
        <p className="al-empty">{t('mvNoneYet')}</p>
      ) : (
        <div className="mv-list is-compact">
          {rows.map((m) => (
            <MovementCard key={m._uuid} movement={m} showPerson={false} readOnly={readOnly} canApprove={!!list?.can_approve} myEmployeeId={list?.my_employee_id ?? null}
              onDecide={actions.decide} onEdit={(x) => actions.setEditing(x)} onCancel={actions.cancel}
            />
          ))}
        </div>
      )}
      {actions.modals(employee._uuid)}
    </section>
  );
};

export default MovementSection;
