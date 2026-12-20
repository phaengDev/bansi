import React from 'react';

/** ແຖບພັບ 3 ທ່ອນ ຂອງໂລໂກ້ Ensure Line (public/assets/img/logo/ensure-line.png) ແຕ້ມເປັນ vector ໃຫ້ຂະຫຍາຍໄດ້ບໍ່ແຕກ */
const TOP = 'M217 35 L300 118 C313 152 296 184 247 211 L176 141 C159 123 159 100 174 82 Z';
const MIDDLE = 'M300 118 L336 154 C362 181 362 217 338 246 L222 366 C214 375 210 387 214 400 L178 358 C150 327 150 290 178 262 L276 176 C298 158 308 141 300 118 Z';
const BOTTOM = 'M280 306 L340 365 C354 380 354 403 341 419 L288 477 L214 400 C210 387 214 375 222 366 Z';

const LoginRibbon: React.FC = () => (
    <svg className="bansi-login-ribbon" viewBox="150 28 214 456" aria-hidden="true" focusable="false">
        <defs>
            <linearGradient id="login-ribbon-top" x1="170" y1="60" x2="290" y2="190" gradientUnits="userSpaceOnUse">
                <stop stopColor="#86e01e" />
                <stop offset="0.5" stopColor="#2fa32b" />
                <stop offset="1" stopColor="#06492a" />
            </linearGradient>
            <linearGradient id="login-ribbon-middle" x1="345" y1="140" x2="175" y2="370" gradientUnits="userSpaceOnUse">
                <stop stopColor="#8fd42c" />
                <stop offset="0.28" stopColor="#c3ea4a" />
                <stop offset="0.6" stopColor="#3fb53a" />
                <stop offset="1" stopColor="#0c8a47" />
            </linearGradient>
            <linearGradient id="login-ribbon-bottom" x1="232" y1="345" x2="330" y2="440" gradientUnits="userSpaceOnUse">
                <stop stopColor="#04371f" />
                <stop offset="0.55" stopColor="#1d8a35" />
                <stop offset="1" stopColor="#5cc62a" />
            </linearGradient>
            <linearGradient id="login-ribbon-sheen" x1="0" y1="0" x2="1" y2="0">
                <stop stopColor="#fff" stopOpacity="0" />
                <stop offset="0.5" stopColor="#fff" stopOpacity="0.42" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <clipPath id="login-ribbon-clip">
                <path d={MIDDLE} />
            </clipPath>
        </defs>
        <path className="is-top" d={TOP} fill="url(#login-ribbon-top)" />
        <path className="is-bottom" d={BOTTOM} fill="url(#login-ribbon-bottom)" />
        <g className="is-middle">
            <path d={MIDDLE} fill="url(#login-ribbon-middle)" />
            {/* ແສງແລ່ນຜ່ານແຖບກາງ */}
            <g clipPath="url(#login-ribbon-clip)">
                <rect className="bansi-login-sheen" x="60" y="40" width="70" height="440" fill="url(#login-ribbon-sheen)" />
            </g>
        </g>
    </svg>
);

export default LoginRibbon;
