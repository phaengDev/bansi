import { useState } from 'react';
import { Input } from 'rsuite';
import { putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { SettingModal } from '../account/setting/settingKit';
import { DEFAULT_DOC_ICON, DOC_ICONS, useCrmDocTypes, type DocType } from './crmApi';

/** ກົງກັບ MAX_TYPES ຂອງ api (crmDocTypeController) */
const MAX_TYPES = 30;
/** 1 ແຖວ — id null = ປະເພດໃໝ່ */
type TypeRow = { key: string; id: number | null; name: string; icon: string };
type Props = {
  onClose: () => void;
  /** types = ລາຍການຫຼັງບັນທຶກ; added = ປະເພດໃໝ່ ຖ້າເພີ່ມອັນດຽວ (ຟອມເລືອກໃຫ້ເລີຍ) */
  onSaved: (types: DocType[], added: DocType | null) => void;
};

const Editor = ({ types, onClose, onSaved }: Props & { types: DocType[] }) => {
  const t = useT();
  const [rows, setRows] = useState<TypeRow[]>(() => types.map((d) => ({ key: `d${d._uuid}`, id: d._uuid, name: d.name, icon: d.icon || DEFAULT_DOC_ICON })));
  /** ແຖວທີ່ເປີດແຖບໄອຄອນຢູ່ */
  const [picking, setPicking] = useState<string | null>(null);
  /** ແຖວທີ່ຫາກໍ່ເພີ່ມ — ໃຫ້ພິມຊື່ໄດ້ເລີຍ */
  const [fresh, setFresh] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  const patch = (key: string, next: Partial<TypeRow>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...next } : r)));
  const swap = (i: number, j: number) => {
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };
  const add = () => {
    if (rows.length >= MAX_TYPES) return;
    const key = `a${Date.now()}`;
    setRows([...rows, { key, id: null, name: '', icon: DEFAULT_DOC_ICON }]);
    setFresh(key);
  };

  const submit = async () => {
    setChecked(true);
    if (rows.some((r) => !r.name.trim())) return Notific.warning('crmDocTypeNameRequired');
    try {
      setSaving(true);
      const res = await putApi('/crm/doc-type/save', {
        items: rows.map((r) => ({ ...(r.id ? { _uuid: r.id } : {}), name: r.name.trim(), icon: r.icon })),
        removed_ids: types.filter((d) => !rows.some((r) => r.id === d._uuid)).map((d) => d._uuid),
      });
      const saved: DocType[] = res.data?.data ?? [];
      const added = saved.filter((d) => !types.some((x) => x._uuid === d._uuid));
      Notific.success('saveSuccessDone');
      onSaved(saved, added.length === 1 ? added[0] : null);
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t('crmDocTypesEdit')} hint={t('crmDocTypesHint')} icon="fa-file-lines" saving={saving} onClose={onClose} onSubmit={submit} keyboard={false} compact className="crm-docs-dialog">
      <ol className="crm-stage-edit is-docs">
        {rows.map((r, i) => {
          const label = r.name.trim() || `${t('crmDocType')} ${i + 1}`;
          return (
            <li key={r.key}>
              <button type="button" className="crm-doc-pick" title={t('crmDocIconPick')} aria-label={`${t('crmDocIconPick')} ${label}`} aria-expanded={picking === r.key} onClick={() => setPicking(picking === r.key ? null : r.key)}>
                <i className={`fa-solid ${r.icon}`} />
              </button>
              <Input value={r.name} onChange={(v) => patch(r.key, { name: v })} maxLength={100} autoFocus={fresh === r.key} placeholder={t('crmDocTypePlaceholder')} aria-label={`${t('fcName')} ${i + 1}`}
                className={checked && !r.name.trim() ? 'has-error' : ''} onPressEnter={add}
              />
              <span className="crm-stage-tools">
                <button type="button" disabled={i === 0} title={t('aprMoveUp')} aria-label={`${t('aprMoveUp')} ${label}`} onClick={() => swap(i, i - 1)}><i className="fa-solid fa-arrow-up" /></button>
                <button type="button" disabled={i === rows.length - 1} title={t('aprMoveDown')} aria-label={`${t('aprMoveDown')} ${label}`} onClick={() => swap(i, i + 1)}><i className="fa-solid fa-arrow-down" /></button>
                <button type="button" className="is-danger" disabled={rows.length === 1} title={t('delete')} aria-label={`${t('delete')} ${label}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><i className="fa-solid fa-trash-can" /></button>
              </span>
              {picking === r.key && (
                <div className="crm-doc-icons" role="radiogroup" aria-label={t('crmDocIconPick')}>
                  {(DOC_ICONS.includes(r.icon) ? DOC_ICONS : [r.icon, ...DOC_ICONS]).map((icon) => (
                    <button key={icon} type="button" role="radio" aria-checked={r.icon === icon} aria-label={icon.slice(3)} className={r.icon === icon ? 'is-active' : ''} onClick={() => { patch(r.key, { icon }); setPicking(null); }}>
                      <i className={`fa-solid ${icon}`} />
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <button type="button" className="crm-btn is-small" disabled={rows.length >= MAX_TYPES} onClick={add}><i className="fa-solid fa-plus" /> {t('trCatAdd')}</button>
    </SettingModal>
  );
};

/** ແກ້ໄຂປະເພດເອກະສານຂອງບໍລິສັດ: ຊື່, ໄອຄອນ, ລຳດັບ, ເພີ່ມ, ລຶບ (ໃບເກົ່າຍັງສະແດງຊື່ເດີມ) — ໂຫຼດລາຍການຫຼ້າສຸດກ່ອນເປີດ */
const DocTypesDialog = ({ onClose, onSaved }: Props) => {
  const { data } = useCrmDocTypes();
  return data ? <Editor types={data.data} onClose={onClose} onSaved={onSaved} /> : null;
};

export default DocTypesDialog;
