import { useState } from 'react';
import { deleteApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { refreshHrPending } from '../hrPending';
import AssetIssueForm from './AssetIssueForm';
import AssetReturnForm from './AssetReturnForm';
import AssetHandoverPrint from './AssetHandoverPrint';
import { RequestDecideModal } from './assetKit';
import { idOf, type AssetIssue, type AssetRequest, type AssetRow } from './assetApi';

type IssueDraft = { data?: AssetIssue | null; itemId?: number | null; employeeId?: number | null; request?: AssetRequest | null };

/**
 * ການກະທຳກັບການເບີກ (ໜ້າຕ່າງຊັບສິນ ແລະ ພາກຊັບສິນໃນໂປຣໄຟລ໌ພະນັກງານ ໃຊ້ຮ່ວມກັນ): ເບີກ / ແກ້ / ລຶບ, ຮັບຄືນ / ແກ້ / ຍົກເລີກ,
 * ອະນຸມັດຄຳຂໍ, ພິມໃບມອບ-ຮັບ (ບໍລິສັດເປີດ handover — ເປີດເອງຫຼັງເບີກ / ຮັບຄືນ)
 */
export const useAssetActions = ({ items, handover, reload }: { items: AssetRow[]; handover: boolean; reload: () => void }) => {
  const t = useT();
  const [issuing, setIssuing] = useState<IssueDraft | null>(null);
  const [returning, setReturning] = useState<AssetIssue | null>(null);
  const [deciding, setDeciding] = useState<{ item: AssetRequest; approve: boolean } | null>(null);
  const [printing, setPrinting] = useState<{ issues: AssetIssue[]; mode: 'issue' | 'return' } | null>(null);
  const done = () => {
    reload();
    refreshHrPending();
  };
  const confirmPut = (message: string, url: string) => Notific.confirm(message, async () => {
    try {
      await putApi(url, {});
      Notific.success('saveSuccessDone');
      done();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  return {
    issue: (draft: IssueDraft = {}) => setIssuing(draft),
    returnIssue: setReturning,
    decide: (item: AssetRequest, approve: boolean) => setDeciding({ item, approve }),
    print: (issues: AssetIssue[], mode: 'issue' | 'return' = 'issue') => setPrinting({ issues, mode }),
    undoReturn: (issue: AssetIssue) => confirmPut(`${t('astUndoConfirm')} ${issue.item?.name ?? ''}`, `/asset/issue/${idOf(issue._uuid)}/undo-return`),
    remove: (issue: AssetIssue) => Notific.confirm(`${t('astDeleteIssueConfirm')} ${issue.item?.name ?? ''} · ${issue.employee?.name ?? ''}`, async () => {
      try {
        await deleteApi(`/asset/issue/${idOf(issue._uuid)}`);
        Notific.success('deleteDataSuccess');
        done();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    }),
    modals: (
      <>
        {issuing && (
          <AssetIssueForm items={items} {...issuing} onClose={() => setIssuing(null)} onSaved={(saved) => {
            done();
            if (handover && saved && !issuing.data) setPrinting({ issues: [saved], mode: 'issue' });
          }} />
        )}
        {returning && (
          <AssetReturnForm issue={returning} onClose={() => setReturning(null)} onSaved={(saved) => {
            done();
            if (handover && saved && returning.status !== saved.status) setPrinting({ issues: [saved], mode: 'return' });
          }} />
        )}
        {deciding && <RequestDecideModal {...deciding} onClose={() => setDeciding(null)} onDone={done} />}
        {printing && <AssetHandoverPrint {...printing} onClose={() => setPrinting(null)} />}
      </>
    ),
  };
};
