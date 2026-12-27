// src/App.tsx
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Navigate, Outlet } from 'react-router-dom';
import { Loader } from 'rsuite';
import { useT } from './context/LanguageContext';
import { getApi, getToken, isTokenExpired } from './utils/configApi';

/** checking = ກຳລັງຖາມ api, offline = api ຍັງບໍ່ຕອບ (ຖາມຄືນຢູ່), ok = token ໃຊ້ໄດ້, invalid = ກັບໄປ login */
type Session = 'checking' | 'offline' | 'ok' | 'invalid';

/** ກວດ token ທີ່ຢູ່ໃນ browser ທຸກ (ms) — ອ່ານ localStorage ຢ່າງດຽວ ບໍ່ຍິງ api */
const CHECK_EVERY_MS = 2000;
/** api ບໍ່ຕອບ — ຖາມຄືນທຸກ (ms) */
const RETRY_EVERY_MS = 3000;

/**
 * ປະຕູກວດ login ຂອງທຸກໜ້າທີ່ຢູ່ໃຕ້ `/` — ທຸກເທື່ອທີ່ເປີດເວັບ:
 * 1. ບໍ່ມີ token ຫຼື ໝົດອາຍຸແລ້ວ (exp ຂອງ JWT) → /login ທັນທີ
 * 2. ຖາມ api-bansi (GET /user/session) ກ່ອນສະແດງໜ້າໃດໆ — ປອມ / ບັນຊີຖືກປິດ / token ຂອງ app ພະນັກງານ → /login;
 *    api ບໍ່ຕອບ / server error = ຍັງບໍ່ຮູ້ວ່າ token ຖືກບໍ → ບໍ່ເປີດ desktop, ຖາມຄືນຈົນກວ່າຈະໄດ້ຄຳຕອບ
 * 3. ເປີດ desktop ຢູ່ ແລ້ວ token ຫາຍ (ອອກຈາກລະບົບໃນແຖບອື່ນ, ລຶບ storage) ຫຼື ໝົດອາຍຸ → /login ທັນທີ;
 *    ແຖບອື່ນເຂົ້າລະບົບເປັນບັນຊີອື່ນ (token ປ່ຽນ) → ໂຫຼດໃໝ່ ບໍ່ໃຫ້ເຫັນຂໍ້ມູນຂອງບັນຊີເກົ່າ
 * token ທີ່ backend ປະຕິເສດລະຫວ່າງໃຊ້ງານ (401) ຖືກຈັບຢູ່ interceptor ຂອງ utils/configApi.ts (fetch: utils/session.goToLogin).
 */
function App(): React.ReactElement {
  const t = useT();
  const [session, setSession] = useState<Session>(() => (isTokenExpired() ? 'invalid' : 'checking'));
  /** ຍັງລໍຄຳຕອບຂອງ api ຢູ່ (checking / offline) */
  const verifying = session === 'checking' || session === 'offline';

  useEffect(() => {
    if (!verifying) return;
    let alive = true;
    let retry: number | undefined;
    const verify = () => {
      // token ໝົດອາຍຸ ຫຼື ຖືກລຶບ ລະຫວ່າງທີ່ລໍ api
      if (isTokenExpired()) return setSession('invalid');
      getApi('/user/session')
        .then(() => alive && setSession('ok'))
        .catch((error) => {
          if (!alive) return;
          const status = axios.isAxiosError(error) ? error.response?.status : undefined;
          if (status === 401 || status === 403) return setSession('invalid');
          setSession('offline');
          retry = window.setTimeout(verify, RETRY_EVERY_MS);
        });
    };
    verify();
    return () => {
      alive = false;
      window.clearTimeout(retry);
    };
  }, [verifying]);

  useEffect(() => {
    if (session !== 'ok') return;
    const started = getToken();
    const check = () => {
      const token = getToken();
      if (!token || isTokenExpired()) setSession('invalid');
      else if (token !== started) window.location.reload();
    };
    // ແຖບອື່ນປ່ຽນ storage = ຮູ້ທັນທີ; ກັບມາແຖບນີ້ / ທຸກ 2 ວິນາທີ = ກວດອີກ (ລຶບໃນແຖບດຽວກັນບໍ່ມີ event)
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => document.visibilityState === 'visible' && check();
    window.addEventListener('storage', check);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', check);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [session]);

  if (session === 'invalid') {
    localStorage.removeItem('token');
    return <Navigate to="/login" replace />;
  }
  if (verifying) return <Loader center size="md" vertical content={session === 'offline' ? t('sessionOffline') : undefined} />;
  // fs-15px — ຂະໜາດໂຕໜັງສືຂອງ desktop ດຽວກັບ .app ຂອງໂປຣເຈັກຕົ້ນແບບ
  return (
    <div className="fs-15px">
      <Outlet />
    </div>
  );
}

export default App;
