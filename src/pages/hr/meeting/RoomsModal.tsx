import { useEffect, useState } from 'react';
import { Button, Input, InputNumber, Loader, Modal, SelectPicker, Toggle } from 'rsuite';
import { deleteApi, getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../../utils/localStorage';
import { useBranches } from '../../../utils/selectOption';
import { useT } from '../../../context/LanguageContext';
import { useHrFeatures } from '../../account/accountSettings';
import type { MeetingRoomRow } from './meetingApi';

type Draft = { id: number | null; name: string; branch_id: number | null; seats: number | null; note: string };
const EMPTY: Draft = { id: null, name: '', branch_id: null, seats: null, note: '' };
const roomUrl = (id: number) => `/meeting/room/${btoa(String(id))}`;

/**
 * ຫ້ອງປະຊຸມຂອງບໍລິສັດ (HR) — ເພີ່ມ, ແກ້ໃນແຖວ, ປິດ / ເປີດໃຊ້, ລຶບ (ຫ້ອງທີ່ເຄີຍໃຊ້ແລ້ວ ລຶບບໍ່ໄດ້ ປິດໄດ້) ແລະ ຕັ້ງວ່າ ມາຊ້າເກີນຈັກນາທີ ນັບວ່າຊ້າ
 */
const RoomsModal = ({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) => {
  const t = useT();
  const features = useHrFeatures();
  const branches = useBranches(features.branches);
  const [rooms, setRooms] = useState<MeetingRoomRow[] | null>(null);
  const [late, setLate] = useState<number | null>(null);
  const [savedLate, setSavedLate] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await getApi('/meeting/room');
      setRooms(res.data.data);
      setLate(res.data.setting.late_minutes);
      setSavedLate(res.data.setting.late_minutes);
    } catch (error) {
      Notific.error(getErrorMessage(error));
      onClose();
    }
  };
  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (request: () => Promise<any>, done?: () => void) => {
    try {
      setBusy(true);
      const res = await request();
      Notific.success(res.data?.message ?? 'saveSuccessDone');
      done?.();
      await load();
      onChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const bodyOf = (d: Draft) => ({ name: d.name.trim(), branch_id: d.branch_id, seats: d.seats, note: d.note.trim() });
  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) return Notific.warning('mtgRoomNameRequired');
    run(() => (draft.id ? putApi(roomUrl(draft.id), bodyOf(draft)) : postApi('/meeting/room', bodyOf(draft))), () => setDraft(null));
  };
  const toggle = (room: MeetingRoomRow, on: boolean) => run(() => putApi(roomUrl(room._uuid), { ...bodyOf({ ...room, id: room._uuid, note: room.note ?? '' }), status: on ? 1 : 0 }));
  const remove = (room: MeetingRoomRow) => Notific.confirm(`${t('mtgRoomDeleteConfirm')} ${room.name}`, () => run(() => deleteApi(roomUrl(room._uuid))));

  const form = draft && (
    <div className="mtg-room-form">
      <Input value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} maxLength={100} placeholder={t('mtgRoomName')} autoFocus />
      {features.branches && (
        <SelectPicker data={branches} value={draft.branch_id} onChange={(v) => setDraft({ ...draft, branch_id: v })} placeholder={t('mtgRoomBranch')} popupClassName="acc-book-menu" block />
      )}
      <InputNumber value={draft.seats ?? ''} min={1} max={5000} controls={false} placeholder={t('mtgSeatsCount')} onChange={(v) => setDraft({ ...draft, seats: v === null || v === '' ? null : Number(v) })} />
      <Input value={draft.note} onChange={(v) => setDraft({ ...draft, note: v })} maxLength={255} placeholder={t('mtgRoomNote')} />
      <span>
        <button type="button" className="acc-rp-btn" onClick={() => setDraft(null)}>{t('cancel')}</button>
        <button type="button" className="acc-class-add" disabled={busy} onClick={save}><i className="fa-solid fa-check" /> {t('save')}</button>
      </span>
    </div>
  );

  return (
    <Modal open onClose={onClose} size="md" className="acc-book-modal acs-modal mtg-rooms-modal" keyboard={false}>
      <Modal.Header>
        <div className="acc-book-modal-head">
          <span className="acc-book-modal-icon"><i className="fa-solid fa-door-open" /></span>
          <span><Modal.Title>{t('mtgRooms')}</Modal.Title><small>{t('mtgRoomsHint')}</small></span>
        </div>
      </Modal.Header>
      <Modal.Body>
        {!rooms ? <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div> : (
          <div className="mtg-room-list">
            {rooms.map((room) => (draft?.id === room._uuid ? <div key={room._uuid}>{form}</div> : (
              <article key={room._uuid} className={Number(room.status) === 1 ? '' : 'is-off'}>
                <i className="fa-solid fa-door-open" />
                <span>
                  <b>{room.name}</b>
                  <small>{[features.branches && room.branch?.name, room.seats ? `${room.seats} ${t('mtgSeats')}` : null, room.note].filter(Boolean).join(' · ') || '—'}</small>
                </span>
                {room.upcoming > 0 && <em>{room.upcoming} {t('mtgRoomUpcoming')}</em>}
                <Toggle size="sm" checked={Number(room.status) === 1} disabled={!canEdit || busy} onChange={(on) => toggle(room, on)} aria-label={t('active')} />
                <button type="button" className="acc-gl-act" title={t('edit')} aria-label={t('edit')} disabled={!canEdit}
                  onClick={() => setDraft({ id: room._uuid, name: room.name, branch_id: room.branch_id, seats: room.seats, note: room.note ?? '' })}
                >
                  <i className="fa-solid fa-pen" />
                </button>
                <button type="button" className="acc-gl-act is-danger" title={t('delete')} aria-label={t('delete')} disabled={!canDelete} onClick={() => remove(room)}><i className="fa-solid fa-trash" /></button>
              </article>
            )))}
            {!rooms.length && !draft && <p className="mtg-none">{t('mtgRoomsEmpty')}</p>}
            {draft && !draft.id ? form : (
              <button type="button" className="mtg-add-row" disabled={!canCreate} onClick={() => setDraft(EMPTY)}><i className="fa-solid fa-plus" /> {t('mtgAddRoom')}</button>
            )}
            <div className="mtg-late-setting">
              <span><b>{t('mtgLateSetting')}</b><small>{t('mtgLateSettingHint')}</small></span>
              <InputNumber value={late ?? ''} min={0} max={120} onChange={(v) => setLate(v === null || v === '' ? null : Number(v))} />
              <small>{t('attMin')}</small>
              <button type="button" className="acc-rp-btn" disabled={busy || !canEdit || late === null || late === savedLate} onClick={() => run(() => putApi('/meeting/setting', { late_minutes: late }))}>
                <i className="fa-solid fa-check" /> {t('save')}
              </button>
            </div>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
      </Modal.Footer>
    </Modal>
  );
};

export default RoomsModal;
