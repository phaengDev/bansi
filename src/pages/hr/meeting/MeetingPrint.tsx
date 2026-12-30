import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import OfficialPaper, { PaperFoot, PaperSign } from '../../../components/Elements/OfficialPaper';
import { personName } from '../appraisal/appraisalApi';
import { ATTENDANCES, MINUTES_APPROVED, NOTE_RESOLUTION, day, kindOfMeeting, placeText, type MeetingDetail, type MeetingNote } from './meetingApi';
import { attendanceCounts } from './meetingKit';

/** ເລກທີບົດບັນທຶກ — MT-000123 */
export const meetingNo = (id: number) => `MT-${String(id).padStart(6, '0')}`;

/**
 * ບົດບັນທຶກກອງປະຊຸມ (ເຈ້ຍ A4) — ຫົວປະເທດ, ບໍລິສັດ + ເລກທີ, ຂໍ້ມູນນັດ, ຜູ້ເຂົ້າຮ່ວມ + ການເຂົ້າ, ເນື້ອໃນຕາມວາລະ (ຄວາມຄິດເຫັນ, ມະຕິ + ຄະແນນສຽງ),
 * ວຽກທີ່ມອບໝາຍ, ສະຫຼຸບ ແລະ ບ່ອນເຊັນ ເລຂາ / ປະທານ. ຍັງບໍ່ອະນຸມັດ = ມີຄຳວ່າ "ສະບັບຮ່າງ"
 */
