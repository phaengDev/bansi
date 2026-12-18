import { useState, type ReactNode } from 'react';
import { Input, NumberInput, SelectPicker, Toggle } from 'rsuite';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { CardAction, SettingModal } from '../../account/setting/settingKit';
import { CRITERION_KINDS, GRADES, kindOf, type Criterion, type CriterionKind } from './appraisalApi';

type Row = { key: string; _uuid: number | null; name: string; description: string; kind: CriterionKind; weight: number; status: number };
let seq = 0;
const rowOf = (c: Criterion): Row => ({
  key: `c${c._uuid}`, _uuid: c._uuid, name: c.name, description: c.description ?? '', kind: c.kind, weight: Number(c.weight), status: Number(c.status),
});

const kindOption = (label: ReactNode, item: any) => item && (
  <span className="mv-kind-opt"><i className={`fa-solid ${item.icon}`} /> {label}</span>
);

/**
 * ເກນປະເມີນຂອງບໍລິສັດ — ຊື່, ແຫຼ່ງຂໍ້ມູນ (ການເຂົ້າວຽກ / ວຽກມອບໝາຍ / ແຜນວຽກ / ການປະຊຸມ / ຫົວໜ້າໃຫ້ຄະແນນ), ນ້ຳໜັກ %;
 * ເກນທີ່ໃຊ້ງານຕ້ອງລວມ 100 %. ຮອບທີ່ເປີດແລ້ວເກັບສຳເນົາໄວ້ — ແກ້ບ່ອນນີ້ມີຜົນກັບຮອບໃໝ່ເທົ່ານັ້ນ
 */
const CriteriaModal = ({ criteria, onClose, onSaved }: { criteria: Criterion[]; onClose: () => void; onSaved: (rows: Criterion[]) => void }) => {
  const t = useT();
  const [rows, setRows] = useState<Row[]>(() => criteria.map(rowOf));
  const [saving, setSaving] = useState(false);
  const active = rows.filter((r) => r.status === 1);
  const total = active.reduce((s, r) => s + (Number(r.weight) || 0), 0);
  const kinds = CRITERION_KINDS.map((k) => ({ ...k, label: t(k.label) }));

  const set = (key: string, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (index: number, dir: -1 | 1) => setRows((list) => {
    const next = [...list];
    const [row] = next.splice(index, 1);
    next.splice(index + dir, 0, row);
    return next;
  });
  const add = () => setRows((list) => [...list, { key: `n${++seq}`, _uuid: null, name: '', description: '', kind: 'manual', weight: Math.max(0, 100 - total), status: 1 }]);
  const remove = (key: string) => setRows((list) => list.filter((r) => r.key !== key));

  const submit = async () => {
    if (rows.some((r) => !r.name.trim())) return Notific.warning(t('aprCriteriaNameRequired'));
    if (total !== 100) return Notific.warning(t('aprWeightNot100'));
    try {
      setSaving(true);
      const res = await putApi('/appraisal/criteria', {
        criteria: rows.map((r) => ({ _uuid: r._uuid, name: r.name.trim(), description: r.description.trim(), kind: r.kind, weight: Number(r.weight) || 0, status: r.status })),
      });
      Notific.success('saveSuccessDone');
      onSaved(res.data.data);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t('aprCriteriaTitle')} hint={t('aprCriteriaHint')} icon="fa-sliders" saving={saving} onClose={onClose} onSubmit={submit}
      className="apr-criteria-modal" wide keyboard={false} submit={{ label: t('save'), icon: 'fa-check', disabled: !canEdit || total !== 100 }}
    >
      <div className="apr-criteria">
        {rows.map((r, i) => (
          <div key={r.key} className={`apr-criterion${r.status === 1 ? '' : ' is-off'}`}>
            <span className="apr-criterion-icon"><i className={`fa-solid ${kindOf(r.kind).icon}`} /></span>
            <div className="apr-criterion-main">
              <div className="apr-criterion-line">
                <Input value={r.name} maxLength={120} placeholder={t('aprCriterionName')} disabled={!canEdit} onChange={(v) => set(r.key, { name: v })} />
                <SelectPicker data={kinds} value={r.kind} cleanable={false} searchable={false} disabled={!canEdit} style={{ width: 210 }}
                  renderOption={kindOption} renderValue={(_: unknown, item: any) => kindOption(item?.label, item)} popupClassName="acc-book-menu"
                  onChange={(v) => v && set(r.key, { kind: v as CriterionKind })}
                />
                <NumberInput className="apr-weight" value={r.weight} min={0} max={100} postfix="%" disabled={!canEdit || r.status !== 1}
                  onChange={(v) => set(r.key, { weight: Math.max(0, Math.min(100, Math.round(Number(v) || 0))) })}
                />
              </div>
              <Input value={r.description} maxLength={500} placeholder={t('aprCriterionDescription')} disabled={!canEdit} size="sm"
                onChange={(v) => set(r.key, { description: v })}
              />
              <small className="apr-criterion-kind">{t(kindOf(r.kind).hint)}</small>
            </div>
            <div className="apr-criterion-tools">
              <Toggle size="sm" checked={r.status === 1} disabled={!canEdit} onChange={(on) => set(r.key, { status: on ? 1 : 0 })} title={t('aprCriterionActive')} />
              <CardAction icon="fa-arrow-up" label={t('aprMoveUp')} disabled={!canEdit || i === 0} onClick={() => move(i, -1)} />
              <CardAction icon="fa-arrow-down" label={t('aprMoveDown')} disabled={!canEdit || i === rows.length - 1} onClick={() => move(i, 1)} />
              <CardAction icon="fa-trash-can" label={t('delete')} tone="danger" disabled={!canEdit || rows.length <= 1} onClick={() => remove(r.key)} />
            </div>
          </div>
        ))}
        <button type="button" className="apr-criterion-add" disabled={!canEdit || rows.length >= 20} onClick={add}>
          <i className="fa-solid fa-plus" /> {t('aprAddCriterion')}
        </button>
      </div>

      <div className={`apr-weight-bar${total === 100 ? ' is-ok' : ' is-bad'}`}>
        <div className="apr-weight-track">
          {active.map((r) => <span key={r.key} style={{ width: `${Math.min(100, Number(r.weight) || 0)}%` }} title={`${r.name} ${r.weight}%`} />)}
        </div>
        <b>{t('aprTotalWeight')}: {total}%</b>
        {total !== 100 && <small>{t('aprWeightNeed100')}</small>}
      </div>

      <div className="apr-grade-legend">
        <span>{t('aprGradeScale')}</span>
        {GRADES.map((g, i) => (
          <span key={g.grade} className={`apr-grade-chip is-${g.grade.toLowerCase()}`}>
            <b>{g.grade}</b> {i === 0 ? `≥ ${g.min}` : `${g.min}–${GRADES[i - 1].min - 0.1}`} · {t(g.label)}
          </span>
        ))}
      </div>
    </SettingModal>
  );
};

export default CriteriaModal;
