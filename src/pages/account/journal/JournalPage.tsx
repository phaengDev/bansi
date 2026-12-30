import { useMemo, useState, type ReactNode } from 'react';
import AppPage from '../../../components/Elements/AppPage';
import { useT } from '../../../context/LanguageContext';
import { JOURNAL_MENU, toRailNav } from '../config/SidebarPopup';
import IncomePage from './IncomePage';
import ExpensePage from './ExpensePage';
import EntryReport from './EntryReport';
import GeneralJournalPage from '../gl/GeneralJournalPage';
import JournalOverview from './JournalOverview';
import RecurringExpensePage from './RecurringExpensePage';
import SalaryPayPage from './SalaryPayPage';
import AdvancePayPage from './AdvancePayPage';
import BudgetPayPage from './BudgetPayPage';
import { useRailKey } from '../windowMemory';
import { planHas, useCompanyPlan } from '../companyPlan';
import { useAccountingPending } from '../accountingPending';

/**
 * ໜ້າຕ່າງ ບັນທຶກບັນຊີປະຈຳວັນ — ແຖບເມນູຊ້າຍ (ພາບລວມ / ລາຍຮັບ / ລາຍຈ່າຍ …) ປ່ຽນເນື້ອຫາຢູ່ໃນໜ້າຕ່າງເລີຍ ແບບດຽວກັບ ຕັ້ງຄ່າບັນຊີ.
 * ເພີ່ມໜ້າ = ເພີ່ມແຖວໃນ PAGES; key ທີ່ຍັງບໍ່ມີຂຶ້ນ "ກຳລັງພັດທະນາ". ພາບລວມ ແລະ ລາຍຮັບ/ລາຍຈ່າຍ ສ້າງໃນ component
 * (ປຸ່ມ "+ ບັນທຶກ" ຂອງພາບລວມ ເປີດໜ້ານັ້ນພ້ອມຟອມໃໝ່)
 */
const PAGES: Record<string, ReactNode> = {
  incomeReport: <EntryReport key="income" kind="income" />,
  expenseReport: <EntryReport key="expense" kind="expense" />,
  generalEntry: <GeneralJournalPage key="manual" manualOnly />,
  journalBook: <GeneralJournalPage key="book" />,
  recurring: <RecurringExpensePage />,
  salaryPay: <SalaryPayPage />,
  advancePay: <AdvancePayPage />,
  budgetPay: <BudgetPayPage />,
};
const WITHOUT_HR = JOURNAL_MENU.filter(({ group }) => group !== 'journalGroupHr');

const JournalPage = () => {
  const t = useT();
  const menu = planHas(useCompanyPlan(), 'hr') ? JOURNAL_MENU : WITHOUT_HR;
  const [activeKey, setActiveKey] = useRailKey('journal', menu);
  const waiting = useAccountingPending()?.counts;
  /** > 0 = ເປີດໜ້າລາຍຮັບ/ລາຍຈ່າຍ ພ້ອມຟອມໃໝ່ (ຄ່າໃໝ່ທຸກຄັ້ງ ໃຫ້ໜ້າສ້າງໃໝ່) */
  const [createNonce, setCreateNonce] = useState(0);
  // ຕົວເລກສີແດງ = ວຽກທີ່ HR ສົ່ງມາ ລໍຖ້າບັນຊີ
  const railNav = useMemo(() => toRailNav(menu, t).map((item) => ({
    ...item,
    badge: item.key === 'salaryPay' ? waiting?.payrolls : item.key === 'advancePay' ? (waiting?.advances ?? 0) + (waiting?.repayments ?? 0)
      : item.key === 'budgetPay' ? (waiting?.budgets ?? 0) + (waiting?.budget_settles ?? 0) : undefined,
  })), [menu, t, waiting]);
  const active = railNav.find((item) => item.key === activeKey);
  const select = (key: string) => {
    setActiveKey(key);
    setCreateNonce(0);
  };
  const navigate = (key: 'income' | 'expense', create = false) => {
    setActiveKey(key);
    setCreateNonce(create ? Date.now() : 0);
  };
  const page = activeKey === 'overview' ? <JournalOverview onNavigate={navigate} />
    : activeKey === 'income' ? <IncomePage key={createNonce} startNew={createNonce > 0} />
      : activeKey === 'expense' ? <ExpensePage key={createNonce} startNew={createNonce > 0} />
        : PAGES[activeKey];

  return (
    <AppPage
      title={active?.label ?? t('accountAppJournal')}
      subtitle={t('accountAppJournal')}
      showHeader={false}
      railNav={railNav}
      railActiveKey={activeKey}
      onRailSelect={select}
    >
      {page ?? (
        <div className="life-app-form-card text-center">
          <div className="life-app-form-card-heading justify-content-center border-0 pb-0">
            <span><i className={active?.icon ?? 'fa-solid fa-screwdriver-wrench'} aria-hidden="true" /></span>
            <div className="text-start">
              <h3>{active?.label}</h3>
              <small>{t('lifeSettingsComingSoon')}</small>
            </div>
          </div>
        </div>
      )}
    </AppPage>
  );
};

export default JournalPage;
