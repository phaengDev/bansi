import { useState } from 'react';
import { Toggle } from 'rsuite';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import { saveAccountSetting, useHrFeatures, useHrScheduleSupported, type FeatureKey } from '../account/accountSettings';
import { requestRailKey } from '../account/windowMemory';

/** ຮູບແບບການເຮັດວຽກທີ່ບໍລິສັດເລືອກເປີດເອງ — ປິດ = ເມນູ ແລະ ຊ່ອງທີ່ກ່ຽວຂ້ອງບໍ່ຂຶ້ນ, ທຸກຄົນໃຊ້ເວລາ/ຈຸດສະແກນຂອງບໍລິສັດ */
const SETUPS: { key: FeatureKey; on: 'branches' | 'shifts'; icon: string; title: string; hint: string; onHint: string; go: string }[] = [
  { key: 'use_branches', on: 'branches', icon: 'fa-code-branch', title: 'wsBranches', hint: 'wsBranchesHint', onHint: 'wsBranchesOnHint', go: 'wsGoBranches' },
  { key: 'use_shifts', on: 'shifts', icon: 'fa-clock-rotate-left', title: 'wsShifts', hint: 'wsShiftsHint', onHint: 'wsShiftsOnHint', go: 'wsGoShifts' },
];

/**
 * ບັດ "ຮູບແບບການເຮັດວຽກ" ໃນໜ້າຂໍ້ມູນບໍລິສັດ — ເປີດ/ປິດ ສາຂາ ແລະ ກະເຮັດວຽກ ແຍກກັນ (ບໍລິສັດນ້ອຍບໍ່ຕ້ອງເປີດຫຍັງ).
 * ປິດພາຍຫຼັງ = ຂໍ້ມູນສາຂາ/ກະຍັງຢູ່ ແຕ່ບໍ່ຖືກໃຊ້ຄິດເວລາ (ເປີດຄືນໄດ້)
 */
const WorkSetupCard = () => {
  const t = useT();
  const features = useHrFeatures();
  const [busy, setBusy] = useState<FeatureKey | null>(null);
  const supported = useHrScheduleSupported();

  const toggle = (key: FeatureKey, on: boolean) => {
    const run = async () => {
      try {
        setBusy(key);
        await saveAccountSetting({ [key]: on ? 1 : 0 });
        Notific.success('saveSuccessDone');
      } catch (error) {
        Notific.error(getErrorMessage(error));
      } finally {
        setBusy(null);
      }
    };
    if (on) run();
    else Notific.confirm(t(key === 'use_branches' ? 'wsBranchesOffConfirm' : 'wsShiftsOffConfirm'), run);
  };

  if (!supported) return null;
  return (
    <section className="acc-book-step hr-company-card">
      <header>
        <span className="hr-company-card-icon"><i className="fa-solid fa-sliders" /></span>
        <span className="acc-book-step-title"><b>{t('wsTitle')}</b><small>{t('wsHint')}</small></span>
      </header>
      <div className="hr-work-setup">
        {SETUPS.map((s) => {
          const on = features[s.on];
          return (
            <label key={s.key} className={`hr-qr-require hr-work-setup-row${on ? ' is-on' : ''}`}>
              <Toggle checked={on} loading={busy === s.key} disabled={!canEdit || !!busy} onChange={(next) => toggle(s.key, next)} />
              <span className="hr-work-setup-icon"><i className={`fa-solid ${s.icon}`} /></span>
              <span>
                <b>{t(s.title)}</b>
                <small>{t(on ? s.onHint : s.hint)}</small>
              </span>
              {/* ເປີດແລ້ວ = ປຸ່ມໄປໜ້າຕັ້ງຄ່າ (ສາຂາ / ກະເຮັດວຽກ ຢູ່ແຖບຊ້າຍຂອງໜ້າຕ່າງນີ້) */}
              {on && (
                <button type="button" className="acc-rp-btn is-primary hr-work-setup-go"
                  onClick={(e) => {
                    e.preventDefault();
                    requestRailKey('hr', s.on);
                  }}
                >
                  {t(s.go)} <i className="fa-solid fa-arrow-right" />
                </button>
              )}
            </label>
          );
        })}
      </div>
    </section>
  );
};

export default WorkSetupCard;
