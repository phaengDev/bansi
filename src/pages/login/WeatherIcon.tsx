import type { Sky } from './loginWeather';

/** ຮູບອາກາດ (ຕາເວັນ / ເດືອນ + ເມກ + ຝົນ) — night = ໃຊ້ເດືອນແທນຕາເວັນ */
const WeatherIcon = ({ sky, night = false, size }: { sky: Sky; night?: boolean; size: number }) => {
    const alone = sky === 'clear';
    const light = sky === 'clear' || sky === 'fair';
    return (
        <svg className="bansi-login-weather-icon" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
            {light && (
                <g transform={alone ? undefined : 'translate(19 0) scale(0.66)'}>
                    {night ? (
                        <path d="M41 8a25 25 0 1 0 16 33A21 21 0 0 1 41 8Z" fill="#f4e3a8" />
                    ) : (
                        <>
                            <g stroke="#ffcf5c" strokeWidth="4" strokeLinecap="round">
                                {Array.from({ length: 8 }, (_, i) => (
                                    <path key={i} d="M32 4v5" transform={`rotate(${i * 45} 32 32)`} />
                                ))}
                            </g>
                            <circle cx="32" cy="32" r="16" fill="#ffc53d" />
                        </>
                    )}
                </g>
            )}
            {!alone && (
                <g transform={light ? undefined : 'translate(0 -6)'}>
                    {!light && <path d="M27 42a11 11 0 0 1 1-22 15 15 0 0 1 28 5 9 9 0 0 1-2 17Z" fill="#9fb6b8" />}
                    <path d="M17 52a11 11 0 0 1-1-22 15 15 0 0 1 28-3 12.5 12.5 0 0 1 2 25Z" fill="#f3f8f7" />
                </g>
            )}
            {(sky === 'rain' || sky === 'thunder') && (
                <g stroke="#7cc4ff" strokeWidth="3.5" strokeLinecap="round">
                    <path d="M20 51l-3 8M44 51l-3 8" />
                    {sky === 'rain' && <path d="M32 51l-3 8" />}
                </g>
            )}
            {sky === 'thunder' && <path d="M33 40l-8 12h6l-3 11 11-14h-7l4-9Z" fill="#ffc53d" />}
            {sky === 'fog' && <path d="M12 53h34M20 60h32" stroke="#c9d8d8" strokeWidth="3.5" strokeLinecap="round" />}
        </svg>
    );
};

export default WeatherIcon;