const MeetingPrint = ({ meeting: d, onClose }: { meeting: MeetingDetail; onClose: () => void }) => {
  const t = useT();
  const counts = attendanceCounts(d);
  const approved = d.minutes_status === MINUTES_APPROVED;

  const noteText = (n: MeetingNote) => {
    const votes = n.kind === NOTE_RESOLUTION && [n.vote_yes, n.vote_no, n.vote_abstain].some((v) => v !== null)
      ? ` (${t('mtgVoteYes')} ${n.vote_yes ?? 0}, ${t('mtgVoteNo')} ${n.vote_no ?? 0}, ${t('mtgVoteAbstain')} ${n.vote_abstain ?? 0})` : '';
    return `${n.body}${votes}`;
  };
  const block = (agenda: number | null) => {
    const notes = d.notes.filter((n) => (n.agenda_id ?? null) === agenda);
    const opinions = notes.filter((n) => n.kind !== NOTE_RESOLUTION);
    const resolutions = notes.filter((n) => n.kind === NOTE_RESOLUTION);
    return (
      <>
        {!!opinions.length && <ul>{opinions.map((n) => <li key={n._uuid}><b>{n.by_name ?? '—'}:</b> {noteText(n)}</li>)}</ul>}
        {resolutions.map((n) => <p key={n._uuid} className="is-resolution"><b>{t('mtgResolution')}:</b> {noteText(n)}{n.by_name ? ` — ${t('mtgProposedBy')} ${n.by_name}` : ''}</p>)}
      </>
    );
  };
  const hasGeneral = d.notes.some((n) => !n.agenda_id);

  const actionsPart = !!d.actions.length && (
    <>
      <h3>III. {t('mtgActions')}</h3>
      <table>
        <thead><tr><th>{t('mtgNo')}</th><th>{t('taskName')}</th><th>{t('taskAssignees')}</th><th>{t('taskDue')}</th></tr></thead>
        <tbody>
          {d.actions.map((a, i) => (
            <tr key={a._uuid}>
              <td>{i + 1}</td>
              <td>{a.title}</td>
              <td>{a.assignees.map(personName).join(', ')}</td>
              <td>{a.due_date ? day(a.due_date) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );

  return (
    <OfficialPaper title={t('mtgPaperTitle')} subtitle={d.title} tag={!approved && t('mtgDraft')} number={meetingNo(d._uuid)} date={d.meeting_date} onClose={onClose}>
      <dl className="doc-paper-facts">
        <div><dt>{t('mtgKind')}</dt><dd>{t(kindOfMeeting(d.kind).label)}</dd></div>
        <div><dt>{t('mtgTimeWord')}</dt><dd>{d.actual_start && d.actual_end ? `${d.actual_start} – ${d.actual_end}` : `${d.start_time} – ${d.end_time}`}, {day(d.meeting_date)}{d.actual_start && d.actual_end ? ` (${t('mtgPlannedTime')} ${d.start_time}–${d.end_time})` : ''}</dd></div>
        <div><dt>{t('mtgPlace')}</dt><dd>{placeText(d, t)}</dd></div>
        <div><dt>{t('mtgChair')}</dt><dd>{personName(d.chair)}</dd></div>
        <div><dt>{t('mtgSecretary')}</dt><dd>{d.secretary ? personName(d.secretary) : '—'}</dd></div>
        <div className="is-full"><dt>{t('mtgAttendance')}</dt><dd>{t('mtgAttended')} {counts.came}/{counts.total} · {t('mtgAttendLate')} {counts.late} · {t('mtgAttendAbsent')} {counts.absent} · {t('mtgAttendLeave')} {counts.leave}</dd></div>
      </dl>

      <h3>I. {t('mtgParticipants')}</h3>
      <table>
        <thead><tr><th>{t('mtgNo')}</th><th>{t('mtgFullName')}</th><th>{t('mtgPositionOrg')}</th><th>{t('mtgAttendance')}</th></tr></thead>
        <tbody>
          {d.people.map((p, i) => (
            <tr key={p.employee_id}>
              <td>{i + 1}</td>
              <td>{personName(p)}{p.employee_id === d.chair_id ? ` (${t('mtgChair')})` : p.employee_id === d.secretary_id ? ` (${t('mtgSecretary')})` : ''}{p.substitute_for ? ` (${t('mtgInsteadOf')} ${p.substitute_for})` : ''}</td>
              <td>{[p.position, p.department].filter(Boolean).join(' · ') || '—'}</td>
              <td>{p.attendance ? t(ATTENDANCES.find((a) => a.value === p.attendance)!.label) : '—'}{p.check_in ? ` ${p.check_in}` : ''}</td>
            </tr>
          ))}
          {d.guests.map((g, i) => (
            <tr key={`g${g._uuid}`}>
              <td>{d.people.length + i + 1}</td>
              <td>{g.name} ({t('mtgGuest')})</td>
              <td>{g.organization || '—'}</td>
              <td>{g.attended === null ? '—' : t(g.attended ? 'mtgCame' : 'mtgNotCame')}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>II. {t('mtgContent')}</h3>
      <ol className="mtg-paper-agenda">
        {d.agenda.map((a) => (
          <li key={a._uuid}>
            <b>{a.title}</b>{a.presenter_name && <small> — {t('mtgPresenter')}: {a.presenter_name}</small>}
            {a.notes && <p>{a.notes}</p>}
            {block(a._uuid)}
          </li>
        ))}
        {hasGeneral && <li><b>{t('mtgGeneral')}</b>{block(null)}</li>}
      </ol>

      {d.summary && actionsPart}
      {/* ບ່ອນເຊັນຢູ່ໜ້າດຽວກັບພາກສຸດທ້າຍສະເໝີ — ບໍ່ໃຫ້ລາຍເຊັນຢູ່ໂດດໆໃນເຈ້ຍເປົ່າ */}
      <div className="doc-paper-end">
        {!d.summary && actionsPart}
        {d.summary && (
          <>
            <h3>{d.actions.length ? 'IV' : 'III'}. {t('mtgSummary')}</h3>
            <p className="mtg-paper-summary">{d.summary}</p>
          </>
        )}
        <div className="doc-paper-signs">
          <PaperSign label="mtgSecretary" name={d.secretary && personName(d.secretary)} />
          <PaperSign label="mtgChairSign" name={personName(d.chair)} />
        </div>
        <PaperFoot note={approved && `${t('mtgApprovedBy')} ${d.approved_by} · ${moment(d.approved_at).format('DD/MM/YYYY HH:mm')}`} />
      </div>
    </OfficialPaper>
  );
};

export default MeetingPrint;
