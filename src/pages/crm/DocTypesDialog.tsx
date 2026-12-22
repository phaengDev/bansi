import { useState } from 'react';
import { putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { SettingModal } from '../account/setting/settingKit';
import { IconNameList } from '../account/setting/IconNameList';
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
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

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
      <IconNameList rows={rows} onChange={setRows} icons={DOC_ICONS} max={MAX_TYPES} newRow={(key) => ({ key, id: null, name: '', icon: DEFAULT_DOC_ICON })}
        placeholder={t('crmDocTypePlaceholder')} itemLabel={t('crmDocType')} checked={checked}
      />
    </SettingModal>
  );
};

/** ແກ້ໄຂປະເພດເອກະສານຂອງບໍລິສັດ: ຊື່, ໄອຄອນ, ລຳດັບ, ເພີ່ມ, ລຶບ (ໃບເກົ່າຍັງສະແດງຊື່ເດີມ) — ໂຫຼດລາຍການຫຼ້າສຸດກ່ອນເປີດ */
const DocTypesDialog = ({ onClose, onSaved }: Props) => {
  const { data } = useCrmDocTypes();
  return data ? <Editor types={data.data} onClose={onClose} onSaved={onSaved} /> : null;
};

export default DocTypesDialog;
