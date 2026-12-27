import type { LangCode } from '../../context/LanguageContext';
import { CONFIG, getToken } from '../../utils/configApi';
import { goToLogin } from '../../utils/session';
import { SPEECH_LANG } from './speechKit';

/**
 * ສຽງຂອງ AI ໃນການລົມກັນ ແລະ ໃນຄຳຕອບທີ່ເປັນສຽງ. browser ມີສຽງຂອງພາສານັ້ນ = ໃຊ້ມັນ (ບໍ່ເສຍຄ່າ); ບໍ່ມີ (ພາສາລາວ) = ໃຫ້ server ອ່ານ
 * (POST /ai/speak — Gemini): ສຽງມາເປັນທ່ອນ ຫຼິ້ນໄປພ້ອມຮັບ ບໍ່ລໍໃຫ້ສ້າງຈົບ
 */

let context: AudioContext | null = null;

/** AudioContext ດຽວຂອງໜ້າ (browser ຈຳກັດຈຳນວນ) */
export const soundContext = () => (context ??= new AudioContext());

/** ເອີ້ນຕອນຜູ້ໃຊ້ກົດປຸ່ມ — ຫຼັງຈາກນັ້ນ browser ຍອມໃຫ້ຫຼິ້ນສຽງເອງ */
export const unlockSound = () => {
  soundContext().resume().catch(() => undefined);
  // ລາຍຊື່ສຽງຂອງ browser ໂຫຼດຊ້າ — ເອີ້ນໃຫ້ມັນເລີ່ມ
  window.speechSynthesis?.getVoices();
};

/**
 * ສຽງສັນຍານສັ້ນໆຂອງການລົມກັນ: ready = ເລີ່ມແລ້ວ ເວົ້າໄດ້ເລີຍ, wait = AI ຍັງຄິດຢູ່
 */
const TONES = {
  ready: [[660, 0], [880, 0.09]],
  wait: [[440, 0]],
} as const;
export const playTone = (name: keyof typeof TONES) => {
  const ctx = soundContext();
  if (ctx.state !== 'running') return;
  TONES[name].forEach(([pitch, after]) => {
    const from = ctx.currentTime + after;
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0, from);
    volume.gain.linearRampToValueAtTime(name === 'wait' ? 0.025 : 0.06, from + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, from + 0.16);
    tone.connect(volume).connect(ctx.destination);
    tone.start(from);
    tone.stop(from + 0.18);
  });
};

/** ຂໍ້ຄວາມທີ່ອ່ານອອກສຽງ: ບໍ່ມີ markdown, ລິ້ງ, ຕາຕະລາງ */
const spoken = (raw: string) =>
  raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    .replace(/[*#_`>|]/g, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();

/** ພາສາຂອງຄຳຕອບ (AI ຕອບຕາມພາສາທີ່ຜູ້ໃຊ້ເວົ້າ — ອາດບໍ່ແມ່ນພາສາຂອງໜ້າເວັບ) */
const langOfText = (text: string, page: LangCode): LangCode =>
  /[ກ-ໝ]/.test(text) ? 'la' : /\p{Script=Han}/u.test(text) ? 'cn' : /[a-z]/i.test(text) ? 'en' : page;

const voiceFor = (lang: LangCode) => {
  const prefix = SPEECH_LANG[lang].slice(0, 2);
  const voices = window.speechSynthesis?.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith(prefix)) ?? [];
  return voices.find((voice) => voice.default) ?? voices.find((voice) => voice.lang === SPEECH_LANG[lang]) ?? voices[0];
};

/** ປະໂຫຍກສັ້ນໆ — Chrome ຢຸດກາງທາງເມື່ອຂໍ້ຄວາມຍາວ */
const sentences = (text: string) => text.match(/[^.!?。！？\n]+[.!?。！？]*/g)?.map((part) => part.trim()).filter(Boolean) ?? [text];

export type Speech = {
  /** ເວົ້າຈົບ ຫຼື ຖືກຢຸດ; ເວົ້າບໍ່ໄດ້ = ໂຍນ Error ພ້ອມຂໍ້ຄວາມໃຫ້ຜູ້ໃຊ້ */
  done: Promise<void>;
  stop: () => void;
};

const browserSay = (text: string, voice: SpeechSynthesisVoice, onStart: () => void): Speech => {
  const synth = window.speechSynthesis;
  let stopped = false;
  const done = new Promise<void>((resolve, reject) => {
    const parts = sentences(text);
    parts.forEach((part, index) => {
      const line = new SpeechSynthesisUtterance(part);
      line.voice = voice;
      line.lang = voice.lang;
      if (!index) line.onstart = onStart;
      if (index === parts.length - 1) line.onend = () => resolve();
      line.onerror = () => (stopped ? resolve() : reject(new Error('aiSpeakFailed')));
      synth.speak(line);
    });
  });
  return {
    done,
    stop: () => {
      stopped = true;
      synth.cancel();
    },
  };
};

let meter: AnalyserNode | null = null;
const wave = new Float32Array(512);
/** ທາງອອກຂອງສຽງ AI ຜ່ານໂຕວັດຄວາມດັງ */
const outlet = () => {
  if (!meter) {
    meter = soundContext().createAnalyser();
    meter.fftSize = wave.length;
    meter.connect(soundContext().destination);
  }
  return meter;
};
/** AI ເວົ້າດັງເທົ່າໃດຕອນນີ້ (0–1); 0 = ມິດ ຫຼື ວັດບໍ່ໄດ້ (ສຽງຂອງ browser) */
export const soundLevel = () => {
  if (!meter) return 0;
  meter.getFloatTimeDomainData(wave);
  return Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 4.5);
};

