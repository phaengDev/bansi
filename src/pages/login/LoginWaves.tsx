import React, { useEffect, useRef } from 'react';

/** ແຖບເສັ້ນຄື້ນ 1 ແຖບ — y / amp / width ເປັນສ່ວນຂອງຄວາມສູງຈໍ, speed = radian ຕໍ່ວິນາທີ */
type Ribbon = { y: number; amp: number; width: number; waves: number; twists: number; speed: number; phase: number; color: string };

const LINES = 34;
const STEP = 12;
const FRAME_MS = 1000 / 30;
const RIBBONS: Ribbon[] = [
    { y: 0.7, amp: 0.13, width: 0.36, waves: 0.75, twists: 0.9, speed: 0.1, phase: 0.4, color: '126, 226, 168' },
    { y: 0.3, amp: 0.1, width: 0.26, waves: 0.9, twists: 1.15, speed: -0.075, phase: 2.6, color: '190, 232, 92' },
];

const draw = (ctx: CanvasRenderingContext2D, w: number, h: number, seconds: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    // ຈໍແຄບ (ມືຖື) ໃຊ້ຄວາມຍາວຄື້ນຄືຈໍ 900px — ບໍ່ໃຫ້ຄື້ນຖີ່ເກີນ
    const span = Math.max(w, 900);
    for (const r of RIBBONS) {
        const t = seconds * r.speed + r.phase;
        for (let i = 0; i < LINES; i++) {
            const k = i / (LINES - 1) - 0.5;
            // ຂອບແຖບຊັດກວ່າທາງກາງ
            ctx.strokeStyle = `rgba(${r.color}, ${(0.1 + Math.abs(k) * 0.34).toFixed(3)})`;
            ctx.beginPath();
            for (let x = -STEP; x <= w + STEP; x += STEP) {
                const p = (x / span) * Math.PI * 2;
                const y = h * (r.y + r.amp * Math.sin(p * r.waves + t) + k * r.width * Math.sin(p * r.twists * 0.5 + t * 1.6 + k * 0.9));
                if (x < 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
    }
};

/** ພື້ນຫຼັງໜ້າລອກອິນ — ເສັ້ນຄື້ນບາງໆ (ຄືລາຍທະນະບັດ) ໄຫຼຊ້າໆ. ເຄື່ອງທີ່ຕັ້ງໃຫ້ຫຼຸດການເຄື່ອນໄຫວ = ພາບນິ້ງ */
const LoginWaves: React.FC = () => {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let frame = 0;
        let last = 0;
        let w = 0;
        let h = 0;
        const resize = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            w = canvas.clientWidth;
            h = canvas.clientHeight;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            draw(ctx, w, h, last / 1000);
        };
        const tick = (now: number) => {
            frame = requestAnimationFrame(tick);
            if (now - last < FRAME_MS) return;
            last = now;
            draw(ctx, w, h, now / 1000);
        };
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        if (!still) frame = requestAnimationFrame(tick);
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
        };
    }, []);

    return <canvas ref={ref} className="bansi-login-waves" aria-hidden="true" />;
};

export default LoginWaves;
