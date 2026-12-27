import React, { useEffect, useRef } from 'react';
import { soundLevel, talkBeat } from './mouth';
import type { TalkPhase } from './useTalk';

/**
 * ເສັ້ນຄື້ນສຽງໃຕ້ວົງກົມ (ຄືກັບໃນແອັບ) — ເບິ່ງແລ້ວຮູ້ວ່າຮອບໃຜ:
 * ຟັງ = ສີຂຽວ ເຕັ້ນຕາມສຽງຜູ້ໃຊ້, ຄິດ = ຄື້ນນ້ອຍສີຂາວແລ່ນໄປ-ມາ, AI ເວົ້າ = ສີຟ້າ ເຕັ້ນຕາມສຽງ AI, ພັກ = ເສັ້ນຊື່ສີເທົາ
 */

const WIDTH = 680;
const HEIGHT = 128;
const FRAME_MS = 30;

type Look = { voice: number; think: number; r: number; g: number; b: number; alpha: number };
const COLORS: Record<Exclude<TalkPhase, 'off'>, Pick<Look, 'r' | 'g' | 'b' | 'alpha'>> = {
  listening: { r: 94, g: 224, b: 138, alpha: 0.95 },
  thinking: { r: 255, g: 255, b: 255, alpha: 0.95 },
  speaking: { r: 56, g: 198, b: 255, alpha: 1 },
  paused: { r: 135, g: 155, b: 165, alpha: 0.6 },
};

const draw = (pen: CanvasRenderingContext2D, now: Look, time: number) => {
  const mid = HEIGHT / 2;
  const half = mid - 5;
  // ຄື້ນຄິດແລ່ນ ຊ້າຍ ↔ ຂວາ
  const at = 0.5 - 0.3 * Math.cos(time * 2);
  pen.clearRect(0, 0, WIDTH, HEIGHT);
  pen.beginPath();
  for (let x = 0; x <= WIDTH; x += 3) {
    const u = x / WIDTH;
    // ສອງສົ້ນຊື່ ກາງເຕັ້ນ
    const middle = Math.sin(Math.PI * u) ** 3;
    const voice = 0.5 * Math.sin(u * 38 - time * 9) + 0.32 * Math.sin(u * 61 + time * 7) + 0.18 * Math.sin(u * 23 - time * 5);
    const away = (u - at) / 0.085;
    const think = Math.exp(-away * away) * Math.sin((u - at) * 70);
    pen.lineTo(x, mid - half * (now.voice * middle * voice + now.think * 0.45 * think));
  }
  pen.lineWidth = 5;
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  pen.strokeStyle = `rgba(${now.r | 0}, ${now.g | 0}, ${now.b | 0}, ${now.alpha})`;
  pen.stroke();
};

type Props = {
  phase: Exclude<TalkPhase, 'off'>;
  /** ຄວາມດັງຂອງສຽງຜູ້ໃຊ້ (0–1) */
  mic: React.RefObject<number>;
};

const AiWave = ({ phase, mic }: Props) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef(phase);
  useEffect(() => {
    state.current = phase;
  });

  useEffect(() => {
    const pen = canvas.current?.getContext('2d');
    if (!pen) return;
    // ຜູ້ໃຊ້ທີ່ປິດການເຄື່ອນໄຫວໃນເຄື່ອງ: ຄື້ນບໍ່ແລ່ນ — ເຫັນແຕ່ສີ ແລະ ຄວາມສູງປ່ຽນ
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const now: Look = { voice: 0, think: 0, ...COLORS[state.current] };
    let time = 0;
    let last = performance.now();
    let frame = 0;
    const step = (at: number) => {
      frame = requestAnimationFrame(step);
      if (at - last < FRAME_MS) return;
      const passed = Math.min(0.1, (at - last) / 1000);
      last = at;
      const mood = state.current;
      const goal: Look = {
        // ມີຮອບຂອງໃຜຢູ່ = ບໍ່ຊື່ສະນິດ ເຖິງຕອນຫາຍໃຈ
        voice: mood === 'speaking' ? 0.12 + 0.88 * (soundLevel() || talkBeat(at / 1000)) : mood === 'listening' ? 0.06 + 0.84 * mic.current : 0,
        think: mood === 'thinking' ? 1 : 0,
        ...COLORS[mood],
      };
      (Object.keys(goal) as (keyof Look)[]).forEach((key) => {
        const rate = key !== 'voice' ? 7 : goal.voice > now.voice ? 18 : 8;
        now[key] += (goal[key] - now[key]) * Math.min(1, passed * rate);
      });
      if (!still) time += passed;
      draw(pen, now, time);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [mic]);

  return <canvas ref={canvas} className="ai-talk-wave" width={WIDTH} height={HEIGHT} aria-hidden="true" />;
};

export default AiWave;
