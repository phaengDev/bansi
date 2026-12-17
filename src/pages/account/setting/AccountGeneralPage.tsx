import { Fragment, useEffect, useState } from 'react';
import { Button, Form, Input, Loader, NumberInput, SelectPicker, Textarea, Toggle } from 'rsuite';
import moment from 'moment';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { ChoiceTiles, FormStep } from './settingKit';
import { runSave } from './settingApi';
import { postApi } from '../../../utils/configApi';
import { ACCOUNT_POPUP_STYLE, accountOption, renderAccountOption } from '../ledger/accountOption';
import type { TreasuryAccount } from '../ledger/TreasuryAccountForm';
import {
  COMPLIANCE_FEATURES, FULL_MODE, SIMPLE_MODE, refreshAccountSetting, saveAccountSetting, useAccountSetting, useAccountSettingLoaded,
  type AccountSetting, type AccountingMode, type FeatureKey,
} from '../accountSettings';

/** ສິ່ງທີ່ມີໃນແຕ່ລະຮູບແບບ — ສະແດງໃຕ້ປຸ່ມເລືອກ ໃຫ້ເຫັນຄວາມຕ່າງກ່ອນປ່ຽນ */
const MODE_ITEMS: Record<AccountingMode, { on: string[]; off: string[] }> = {
  1: {
    on: ['acgModeItemBooks', 'acgModeItemArAp', 'acgModeItemReports', 'acgModeItemPayroll'],
    off: ['acgModeItemTax', 'acgModeItemLegal'],
  },
  2: {
    on: ['acgModeItemBooks', 'acgModeItemArAp', 'acgModeItemReports', 'acgModeItemTax', 'acgModeItemLegal', 'acgModeItemPayrollTax'],
    off: [],
  },
};

/** ຟັງຊັນທີ່ເປີດ/ປິດໄດ້ — ບໍລິສັດທີ່ບໍ່ໃຊ້ ປິດໄວ້ ເມນູ/ໜ້າຂອງມັນຈະບໍ່ຂຶ້ນ */
const FEATURES: { key: FeatureKey; icon: string; title: string; hint: string }[] = [
  { key: 'use_vat', icon: 'fa-receipt', title: 'acgVat', hint: 'acgVatHint' },
  { key: 'use_fixed_assets', icon: 'fa-building', title: 'acgFixedAssets', hint: 'acgFixedAssetsHint' },
  { key: 'use_bank_reconciliation', icon: 'fa-scale-unbalanced-flip', title: 'acgBankRec', hint: 'acgBankRecHint' },
  { key: 'use_credit', icon: 'fa-handshake', title: 'acgCredit', hint: 'acgCreditHint' },
  { key: 'use_withholding', icon: 'fa-hand-holding-dollar', title: 'acgWithholding', hint: 'acgWithholdingHint' },
  { key: 'use_fx_revaluation', icon: 'fa-arrow-right-arrow-left', title: 'acgFxReval', hint: 'acgFxRevalHint' },
];

/** ນະໂຍບາຍບັນຊີຕົວຢ່າງ — ກົດປຸ່ມແລ້ວເຕີມໃສ່ຊ່ອງ ໃຫ້ແກ້ຕໍ່ໄດ້ */
export const POLICY_TEMPLATE_KEY = 'acgPolicyTemplate';

const Field = ({ label, children, hint, wide }: { label: string; children: React.ReactNode; hint?: string; wide?: boolean }) => (
  <div className={`rs-form-group${wide ? ' is-wide' : ''}`}>
    <label className="form-label">{label}</label>
    {children}
    {hint && <small className="pay-field-hint">{hint}</small>}
  </div>
);

/**
 * ຕັ້ງຄ່າທົ່ວໄປຂອງບັນຊີ — ຂໍ້ມູນຫົວ/ຜູ້ເຊັນງົບການເງິນ (ກົດໝາຍບັນຊີ ມາດຕາ 20), ຮູບແບບຕົວເລກ (ມາດຕາ 7),
 * ຟັງຊັນທີ່ບໍລິສັດໃຊ້, ອັດຕາອາກອນກຳໄລ ແລະ ນະໂຍບາຍບັນຊີ (ບົດອະທິບາຍງົບການເງິນ)
 */