/** ຈັງຫວະຄ້າຍການເວົ້າ (0–1) — ໃຊ້ຕອນວັດຄວາມດັງແທ້ບໍ່ໄດ້ */
export const talkBeat = (seconds: number) => 0.35 + 0.45 * Math.abs(Math.sin(seconds * 5.1) * Math.sin(seconds * 2.3));

/** ຮູບແບບສຽງຂອງ /ai/speak: PCM 16-bit little-endian, 24 kHz, ຊ່ອງດຽວ */
const RATE = 24000;
/** ຫຼິ້ນເທື່ອລະ 0.25 ວິນາທີ; ກຽມໄວ້ 0.12 ວິນາທີກ່ອນເລີ່ມ ກັນສຽງຂາດ */
const PIECE_BYTES = RATE * 2 * 0.25;
const LEAD_S = 0.12;

const serverSay = (text: string, lang: LangCode, onStart: () => void, onSound?: (sound: AudioBuffer) => void): Speech => {
  const request = new AbortController();
  const ctx = soundContext();
  const playing = new Set<AudioBufferSourceNode>();
  let stopped = false;
  let next = 0;
  let last: Promise<void> = Promise.resolve();
  /** ທຸກທ່ອນທີ່ໄດ້ຮັບ — ຮວມເປັນສຽງດຽວໃຫ້ຟັງຄືນ ໂດຍບໍ່ຂໍ server ໃໝ່ */
  const pieces: Float32Array[] = [];

  /** ຕໍ່ທ່ອນນີ້ໃສ່ທ້າຍທ່ອນກ່ອນ */
  const queue = (bytes: Uint8Array) => {
    const samples = bytes.length >> 1;
    if (!samples || stopped) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2);
    const sound = ctx.createBuffer(1, samples, RATE);
    const track = sound.getChannelData(0);
    for (let i = 0; i < samples; i += 1) track[i] = view.getInt16(i * 2, true) / 0x8000;
    if (onSound) pieces.push(track.slice());
    const source = ctx.createBufferSource();
    source.buffer = sound;
    source.connect(outlet());
    if (!next) onStart();
    next = Math.max(next, ctx.currentTime + LEAD_S);
    source.start(next);
    next += sound.duration;
    playing.add(source);
    last = new Promise((resolve) => {
      source.onended = () => {
        playing.delete(source);
        resolve();
      };
    });
  };

  const play = async () => {
    const res = await fetch(`${CONFIG.URLAPI}/ai/speak`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken() ?? ''}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal: request.signal,
    });
    if (res.status === 401) goToLogin();
    if (!res.ok || !res.body) throw new Error(String((await res.json().catch(() => null))?.message ?? 'aiSpeakFailed'));
    await ctx.resume();
    const reader = res.body.getReader();
    let held = new Uint8Array(0);
    for (;;) {
      const { value, done } = await reader.read();
      if (value) {
        const joined = new Uint8Array(held.length + value.length);
        joined.set(held);
        joined.set(value, held.length);
        // ຕົວຢ່າງສຽງ = 2 byte — ເສດ 1 byte ລໍທ່ອນຕໍ່ໄປ
        const ready = done || joined.length >= PIECE_BYTES ? joined.length - (joined.length % 2) : 0;
        if (ready) queue(joined.slice(0, ready));
        held = joined.slice(ready);
      }
      if (done) break;
    }
    queue(held);
    if (!next && !stopped) throw new Error('aiSpeakFailed');
    if (pieces.length && !stopped) {
      const whole = ctx.createBuffer(1, pieces.reduce((sum, piece) => sum + piece.length, 0), RATE);
      let at = 0;
      pieces.forEach((piece) => {
        whole.getChannelData(0).set(piece, at);
        at += piece.length;
      });
      onSound?.(whole);
    }
    await last;
  };

  return {
    done: play().catch((error) => {
      if (stopped) return;
      // ຂາດກາງທາງ = ເວົ້າສ່ວນທີ່ໄດ້ມາແລ້ວຈົນຈົບ
      if (next) return last;
      throw error instanceof TypeError ? new Error('aiSpeakFailed') : error;
    }),
    stop: () => {
      stopped = true;
      request.abort();
      playing.forEach((source) => source.stop());
    },
  };
};

/** ເວົ້າພາສານີ້ໄດ້ບໍ */
export const canSay = (lang: LangCode, server: boolean) => server || !!voiceFor(lang);

/** ຫຼິ້ນສຽງທີ່ມີຢູ່ແລ້ວ (ຟັງຂໍ້ຄວາມສຽງຄືນ) */
export const playSound = (sound: AudioBuffer): Speech => {
  const source = soundContext().createBufferSource();
  source.buffer = sound;
  source.connect(outlet());
  const done = new Promise<void>((resolve) => {
    source.onended = () => resolve();
  });
  source.start();
  return { done, stop: () => source.stop() };
};

/**
 * ເວົ້າຂໍ້ຄວາມ (onStart = ສຽງເລີ່ມອອກ, onSound = ໄດ້ສຽງຄົບແລ້ວ — ສະເພາະສຽງຂອງ server);
 * null = ເວົ້າພາສານີ້ບໍ່ໄດ້ (ບໍ່ມີທັງສຽງຂອງ browser ແລະ ຂອງ server)
 */
export const say = (raw: string, page: LangCode, server: boolean, onStart: () => void, onSound?: (sound: AudioBuffer) => void): Speech | null => {
  const text = spoken(raw);
  if (!text) return null;
  const lang = langOfText(text, page);
  const voice = voiceFor(lang);
  if (voice) return browserSay(text, voice, onStart);
  return server ? serverSay(text, lang, onStart, onSound) : null;
};
