import React, { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { CONFIG, isTokenExpired } from '../../utils/configApi';
import { type LangCode, useLanguage, useT } from '../../context/LanguageContext';
import { langLabels, localeByLanguage } from '../account/DesktopShared';
import { BRAND } from '../../utils/brand';
import { PLAN_MODULES } from '../account/companyPlan';
import LoginRibbon from './LoginRibbon';

// Intl ຂອງ browser ສ່ວນໃຫຍ່ບໍ່ມີຂໍ້ມູນພາສາລາວ (lo-LA ຕົກເປັນອັງກິດ) — ວັນທີລາວຈຶ່ງປະກອບເອງ
const LAO_WEEKDAYS = ['ວັນອາທິດ', 'ວັນຈັນ', 'ວັນອັງຄານ', 'ວັນພຸດ', 'ວັນພະຫັດ', 'ວັນສຸກ', 'ວັນເສົາ'];
const LAO_MONTHS = [
    'ມັງກອນ', 'ກຸມພາ', 'ມີນາ', 'ເມສາ', 'ພຶດສະພາ', 'ມິຖຸນາ',
    'ກໍລະກົດ', 'ສິງຫາ', 'ກັນຍາ', 'ຕຸລາ', 'ພະຈິກ', 'ທັນວາ',
];

interface FormValues {
    phones: string;
    password: string;
}

/** ຄຳຕອບຂອງ POST /user/login (api-bansi middleware/auth.ts) */
interface LoginResponse {
    user: {
        user_uuid: string;
        user_name: string;
        phones: string;
        type_user: string;
        company_id_fk: string;
        deletes: string;
        updates: string;
        creates: string;
    };
    token: string;
}

/** ເບີໂທ = ຕົວເລກຕາມທີ່ລົງທະບຽນໄວ້ (8 ຕົວ ຫຼື ມີ 20 / 020 ນຳໜ້າ) — ຄວາມຍາວດຽວກັບ server (userController PHONE) */
const PHONE = /^\d{6,20}$/;
/** ພິມລະຫັດດ້ວຍແປ້ນພິມລາວ / ໄທ */
const NOT_ENGLISH = /[\u0E00-\u0EFF]/;

const greetingKey = (hour: number) => (hour < 12 ? 'login.morning' : hour < 17 ? 'login.afternoon' : 'login.evening');

/** key ຂອງຂໍ້ຄວາມຜິດພາດ — ບໍ່ມີ response = ເຊື່ອມຕໍ່ api-bansi ບໍ່ໄດ້ (ບໍ່ແມ່ນລະຫັດຜິດ) */
const errorKey = (err: unknown) => {
    if (!axios.isAxiosError(err) || !err.response) return 'login.network';
    if (err.response.status === 403) return 'login.suspended';
    return err.response.status >= 500 ? 'login.server' : 'login.error';
};

/**
 * ໜ້າເຂົ້າສູ່ລະບົບ — ຊ້າຍ: ແຖບພັບຂອງໂລໂກ້ + ໂມງ, ຄຳທັກທາຍ, ໂມດູນ; ຂວາ: ຟອມ. ຈໍນ້ອຍ: ພາບຢູ່ເທິງ ຟອມຢູ່ລຸ່ມ.
 * login ແລ້ວ → `/` (desktop).
 */
const LoginPage: React.FC = () => {
    const api = CONFIG.URLAPI;
    const { lang, setLang } = useLanguage();
    const t = useT();

    const [showPassword, setShowPassword] = useState(false);
    const [values, setValues] = useState<FormValues>({ phones: '', password: '' });
    const [loading, setLoading] = useState(false);
    /** key ຂອງຂໍ້ຄວາມ (errorKey) — ແປຕອນ render ປ່ຽນພາສາແລ້ວຂໍ້ຄວາມປ່ຽນນຳ */
    const [error, setError] = useState<string | null>(null);
    /** ຊ່ອງທີ່ຍັງປ້ອນບໍ່ຖືກ (ກວດຕອນກົດເຂົ້າສູ່ລະບົບ) */
    const [invalid, setInvalid] = useState<Partial<Record<keyof FormValues, boolean>>>({});
    const [capsLock, setCapsLock] = useState(false);
    const phoneRef = useRef<HTMLInputElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);
    const [now, setNow] = useState(() => new Date());

    // ໂມງສະແດງແຕ່ ຊົ່ວໂມງ:ນາທີ — 10 ວິນາທີຕໍ່ເທື່ອກໍ່ພໍ
    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 10_000);
        return () => window.clearInterval(timer);
    }, []);

    // login ຢູ່ແລ້ວ (token ຍັງບໍ່ໝົດອາຍຸ) — ບໍ່ຕ້ອງເຂົ້າໃໝ່
    if (!isTokenExpired()) return <Navigate to="/" replace />;

    const locale = localeByLanguage[lang];
    const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
    const date = lang === 'la'
        ? `${LAO_WEEKDAYS[now.getDay()]}, ${now.getDate()} ${LAO_MONTHS[now.getMonth()]} ${now.getFullYear()}`
        : new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const wrong = { phones: !PHONE.test(values.phones), password: !values.password };
        setInvalid(wrong);
        if (wrong.phones || wrong.password) {
            (wrong.phones ? phoneRef : passwordRef).current?.focus();
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const response = await axios.post<LoginResponse>(`${api}/user/login`, values);
            const { user, token } = response.data;
            localStorage.setItem('token', token);
            localStorage.setItem('userid', user.user_uuid);
            localStorage.setItem('user_name', user.user_name);
            localStorage.setItem('phones', user.phones);
            localStorage.setItem('type_user', user.type_user);
            localStorage.setItem('company_id_fk', user.company_id_fk);
            localStorage.setItem('deletes', user.deletes);
            localStorage.setItem('updates', user.updates);
            localStorage.setItem('creates', user.creates);
            // ໂຫຼດໃໝ່ທັງໜ້າ — ສິດ canCreate/canEdit/canDelete ອ່ານຄັ້ງດຽວຕອນໂຫຼດໂມດູນ (ປຸ່ມໝຸນຕໍ່ຈົນກວ່າໜ້າໃໝ່ຂຶ້ນ)
            window.location.href = '/';
        } catch (err) {
            setError(errorKey(err));
            setLoading(false);
            passwordRef.current?.select();
        }
    };

    const change = (field: keyof FormValues, value: string) => {
        setValues((prev) => ({ ...prev, [field]: value }));
        setInvalid((prev) => ({ ...prev, [field]: false }));
        setError(null);
    };
    const readCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState('CapsLock'));
    const passwordHint = NOT_ENGLISH.test(values.password) ? 'login.keyboard' : capsLock ? 'login.capsLock' : null;

    return (
        <div className="bansi-login">
            <section className="bansi-login-hero">
                <div className="bansi-login-art"><LoginRibbon /></div>
                <div className="bansi-login-clock">
                    <time dateTime={now.toISOString()}>{time}</time>
                    <span>{date}</span>
                </div>
                <div className="bansi-login-intro">
                    <p className="bansi-login-greeting">{t(greetingKey(now.getHours()))}</p>
                    <p className="bansi-login-tagline">{t('login.tagline')}</p>
                    <ul className="bansi-login-features">
                        {/* ໂມດູນທີ່ມີ — ເພີ່ມໃນ PLAN_MODULES ແລ້ວຂຶ້ນບ່ອນນີ້ເອງ */}
                        {PLAN_MODULES.map((module) => (
                            <li key={module.code}>
                                <i className={`fa-solid ${module.icon}`} aria-hidden="true" /> {t(module.label)}
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            <div className="bansi-login-side">
                <header className="bansi-login-top">
                    <span className="bansi-login-brand">
                        <img src={BRAND.logo} alt="" />
                        <strong>{BRAND.name}</strong>
                    </span>
                    <nav className="bansi-login-lang" aria-label="Language">
                        {(Object.keys(langLabels) as LangCode[]).map((code) => (
                            <button key={code} type="button" aria-pressed={code === lang} onClick={() => setLang(code)}>
                                {langLabels[code]}
                            </button>
                        ))}
                    </nav>
                </header>

                <main className="bansi-login-main">
                    <form className="bansi-login-form" onSubmit={handleLogin} aria-busy={loading} noValidate>
                        <h1>{t('login.submit')}</h1>
                        <p className="bansi-login-subtitle">{t('login.subtitle')}</p>

                        <div className="bansi-login-field">
                            <label htmlFor="phones">{t('login.phone')}</label>
                            <div className={`bansi-login-input${invalid.phones ? ' is-invalid' : ''}`}>
                                <i className="fa-solid fa-mobile-screen" aria-hidden="true" />
                                <input
                                    ref={phoneRef}
                                    type="text"
                                    id="phones"
                                    placeholder="XXXX XXXX"
                                    value={values.phones}
                                    onChange={(e) => change('phones', e.target.value.replace(/[^0-9]/g, ''))}
                                    maxLength={20}
                                    inputMode="numeric"
                                    autoComplete="username"
                                    aria-invalid={invalid.phones}
                                    aria-describedby={invalid.phones ? 'phones-error' : undefined}
                                    autoFocus
                                    required
                                />
                            </div>
                            {invalid.phones && <p className="bansi-login-invalid" id="phones-error">{t('login.phoneError')}</p>}
                        </div>

                        <div className="bansi-login-field">
                            <label htmlFor="password">{t('login.password')}</label>
                            <div className={`bansi-login-input${invalid.password ? ' is-invalid' : ''}`}>
                                <i className="fa-solid fa-lock" aria-hidden="true" />
                                <input
                                    ref={passwordRef}
                                    type={showPassword ? 'text' : 'password'}
                                    id="password"
                                    value={values.password}
                                    onChange={(e) => change('password', e.target.value)}
                                    onKeyDown={readCapsLock}
                                    onKeyUp={readCapsLock}
                                    onBlur={() => setCapsLock(false)}
                                    autoComplete="current-password"
                                    aria-invalid={invalid.password}
                                    aria-describedby={invalid.password ? 'password-error' : passwordHint ? 'password-hint' : undefined}
                                    required
                                />
                                <button
                                    type="button"
                                    className="bansi-login-eye"
                                    onClick={() => setShowPassword((show) => !show)}
                                    aria-label={showPassword ? t('login.hidePass') : t('login.showPass')}
                                    title={showPassword ? t('login.hidePass') : t('login.showPass')}
                                >
                                    <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true" />
                                </button>
                            </div>
                            {invalid.password && <p className="bansi-login-invalid" id="password-error">{t('login.passwordError')}</p>}
                            {!invalid.password && passwordHint && (
                                <p className="bansi-login-hint" id="password-hint">
                                    <i className="fa-solid fa-keyboard" aria-hidden="true" /> {t(passwordHint)}
                                </p>
                            )}
                        </div>

                        {error && (
                            <div className="bansi-login-error" role="alert">
                                <i className="fa-solid fa-circle-exclamation" aria-hidden="true" />
                                <span>{t(error)}</span>
                            </div>
                        )}

                        <button type="submit" className="bansi-login-submit" disabled={loading}>
                            {loading ? (
                                <>
                                    <span className="bansi-login-spinner" aria-hidden="true" /> {t('login.loading')}
                                </>
                            ) : (
                                <>
                                    {t('login.submit')} <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                                </>
                            )}
                        </button>

                        <p className="bansi-login-help">{t('login.forgot')}</p>
                    </form>
                </main>

                <footer className="bansi-login-footer">
                    {BRAND.company} &copy; {now.getFullYear()} · v2.0
                </footer>
            </div>
        </div>
    );
};

export default LoginPage;
