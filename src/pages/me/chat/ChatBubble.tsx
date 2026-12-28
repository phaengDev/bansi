import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { HrAvatar } from '../../hr/hrKit';
import { clock, fileUrl, nameOf, sizeText, type ChatMessage, type ChatRoom } from './chatApi';
import { chatPreview, discard, eventText, isMine, peerOf, removeMessage, retry, tickOf } from './chatStore';

/** ຮູບຂອງຫ້ອງ: ຄົນ (ຈຸດຂຽວ = ອອນໄລນ໌) ຫຼື ກຸ່ມ */
export const RoomFace = ({ room }: { room: ChatRoom }) => {
  const peer = peerOf(room);
  if (room.kind === 'group') return <span className="chat-face is-group"><i className="fa-solid fa-user-group" aria-hidden="true" /></span>;
  return <span className={`chat-face${peer?.online ? ' is-online' : ''}`}><HrAvatar url={peer?.profile_url} name={peer?.first_name} /></span>;
};

/** ລິ້ງໃນຂໍ້ຄວາມ — ເປີດແທັບໃໝ່ */
const linked = (text: string): ReactNode[] => text.split(/(https?:\/\/[^\s]+)/g).map((part, i) => (
  i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a> : part
));

/** ຮູບ — ຈອງບ່ອນຕາມຂະໜາດຮູບກ່ອນໂຫຼດ (ລາຍການບໍ່ເດັ້ງ); ກົດ = ເປີດເຕັມໃນແທັບໃໝ່ */
const Picture = ({ m }: { m: ChatMessage }) => {
  const t = useT();
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    fileUrl(m).then((value) => on && setUrl(value)).catch(() => on && setFailed(true));
    return () => {
      on = false;
    };
  }, [m._uuid]); // eslint-disable-line react-hooks/exhaustive-deps
  const ratio = m.file?.width && m.file.height ? m.file.width / m.file.height : 4 / 3;
  const width = Math.round(Math.min(280, 300 * ratio));
  if (failed) return <span className="chat-file is-broken"><i className="fa-regular fa-image" aria-hidden="true" /><span><b>{t('chatPicture')}</b><small>{t('chatFileFailed')}</small></span></span>;
  return (
    <button type="button" className="chat-picture" style={{ width, aspectRatio: String(ratio) }} disabled={!url} title={t('chatOpenPicture')} aria-label={t('chatOpenPicture')} onClick={() => window.open(url, '_blank')}>
      {url ? <img src={url} alt={m.file?.name ?? ''} /> : <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />}
    </button>
  );
};

const FILE_ICON: [RegExp, string][] = [
  [/\.pdf$/i, 'fa-file-pdf'], [/\.docx?$/i, 'fa-file-word'], [/\.(xlsx?|csv)$/i, 'fa-file-excel'], [/\.pptx?$/i, 'fa-file-powerpoint'],
  [/\.zip$/i, 'fa-file-zipper'], [/\.(mp4|mov)$/i, 'fa-file-video'], [/\.(m4a|aac|mp3|wav|ogg)$/i, 'fa-file-audio'], [/\.heic$/i, 'fa-file-image'],
];

