import React, { useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { CONFIG, isTokenExpired } from '../../utils/configApi';
import { type LangCode, useLanguage, useT } from '../../context/LanguageContext';
import { langLabels } from '../account/DesktopShared';
import { BRAND } from '../../utils/brand';
import LoginWaves from './LoginWaves';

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

/** ໜ້າເຂົ້າສູ່ລະບົບ — ກາດດຽວຢູ່ກາງຈໍ: ໂລໂກ້, ເບີໂທ, ລະຫັດ; ພື້ນຫຼັງເສັ້ນຄື້ນໄຫຼຊ້າໆ, ພາສາຢູ່ລຸ່ມ. login ແລ້ວ → `/` (desktop). */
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

    return (
        <div className="bansi-login">
            <LoginWaves />
            <main className="bansi-login-main">
                <form className="bansi-login-card" onSubmit={handleLogin} aria-busy={loading} noValidate>
                    <img className="bansi-login-logo" src={BRAND.logo} alt={BRAND.name} />
                    <h1>{t('login.submit')}</h1>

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
                            t('login.submit')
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
                <span>{BRAND.company} &copy; {new Date().getFullYear()}</span>
            </footer>
        </div>
    );
};

export default LoginPage;
