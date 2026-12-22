import { useState } from 'react';
import { putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { SettingModal } from '../../account/setting/settingKit';
import { IconNameList, type IconNameRow } from '../../account/setting/IconNameList';
import { CATEGORY_ICONS, DEFAULT_CATEGORY_ICON, type AssetCategoryView } from './assetApi';

/** ກົງກັບ MAX_CATEGORIES ຂອງ api (assetCategories.ts) */
const MAX_CATEGORIES = 50;
/** id = key ຂອງປະເພດທີ່ມີແລ້ວ, null = ປະເພດໃໝ່ */
type Row = IconNameRow & { id: string | null };

/**
 * ປະເພດຊັບສິນຂອງບໍລິສັດ: ຊື່, ໄອຄອນ, ລຳດັບ, ເພີ່ມ, ລຶບ — ລຶບບໍ່ໄດ້ຖ້າຍັງມີລາຍການ / ຄຳຂໍ ໃຊ້ຢູ່ (server ບອກ);
 * added = ປະເພດໃໝ່ ຖ້າເພີ່ມອັນດຽວ (ຟອມເລືອກໃຫ້ເລີຍ)
 */
const AssetCategoryDialog = ({ categories, onClose, onSaved }: {
  categories: AssetCategoryView[];
  onClose: () => void;
  onSaved: (categories: AssetCategoryView[], added: AssetCategoryView | null) => void;
}) => {
  const t = useT();
  const [rows, setRows] = useState<Row[]>(() => categories.map((c) => ({ key: `k${c.key}`, id: c.key, name: c.name, icon: c.icon || DEFAULT_CATEGORY_ICON })));
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setChecked(true);
    if (rows.some((r) => !r.name.trim())) return Notific.warning('crmDocTypeNameRequired');
    try {
      setSaving(true);
      const res = await putApi('/asset/category/save', {
        items: rows.map((r) => ({ ...(r.id ? { key: r.id } : {}), name: r.name.trim(), icon: r.icon })),
        removed: categories.filter((c) => !rows.some((r) => r.id === c.key)).map((c) => c.key),
      });
      const saved: AssetCategoryView[] = res.data?.data ?? [];
      const added = saved.filter((c) => !categories.some((x) => x.key === c.key));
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
    <SettingModal title={t('astCategoriesEdit')} hint={t('astCategoriesHint')} icon="fa-shapes" saving={saving} onClose={onClose} onSubmit={submit} keyboard={false} compact className="crm-docs-dialog">
      <IconNameList rows={rows} onChange={setRows} icons={CATEGORY_ICONS} max={MAX_CATEGORIES} newRow={(key) => ({ key, id: null, name: '', icon: DEFAULT_CATEGORY_ICON })}
        placeholder={t('astCategoryPlaceholder')} itemLabel={t('astCategory')} checked={checked}
      />
    </SettingModal>
  );
};

export default AssetCategoryDialog;
