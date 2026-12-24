import { useState } from 'react';
import { deleteApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { CardAction, ListState, MetaChip, SettingCard, SettingToolbar } from '../../account/setting/settingKit';
import { useStatusToggle } from '../../account/setting/settingApi';
import { openWindowPage } from '../../account/windowMemory';
import { usePayMoney } from '../payroll/payrollApi';
import { useHrList, workHours } from '../hrApi';
import { daysOffText } from '../workTimeKit';
import { shiftStyle, shiftTimeText, useFollowDaysOffLabel, type Shift } from './shiftKit';
import ShiftForm from './ShiftForm';

/**
 * ກະເຮັດວຽກ (ບໍລິສັດທີ່ເປີດໃຊ້ກະ) — ແຕ່ລະກະ: ເວລາ (ຂ້າມທ່ຽງຄືນໄດ້), ເວລາພັກ, ວັນພັກປະຈຳອາທິດ, ເງິນອຸດໜູນຕໍ່ມື້
 * ແລະ ຈຳນວນຄົນທີ່ໃຊ້ເປັນກະປະຈຳ. ກະປະຈຳຕັ້ງຢູ່ຟອມພະນັກງານ; ໝູນກະລາຍວັນຢູ່ "ຕາຕະລາງກະ"
 */
const ShiftPage = () => {
  const t = useT();
  const followLabel = useFollowDaysOffLabel();
  const fx = usePayMoney();
  const { rows, loading, reload } = useHrList<Shift>('/shift/fetch');
  const statusToggle = useStatusToggle('/shift', reload);
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<Shift | null | undefined>(undefined);

  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((r) => !q || `${r.code} ${r.name}`.toLowerCase().includes(q));

  const remove = (row: Shift) =>
    Notific.confirm(`${t('shDeleteConfirm')} ${row.name}`, async () => {
      try {
        await deleteApi(`/shift/${btoa(String(row._uuid))}`);
        Notific.success('acsDeleted');
        reload();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });

  return (
    <div className="acs-page">
      <SettingToolbar
        stats={[
          { label: t('shShifts'), value: rows.filter((r) => Number(r.status) === 1).length },
          { label: t('shFixedStaff'), value: rows.reduce((n, r) => n + (r.staff ?? 0), 0), tone: 'green' },
        ]}
        keyword={keyword}
        onKeyword={setKeyword}
        addLabel={t('shAdd')}
        onAdd={() => setEditing(null)}
        canAdd={canCreate}
      >
        <button type="button" className="acc-rp-btn" onClick={() => openWindowPage('attendance', 'roster')}>
          <i className="fa-solid fa-calendar-week" /> {t('shRoster')}
        </button>
      </SettingToolbar>

      <ListState loading={loading} empty={!shown.length} icon="fa-clock-rotate-left">
        <div className="acs-grid">
          {shown.map((r) => (
            <SettingCard
              key={r._uuid}
              tone="sh-badge"
              badge={<span className="sh-badge-code" style={shiftStyle(r)}>{r.code}</span>}
              title={r.name}
              subtitle={
                <>
                  <i className={`fa-solid ${r.overnight ? 'fa-moon' : 'fa-sun'}`} /> {shiftTimeText(r)}
                  {r.break_start && r.break_end && <> · {t('shBreak')} {r.break_start}–{r.break_end}</>}
                </>
              }
              meta={
                <>
                  <MetaChip icon="fa-clock">{workHours(r.work_start, r.work_end, r.break_start, r.break_end, true)} {t('hrCompanyHoursPerDay')}</MetaChip>
                  {!!Number(r.split ?? 0) && <MetaChip icon="fa-scissors" tone="violet">{t('shSplitChip')}</MetaChip>}
                  <MetaChip icon={r.weekly_off ? 'fa-shuffle' : 'fa-mug-hot'} tone={r.days_off ? 'violet' : undefined}>
                    {r.weekly_off
                      ? t('shRotatingChip').replace('{n}', String(r.weekly_off))
                      : r.days_off ? daysOffText(r.days_off, t) || t('brNoDayOff') : followLabel}
                  </MetaChip>
                  {r.allowance > 0 && <MetaChip icon="fa-coins" tone="gold">{fx.money(r.allowance)} / {t('shDay')}</MetaChip>}
                  <MetaChip icon="fa-users" tone="green">{r.staff ?? 0} {t('hrPeople')}</MetaChip>
                </>
              }
              active={Number(r.status) === 1}
              onToggle={(on) => statusToggle.toggle(r._uuid, on)}
              toggling={statusToggle.busyId === r._uuid}
              canEdit={canEdit}
              onEdit={() => setEditing(r)}
              actions={!r.staff && (
                <CardAction text icon="fa-trash" label={t('delete')} tone="danger" disabled={!canDelete} onClick={() => remove(r)} />
              )}
            />
          ))}
        </div>
      </ListState>

      {editing !== undefined && (
        <ShiftForm data={editing} count={rows.length} onClose={() => setEditing(undefined)} onSaved={reload} />
      )}
    </div>
  );
};

export default ShiftPage;
