import { useEffect, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { getApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { AP_WAITING, day, rangeText, type TeamRound } from '../hr/appraisal/appraisalApi';
import { AppraisalStatus, GradeBadge, PersonCell } from '../hr/appraisal/appraisalKit';
import AppraisalSheet from '../hr/appraisal/AppraisalSheet';

/**
 * ປະເມີນລູກທີມ (ທີມຂອງຂ້ອຍ) — ຮອບທີ່ເປີດຢູ່ ແລະ ລູກທີມທີ່ຂ້ອຍເປັນຜູ້ປະເມີນ; ກົດ = ແຜ່ນປະເມີນ (AI ວິເຄາະ, ໃຫ້ຄະແນນ, ສົ່ງໃຫ້ HR).
 * ຄືກັບ app ຂອງຫົວໜ້າ (/appraisal/me/team)
 */
const MyAppraisals = () => {
  const t = useT();
  const [rounds, setRounds] = useState<TeamRound[] | null>(null);
  const [aiOn, setAiOn] = useState(false);
  const [opening, setOpening] = useState<number | null>(null);

  const load = async () => {
    try {
      const res = await getApi('/appraisal/me/team');
      setRounds(res.data.data);
      setAiOn(!!res.data.ai);
    } catch (error) {
      setRounds([]);
      Notific.error(getErrorMessage(error));
    }
  };
  useEffect(() => {
    load();
  }, []);

  if (!rounds) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  if (!rounds.length) {
    return <div className="acc-class-empty"><i className="fa-solid fa-ranking-star" /><p>{t('aprTeamEmpty')}</p></div>;
  }
  const today = moment().format('YYYY-MM-DD');
  return (
    <div className="apr-team">
      {rounds.map((round) => {
        const waiting = round.people.filter((p) => p.status === AP_WAITING).length;
        const late = !!round.due_date && round.due_date < today && waiting > 0;
        return (
          <section key={round._uuid} className="apr-team-round">
            <header>
              <span>
                <b>{round.name}</b>
                <small>{rangeText(round.start_date, round.end_date)}</small>
              </span>
              {round.due_date && (
                <em className={late ? 'is-late' : ''}><i className="fa-regular fa-flag" /> {t('aprDueDate')} {day(round.due_date)}</em>
              )}
              <em>{waiting ? `${waiting} ${t('aprTeamWaiting')}` : t('aprTeamAllSent')}</em>
            </header>
            <div className="apr-table">
              {round.people.map((r) => (
                <button key={r._uuid} type="button" className={`apr-tr is-team is-s${r.status}`} onClick={() => setOpening(r._uuid)}>
                  <PersonCell person={r.employee} sub={`${r.employee?.emp_code ?? ''}${r.employee?.position ? ` · ${r.employee.position}` : ''}`} />
                  <span className="apr-state">
                    <AppraisalStatus status={r.status} />
                    {r.return_note && r.status === AP_WAITING && <i className="fa-solid fa-rotate-left apr-return-dot" title={r.return_note} />}
                  </span>
                  <span className="apr-score-cell">
                    <GradeBadge grade={r.grade} size="sm" />
                    <b>{r.total ?? '—'}</b>
                  </span>
                  <span className="apr-open">
                    {r.status === AP_WAITING ? <span className="acc-rp-btn is-primary"><i className="fa-solid fa-pen" /> {t('aprDoAppraise')}</span> : <i className="fa-solid fa-chevron-right" />}
                  </span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {opening && <AppraisalSheet id={opening} mode="team" aiOn={aiOn} onClose={() => setOpening(null)} onChanged={load} />}
    </div>
  );
};

export default MyAppraisals;
