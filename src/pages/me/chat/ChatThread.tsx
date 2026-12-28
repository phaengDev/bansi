import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { Notific } from '../../../utils/Notification';
import { HrAvatar } from '../../hr/hrKit';
import ChatBubble, { RoomFace } from './ChatBubble';
import { CHAT_ACCEPT, MAX_FILE, MAX_TEXT, isChatFile, nameOf, type ChatMessage, type ChatReply, type ChatRoom } from './chatApi';
import { chatPreview, isMine, loadOlder, openThread, peerOf, readRoom, replyTo, send, setDraft, titleOf, typingText, useChats, watchRoom } from './chatStore';

/** ຂໍ້ຄວາມຄົນດຽວກັນ ຫ່າງກັນບໍ່ເກີນນີ້ (ນາທີ) = ກຸ່ມດຽວ */
const GROUP_MINUTES = 5;
/** ຢູ່ໃກ້ທ້າຍລາຍການ (px) — ຂໍ້ຄວາມໃໝ່ເລື່ອນລົງໃຫ້ເອງ */
const NEAR_END = 120;

/** "ມື້ນີ້" / "ມື້ວານນີ້" / 28/12/2026 */
const dayLabel = (at: string, t: (key: string) => string) => {
  const day = moment(at);
  if (day.isSame(moment(), 'day')) return t('chatToday');
  if (day.isSame(moment().subtract(1, 'day'), 'day')) return t('chatYesterday');
  return day.format('DD/MM/YYYY');
};

/** ຫ້ອງທີ່ AI ອ່ານປະກອບການປະເມີນ — ບອກໄວ້ເທິງຂໍ້ຄວາມສະເໝີ (app ສະແດງຄືກັນ) */
const AiNotice = () => {
  const t = useT();
  return <p className="chat-notice"><i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> <span>{t('chatAiNotice')}</span></p>;
};

