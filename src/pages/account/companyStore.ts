import { useEffect, useSyncExternalStore } from 'react';
import { getApi } from '../../utils/configApi';
import type { Company } from '../hr/hrApi';

/**
 * ຂໍ້ມູນບໍລິສັດທີ່ login ຢູ່ (GET /company) — ໂຫຼດເທື່ອດຽວຕໍ່ການເປີດໜ້າເວັບ ໃຊ້ຮ່ວມກັນທຸກບ່ອນ (ຫົວສະລິບ, ງົບການເງິນ, ໃບພິມ,
 * ແຖບ browser). ບັນທຶກຂໍ້ມູນບໍລິສັດແລ້ວ ເອີ້ນ setCompanyData ໃຫ້ທຸກບ່ອນເຫັນທັນທີ
 */
let company: Company | null | undefined;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** ໂຫຼດໃໝ່ຈາກ api (ໂຫຼດບໍ່ໄດ້ = ໃຊ້ຄ່າເກົ່າ) */
export const refreshCompany = () => {
  loading ??= getApi('/company')
    .then((res) => {
      company = res.data?.data ?? null;
      notify();
    })
    .catch(() => {
      if (company === undefined) {
        company = null;
        notify();
      }
    })
    .finally(() => {
      loading = null;
    });
  return loading;
};

/** ຂໍ້ມູນໃໝ່ຫຼັງບັນທຶກ (ໜ້າຂໍ້ມູນບໍລິສັດ) */
export const setCompanyData = (next: Company | null) => {
  company = next;
  notify();
};

/** ລໍຖ້າຂໍ້ມູນບໍລິສັດ (ໂຫຼດແລ້ວ = ໃຊ້ຄ່າທີ່ມີ ບໍ່ດຶງໃໝ່) — ສຳລັບບ່ອນທີ່ຕ້ອງການຄ່າເທື່ອດຽວຕອນເລີ່ມ (ແບບຟອມເອກະສານ) */
export const companyReady = async (): Promise<Company | null> => {
  if (company === undefined) await refreshCompany();
  return company ?? null;
};

/** ຂໍ້ມູນບໍລິສັດ — null = ຍັງບໍ່ໂຫຼດ / ຍັງບໍ່ໄດ້ຕັ້ງ */
export const useCompany = () => {
  useEffect(() => {
    if (company === undefined) refreshCompany();
  }, []);
  return useSyncExternalStore(subscribe, () => company) ?? null;
};

const DEFAULT_TITLE = document.title;
const iconLink = () => document.querySelector<HTMLLinkElement>('link[rel="icon"]');
const DEFAULT_ICON = iconLink()?.getAttribute('href') ?? null;

/**
 * ແຖບ browser ຫຼັງ login = ໂລໂກ້ + ຊື່ຂອງບໍລິສັດ (ບໍ່ມີໂລໂກ້ = ໄອຄອນເດີມ); ອອກຈາກໜ້າ (ໄປ login) = ກັບຄືນຄ່າເດີມ
 */
export const useCompanyBranding = () => {
  const data = useCompany();
  useEffect(() => {
    if (!data) return undefined;
    document.title = data.name_la || DEFAULT_TITLE;
    const link = iconLink();
    if (link && data.logo_url) {
      link.removeAttribute('type');
      link.href = data.logo_url;
    }
    return () => {
      document.title = DEFAULT_TITLE;
      if (link && DEFAULT_ICON) link.href = DEFAULT_ICON;
    };
  }, [data?.name_la, data?.logo_url]); // eslint-disable-line react-hooks/exhaustive-deps
};
