import { useEffect, useState } from 'react';
import { Button, Loader, Modal } from 'rsuite';
import moment from 'moment';
import { getApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canDelete, canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { fullName } from '../hrApi';
import { HrAvatar } from '../hrKit';
import { periodLabel } from '../attendance/attendanceApi';
import { refreshAccountingPending } from '../../account/accountingPending';
import { useHrPays } from '../../account/accountMenus';
import { AdvanceProgress, AdvanceStatusPill, ConfirmRepaymentModal, useAdvanceMoney } from './advanceKit';
import { BY_CASH, REPAY_PENDING, advanceApi, type AdvanceRepayment, type SalaryAdvance } from './advanceApi';

/**
 * ລາຍລະອຽດເງິນເບີກ + ປະຫວັດການສົ່ງຄືນຂອງມັນ — ໃຊ້ຮ່ວມ HR ແລະ ບັນຊີ. handlesMoney = ໜ້ານີ້ຢືນຢັນ / ຍົກເລີກເງິນທີ່ເຂົ້າແລ້ວໄດ້
 * (ໜ້າຂອງບັນຊີ ຫຼື HR ຂອງບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ); ບໍ່ດັ່ງນັ້ນ ລຶບໄດ້ສະເພາະທີ່ຍັງລໍຖ້າບັນຊີ.
 * ສ່ວນທີ່ຫັກຈາກເງິນເດືອນ ຍົກເລີກຜ່ານໃບເງິນເດືອນ
 */
const AdvanceDetail = ({ id, initial, handlesMoney, onClose, onChanged }: {
  id: number;
  /** ແຖວທີ່ມີຢູ່ແລ້ວໃນລາຍການ — ສະແດງທັນທີ ລະຫວ່າງໂຫຼດປະຫວັດ */
  initial?: SalaryAdvance;
  handlesMoney: boolean;
  onClose: () => void;
  onChanged: () => void;
}) => {
  const t = useT();
  const hrPays = useHrPays();
  const [row, setRow] = useState<SalaryAdvance | null>(initial ?? null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState<AdvanceRepayment | null>(null);
  const [version, setVersion] = useState(0);
  const fx = useAdvanceMoney(row);

  useEffect(() => {
    getApi(`/advance/${btoa(String(id))}`)
      .then((res) => res.data?.data && setRow(res.data.data))
      .catch((error) => Notific.error(getErrorMessage(error)))
      .finally(() => setLoading(false));
  }, [id, version]);

  const removeRepayment = (repayment: AdvanceRepayment) => Notific.confirm(`${t('advRepaymentCancelConfirm')} ${fx.money(repayment.amount)}`, async () => {
    try {
      setRow(await advanceApi.deleteRepayment(repayment));
      Notific.success('saveSuccessDone');
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  const repayments = row?.repayments ?? [];

  return (
    <Modal open onClose={onClose} size="sm" className="acc-gl-ledger-modal adv-detail">
      <Modal.Header>
        <div className="acc-gl-ledger-head">
          <HrAvatar url={row?.employee?.profile_url} name={row?.employee?.first_name} />
          <span>
            <Modal.Title>{fullName(row?.employee) || '—'} {row && <AdvanceStatusPill status={row.status} />}</Modal.Title>
            <small>{[row?.number, row?.employee?.emp_code].filter(Boolean).join(' · ')}</small>
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        {row && (
          <>
            <AdvanceProgress row={row} />
            <dl className="adv-facts">
              <div><dt>{t('advMonthly')}</dt><dd>{fx.money(row.monthly_deduction)} · {row.installments} {t('advMonths')}</dd></div>
              <div><dt>{t('advStartPeriod')}</dt><dd>{periodLabel(row.start_period)}</dd></div>
              {row.pay_date && <div><dt>{t('payDate')}</dt><dd>{moment(row.pay_date).format('DD/MM/YYYY')}</dd></div>}
              <div className="is-wide"><dt>{t('advReason')}</dt><dd>{row.reason}</dd></div>
              {row.review_note && <div className="is-wide"><dt>{t('leaveReviewNote')}</dt><dd>{row.review_note}</dd></div>}
            </dl>
          </>
        )}
        <h6 className="adv-heading"><i className="fa-solid fa-clock-rotate-left" /> {t('advRepayHistory')}</h6>
        {loading ? <Loader size="sm" content={t('loadingDots')} /> : !repayments.length ? (
          <p className="acc-arap-empty">{t('advNoRepayments')}</p>
        ) : (
          <ul className="adv-repayments">
            {repayments.map((r) => {
              const cash = r.kind === BY_CASH;
              const pending = r.status === REPAY_PENDING;
              return (
                <li key={r._uuid} className={pending ? 'is-pending' : ''}>
                  <i className={`fa-solid ${pending ? 'fa-hourglass-half' : cash ? 'fa-money-bill-wave' : 'fa-money-check-dollar'}`} />
                  <span>
                    <b>{cash ? t('advByCash') : `${t('advByPayroll')} ${r.period ? periodLabel(r.period) : ''}`}{pending && <> · <span className="adv-pending">{t(hrPays ? 'advRepayWaitingHr' : 'advRepayWaiting')}</span></>}</b>
                    <small>{moment(r.repay_date).format('DD/MM/YYYY')}{r.note ? ` · ${r.note}` : ''}</small>
                  </span>
                  <em>{fx.money(r.amount)}</em>
                  {pending && handlesMoney && canEdit && (
                    <button type="button" className="acc-gl-act" title={t('advConfirmRepay')} aria-label={t('advConfirmRepay')} onClick={() => setConfirming(r)}>
                      <i className="fa-solid fa-check" />
                    </button>
                  )}
                  {cash && canDelete && (pending || handlesMoney) && (
                    <button type="button" className="acc-gl-act is-danger" title={t('delete')} aria-label={t('delete')} onClick={() => removeRepayment(r)}>
                      <i className="fa-solid fa-xmark" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
      </Modal.Footer>
      {confirming && row && (
        <ConfirmRepaymentModal repayment={{ ...confirming, number: row.number }} who={fullName(row.employee)} currency={row} onClose={() => setConfirming(null)}
          onSaved={() => {
            setVersion((v) => v + 1);
            refreshAccountingPending();
            onChanged();
          }}
        />
      )}
    </Modal>
  );
};

export default AdvanceDetail;