const ChatThread = ({ room, onBack }: { room: ChatRoom; onBack: () => void }) => {
  const t = useT();
  const { threads, typing, drafts } = useChats();
  const thread = threads[room._uuid];
  const messages = useMemo(() => thread?.messages ?? [], [thread]);
  const peer = peerOf(room);
  const group = room.kind === 'group';
  const typed = typingText(room, typing, t);
  const draft = drafts[room._uuid] ?? '';
  const [reply, setReply] = useState<ChatReply | null>(null);
  const [atEnd, setAtEnd] = useState(true);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    openThread(room._uuid);
    input.current?.focus({ preventScroll: true });
    return watchRoom(room._uuid);
  }, [room._uuid]);
  useEffect(() => readRoom(room._uuid), [room._uuid, room.unread, room.last?._uuid]);

  // ຂໍ້ຄວາມໃໝ່ = ເລື່ອນລົງທ້າຍ (ຖ້າຢູ່ທ້າຍແລ້ວ ຫຼື ຂ້ອຍເປັນຜູ້ສົ່ງ); ໂຫຼດສ່ວນເກົ່າ = ຢູ່ບ່ອນເກົ່າ ບໍ່ໂດດ
  const seen = useRef({ first: 0, last: 0, height: 0 });
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    const first = messages[0]?._uuid ?? 0;
    const last = messages.at(-1);
    const before = seen.current;
    if (before.first && first !== before.first && last?._uuid === before.last) box.scrollTop += box.scrollHeight - before.height;
    else if (last && last._uuid !== before.last && (atEnd || isMine(last))) box.scrollTop = box.scrollHeight;
    seen.current = { first, last: last?._uuid ?? 0, height: box.scrollHeight };
  }, [messages, atEnd]);
  useLayoutEffect(() => {
    const box = list.current;
    if (box && atEnd) box.scrollTop = box.scrollHeight;
  }, [typing, reply, atEnd]);

  // ຊ່ອງພິມສູງຕາມຂໍ້ຄວາມ (ບໍ່ເກີນ max-height ໃນ CSS)
  useLayoutEffect(() => {
    const box = input.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
  }, [draft]);

  const onScroll = () => {
    const box = list.current;
    if (!box) return;
    setAtEnd(box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END);
    if (box.scrollTop < 60 && thread?.more && !thread.loading) loadOlder(room._uuid);
  };

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    if (body.length > MAX_TEXT) return Notific.warning('chatTooLong');
    send(room, { body, reply });
    setDraft(room._uuid, '');
    setReply(null);
    input.current?.focus();
  };
  const attach = (files: File[]) => {
    for (const file of files) {
      if (!isChatFile(file.name)) Notific.warning('chatFileType');
      else if (file.size > MAX_FILE) Notific.warning('chatFileBig');
      else send(room, { file, reply });
    }
    setReply(null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // ແປ້ນພິມໃນຈໍ (ໂທລະສັບ, ແທັບເລັດ): Enter = ແຖວໃໝ່ ຄືແອັບແຊັດທົ່ວໄປ
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || matchMedia('(hover: none)').matches) return;
    event.preventDefault();
    submit();
  };
  const onPaste = (event: ClipboardEvent) => {
    const files = [...event.clipboardData.files];
    if (!files.length) return;
    event.preventDefault();
    attach(files);
  };

  const isFirst = (m: ChatMessage, before?: ChatMessage) =>
    !before || before.kind === 'system' || before.sender._uuid !== m.sender._uuid || moment(m.createdAt).diff(before.createdAt, 'minutes') >= GROUP_MINUTES;

  return (
    <section className="chat-thread">
      <header className="chat-head">
        <button type="button" className="chat-back" onClick={onBack} title={t('back')} aria-label={t('back')}><i className="fa-solid fa-arrow-left" /></button>
        <RoomFace room={room} />
        <span className="chat-head-text">
          <b>{titleOf(room)}</b>
          <small title={group ? room.members.map(nameOf).join(', ') : undefined}>
            {typed ? <em>{typed}</em> : group ? `${t('chatMembers').replace('{n}', String(room.members.length))} · ${room.members.map((m) => m.first_name).join(', ')}`
              : [peer?.online ? t('chatOnline') : null, peer?.position, peer?.department].filter(Boolean).join(' · ')}
          </small>
        </span>
      </header>
      {room.ai && <AiNotice />}

      <div className="chat-list" ref={list} onScroll={onScroll} role="log" aria-live="polite">
        {thread?.loading && <div className="chat-wait"><Loader size="sm" /></div>}
        {thread?.error && !thread.loading && (
          <div className="chat-wait">
            <span>{thread.error}</span>
            <button type="button" className="acc-rp-btn" onClick={() => openThread(room._uuid)}><i className="fa-solid fa-rotate-right" /> {t('reload')}</button>
          </div>
        )}
        {!!thread && !thread.loading && !thread.error && !messages.length && (
          <div className="chat-hello">
            {peer && <HrAvatar url={peer.profile_url} name={peer.first_name} size="lg" />}
            <b>{titleOf(room)}</b>
            <p>{t('chatFirstHint')}</p>
          </div>
        )}
        {messages.map((m, i) => {
          const before = messages[i - 1];
          const newDay = !before || !moment(before.createdAt).isSame(m.createdAt, 'day');
          return (
            <div key={m.client_id ?? m._uuid} className="chat-item">
              {newDay && <div className="chat-day"><span>{dayLabel(m.createdAt, t)}</span></div>}
              <ChatBubble m={m} first={newDay || isFirst(m, before)} room={room} onReply={() => { setReply(replyTo(m)); input.current?.focus(); }} />
            </div>
          );
        })}
      </div>
      {!atEnd && (
        <button type="button" className="chat-to-end" title={t('chatToEnd')} aria-label={t('chatToEnd')} onClick={() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }}>
          <i className="fa-solid fa-arrow-down" />
        </button>
      )}

      {!room.can_send ? (
        <p className="chat-closed"><i className="fa-solid fa-user-slash" aria-hidden="true" /> {t('chatPeerLeft')}</p>
      ) : (
        <footer className="chat-compose">
          {reply && (
            <div className="chat-replying">
              <i className="fa-solid fa-reply" aria-hidden="true" />
              <span><b>{nameOf(reply.sender)}</b><small>{chatPreview(reply, t)}</small></span>
              <button type="button" onClick={() => setReply(null)} title={t('cancel')} aria-label={t('cancel')}><i className="fa-solid fa-xmark" /></button>
            </div>
          )}
          <div className="chat-compose-row">
            <button type="button" className="chat-attach" onClick={() => picker.current?.click()} title={t('chatAttach')} aria-label={t('chatAttach')}><i className="fa-solid fa-paperclip" /></button>
            <input ref={picker} type="file" hidden multiple accept={CHAT_ACCEPT} onChange={(event) => {
              attach([...(event.target.files ?? [])]);
              event.target.value = '';
            }}
            />
            <textarea ref={input} rows={1} value={draft} placeholder={t('chatPlaceholder')} aria-label={t('chatPlaceholder')}
              onChange={(event) => setDraft(room._uuid, event.target.value)} onKeyDown={onKeyDown} onPaste={onPaste}
            />
            <button type="button" className="chat-send" onClick={submit} disabled={!draft.trim()} title={`${t('chatSend')} (Enter)`} aria-label={t('chatSend')}><i className="fa-solid fa-paper-plane" /></button>
          </div>
        </footer>
      )}
    </section>
  );
};

export default ChatThread;
