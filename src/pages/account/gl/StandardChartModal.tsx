import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader } from 'rsuite';
import { getApi, postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { SettingModal } from '../setting/settingKit';
import { AccountCode } from './glKit';

type Plan = {
  existing: number;
  outside: number;
  create: { code: string; name: string; group: number; postable: number }[];
  reparent: { code: string; name: string; from: string | null; to: string }[];
  conflicts: { code: string; name: string; reason: 'group' | 'parent' | 'parentPostable' }[];
};

const CONFLICT_LABEL: Record<Plan['conflicts'][number]['reason'], string> = {
  group: 'glStandardConflictGroup',
  parent: 'glStandardConflictParent',
  parentPostable: 'glStandardConflictParentPostable',
};

/**
 * ນຳເຂົ້າຜັງບັນຊີມາດຕະຖານລາວ (7 ໝວດ) — ສະແດງສິ່ງທີ່ຈະເກີດກ່ອນ (GET /chart-account/standard), ກົດນຳເຂົ້າ = POST.
 * backend: controllers/bansi/chartStandard.ts — ເພີ່ມອັນທີ່ຍັງບໍ່ມີ, ຍ້າຍບັນຊີແມ່ຕາມປື້ນ, ບໍ່ປ່ຽນຊື່/ກຸ່ມ/ຍອດ
 */
const StandardChartModal = ({ onClose, onDone }: { onClose: () => void; onDone: () => void }) => {
  const t = useT();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [done, setDone] = useState<Plan | null>(null);
  const [saving, setSaving] = useState(false);

  // ອ່ານເທື່ອດຽວຕອນເປີດ (onClose ຂອງໜ້າແມ່ເປັນ function ໃໝ່ທຸກ render)
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    getApi<{ data: Plan }>('/chart-account/standard')
      .then((res) => setPlan(res.data.data))
      .catch((error) => {
        Notific.error(getErrorMessage(error));
        closeRef.current();
      });
  }, []);

  const shown = done ?? plan;
  const byClass = useMemo(() => {
    const counts = new Map<string, number>();
    shown?.create.forEach((c) => counts.set(c.code[0], (counts.get(c.code[0]) ?? 0) + 1));
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [shown]);
  const nothing = !!plan && !plan.create.length && !plan.reparent.length;

  const submit = async () => {
    if (done) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      const res = await postApi<{ data: Plan }>('/chart-account/standard', {});
      setDone(res.data.data);
      Notific.success('glStandardDone');
      onDone();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t('glStandardTitle')} hint={t('glStandardHint')} icon="fa-book" saving={saving} wide noFields
      onClose={onClose} onSubmit={submit} resultOnly={!!done}
      submit={done ? { label: t('close'), icon: 'fa-check' } : { label: t('glStandardImport'), icon: 'fa-file-import', disabled: !plan || nothing }}
    >
      {!shown ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <div className="acc-gl-std">
          <div className="acc-gl-std-stats">
            <span><b>{shown.existing}</b><small>{t('glStandardExisting')}</small></span>
            <span className="is-new"><b>{shown.create.length}</b><small>{t(done ? 'glStandardCreated' : 'glStandardCreate')}</small></span>
            <span><b>{shown.reparent.length}</b><small>{t('glStandardReparent')}</small></span>
            <span className="is-muted"><b>{shown.outside}</b><small>{t('glStandardOutside')}</small></span>
          </div>

          {nothing && !done && <p className="acc-gl-std-ok"><i className="fa-solid fa-circle-check" /> {t('glStandardNothing')}</p>}

          {byClass.length > 0 && (
            <section>
              <header>{t(done ? 'glStandardAddedByClass' : 'glStandardByClass')}</header>
              <div className="acc-gl-std-classes">
                {byClass.map(([cls, count]) => (
                  <span key={cls}><b>{t('glClass')} {cls}</b> {t(`glClass${cls}`)} <em>{count}</em></span>
                ))}
              </div>
              <ul className="acc-gl-std-list">
                {shown.create.map((c) => (
                  <li key={c.code} className={c.postable ? '' : 'is-header'}>
                    <AccountCode code={c.code} group={c.group} /> {c.name}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {shown.reparent.length > 0 && (
            <section>
              <header>{t('glStandardReparent')}</header>
              <ul className="acc-gl-std-list">
                {shown.reparent.map((r) => (
                  <li key={r.code}>
                    <b className="acc-gl-std-code">{r.code}</b> {r.name}
                    <span className="acc-gl-std-move">{r.from ?? '—'} <i className="fa-solid fa-arrow-right" /> {r.to}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {shown.conflicts.length > 0 && (
            <section className="is-bad">
              <header><i className="fa-solid fa-triangle-exclamation" /> {t('glStandardConflicts')} ({shown.conflicts.length})</header>
              <ul className="acc-gl-std-list">
                {shown.conflicts.map((c) => (
                  <li key={c.code}><b className="acc-gl-std-code">{c.code}</b> {c.name} — {t(CONFLICT_LABEL[c.reason])}</li>
                ))}
              </ul>
            </section>
          )}

          <p className="acc-gl-hint"><i className="fa-solid fa-circle-info" /> {t('glStandardNote')}</p>
        </div>
      )}
    </SettingModal>
  );
};

export default StandardChartModal;