/** ເອກະສານ — ກົດ = ດາວໂຫຼດ */
const Document = ({ m }: { m: ChatMessage }) => {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const name = m.file?.name ?? t('chatFile');
  const download = async () => {
    try {
      setBusy(true);
      const link = document.createElement('a');
      link.href = await fileUrl(m);
      link.download = name;
      link.click();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="chat-file" onClick={download} disabled={busy} title={t('chatDownload')}>
      <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : FILE_ICON.find(([test]) => test.test(name))?.[1] ?? 'fa-file'}`} aria-hidden="true" />
      <span><b>{name}</b><small>{sizeText(m.file?.size ?? 0)}</small></span>
      <i className="fa-solid fa-download" aria-hidden="true" />
    </button>
  );
};

/** ຂໍ້ຄວາມສຽງຈາກ app — ຫຼິ້ນໄດ້ເທື່ອລະອັນ */
let playing: HTMLAudioElement | null = null;
const Voice = ({ m }: { m: ChatMessage }) => {
  const t = useT();
  const audio = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [at, setAt] = useState(0);
  const total = m.file?.duration ?? 0;
  useEffect(() => () => audio.current?.pause(), []);
  const toggle = async () => {
    if (state === 'playing') return audio.current?.pause();
    try {
      if (!audio.current) {
        setState('loading');
        const player = new Audio(await fileUrl(m));
        player.ontimeupdate = () => setAt(player.currentTime);
        player.onplay = () => setState('playing');
        player.onpause = () => setState('idle');
        player.onended = () => setAt(0);
        audio.current = player;
      }
      if (playing !== audio.current) playing?.pause();
      playing = audio.current;
      await audio.current.play();
    } catch {
      audio.current = null;
      setState('idle');
      Notific.error('chatFileFailed');
    }
  };
  const label = t(state === 'playing' ? 'chatPause' : 'chatPlay');
  return (
    <span className="chat-voice">
      <button type="button" onClick={toggle} disabled={state === 'loading'} title={label} aria-label={label}>
        <i className={`fa-solid ${state === 'loading' ? 'fa-spinner fa-spin' : state === 'playing' ? 'fa-pause' : 'fa-play'}`} aria-hidden="true" />
      </button>
      <span className="chat-voice-bar" aria-hidden="true"><i style={{ width: `${total ? Math.min(100, (at / total) * 100) : 0}%` }} /></span>
      <small>{clock(Math.round(at) || total)}</small>
    </span>
  );
};

/** ✓ ສົ່ງແລ້ວ, ✓✓ ຮອດເຄື່ອງຜູ້ຮັບ, ✓✓ ສີຟ້າ = ອ່ານແລ້ວ (ກຸ່ມ = ທຸກຄົນ) */
export const Ticks = ({ m, room }: { m: ChatMessage; room: ChatRoom }) => {
  const t = useT();
  if (m.state === 'sending') return <i className="chat-tick fa-regular fa-clock" title={t('chatSending')} />;
  const tick = tickOf(m._uuid, room);
  return <i className={`chat-tick fa-solid ${tick === 'sent' ? 'fa-check' : 'fa-check-double'}${tick === 'read' ? ' is-read' : ''}`} title={t(tick === 'read' ? 'chatRead' : tick === 'delivered' ? 'chatDelivered' : 'chatSent')} />;
};

/** ຂໍ້ຄວາມໜຶ່ງ — ຂອງຂ້ອຍຢູ່ຂວາ. first = ອັນທຳອິດຂອງກຸ່ມ (ຄົນດຽວກັນ ຕິດກັນ): ມີຮູບຄົນ ແລະ ຫ່າງກວ່າ */
const ChatBubble = ({ m, first, room, onReply }: {
  m: ChatMessage;
  first: boolean;
  room: ChatRoom;
  onReply: () => void;
}) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const mine = isMine(m);
  const saved = m._uuid > 0;
  const remove = () => Notific.confirm(t('chatDeleteConfirm'), async () => {
    try {
      await removeMessage(m);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  /** ຈໍສຳຜັດ: ແຕະຂໍ້ຄວາມ = ສະແດງ / ເຊື່ອງປຸ່ມຂອງມັນ (ເມົ້າ = ຊີ້ໃສ່, ເບິ່ງ _chat.scss) */
  const tap = (event: MouseEvent) => {
    if (!(event.target as HTMLElement).closest('a, button')) setOpen((value) => !value);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(m.body ?? '');
      Notific.success('myCopied');
    } catch {
      /* browser ບໍ່ໃຫ້ — ຍັງເລືອກຂໍ້ຄວາມເອງໄດ້ */
    }
  };

  if (m.kind === 'system') return <div className="chat-day is-event"><span>{eventText(m, t)}</span></div>;
  return (
    <div className={`chat-row${mine ? ' is-mine' : ''}${first ? ' is-first' : ''}${open ? ' is-open' : ''}`}>
      {!mine && <span className="chat-row-face">{first && <HrAvatar url={m.sender.profile_url} name={m.sender.first_name} />}</span>}
      <div className={`chat-bubble is-${m.kind}${m.deleted ? ' is-deleted' : ''}${m.state === 'failed' ? ' is-failed' : ''}`} onClick={tap}>
        {!mine && first && room.kind === 'group' && <b className={`chat-sender is-${m.sender._uuid % 6}`}>{nameOf(m.sender)}</b>}
        {m.reply && !m.deleted && (
          <span className="chat-quote">
            <b>{nameOf(m.reply.sender)}</b>
            <span>{chatPreview(m.reply, t)}</span>
          </span>
        )}
        {m.deleted ? (
          <p><i className="fa-solid fa-ban" aria-hidden="true" /> {t('chatDeleted')}</p>
        ) : (
          <>
            {m.kind === 'image' && <Picture m={m} />}
            {m.kind === 'file' && <Document m={m} />}
            {m.kind === 'voice' && <Voice m={m} />}
            {m.body && <p>{linked(m.body)}</p>}
          </>
        )}
        <span className="chat-meta">
          <time title={moment(m.createdAt).format('DD/MM/YYYY HH:mm')}>{moment(m.createdAt).format('HH:mm')}</time>
          {mine && !m.deleted && m.state !== 'failed' && <Ticks m={m} room={room} />}
        </span>
      </div>
      {m.state === 'failed' ? (
        <span className="chat-failed" role="alert">
          <i className="fa-solid fa-circle-exclamation" aria-hidden="true" /> <span>{m.error ?? t('chatSendFailed')}</span>
          <button type="button" onClick={() => retry(m)}>{t('chatRetry')}</button>
          <button type="button" onClick={() => discard(m)}>{t('chatDiscard')}</button>
        </span>
      ) : saved && !m.deleted && (
        <span className="chat-actions">
          {room.can_send && <button type="button" onClick={onReply} title={t('chatReply')} aria-label={t('chatReply')}><i className="fa-solid fa-reply" /></button>}
          {m.body && <button type="button" onClick={copy} title={t('chatCopy')} aria-label={t('chatCopy')}><i className="fa-regular fa-copy" /></button>}
          {(mine || room.admin) && <button type="button" className="is-danger" onClick={remove} title={t('delete')} aria-label={t('delete')}><i className="fa-regular fa-trash-can" /></button>}
        </span>
      )}
    </div>
  );
};

export default ChatBubble;