const AccountGeneralPage = () => {
  const t = useT();
  const loaded = useAccountSettingLoaded();
  const current = useAccountSetting();
  const [values, setValues] = useState<AccountSetting | null>(null);
  const [saving, setSaving] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<TreasuryAccount[]>([]);

  useEffect(() => {
    refreshAccountSetting();
    // ບັນຊີທະນາຄານທີ່ພິມໃສ່ໃບເກັບເງິນ (ສະເພາະທີ່ໃຊ້ງານ)
    postApi('/treasury-account/fetch', {})
      .then((res) => setBankAccounts((res.data?.data ?? []).filter((a: TreasuryAccount) => Number(a.status) === 1)))
      .catch(() => setBankAccounts([]));
  }, []);
  useEffect(() => {
    if (loaded && !values) setValues(current);
  }, [loaded, current, values]);

  if (!values) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;

  const renderAccount = renderAccountOption(t('treasuryNoBank'));
  const set = <K extends keyof AccountSetting>(key: K, value: AccountSetting[K]) => setValues({ ...values, [key]: value });
  const on = (key: FeatureKey) => Number(values[key]) === 1;
  const full = Number(values.accounting_mode) !== SIMPLE_MODE;
  // ແບບທຳມະດາ: ຟັງຊັນອາກອນ/ມາດຕະຖານ ບໍ່ສະແດງ (ຄ່າທີ່ຕັ້ງໄວ້ຍັງເກັບຢູ່ — ປ່ຽນກັບກໍ່ໃຊ້ຄືເກົ່າ)
  const features = FEATURES.filter((f) => full || !COMPLIANCE_FEATURES.includes(f.key));
  let step = 1;
  const nextNo = () => ++step;
  const mode = MODE_ITEMS[full ? FULL_MODE : SIMPLE_MODE];
  const dirty = JSON.stringify(values) !== JSON.stringify(current);

  const submit = () =>
    runSave(async () => {
      // ເລກອາກອນແກ້ຢູ່ ຂໍ້ມູນບໍລິສັດ — ບໍ່ສົ່ງຄືນ (ຄ່າເກົ່າໃນໜ້ານີ້ຈະທັບເລກໃໝ່)
      const { lock_date: _lock, tax_id: _tin, ...patch } = values;
      await saveAccountSetting(patch);
      if (values.number_format !== current.number_format) Notific.warning('acgNumberReopen');
    }, setSaving);

  return (
    <div className="acs-page hr-company pay-settings">
      <Form fluid className="acc-book-main">
        {/* ຮູບແບບການໃຊ້ງານ — ແບບທຳມະດາ ເກັບຂໍ້ມູນພາຍໃນ (ບໍ່ມີອາກອນ), ແບບຄົບ ຕາມກົດໝາຍບັນຊີ ແລະ ອາກອນ */}
        <FormStep no={1} done title={t('acgMode')} hint={t('acgModeHint')}>
          <ChoiceTiles<AccountingMode>
            className="is-wide acg-mode-tiles"
            label={t('acgMode')}
            value={full ? FULL_MODE : SIMPLE_MODE}
            disabled={!canEdit}
            onChange={(v) => set('accounting_mode', v)}
            options={[
              { value: SIMPLE_MODE, label: t('acgModeSimple'), hint: t('acgModeSimpleHint'), icon: 'fa-book' },
              { value: FULL_MODE, label: t('acgModeFull'), hint: t('acgModeFullHint'), icon: 'fa-scale-balanced' },
            ]}
          />
          <div className="is-wide acg-mode-detail">
            <ul>
              {mode.on.map((k) => <li key={k} className="is-on"><i className="fa-solid fa-circle-check" /> {t(k)}</li>)}
              {mode.off.map((k) => <li key={k} className="is-off"><i className="fa-solid fa-circle-minus" /> {t(k)}</li>)}
            </ul>
            <small>
              <i className="fa-solid fa-circle-info" /> {t(full ? 'acgModeFullNote' : 'acgModeSimpleNote')}
            </small>
          </div>
        </FormStep>

        <div className="pay-settings-grid">
          <div className="pay-settings-col">
            {full && (
            <FormStep no={nextNo()} done={!!(values.chief_accountant && values.director)} title={t('acgSigners')} hint={t('acgSignersHint')}>
              <Field label={t('acgChiefAccountant')}>
                <Input value={values.chief_accountant ?? ''} onChange={(v) => set('chief_accountant', v)} disabled={!canEdit} />
              </Field>
              <Field label={t('acgDirector')}>
                <Input value={values.director ?? ''} onChange={(v) => set('director', v)} disabled={!canEdit} />
              </Field>
            </FormStep>
            )}

            <FormStep no={nextNo()} done title={t('acgNumberFormat')} hint={t('acgNumberFormatHint')}>
              <ChoiceTiles<1 | 2>
                className="is-wide"
                label={t('acgNumberFormat')}
                value={values.number_format}
                disabled={!canEdit}
                onChange={(v) => set('number_format', v)}
                options={[
                  { value: 1, label: '1,250,000.50', hint: t('acgNumberComma'), icon: 'fa-scale-balanced' },
                  { value: 2, label: '1.250.000,50', hint: t('acgNumberDot'), icon: 'fa-clock-rotate-left' },
                ]}
              />
            </FormStep>

            {full && (
            <FormStep no={nextNo()} done={!!values.invoice_license} title={t('acgInvoice')} hint={t('acgInvoiceHint')}>
              <Field label={t('ivpLicense')} hint={t('acgInvoiceLicenseHint')} wide>
                <Input value={values.invoice_license ?? ''} onChange={(v) => set('invoice_license', v)} disabled={!canEdit} placeholder="2026/XXXX, 01/02/2026" />
              </Field>
              <Field label={t('acgInvoiceBank')} hint={t('acgInvoiceBankHint')} wide>
                <SelectPicker block data={bankAccounts.map((a) => accountOption(a))} value={values.invoice_account_id}
                  onChange={(v) => set('invoice_account_id', (v as number | null) ?? null)} disabled={!canEdit}
                  renderOption={renderAccount} renderValue={renderAccount} popupStyle={ACCOUNT_POPUP_STYLE}
                  placeholder={t('acgInvoiceBankNone')} popupClassName="acc-book-menu"
                />
              </Field>
              <ChoiceTiles<1 | 2>
                className="is-wide"
                label={t('acgInvoiceCopies')}
                value={Number(values.invoice_copies) === 1 ? 1 : 2}
                disabled={!canEdit}
                onChange={(v) => set('invoice_copies', v)}
                options={[
                  { value: 1, label: t('acgInvoiceCopy1'), hint: t('ivpCopyBuyer'), icon: 'fa-file' },
                  { value: 2, label: t('acgInvoiceCopy2'), hint: `${t('ivpCopyBuyer')} + ${t('ivpCopySeller')}`, icon: 'fa-copy' },
                ]}
              />
            </FormStep>
            )}

            {full && (
            <FormStep no={nextNo()} done title={t('acgProfitTax')} hint={t('acgProfitTaxHint')}>
              <Field label={t('acgProfitTaxRate')}>
                <NumberInput value={Number(values.profit_tax_rate)} onChange={(v) => set('profit_tax_rate', Number(v) || 0)}
                  postfix="%" min={0} max={100} step={0.5} disabled={!canEdit}
                />
              </Field>
            </FormStep>
            )}
          </div>

          <div className="pay-settings-col">
            <FormStep no={nextNo()} done title={t('acgFeatures')} hint={t('acgFeaturesHint')}>
              {features.map((f) => (
                <Fragment key={f.key}>
                  <label className={`is-wide pay-policy-row${on(f.key) ? ' is-on' : ''}`}>
                    <Toggle checked={on(f.key)} onChange={(checked) => set(f.key, checked ? 1 : 0)} disabled={!canEdit} />
                    <span>
                      <b><i className={`fa-solid ${f.icon}`} /> {t(f.title)}</b>
                      <small>{t(f.hint)}</small>
                    </span>
                    <em>{t(on(f.key) ? 'acgOn' : 'acgOff')}</em>
                  </label>
                  {/* ສິນເຊື່ອເປີດ → ການຍົກເວັ້ນຄ່າປັບຕ້ອງມີຄົນທີສອງອະນຸມັດບໍ */}
                  {f.key === 'use_credit' && on('use_credit') && (
                    <label className={`is-wide pay-policy-row is-sub${Number(values.credit_waiver_approval) === 1 ? ' is-on' : ''}`}>
                      <Toggle checked={Number(values.credit_waiver_approval) === 1} onChange={(checked) => set('credit_waiver_approval', checked ? 1 : 0)} disabled={!canEdit} />
                      <span>
                        <b><i className="fa-solid fa-user-check" /> {t('acgWaiverApproval')}</b>
                        <small>{t('acgWaiverApprovalHint')}</small>
                      </span>
                      <em>{t(Number(values.credit_waiver_approval) === 1 ? 'acgOn' : 'acgOff')}</em>
                    </label>
                  )}
                </Fragment>
              ))}
            </FormStep>

            {full && (
            <FormStep no={nextNo()} done={!!values.policies} title={t('acgPolicies')} hint={t('acgPoliciesHint')}
              note={canEdit && (
                <button type="button" className="acc-rp-btn" onClick={() => set('policies', t(POLICY_TEMPLATE_KEY))}>
                  <i className="fa-solid fa-wand-magic-sparkles" /> {t('acgPolicyUseTemplate')}
                </button>
              )}
            >
              <Field label={t('acgPolicies')} wide>
                <Textarea rows={10} value={values.policies ?? ''} onChange={(v) => set('policies', v)} disabled={!canEdit}
                  placeholder={t(POLICY_TEMPLATE_KEY)}
                />
              </Field>
            </FormStep>
            )}
          </div>
        </div>

        <div className="hr-company-bar">
          <span>
            {values.lock_date
              ? <><i className="fa-solid fa-lock" /> {t('acgLockedThrough')} {moment(values.lock_date).format('DD/MM/YYYY')}</>
              : <><i className="fa-solid fa-circle-info" /> {t('acgSavedNote')}</>}
          </span>
          <span className="hr-company-actions">
            <Button appearance="default" className="hr-company-cancel" disabled={!dirty || saving} onClick={() => setValues(current)}>
              <i className="fa-solid fa-arrow-rotate-left" /> {t('cancel')}
            </Button>
            <Button appearance="primary" className="hr-company-save" loading={saving} disabled={!canEdit || !dirty} onClick={submit}>
              <i className="fa-solid fa-check" /> {t('save')}
            </Button>
          </span>
        </div>
      </Form>
    </div>
  );
};

export default AccountGeneralPage;
