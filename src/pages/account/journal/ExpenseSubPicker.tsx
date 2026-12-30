import { useState } from 'react';
import { Form } from 'rsuite';
import { useT } from '../../../context/LanguageContext';
import { useFinanceCategories, type FinanceSubCategory } from '../../../utils/selectOption';
import { PickerField, codeLabel } from '../setting/settingKit';
import SubCategoryField from './SubCategoryField';
import { subOptionsOf, withCategory } from './journalKit';

export type SubPick = { category_id: number | null; sub_category_id: number | null };
export const EMPTY_PICK: SubPick = { category_id: null, sub_category_id: null };

/**
 * ເລືອກ ປະເພດລາຍຈ່າຍ → ລາຍການຍ່ອຍ (ເພີ່ມລາຍການຍ່ອຍໃໝ່ໄດ້) ສຳລັບ "ບັນທຶກເປັນລາຍຈ່າຍ" ຂອງເອກະສານທີ່ຈ່າຍເງິນແລ້ວ
 * (ຈ່າຍເງິນເດືອນ, ນຳສົ່ງອາກອນເງິນເດືອນ / ປກສ). ມີ Form ຂອງມັນເອງ (ເປັນ <div> — ວາງໃນ Form ອື່ນໄດ້, ໃຊ້ຫຼາຍອັນໃນກ່ອງດຽວໄດ້).
 * ປ່ຽນປະເພດ = ລ້າງລາຍການຍ່ອຍ (ມີອັນດຽວ = ເລືອກໃຫ້)
 */
const ExpenseSubPicker = ({ value, onChange, label, required = true }: { value: SubPick; onChange: (next: SubPick) => void; label?: string; required?: boolean }) => {
  const t = useT();
  const categories = useFinanceCategories(2);
  const [added, setAdded] = useState<FinanceSubCategory[]>([]);
  const categoryOptions = categories.map((c) => ({ label: `${c.type_code} ${c.type_name}`, value: c._uuid, code: c.type_code, name: c.type_name, tone: 'is-coral' }));
  const subOptions = subOptionsOf(categories, value.category_id, null, '', added);
  return (
    <Form as="div" fluid formValue={value} onChange={(next) => onChange(withCategory(next as SubPick, value.category_id, categories))} className="acc-sub-pick">
      {label && <span className="acc-sub-pick-label">{label}</span>}
      <PickerField name="category_id" label={t('expenseCategory')} data={categoryOptions} placeholder={t('select')}
        cleanable={!required} required={required} renderOption={codeLabel} renderValue={codeLabel}
      />
      <SubCategoryField categoryId={value.category_id} categoryLabel={categoryOptions.find((c) => c.value === value.category_id)?.label ?? ''}
        options={subOptions} expense required={required}
        onCreated={(created) => {
          setAdded((list) => [...list.filter((x) => x._uuid !== created._uuid), created]);
          onChange({ ...value, sub_category_id: created._uuid });
        }}
      />
    </Form>
  );
};

export default ExpenseSubPicker;
