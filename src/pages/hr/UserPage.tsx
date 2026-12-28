import { useMemo, useRef, useState } from 'react';
import { Checkbox, Form, NumberInput, Schema, Toggle } from 'rsuite';
import type { FormInstance } from 'rsuite';
import { InputField, newPasswordProps, currentPasswordProps } from '../../utils/inputFields';
import { deleteApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { formatNumber } from '../../utils/configApi';
import { useT } from '../../context/LanguageContext';
import { amountFormatter } from '../account/gl/glKit';
import { featureOn, useAccountSetting, useHrFeatures } from '../account/accountSettings';
import { useEmployees, type EmployeeOption } from '../../utils/selectOption';
import { ChoiceTiles, FormSection, ListState, PickerField, SettingModal, SettingToolbar } from '../account/setting/settingKit';
import { runSave, saveSetting, useStatusToggle } from '../account/setting/settingApi';
import {
  ALLOW, APP_APPROVALS, DENY, PERMISSIONS, USER_TYPE, USER_TYPES, fullName, selfId, useHrList, userTypeOf,
  type ApprovalKey, type PermissionKey, type User,
} from './hrApi';
import { HrAvatar, employeeLabel } from './hrKit';
import {
  MENU_GROUPS, USER_ADMIN_MENU_PATH, menuGroupOf, refreshAccountMenus, useAllAccountMenus, useMyBranches, type AccountMenu,
} from '../account/accountMenus';
import BranchScopeSection, { type BranchScopeValue } from './branch/BranchScopeSection';
import { useBranchChoices } from './branch/branchKit';

const { StringType, NumberType } = Schema.Types;
const MIN_PASSWORD = 6;
const CRM_MENU_PATH = '/crm/quotations';
/** TextFieldProps ຂອງ InputField ບໍ່ໄດ້ປະກາດ type — ສົ່ງຕໍ່ໃຫ້ Input ຄືກັບ MenuLockPage */

/** ພະນັກງານໃນ SelectPicker — ຮູບ + ລະຫັດ + ຊື່ + ພະແນກ */
/** ເມນູທີ່ຕິກໄວ້ ຈາກຄ່າຂອງບັນຊີ — null (ທຸກເມນູ) = ຕິກທັງໝົດ */
const initialMenuIds = (menus: AccountMenu[], access: number[] | null | undefined) => {
  const ids = menus.flatMap((menu) => (menu.menuId ? [menu.menuId] : []));
  return access ? ids.filter((id) => access.includes(id)) : ids;
};

/**
 * ຕິກເມນູທີ່ບັນຊີນີ້ໃຊ້ໄດ້ — ແບ່ງກຸ່ມ ບັນຊີ / ບຸກຄະລາກອນ / ທົ່ວໄປ, ຕິກຫົວກຸ່ມ = ທັງກຸ່ມ.
 * lockedId = ເມນູທີ່ເອົາອອກບໍ່ໄດ້ (ຕັ້ງຄ່າຂໍ້ມູນພື້ນຖານ ຂອງບັນຊີຕົນເອງ)
 */
const MenuAccessPicker = ({ menus, value, onChange, lockedId }: {
  menus: AccountMenu[];
  value: number[];
  onChange: (next: number[]) => void;
  lockedId?: number;
}) => {
  const t = useT();
  const allIds = menus.flatMap((menu) => (menu.menuId ? [menu.menuId] : []));
  const keep = (ids: number[]) => (lockedId && !ids.includes(lockedId) ? [...ids, lockedId] : ids);
  const setGroup = (ids: number[], on: boolean) =>
    onChange(keep(on ? [...new Set([...value, ...ids])] : value.filter((id) => !ids.includes(id))));

  return (
    <div className="is-wide hr-menu-access">
      <div className="hr-menu-tools">
        <span><b>{value.length}</b> / {allIds.length}</span>
        <button type="button" onClick={() => onChange(allIds)}><i className="fa-solid fa-check-double" /> {t('hrMenuSelectAll')}</button>
        <button type="button" onClick={() => onChange(keep([]))}><i className="fa-solid fa-eraser" /> {t('hrMenuClear')}</button>
      </div>
      {MENU_GROUPS.map((group) => {
        const items = menus.filter((menu) => menu.menuId && menuGroupOf(menu.path) === group.key);
        if (!items.length) return null;
        const ids = items.map((menu) => menu.menuId!);
        const picked = ids.filter((id) => value.includes(id)).length;
        return (
          <div key={group.key} className="hr-menu-group">
            <Checkbox className="hr-menu-group-head" checked={picked === ids.length} indeterminate={picked > 0 && picked < ids.length}
              onChange={(_, checked) => setGroup(ids, checked)}
            >
              <i className={`fa-solid ${group.icon}`} /> {t(group.label)} <small>{picked} / {ids.length}</small>
            </Checkbox>
            <div className="hr-menu-grid">
              {items.map((menu) => {
                const on = value.includes(menu.menuId!);
                return (
                  <Checkbox key={menu.id} checked={on} disabled={menu.menuId === lockedId}
                    className={`hr-menu-pick${on ? ' is-on' : ''}`}
                    onChange={(_, checked) => setGroup([menu.menuId!], checked)}
                  >
                    <span className={`hr-menu-icon is-${menu.tone}`}><i className={menu.iconClass} /></span>
                    <span className="hr-menu-name">{menu.name}</span>
                  </Checkbox>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** ປະເພດຜູ້ໃຊ້ທີ່ບໍລິສັດນີ້ມີ — ບໍ່ເປີດໃຊ້ສາຂາ = ບໍ່ມີ ຫົວໜ້າສາຂາ ແລະ ບໍ່ເວົ້າເຖິງສາຂາ */
const useUserTypes = () => {
  const { branches } = useHrFeatures();
  return USER_TYPES.filter((x) => branches || x.value !== USER_TYPE.head).map((x) => (branches ? x : { ...x, hint: x.plainHint ?? x.hint }));
};

const UserForm = ({ data, me, menus: everyMenu, onClose, onSaved }: {
  data: User | null;
  /** ບັນຊີຂອງຜູ້ທີ່ login ຢູ່ — ຫົວໜ້າສາຂາໃຫ້ສິດຄົນອື່ນໄດ້ບໍ່ເກີນຂອງຕົນ */
  me?: User;
  /** ທຸກເມນູ (GET /menu/all) — null = ກຳລັງໂຫຼດ */
  menus: AccountMenu[] | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const isSelf = !!data && data.user_uuid === selfId();
  const [saving, setSaving] = useState(false);
  const employees = useEmployees();
  // ຫົວໜ້າສາຂາ (myBranches ບໍ່ແມ່ນ null): ຕ້ອງເລືອກພະນັກງານຂອງຕົນ, ໃຫ້ສິດບໍ່ເກີນຕົນເອງ
  const myBranches = useMyBranches();
  const limit = myBranches ? me : undefined;
  const mayGive = (key: PermissionKey | ApprovalKey) => !limit || Number(limit[key]) === ALLOW;
  const branchesOn = useHrFeatures().branches;
  const userTypes = useUserTypes();
  const [scope, setScope] = useState<BranchScopeValue>(() => (data
    ? { mode: data.branch_scope ? 'branch' : 'all', ids: data.branch_scope ?? [] }
    : { mode: myBranches ? 'branch' : null, ids: myBranches?.map((b) => b._uuid) ?? [] }));
  const [scopeInvalid, setScopeInvalid] = useState(false);
  const [type, setType] = useState<number>(data?.type_user ?? USER_TYPE.general);
  const isHead = type === USER_TYPE.head;
  // ຜູ້ດູແລລະບົບ = ທຸກສາຂາ, ຫົວໜ້າສາຂາ = ຕ້ອງມີສາຂາ, ຜູ້ໃຊ້ທົ່ວໄປ = ເລືອກເອົາ
  const inBranch = branchesOn && (isHead || (type === USER_TYPE.general && scope.mode === 'branch'));
  // ບັນຊີຂອງສາຂາເປີດໄດ້ສະເພາະເມນູທີ່ແຍກຕາມສາຂາແລ້ວ
  const menus = useMemo(() => (inBranch ? everyMenu?.filter((menu) => menu.branchOk) ?? null : everyMenu), [everyMenu, inBranch]);
  const [perms, setPerms] = useState<Record<PermissionKey, boolean>>({
    creates: data ? Number(data.creates) === ALLOW : mayGive('creates'),
    updates: data ? Number(data.updates) === ALLOW : mayGive('updates'),
    deletes: data ? Number(data.deletes) === ALLOW : false,
  });
  /** ສິດອະນຸມັດຜ່ານ app — ຕິກໄດ້ເມື່ອຜູກພະນັກງານແລ້ວ */
  const [approvals, setApprovals] = useState<Record<ApprovalKey, boolean>>(
    Object.fromEntries(APP_APPROVALS.map((a) => [a.key, Number(data?.[a.key]) === 1])) as Record<ApprovalKey, boolean>,
  );
  /** ກ່ອນແຕະການຕິກ: ຜູ້ດູແລລະບົບ / ຫົວໜ້າສາຂາ (ໃໝ່ ຫຼື ເລື່ອນຂຶ້ນ) = ທຸກເມນູ; ຜູ້ໃຊ້ທົ່ວໄປ = ຂອງເກົ່າ, ບັນຊີໃໝ່ = ຫວ່າງ (ເລືອກຕາມໜ້າວຽກ) */
  const access = type === USER_TYPE.general ? (data ? data.menu_access : []) : type === data?.type_user ? data.menu_access : null;
  /** ເມນູທີ່ຕິກເອງ — null = ຍັງບໍ່ໄດ້ແຕະ (ໃຊ້ access) */
  const [menuPick, setMenuPick] = useState<number[] | null>(null);
  const menuIds = menuPick ? menuPick.filter((id) => menus?.some((menu) => menu.menuId === id)) : menus ? initialMenuIds(menus, access) : [];
  const adminMenuId = isSelf ? menus?.find((menu) => menu.path === USER_ADMIN_MENU_PATH)?.menuId : undefined;
  const [inputs, setInputs] = useState<any>({
    user_name: data?.user_name ?? '',
    phones: data?.phones ?? '',
    employee_id: data?.employee_id ?? null,
    password: '',
    confirm: '',
    // ວົງເງິນອະນຸມັດສິນເຊື່ອ (ກີບ) — ຫວ່າງ = ບໍ່ຈຳກັດ
    credit_approve_limit: data?.credit_approve_limit ?? null,
  });
  /** ສະຖານະໃນ CRM — ຜູ້ອຳນວຍການຝ່າຍຂາຍ: ຕ້ອງຜູກພະນັກງານ, ຕິກເມນູ CRM ແລະ ເຫັນທຸກສາຂາ (ບໍລິສັດທີ່ບໍ່ມີ CRM = ບໍ່ມີສ່ວນນີ້) */
  const [director, setDirector] = useState(Number(data?.crm_director) === 1);
  const crmMenuId = menus?.find((menu) => menu.path === CRM_MENU_PATH)?.menuId;
  const showCrm = !!crmMenuId && !inBranch && !limit;
  const crmBlocked = !inputs.employee_id ? 'hrCrmNeedEmployee' : crmMenuId && !menuIds.includes(crmMenuId) ? 'hrCrmNeedMenu' : null;
  const isDirector = showCrm && !crmBlocked && director;
  const creditOn = featureOn(useAccountSetting(), 'use_credit');

  // ພະນັກງານທີ່ລາອອກແລ້ວບໍ່ຢູ່ໃນ option — ສະແດງຄົນທີ່ຜູກໄວ້ເດີມນຳ
  const employeeList: EmployeeOption[] = data?.employee && !employees.some((e) => e._uuid === data.employee_id)
    ? [{ ...data.employee, user_id: data.user_uuid }, ...employees]
    : employees;
  const employeeOptions = employeeList.map((e) => ({
    value: e._uuid,
    label: `${e.emp_code} ${fullName(e)}`,
    employee: e,
    // ຜູກກັບບັນຊີອື່ນແລ້ວ ເລືອກບໍ່ໄດ້
    disabled: !!e.user_id && e.user_id !== data?.user_uuid,
  }));

  const model = Schema.Model<any>({
    user_name: StringType().isRequired(t('inputRequired')),
    phones: StringType().isRequired(t('inputRequired')).pattern(/^\+?[\d\s-]{6,24}$/, t('hrPhoneInvalid')),
    employee_id: limit ? NumberType().isRequired(t('selectRequired')) : NumberType(),
    ...(data
      ? {}
      : {
        password: StringType().isRequired(t('inputRequired')).minLength(MIN_PASSWORD, t('hrPasswordShort')),
        confirm: StringType().isRequired(t('inputRequired'))
          .addRule((value, form) => value === form.password, t('hrPasswordMismatch')),
      }),
  });

  /** ເລືອກພະນັກງານ → ເຕີມຊື່ ແລະ ເບີໂທໃຫ້ (ຖ້າຍັງຫວ່າງ) */
  const handleChange = (next: any) => {
    if (next.employee_id && next.employee_id !== inputs.employee_id) {
      const employee = employeeList.find((e) => e._uuid === next.employee_id);
      if (employee) {
        next = {
          ...next,
          user_name: String(next.user_name).trim() ? next.user_name : fullName(employee),
          phones: String(next.phones).trim() ? next.phones : employee.phone ?? '',
        };
      }
    }
    setInputs(next);
  };

  /** ຫົວໜ້າສາຂາຕ້ອງ ເພີ່ມ / ແກ້ໄຂ ໄດ້ ຈຶ່ງສ້າງຜູ້ໃຊ້ໃຫ້ພະນັກງານໄດ້ */
  const pickType = (next: number) => {
    setType(next);
    setScopeInvalid(false);
    if (next === USER_TYPE.head) setPerms({ ...perms, creates: true, updates: true });
  };

  const hasMenus = !!menus?.length;
  const submit = async () => {
    if (!formRef.current?.check()) return;
    const scopeMissing = branchesOn && (inBranch ? !scope.ids.length : type === USER_TYPE.general && !scope.mode);
    setScopeInvalid(scopeMissing);
    if (scopeMissing) {
      Notific.warning(inBranch ? 'hrScopeNeedBranch' : 'hrScopeNeedPick');
      return;
    }
    if (hasMenus && !menuIds.length) {
      Notific.warning('hrMenuNeedOne');
      return;
    }
    const payload = {
      user_name: String(inputs.user_name).trim(),
      phones: String(inputs.phones).replace(/[\s-]/g, ''),
      employee_id: inputs.employee_id || null,
      type_user: type,
      ...Object.fromEntries(PERMISSIONS.map((p) => [p.key, perms[p.key] ? ALLOW : DENY])),
      // ບໍ່ຜູກພະນັກງານ = ອະນຸມັດໃນ app ບໍ່ໄດ້ (backend ລ້າງໃຫ້ຄືກັນ)
      ...Object.fromEntries(APP_APPROVALS.map((a) => [a.key, inputs.employee_id && approvals[a.key] ? 1 : 0])),
      // ບໍ່ສະແດງສ່ວນ CRM ເພາະເມນູໂຫຼດບໍ່ໄດ້ = ບໍ່ສົ່ງ (ຄົງຄ່າເດີມ)
      ...(showCrm || inBranch ? { crm_director: isDirector ? 1 : 0 } : {}),
      ...(branchesOn ? { branch_scope: inBranch ? scope.ids : null } : {}),
      // ຕິກຄົບ = null (ທຸກເມນູ ລວມເມນູທີ່ເພີ່ມພາຍຫຼັງ); ລາຍການເມນູໂຫຼດບໍ່ໄດ້ = ບໍ່ສົ່ງ (ຄົງຄ່າເດີມ).
      // ບັນຊີຂອງສາຂາ = ສົ່ງລາຍການສະເໝີ (ປ່ຽນເປັນທຸກສາຂາພາຍຫຼັງ ບໍ່ກາຍເປັນໄດ້ທຸກເມນູເອງ)
      ...(hasMenus ? { menu_access: !inBranch && menuIds.length >= menus!.filter((m) => m.menuId).length ? null : menuIds } : {}),
      ...(creditOn && !inBranch ? { credit_approve_limit: inputs.credit_approve_limit === null || inputs.credit_approve_limit === '' ? null : Number(String(inputs.credit_approve_limit).replace(/,/g, '')) } : {}),
      ...(data ? {} : { password: inputs.password, status: 1 }),
    };
    if (await runSave(() => saveSetting('/user', data?.user_uuid, payload), setSaving)) {
      if (isSelf) {
        // ສິດໃນໜ້າເວັບອ່ານຕອນ login — ອັບເດດໄວ້ ແລະ ບອກໃຫ້ເຂົ້າລະບົບໃໝ່
        localStorage.setItem('user_name', payload.user_name);
        PERMISSIONS.forEach((p) => localStorage.setItem(p.key, String(perms[p.key] ? ALLOW : DENY)));
        refreshAccountMenus();
        Notific.warning('hrSelfReloginNote');
      }
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t(data ? 'hrUserEdit' : 'hrUserAdd')} hint={t(limit ? 'hrScopeFormHint' : 'hrUserHint')} icon="fa-user-shield" saving={saving} onClose={onClose} onSubmit={submit} wide>
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={handleChange}>
        <FormSection title={t('hrAccount')}>
          <div className="is-wide">
            <PickerField name="employee_id" label={t('hrLinkEmployee')} data={employeeOptions} required={!!limit}
              placeholder={t(limit ? 'hrScopePickEmployee' : 'hrNoEmployee')} renderOption={employeeLabel} renderValue={employeeLabel}
              disabledItemValues={employeeOptions.filter((o) => o.disabled).map((o) => o.value)}
            />
          </div>
          <InputField name="user_name" label={t('hrUserName')} icon={<i className="fa-solid fa-user" />} />
          <InputField name="phones" label={t('hrLoginPhone')} icon={<i className="fa-solid fa-phone" />} placeholder="20xxxxxxxx" />
          {!data && (
            <>
              <InputField name="password" label={t('hrPassword')} {...newPasswordProps} icon={<i className="fa-solid fa-key" />} />
              <InputField name="confirm" label={t('hrPasswordConfirm')} {...newPasswordProps} icon={<i className="fa-solid fa-key" />} />
            </>
          )}
        </FormSection>
        {/* ຫົວໜ້າສາຂາສ້າງໄດ້ສະເພາະ ຜູ້ໃຊ້ທົ່ວໄປ — ບໍ່ມີຫຍັງໃຫ້ເລືອກ; ບັນຊີຕົນເອງປ່ຽນປະເພດບໍ່ໄດ້ */}
        {!limit && (
          <FormSection title={t('hrUserType')} note={isSelf && <><i className="fa-solid fa-circle-info" /> {t('hrTypeSelf')}</>}>
            <ChoiceTiles<number>
              className="is-wide hr-type-tiles"
              label={t('hrTypeAsk')}
              value={type}
              onChange={pickType}
              options={userTypes.filter((x) => !isSelf || x.value === type).map((x) => ({ value: x.value, label: t(x.label), icon: x.icon, hint: t(x.hint) }))}
            />
          </FormSection>
        )}
        {branchesOn && type !== USER_TYPE.admin && <BranchScopeSection value={scope} onChange={setScope} isHead={isHead} invalid={scopeInvalid} />}
        <FormSection title={t('hrPermissions')} note={isSelf && <><i className="fa-solid fa-circle-info" /> {t('hrSelfPermNote')}</>}>
          {/* ສິດທັງ 3 ເປັນ checkbox ແຖວດຽວ — ຕິກ = ອະນຸຍາດ */}
          <div className="is-wide hr-perms" role="group" aria-label={t('hrPermissions')}>
            {PERMISSIONS.map((p) => {
              const locked = (isSelf && p.key === 'updates') || !mayGive(p.key);
              return (
                <Checkbox key={p.key} checked={perms[p.key]} disabled={locked}
                  className={`hr-perm${perms[p.key] ? ' is-on' : ''}`}
                  onChange={(_, checked) => setPerms({ ...perms, [p.key]: checked })}
                >
                  <i className={`fa-solid ${p.icon}`} /> {t(p.label)}
                </Checkbox>
              );
            })}
          </div>
        </FormSection>
        {/* ເມນູທີ່ໃຊ້ໄດ້: ບໍ່ຕິກ = ເມນູບໍ່ຂຶ້ນໃນ desktop / Start menu / taskbar ຂອງບັນຊີນີ້ (backend ກັ່ນ GET /menu/main) */}
        <FormSection title={t('hrMenuAccess')}>
          {menus === null ? (
            <p className="is-wide hr-app-hint"><i className="fa-solid fa-spinner fa-spin" /> {t('loadingDots')}</p>
          ) : hasMenus && (
            <>
              <MenuAccessPicker menus={menus} value={menuIds} onChange={setMenuPick} lockedId={adminMenuId} />
              <p className="is-wide hr-app-hint"><i className="fa-solid fa-table-cells-large" /> {t(inBranch ? 'hrScopeMenuNote' : 'hrMenuAccessHint')}</p>
              {isSelf && <p className="is-wide hr-app-hint is-warn"><i className="fa-solid fa-lock" /> {t('hrMenuSelfNote')}</p>}
            </>
          )}
        </FormSection>
        {showCrm && (
          <FormSection title={t('hrCrmRole')}>
            <ChoiceTiles<number>
              className="is-wide hr-type-tiles"
              label={t('hrCrmRoleAsk')}
              value={isDirector ? 1 : 0}
              onChange={(v) => setDirector(v === 1)}
              disabled={!!crmBlocked}
              options={[
                { value: 0, label: t('hrCrmNormal'), icon: 'fa-user-group', hint: t(type === USER_TYPE.admin ? 'hrCrmAdminHint' : 'hrCrmNormalHint') },
                { value: 1, label: t('hrCrmDirector'), icon: 'fa-user-tie', hint: t('hrCrmDirectorHint') },
              ]}
            />
            {crmBlocked && <p className="is-wide hr-app-hint is-warn"><i className="fa-solid fa-lock" /> {t(crmBlocked)}</p>}
          </FormSection>
        )}
        {/* ຈັດການຜ່ານແອັບ: ຜູ້ໄດ້ສິດຮັບແຈ້ງເຕືອນຄຳຂໍໃໝ່ ແລະ ອະນຸມັດໃນແອັບ (ເມນູເຫັນສະເພາະຄົນທີ່ໄດ້ສິດ) */}
        <FormSection title={t('hrAppApprovals')}>
          <div className={`is-wide hr-perms hr-app-perms${inputs.employee_id ? '' : ' is-locked'}`} role="group" aria-label={t('hrAppApprovals')}>
            {APP_APPROVALS.map((a) => {
              const on = !!inputs.employee_id && approvals[a.key];
              return (
                <Checkbox key={a.key} checked={on} disabled={!inputs.employee_id || !mayGive(a.key)}
                  className={`hr-perm${on ? ' is-on' : ''}`}
                  onChange={(_, checked) => setApprovals({ ...approvals, [a.key]: checked })}
                >
                  <i className={`fa-solid ${a.icon}`} /> {t(a.label)}
                </Checkbox>
              );
            })}
          </div>
          <p className={`is-wide hr-app-hint${inputs.employee_id ? '' : ' is-warn'}`}>
            <i className={`fa-solid ${inputs.employee_id ? 'fa-mobile-screen-button' : 'fa-link-slash'}`} />
            {t(inputs.employee_id ? 'hrAppApprovalsHint' : 'hrAppApprovalsNeedEmployee')}
          </p>
        </FormSection>
        {/* ວົງເງິນອະນຸມັດສິນເຊື່ອ: ຜູ້ອະນຸມັດຂັ້ນສຸດທ້າຍຕ້ອງມີວົງເງິນ ≥ ຍອດກູ້ (ຫວ່າງ = ບໍ່ຈຳກັດ) */}
        {creditOn && !inBranch && (
          <FormSection title={t('hrCreditLimit')}>
            <div className="acc-fa-money">
              <InputField name="credit_approve_limit" label={t('hrCreditLimitField')} required={false} accepter={NumberInput} formatter={amountFormatter}
                controls={false} prefix="₭" placeholder={t('hrCreditLimitNone')}
              />
            </div>
            <p className="is-wide hr-app-hint"><i className="fa-solid fa-scale-balanced" /> {t('hrCreditLimitHint')}</p>
          </FormSection>
        )}
      </Form>
    </SettingModal>
  );
};

/** ປ່ຽນລະຫັດຜ່ານ — ຂອງຕົນເອງຕ້ອງໃສ່ລະຫັດປັດຈຸບັນ; ຂອງຄົນອື່ນຕັ້ງໃໝ່ໄດ້ເລີຍ (ຕ້ອງມີສິດແກ້ໄຂ) */
const PasswordForm = ({ user, onClose }: { user: User; onClose: () => void }) => {
  const t = useT();
  const formRef = useRef<FormInstance>(null);
  const isSelf = user.user_uuid === selfId();
  const [saving, setSaving] = useState(false);
  const [inputs, setInputs] = useState<any>({ current_password: '', password: '', confirm: '' });

  const model = Schema.Model<any>({
    ...(isSelf ? { current_password: StringType().isRequired(t('inputRequired')) } : {}),
    password: StringType().isRequired(t('inputRequired')).minLength(MIN_PASSWORD, t('hrPasswordShort')),
    confirm: StringType().isRequired(t('inputRequired')).addRule((value, form) => value === form.password, t('hrPasswordMismatch')),
  });

  const submit = async () => {
    if (!formRef.current?.check()) return;
    const payload = { password: inputs.password, ...(isSelf ? { current_password: inputs.current_password } : {}) };
    if (await runSave(() => putApi(`/user/password/${btoa(String(user.user_uuid))}`, payload), setSaving)) onClose();
  };

  return (
    <SettingModal title={t('hrChangePassword')} hint={`${user.user_name} · ${user.phones}`} icon="fa-key" saving={saving} onClose={onClose} onSubmit={submit} compact>
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <FormSection title={t('hrPassword')}>
          {isSelf && (
            <div className="is-wide">
              <InputField name="current_password" label={t('hrPasswordCurrent')} {...currentPasswordProps} />
            </div>
          )}
          <div className="is-wide">
            <InputField name="password" label={t('hrPasswordNew')} {...newPasswordProps} />
          </div>
          <div className="is-wide">
            <InputField name="confirm" label={t('hrPasswordConfirm')} {...newPasswordProps} />
          </div>
        </FormSection>
      </Form>
    </SettingModal>
  );
};

const MAX_MENU_ICONS = 9;

/** ເມນູທີ່ໃຊ້ໄດ້ໃນແຖວຜູ້ໃຊ້ — null = "ທຸກເມນູ", ບໍ່ດັ່ງນັ້ນ ໄອຄອນສີ (ເກີນ MAX_MENU_ICONS ສະແດງ +n) */
const UserMenus = ({ access, menus }: { access: number[] | null | undefined; menus: AccountMenu[] }) => {
  const t = useT();
  const total = menus.filter((menu) => menu.menuId).length;
  const allowed = access ? menus.filter((menu) => menu.menuId && access.includes(menu.menuId)) : null;
  const names = allowed?.map((menu) => menu.name).join(' · ');
  return (
    <div className={`hr-user-menus${allowed ? '' : ' is-all'}`} title={`${t('hrMenuAccess')}: ${names ?? t('hrMenuAll')}`}>
      <i className="fa-solid fa-table-cells-large" />
      {allowed ? (
        <>
          <span className="hr-user-menu-icons">
            {allowed.slice(0, MAX_MENU_ICONS).map((menu) => (
              <span key={menu.id} className={`hr-menu-icon is-${menu.tone}`}><i className={menu.iconClass} /></span>
            ))}
            {allowed.length > MAX_MENU_ICONS && <em>+{allowed.length - MAX_MENU_ICONS}</em>}
          </span>
          <b>{allowed.length} / {total}</b>
        </>
      ) : (
        <b>{t('hrMenuAll')}</b>
      )}
    </div>
  );
};

type BranchChoice = { value: number; label: string };

/** ປ້າຍສາຂາທີ່ບັນຊີເຫັນ: ທຸກສາຂາ ຫຼື ຊື່ສາຂາ */
const ScopeTag = ({ scope, choices }: { scope: number[] | null | undefined; choices: BranchChoice[] }) => {
  const t = useT();
  const names = scope?.map((id) => choices.find((b) => b.value === id)?.label ?? `#${id}`).join(', ') ?? t('hrScopeAll');
  return (
    <em className={`hr-scope-tag${scope ? '' : ' is-all'}`} title={names}>
      <i className={`fa-solid ${scope ? 'fa-store' : 'fa-globe'}`} />
      <span>{names}</span>
    </em>
  );
};

/**
 * ແຖວຜູ້ໃຊ້ ຍາວເຕັມໜ້າ — ຂອບຊ້າຍ + ຮູບ ສີຕາມປະເພດ (ຜູ້ດູແລລະບົບ = ມ່ວງ, ຫົວໜ້າສາຂາ = ຟ້າ, ຜູ້ໃຊ້ທົ່ວໄປ = ຂຽວ).
 * ລຽງ: ຊື່ / ປະເພດ | ເບີເຂົ້າລະບົບ + ພະນັກງານທີ່ຜູກ | ສິດ ເພີ່ມ / ແກ້ໄຂ / ລຶບ | ເມນູ + ສິດອະນຸມັດ | ເປີດ/ປິດ (ບັນຊີຕົນເອງປິດບໍ່ໄດ້) | ປຸ່ມຄຳສັ່ງ
 */
const UserRow = ({ user, menus, branches, isSelf, toggling, onToggle, onEdit, onPassword, onDelete }: {
  user: User;
  /** ທຸກເມນູ — ສະແດງເມນູທີ່ບັນຊີນີ້ໃຊ້ໄດ້ */
  menus: AccountMenu[] | null;
  /** ຊື່ສາຂາ ສຳລັບປ້າຍຂອບເຂດ — ບໍ່ມີ = ບໍ່ສະແດງປ້າຍ */
  branches?: BranchChoice[];
  isSelf: boolean;
  toggling: boolean;
  onToggle: (on: boolean) => void;
  onEdit: () => void;
  onPassword: () => void;
  onDelete: () => void;
}) => {
  const t = useT();
  const active = Number(user.status) === 1;
  // ຫົວໜ້າສາຂາເຫັນບັນຊີທີ່ໃຫຍ່ກວ່າຕົນ (ພະນັກງານສາຂາດຽວກັນ) ແຕ່ແກ້ບໍ່ໄດ້
  const manageable = user.can_manage !== false;
  const mayEdit = canEdit && manageable;
  const lockedTitle = manageable ? undefined : t(isSelf ? 'hrScopeSelfLocked' : 'hrScopeLocked');
  const type = userTypeOf(user.type_user);
  // ບັນຊີຂອງສາຂາເປີດໄດ້ສະເພາະເມນູທີ່ແຍກຕາມສາຂາແລ້ວ ("ທຸກເມນູ" ຂອງລາວ = ຊຸດນີ້)
  const branchMenus = menus?.filter((menu) => menu.menuId && menu.branchOk) ?? [];
  const access = user.branch_scope ? user.menu_access ?? branchMenus.map((menu) => menu.menuId!) : user.menu_access;
  const employee = user.employee;
  const employeeText = employee ? `${employee.emp_code} · ${fullName(employee)}` : '';
  const approvals = employee ? APP_APPROVALS.filter((a) => Number(user[a.key]) === 1).map((a) => t(a.label)).join(' · ') : '';

  return (
    <article className={`hr-user is-level-${type.value}${active ? '' : ' is-off'}`}>
      <div className="hr-user-id">
        <HrAvatar url={employee?.profile_url} name={user.user_name} size="lg" />
        <span className="hr-user-name">
          <b title={user.user_name}>{user.user_name}</b>
          <span>
            <em className="hr-user-type"><i className={`fa-solid ${type.icon}`} /> {t(type.label)}</em>
            {isSelf && <span className="hr-self">{t('hrYou')}</span>}
            {branches && <ScopeTag scope={user.branch_scope} choices={branches} />}
          </span>
        </span>
      </div>

      <dl className="hr-user-info">
        <div>
          <dt title={t('hrLoginPhone')}><i className="fa-solid fa-phone" /></dt>
          <dd><b>{user.phones}</b></dd>
        </div>
        <div>
          <dt title={t('hrLinkEmployee')}><i className="fa-solid fa-id-card" /></dt>
          <dd>
            {employee ? <b title={employeeText}>{employeeText}</b> : <b className="is-muted">{t('hrNoEmployee')}</b>}
            {employee?.department && <small>{employee.department.depart_name}</small>}
          </dd>
        </div>
      </dl>

      <div className="hr-user-perms" role="list" aria-label={t('hrPermissions')}>
        {PERMISSIONS.map((p) => {
          const on = Number(user[p.key]) === ALLOW;
          return (
            <span key={p.key} role="listitem" className={on ? 'is-on' : ''} title={`${t(p.label)}: ${t(on ? 'active' : 'inactive')}`}>
              <i className={`fa-solid ${on ? 'fa-check' : 'fa-xmark'}`} /> {t(p.label)}
            </span>
          );
        })}
      </div>

      <div className="hr-user-access">
        {/* ເມນູທີ່ໃຊ້ໄດ້ — ທຸກເມນູ ຫຼື ໄອຄອນສີຂອງແຕ່ລະເມນູ */}
        {!!menus?.length && <UserMenus access={access} menus={user.branch_scope ? branchMenus : menus} />}
        {/* ສິດອະນຸມັດຜ່ານແອັບ (ສະເພາະທີ່ໄດ້) */}
        {user.credit_approve_limit !== null && user.credit_approve_limit !== undefined && (
          <p className="hr-user-app" title={t('hrCreditLimitHint')}>
            <i className="fa-solid fa-scale-balanced" />
            <span>{t('hrCreditLimit')}: <b>≤ ₭ {formatNumber(Number(user.credit_approve_limit))}</b></span>
          </p>
        )}
        {Number(user.crm_director) === 1 && (
          <p className="hr-user-app" title={t('hrCrmDirectorHint')}>
            <i className="fa-solid fa-user-tie" />
            <span>CRM: <b>{t('hrCrmDirector')}</b></span>
          </p>
        )}
        {!!approvals && (
          <p className="hr-user-app" title={`${t('hrAppApprovals')}: ${approvals}`}>
            <i className="fa-solid fa-mobile-screen-button" />
            <span>{t('hrAppApprovals')}: <b>{approvals}</b></span>
          </p>
        )}
      </div>

      <div className={`hr-user-state${active ? ' is-on' : ''}`}>
        {isSelf ? (
          <><i className="hr-user-dot" /> {t('active')}</>
        ) : (
          <label title={lockedTitle ?? t(active ? 'statusTurnOff' : 'statusTurnOn')}>
            <Toggle size="sm" checked={active} loading={toggling} disabled={!mayEdit || toggling} onChange={onToggle} />
            {t(active ? 'active' : 'inactive')}
          </label>
        )}
      </div>

      <div className="hr-user-actions">
        <button type="button" disabled={!mayEdit} title={lockedTitle ?? t('edit')} onClick={onEdit}>
          <i className="fa-solid fa-pen" /> <span>{t('edit')}</span>
        </button>
        <button type="button" disabled={!isSelf && !mayEdit} title={(!isSelf && lockedTitle) || t('hrChangePassword')} onClick={onPassword}>
          <i className="fa-solid fa-key" /> <span>{t('hrChangePassword')}</span>
        </button>
        {!isSelf && (
          <button type="button" className="is-danger" disabled={!canDelete || !manageable} title={lockedTitle ?? t('delete')} aria-label={t('delete')} onClick={onDelete}>
            <i className="fa-solid fa-trash" />
          </button>
        )}
      </div>
    </article>
  );
};

/**
 * ຜູ້ໃຊ້ລະບົບ — ບັນຊີເຂົ້າລະບົບ (ເບີໂທ + ລະຫັດຜ່ານ), ປະເພດ, ພະນັກງານທີ່ຜູກ ແລະ ສິດ ເພີ່ມ/ແກ້/ລຶບ.
 * ເປີດ/ປິດບັນຊີຈາກແຖວ (ບັນຊີຕົນເອງປິດບໍ່ໄດ້), ປ່ຽນລະຫັດຜ່ານ, ລຶບ.
 * ກັ່ນຕາມປະເພດ: ຜູ້ດູແລລະບົບ / ຫົວໜ້າສາຂາ / ຜູ້ໃຊ້ທົ່ວໄປ; ຫົວໜ້າສາຂາເຫັນ ແລະ ສ້າງໄດ້ສະເພາະບັນຊີຂອງພະນັກງານໃນສາຂາຕົນເອງ
 */
const UserPage = () => {
  const t = useT();
  const { rows, loading, reload } = useHrList<User>('/user/fetch', 'post');
  const menus = useAllAccountMenus();
  const statusToggle = useStatusToggle('/user', reload);
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<User | null | undefined>(undefined);
  const [password, setPassword] = useState<User | null>(null);
  const me = selfId();
  /** ກັ່ນຕາມປະເພດຜູ້ໃຊ້ — null = ທັງໝົດ */
  const [typeFilter, setTypeFilter] = useState<number | null>(null);
  const limited = !!useMyBranches();
  const branchesOn = useHrFeatures().branches;
  const userTypes = useUserTypes();
  const branchChoices = useBranchChoices();

  const q = keyword.trim().toLowerCase();
  const shown = rows.filter((r) =>
    (!typeFilter || Number(r.type_user) === typeFilter) && (!q || `${r.user_name} ${r.phones} ${r.employee?.emp_code ?? ''} ${fullName(r.employee)}`.toLowerCase().includes(q)));

  const remove = (user: User) =>
    Notific.confirm(`${t('hrUserDeleteConfirm')} ${user.user_name}`, async () => {
      try {
        await deleteApi(`/user/${btoa(String(user.user_uuid))}`);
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
          { label: t('hrUsers'), value: rows.length },
          { label: t('active'), value: rows.filter((r) => Number(r.status) === 1).length, tone: 'green' },
        ]}
        keyword={keyword}
        onKeyword={setKeyword}
        addLabel={t('hrUserAdd')}
        onAdd={() => setEditing(null)}
        canAdd={canCreate}
      >
        {!limited && (
          <div className="acc-type-segment hr-user-tabs" role="tablist">
            {[{ value: null, label: 'all', icon: '' }, ...userTypes].map(({ value, label, icon }) => (
              <button key={label} type="button" role="tab" aria-selected={typeFilter === value} className={typeFilter === value ? 'is-active' : ''} onClick={() => setTypeFilter(value)}>
                {icon && <><i className={`fa-solid ${icon}`} /> </>}{t(label)} <em>{value ? rows.filter((r) => Number(r.type_user) === value).length : rows.length}</em>
              </button>
            ))}
          </div>
        )}
      </SettingToolbar>
      {limited && <p className="hr-app-hint hr-scope-note"><i className="fa-solid fa-code-branch" /> {t('hrScopePageNote')}</p>}

      <ListState loading={loading} empty={!shown.length} icon="fa-user-shield">
        <div className="hr-users">
          {shown.map((r) => {
            const isSelf = r.user_uuid === me;
            return (
              <UserRow key={r.user_uuid} user={r} menus={menus} branches={branchesOn ? branchChoices : undefined} isSelf={isSelf}
                toggling={statusToggle.busyId === r.user_uuid}
                onToggle={(on) => statusToggle.toggle(r.user_uuid, on)}
                onEdit={() => setEditing(r)}
                onPassword={() => setPassword(r)}
                onDelete={() => remove(r)}
              />
            );
          })}
        </div>
      </ListState>

      {editing !== undefined && <UserForm data={editing} me={rows.find((r) => r.user_uuid === me)} menus={menus} onClose={() => setEditing(undefined)} onSaved={reload} />}
      {password && <PasswordForm user={password} onClose={() => setPassword(null)} />}
    </div>
  );
};

export default UserPage;
