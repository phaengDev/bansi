import { useEffect, useState } from 'react';
import axios from 'axios';
import { CONFIG } from '../../utils/configApi';

/** ອາກາດຂອງໜ້າເຂົ້າສູ່ລະບົບ — GET /public/weather (ນະຄອນຫຼວງວຽງຈັນ, ຂໍ້ມູນ MET Norway, server ຈຳໄວ້ 30 ນາທີ) */
export type LoginWeather = {
    temperature: number;
    feels_like: number | null;
    symbol: string;
    humidity: number | null;
    days: { date: string; min: number; max: number; symbol: string }[];
};

/** ທ້ອງຟ້າແບບຫຍໍ້ ຈາກສັນຍາລັກຂອງ MET (clearsky_day, lightrainshowers_night, …) */
export type Sky = 'clear' | 'fair' | 'cloudy' | 'rain' | 'thunder' | 'fog';

export const skyOf = (symbol: string): Sky => {
    if (symbol.includes('thunder')) return 'thunder';
    if (/rain|sleet|snow/.test(symbol)) return 'rain';
    if (symbol.startsWith('fog')) return 'fog';
    if (symbol.startsWith('clearsky')) return 'clear';
    return symbol.startsWith('cloudy') ? 'cloudy' : 'fair';
};

/** ຊ່ວງຂອງມື້ — ສີທ້ອງຟ້າ ແລະ ຄຳທັກທາຍ */
export type DayPart = 'morning' | 'day' | 'evening' | 'night';

export const dayPartOf = (hour: number): DayPart => {
    if (hour >= 5 && hour < 10) return 'morning';
    if (hour >= 10 && hour < 16) return 'day';
    return hour >= 16 && hour < 19 ? 'evening' : 'night';
};

const REFRESH_MS = 30 * 60 * 1000;

/** undefined = ກຳລັງໂຫຼດ, null = ບໍ່ມີ (ດຶງບໍ່ໄດ້ / API ລຸ້ນເກົ່າ) — ໜ້າ login ບໍ່ສະແດງອາກາດ ແຕ່ເຂົ້າລະບົບໄດ້ປົກກະຕິ */
export const useLoginWeather = () => {
    const [weather, setWeather] = useState<LoginWeather | null | undefined>(undefined);
    useEffect(() => {
        const abort = new AbortController();
        const load = () =>
            axios.get<LoginWeather>(`${CONFIG.URLAPI}/public/weather`, { signal: abort.signal, timeout: 12_000 })
                .then((res) => setWeather(Number.isFinite(res.data?.temperature) ? res.data : null))
                // ໂຫຼດໃໝ່ບໍ່ໄດ້ = ໃຊ້ຂອງເກົ່າຕໍ່
                .catch(() => { if (!abort.signal.aborted) setWeather((prev) => prev ?? null); });
        load();
        const timer = window.setInterval(load, REFRESH_MS);
        return () => {
            abort.abort();
            window.clearInterval(timer);
        };
    }, []);
    return weather;
};
