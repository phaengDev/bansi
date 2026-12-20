import React, { type CSSProperties, type ReactNode } from 'react';
import { useT } from '../../context/LanguageContext';

/** ຕາຂອງພະນັກງານໃນໜ້າຕ່າງ HR: ເບິ່ງຕາມເມົ້າ / ຫຼັບຕອນປ້ອນລະຫັດ / ແນມຂ້າງດຽວຕອນກົດສະແດງລະຫັດ */
export type SceneEyes = 'open' | 'closed' | 'peek';

const SceneWindow: React.FC<{ name: string; icon: string; title: string; children: ReactNode }> = ({ name, icon, title, children }) => (
    <div className={`bansi-login-win is-${name}`}>
        <div className="bansi-login-win-frame">
            <div className="bansi-login-win-head">
                <i className={`fa-solid ${icon}`} />
                <span>{title}</span>
                <em /><em /><em />
            </div>
            <div className="bansi-login-win-body">{children}</div>
        </div>
    </div>
);

const BARS = [38, 56, 47, 70, 60, 84, 96];
const STAFF = ['#7c5ce6', '#f08a3c', '#1f9ad6'];
/** ບັດໃນແຕ່ລະຂັ້ນຂອງການຂາຍ (ສີຂອບ) — ບັດທີ່ແລ່ນຂ້າມຂັ້ນແຍກຕ່າງຫາກ */
const STAGES = [
    { color: '#7c5ce6', cards: 2 },
    { color: '#f2a433', cards: 1 },
    { color: '#1aa566', cards: 2 },
];
/** ວັນທີ່ມີນັດໃນປະຕິທິນ (ຊ່ອງທີ → ສີ) */
const BUSY: Record<number, string> = { 3: '#7c5ce6', 8: '#1f9ad6', 9: '#1f9ad6', 12: '#1aa566', 16: '#f2a433', 22: '#e4566b', 25: '#7c5ce6' };
const items = (n: number) => Array.from({ length: n }, (_, i) => i);
const vars = (v: Record<string, string | number>) => v as CSSProperties;

/**
 * ໜ້າຕ່າງຂອງລະບົບທີ່ລອຍອ້ອມກາດລອກອິນ — ແຕ້ມດ້ວຍ CSS ຢ່າງດຽວ ບໍ່ມີຂໍ້ມູນ ຫຼື ຈຳນວນເງິນໃດໆ (ຍັງບໍ່ທັນ login).
 * ຂະຫຍັບຕາມເມົ້າດ້ວຍ --mx / --my ທີ່ LoginPage ຕັ້ງໄວ້.
 */
const LoginScene: React.FC<{ eyes: SceneEyes }> = ({ eyes }) => {
    const t = useT();
    return (
        <div className="bansi-login-scene" aria-hidden="true">
            <SceneWindow name="calendar" icon="fa-calendar-days" title={t('calendar')}>
                <div className="bansi-login-days">
                    {items(28).map((i) => <i key={i} style={BUSY[i] ? { background: BUSY[i] } : undefined} />)}
                </div>
            </SceneWindow>

            <SceneWindow name="accounting" icon="fa-calculator" title={t('planModAccounting')}>
                <div className="bansi-login-chart">
                    {BARS.map((h, i) => <i key={i} style={vars({ '--h': `${h}%`, '--i': i })} />)}
                    <svg viewBox="0 0 140 60" preserveAspectRatio="none">
                        <path d="M10 42 C20 36 24 30 30 30 S44 36 50 35 S64 20 70 20 S84 27 90 25 S104 11 110 11 S124 6 130 4" />
                    </svg>
                </div>
            </SceneWindow>

            <SceneWindow name="hr" icon="fa-people-group" title={t('planModHr')}>
                <ul className={`bansi-login-staff is-${eyes}`}>
                    {STAFF.map((color, i) => (
                        <li key={color} style={vars({ '--i': i })}>
                            <span className="bansi-login-face" style={{ background: color }}><b /><b /><u /></span>
                            <span className="bansi-login-lines"><i /><i /></span>
                            <span className="bansi-login-check"><i className="fa-solid fa-check" /></span>
                        </li>
                    ))}
                </ul>
            </SceneWindow>

            <SceneWindow name="sales" icon="fa-handshake" title={t('login.sales')}>
                <div className="bansi-login-board">
                    {STAGES.map((stage) => (
                        <div key={stage.color} style={vars({ '--tone': stage.color })}>
                            <b />
                            {items(stage.cards).map((i) => <span key={i}><i /><i /></span>)}
                        </div>
                    ))}
                    <span className="is-moving"><i /><i /></span>
                </div>
            </SceneWindow>

            <SceneWindow name="credit" icon="fa-hand-holding-dollar" title={t('planModCredit')}>
                <div className="bansi-login-credit">
                    <svg viewBox="0 0 60 60">
                        <circle cx="30" cy="30" r="23" />
                        <circle cx="30" cy="30" r="23" pathLength={1} />
                    </svg>
                    <ul>
                        {items(4).map((i) => <li key={i} className={i < 3 ? 'is-paid' : ''}><i /><span /></li>)}
                    </ul>
                </div>
            </SceneWindow>
        </div>
    );
};

export default LoginScene;
