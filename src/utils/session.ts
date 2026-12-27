/**
 * ກັບໄປໜ້າ login ທັນທີ (ລຶບ token) — ໃຊ້ເມື່ອ token ຫາຍ / ໝົດອາຍຸ / api ຕອບ 401 ຈາກ fetch
 * (axios ທຸກໂຕເອີ້ນຜ່ານ interceptor ຢູ່ utils/configApi.ts)
 */
export const goToLogin = () => {
  localStorage.removeItem('token');
  if (window.location.pathname !== '/login') window.location.replace('/login');
};
