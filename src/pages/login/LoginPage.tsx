import React, { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { CONFIG, isTokenExpired } from '../../utils/configApi';
import { type LangCode, useLanguage, useT } from '../../context/LanguageContext';
import { langLabels, localeByLanguage } from '../account/DesktopShared';
import { PLAN_MODULES } from '../account/companyPlan';
import { BRAND } from '../../utils/brand';
import { useInstallApp } from '../../utils/installApp';
import LoginScene from './LoginScene';
import WeatherIcon from './WeatherIcon';
import { dayPartOf, skyOf, useLoginWeather } from './loginWeather';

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

/** key ຂອງຂໍ້ຄວາມຜິດພາດ — ບໍ່ມີ response = ເຊື່ອມຕໍ່ api-bansi ບໍ່ໄດ້ (ບໍ່ແມ່ນລະຫັດຜິດ) */
const errorKey = (err: unknown) => {
    if (!axios.isAxiosError(err) || !err.response) return 'login.network';
    if (err.response.status === 403) return 'login.suspended';
    return err.response.status >= 500 ? 'login.server' : 'login.error';
};

/** ຊື່ເດືອນໃນ lao-dict — Intl ຂອງ browser ສ່ວນໃຫຍ່ບໍ່ມີພາສາລາວ (lo-LA ຕົກເປັນອັງກິດ) ຈຶ່ງປະກອບວັນທີລາວເອງ */
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/**
 * ໜ້າເຂົ້າສູ່ລະບົບ — ແບບໜ້າຈໍລັອກ: ຊ້າຍ = ຄຳທັກທາຍ, ໂມງ, ວັນທີ, ອາກາດນະຄອນຫຼວງວຽງຈັນ, ໂມດູນ; ຂວາ = ກາດເຂົ້າລະບົບ.
 * ພື້ນຫຼັງ (LoginScene) ປ່ຽນສີຕາມເວລາ ແລະ ອາກາດ. ໂທລະສັບ = ຖັນດຽວ. login ແລ້ວ → `/` (desktop).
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
    const [now, setNow] = useState(() => new Date());
    const weather = useLoginWeather();
    const { isInstalled, install, steps } = useInstallApp();
    const phoneRef = useRef<HTMLInputElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);

    // ໂມງສະແດງແຕ່ ຊົ່ວໂມງ:ນາທີ
    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 5_000);
        return () => window.clearInterval(timer);
    }, []);

    // login ຢູ່ແລ້ວ (token ຍັງບໍ່ໝົດອາຍຸ) — ບໍ່ຕ້ອງເຂົ້າໃໝ່
    if (!isTokenExpired()) return <Navigate to="/" replace />;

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

    const part = dayPartOf(now.getHours());
    const sky = weather ? skyOf(weather.symbol) : 'fair';
    const time = [now.getHours(), now.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
    const date = lang === 'la'
        ? `${t(`weekday${now.getDay()}`)}, ${now.getDate()} ${t(MONTHS[now.getMonth()])} ${now.getFullYear()}`
        : new Intl.DateTimeFormat(localeByLanguage[lang], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);

    return (
        <div className={`bansi-login is-${part}`}>
            <LoginScene part={part} sky={sky} />

            <header className="bansi-login-top">
                <span className="bansi-login-mark"><img src={BRAND.logo} alt="" /></span>
                <span>
                    <strong>{BRAND.company}</strong>
                    <small>{t('login.tagline')}</small>
                </span>
                {!isInstalled && (
                    <div className="bansi-login-install">
                        <button type="button" title={t('installAppHint')} onClick={install}>
                            <i className="fa-solid fa-download" aria-hidden="true" /> {t('installAppLabel')}
                        </button>
                        {steps && <p role="status">{t(steps)}</p>}
                    </div>
                )}
            </header>

            <section className="bansi-login-hero">
                <p className="bansi-login-hello">{t(`login.hello_${part}`)}</p>
                <time className="bansi-login-time" dateTime={now.toISOString()}>{time}</time>
                <p className="bansi-login-date">{date}</p>
                {weather !== null && (
                    <div className={`bansi-login-weather${weather ? '' : ' is-loading'}`}>
                        {weather && (
                            <>
                                <div className="bansi-login-weather-now">
                                    <WeatherIcon sky={sky} night={part === 'night'} size={58} />
                                    <b>{Math.round(weather.temperature)}°</b>
                                    <span>
                                        <strong>{t(`login.sky_${sky}`)}</strong>
                                        <small><i className="fa-solid fa-location-dot" aria-hidden="true" /> {t('login.vientiane')}</small>
                                        <small className="is-more">
                                            {[
                                                weather.feels_like !== null && `${t('login.feels')} ${Math.round(weather.feels_like)}°`,
                                                weather.humidity !== null && `${t('login.humidity')} ${weather.humidity}%`,
                                            ].filter(Boolean).join(' · ')}
                                        </small>
                                    </span>
                                </div>
                                {weather.days?.length > 0 && (
                                    <ul className="bansi-login-weather-days">
                                        {weather.days.map((day) => (
                                            <li key={day.date}>
                                                <small>{t(`weekday${new Date(`${day.date}T00:00`).getDay()}`)}</small>
                                                <WeatherIcon sky={skyOf(day.symbol)} size={30} />
                                                <span><b>{day.max}°</b> {day.min}°</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </>
                        )}
                    </div>
                )}
                <ul className="bansi-login-features">
                    {/* ໂມດູນທີ່ມີ — ເພີ່ມໃນ PLAN_MODULES ແລ້ວຂຶ້ນບ່ອນນີ້ເອງ */}
                    {PLAN_MODULES.map((module) => (
                        <li key={module.code}><i className={`fa-solid ${module.icon}`} aria-hidden="true" /> {t(module.label)}</li>
                    ))}
                </ul>
            </section>

            <main className="bansi-login-main">
                <form className="bansi-login-card" onSubmit={handleLogin} aria-busy={loading} noValidate>
                    <span className="bansi-login-logo"><img src={BRAND.logoFull} alt={BRAND.name} width={760} height={395} /></span>
                    <h1>{t('login.welcome')}</h1>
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
                                onMouseDown={(e) => e.preventDefault()}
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
                <nav className="bansi-login-lang" aria-label="Language">
                    {(Object.keys(langLabels) as LangCode[]).map((code) => (
                        <button key={code} type="button" aria-pressed={code === lang} onClick={() => setLang(code)}>
                            {langLabels[code]}
                        </button>
                    ))}
                </nav>
                <span>
                    {BRAND.name} &copy; {now.getFullYear()}
                    {weather && <> · {t('login.weatherSource')}</>}
                </span>
            </footer>
        </div>
    );
};

export default LoginPage;
