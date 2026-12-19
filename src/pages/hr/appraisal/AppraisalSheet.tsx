import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Loader, Modal } from 'rsuite';
import { getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { useT } from '../../../context/LanguageContext';
import { ReasonModal } from '../../account/setting/settingKit';
import { HrAvatar } from '../hrKit';
import { AP_CONFIRMED, day, gradeOf, isExcluded, missingOf, personName, rangeText, totalOf, type AppraisalDetail } from './appraisalApi';
import { AiPanel, AppraisalStatus, ExcludeModal, ExcludedPill, GradeBadge, MetricsPanel, ScoreRow, restoreAppraisal } from './appraisalKit';

type Draft = Record<number, { score: number | null; note: string }>;
const draftOf = (d: AppraisalDetail): Draft =>
  Object.fromEntries(d.criteria.map((c) => {
    const s = d.scores.find((x) => x.criterion_id === c.id);
    return [c.id, { score: s?.score ?? null, note: s?.note ?? '' }];
  }));

/**
 * ແຜ່ນປະເມີນ 1 ຄົນ — ຊ້າຍ: ຕົວເລກຈາກລະບົບ; ຂວາ: ບົດວິເຄາະ AI + ໃຫ້ຄະແນນລາຍເກນ + ຄຳເຫັນ.
 * mode hr = ໜ້າຕ່າງປະເມີນຜົນງານ (/appraisal/:id — ຢືນຢັນ / ສົ່ງຄືນ / ຍົກເລີກການຢືນຢັນ); team = ຫົວໜ້າ (/appraisal/me/team/:id — ສົ່ງໃຫ້ HR).
 * ປຸ່ມທີ່ກົດໄດ້ມາຈາກ API (can.*)
 */
const AppraisalSheet = ({ id, mode, aiOn, onClose, onChanged }: {
  id: number;
  mode: 'hr' | 'team';
  aiOn: boolean;
  onClose: () => void;
  onChanged: () => void;
}) => {
  const t = useT();
  const base = mode === 'hr' ? `/appraisal/${btoa(String(id))}` : `/appraisal/me/team/${btoa(String(id))}`;
  const [data, setData] = useState<AppraisalDetail | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [reviewerComment, setReviewerComment] = useState('');
  const [hrComment, setHrComment] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<'' | 'save' | 'submit' | 'confirm' | 'unconfirm'>('');
  const [analyzing, setAnalyzing] = useState(false);
  const [returning, setReturning] = useState(false);
  const [excluding, setExcluding] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const apply = (d: AppraisalDetail, keepDraft = false) => {
    setData(d);
    if (keepDraft) return;
    setDraft(draftOf(d));
    setReviewerComment(d.reviewer_comment ?? '');
    setHrComment(d.hr_comment ?? '');
    setDirty(false);
  };

  useEffect(() => {
    getApi(base)
      .then((res) => apply(res.data.data))
      .catch((error) => {
        Notific.error(getErrorMessage(error));
        onClose();
      });
  }, [base]); // eslint-disable-line react-hooks/exhaustive-deps

  const scores = useMemo(() => Object.fromEntries(Object.entries(draft).map(([k, v]) => [Number(k), v.score])), [draft]);
  const total = data ? totalOf(data.criteria, scores) : null;
  const grade = total === null ? null : gradeOf(total).grade;
  const aiById = useMemo(() => new Map((data?.ai?.criteria ?? []).map((c) => [c.criterion_id, c])), [data]);
  const editable = !!data?.can.edit;
  // HR ຢືນຢັນໄດ້ສະເໝີ (ກ່ອນຢືນຢັນ ແກ້ຄະແນນໄດ້); ຄົນທີ່ບໍ່ມີຫົວໜ້າ HR ຂຽນຄຳເຫັນແທນຫົວໜ້າ
  const writesReviewer = mode === 'team' || (mode === 'hr' && editable && !data?.reviewer);

  const setScore = (cid: number, score: number | null) => {
    setDraft((d) => ({ ...d, [cid]: { ...d[cid], score } }));
    setDirty(true);
  };
  const setNote = (cid: number, note: string) => {
    setDraft((d) => ({ ...d, [cid]: { ...d[cid], note } }));
    setDirty(true);
  };
  /** ໃຊ້ຄະແນນທີ່ແນະນຳ (AI ກ່ອນ, ບໍ່ມີ = ຈາກຂໍ້ມູນ) ໃສ່ເກນທີ່ຍັງວ່າງ */
  const fillSuggested = () => {
    if (!data) return;
    setDraft((d) => {
      const next = { ...d };
      for (const c of data.criteria) {
        if (next[c.id]?.score) continue;
        const suggested = aiById.get(c.id)?.score || c.data_score || null;
        if (suggested) next[c.id] = { ...next[c.id], score: suggested };
      }
      return next;
    });
    setDirty(true);
  };

  const body = () => ({
    scores: Object.entries(draft).map(([cid, v]) => ({ criterion_id: Number(cid), score: v.score, note: v.note.trim() })),
    ...(writesReviewer ? { reviewer_comment: reviewerComment.trim() } : {}),
    ...(mode === 'hr' ? { hr_comment: hrComment.trim() } : {}),
  });

  const run = async (kind: 'save' | 'submit' | 'confirm' | 'unconfirm') => {
    if (!data) return;
    if (kind === 'submit' || kind === 'confirm') {
      const missing = missingOf(data.criteria, scores);
      if (missing.length) return Notific.warning(`${t('aprPleaseScore')}: ${missing.map((c) => c.name).join(', ')}`);
    }
    try {
      setBusy(kind);
      const res = kind === 'confirm' ? await putApi(`${base}/confirm`, body())
        : kind === 'unconfirm' ? await putApi(`${base}/unconfirm`, {})
          : await putApi(base, { ...body(), submit: kind === 'submit' });
      apply(res.data.data);
      Notific.success(kind === 'submit' ? 'aprSubmitted' : kind === 'confirm' ? 'aprConfirmedDone' : 'saveSuccessDone');
      onChanged();
      if (kind === 'submit' || kind === 'confirm') onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy('');
    }
  };

  const analyze = async () => {
    if (!data) return;
    try {
      setAnalyzing(true);
      const res = await postApi(`${base}/analyze`, {});
      // ຄະແນນທີ່ກຳລັງແກ້ (ຍັງບໍ່ບັນທຶກ) ບໍ່ຫາຍ
      apply(res.data.data, dirty);
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setAnalyzing(false);
    }
  };

  const sendBack = async (note: string) => {
    try {
      const res = await putApi(`${base}/return`, { note });
      apply(res.data.data);
      Notific.success('aprReturnedDone');
      onChanged();
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    }
  };

  /** ເອົາກັບມາປະເມີນ (ຈາກກ່ອງ "ບໍ່ປະເມີນ") */
  const restore = async () => {
    if (!data) return;
    setRestoring(true);
    const next = await restoreAppraisal(data._uuid);
    setRestoring(false);
    if (next) {
      apply(next);
      onChanged();
    }
  };

  const close = () => {
    if (dirty && editable) return Notific.confirm(t('aprDiscardConfirm'), onClose);
    onClose();
  };

  const p = data?.employee ?? null;
  const confirmed = data?.status === AP_CONFIRMED;
  return (
    <Modal open onClose={close} size="lg" className="acc-book-modal acs-modal apr-sheet" keyboard={false}>
      <Modal.Header>
        <div className="acc-book-modal-head apr-sheet-head">
          {p ? <HrAvatar url={p.profile_url} name={p.first_name} /> : <span className="acc-book-modal-icon"><i className="fa-solid fa-ranking-star" /></span>}
          <span>
            <Modal.Title>{p ? `${personName(p)}` : t('aprTitle')}</Modal.Title>
            <small>
              {p ? `${p.emp_code}${p.position ? ` · ${p.position}` : ''}${p.department ? ` · ${p.department}` : ''}` : ''}
              {data && ` · ${data.round.name} (${rangeText(data.round.start_date, data.round.end_date)})`}
            </small>
          </span>
          {data && (isExcluded(data) ? <ExcludedPill /> : <AppraisalStatus status={data.status} byHr={!data.reviewer} />)}
        </div>
      </Modal.Header>
      <Modal.Body>
        {!data ? (
          <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
        ) : (
          <div className="apr-sheet-body">
            <div className="apr-sheet-data">
              <h4 className="apr-col-title"><i className="fa-solid fa-database" /> {t('aprSystemData')}</h4>
              <MetricsPanel metrics={data.metrics} />
            </div>
            <div className="apr-sheet-assess">
              {isExcluded(data) && (
                <div className="apr-excluded-box">
                  <i className="fa-solid fa-user-slash" />
                  <span>
                    <b>{t('aprExcludedTitle')}</b>
                    <small>{data.exclude_reason} · {day(data.excluded_at)}</small>
                  </span>
                  {data.can.include && (
                    <Button appearance="default" className="acc-rp-btn" loading={restoring} onClick={restore}>
                      <i className="fa-solid fa-rotate-left" /> {t('aprInclude')}
                    </Button>
                  )}
                </div>
              )}
              {data.return_note && !confirmed && (
                <p className="hr-note is-warn"><i className="fa-solid fa-rotate-left" /> {t('aprReturnedNote')}: {data.return_note}</p>
              )}
              <AiPanel ai={data.ai} at={data.ai_at} analyzing={analyzing} canAnalyze={data.can.analyze} aiOn={aiOn} onAnalyze={analyze} />

              <section className="apr-scores">
                <header>
                  <h4 className="apr-col-title"><i className="fa-solid fa-star-half-stroke" /> {t('aprScoresTitle')}</h4>
                  {editable && (data.ai || data.criteria.some((c) => c.data_score)) && (
                    <button type="button" className="acc-rp-btn" onClick={fillSuggested}>
                      <i className="fa-solid fa-wand-magic-sparkles" /> {t('aprUseSuggested')}
                    </button>
                  )}
                </header>
                {data.criteria.map((c) => (
                  <ScoreRow key={c.id} criterion={c} score={draft[c.id]?.score ?? null} note={draft[c.id]?.note ?? ''}
                    aiScore={aiById.get(c.id)?.score ?? null} aiReason={aiById.get(c.id)?.reason ?? null} editable={editable}
                    onScore={(s) => setScore(c.id, s)} onNote={(n) => setNote(c.id, n)}
                  />
                ))}
              </section>

              <section className="apr-comments">
                <label>
                  <span>{t('aprReviewerComment')}{data.reviewer ? ` · ${personName(data.reviewer)}` : ` · ${t('aprByHr')}`}</span>
                  {writesReviewer && editable ? (
                    <Input as="textarea" rows={3} value={reviewerComment} maxLength={3000} placeholder={t('aprCommentPlaceholder')}
                      onChange={(v) => { setReviewerComment(v); setDirty(true); }}
                    />
                  ) : (
                    <p className="apr-comment-text">{data.reviewer_comment || '—'}</p>
                  )}
                </label>
                {mode === 'hr' && (
                  <label>
                    <span>{t('aprHrComment')}</span>
                    {!confirmed && data.round.status === 1 ? (
                      <Input as="textarea" rows={2} value={hrComment} maxLength={3000} placeholder={t('aprHrCommentPlaceholder')}
                        onChange={(v) => { setHrComment(v); setDirty(true); }}
                      />
                    ) : (
                      <p className="apr-comment-text">{data.hr_comment || '—'}</p>
                    )}
                  </label>
                )}
              </section>
            </div>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <span className="acc-book-footnote apr-total">
          {data && (
            <>
              <GradeBadge grade={grade} />
              <span>
                <b>{total === null ? '—' : `${total} / 100`}</b>
                <small>{grade ? t(gradeOf(total!).label) : t('aprNoScoreYet')}</small>
              </span>
            </>
          )}
        </span>
        {data?.can.exclude && (
          <Button appearance="default" className="acc-book-btn is-cancel apr-exclude-footer" onClick={() => setExcluding(true)}>
            <i className="fa-solid fa-user-slash" /> {t('aprExclude')}
          </Button>
        )}
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={close}>{t('close')}</Button>
        {data?.can.return && (
          <Button appearance="default" className="acc-book-btn is-cancel" onClick={() => setReturning(true)}>
            <i className="fa-solid fa-rotate-left" /> {t('aprReturn')}
          </Button>
        )}
        {data?.can.unconfirm && (
          <Button appearance="default" className="acc-book-btn is-cancel" loading={busy === 'unconfirm'} onClick={() => Notific.confirm(t('aprUnconfirmConfirm'), () => run('unconfirm'))}>
            <i className="fa-solid fa-lock-open" /> {t('aprUnconfirm')}
          </Button>
        )}
        {editable && (
          <Button appearance="default" className="acc-book-btn is-cancel" loading={busy === 'save'} disabled={!dirty} onClick={() => run('save')}>
            <i className="fa-solid fa-floppy-disk" /> {t('aprSaveDraft')}
          </Button>
        )}
        {mode === 'team' && data?.can.submit && (
          <Button appearance="primary" className="acc-book-btn is-save" loading={busy === 'submit'} onClick={() => run('submit')}>
            <i className="fa-solid fa-paper-plane" /> {t('aprSubmit')}
          </Button>
        )}
        {mode === 'hr' && data?.can.confirm && (
          <Button appearance="primary" className="acc-book-btn is-save" loading={busy === 'confirm'} onClick={() => run('confirm')}>
            <i className="fa-solid fa-circle-check" /> {t('aprConfirm')}
          </Button>
        )}
      </Modal.Footer>
      {excluding && data && (
        <ExcludeModal id={data._uuid} person={data.employee} scored={data.total !== null}
          onClose={() => setExcluding(false)}
          onDone={(next) => {
            apply(next);
            onChanged();
          }}
        />
      )}
      {returning && data && (
        <ReasonModal title={t('aprReturn')} hint={p ? personName(p) : undefined} label={t('aprReturnReason')} submitLabel={t('aprReturn')}
          onClose={() => setReturning(false)} onSubmit={sendBack}
        />
      )}
    </Modal>
  );
};

export default AppraisalSheet;
