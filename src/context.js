export const DEBUG_MODE = Boolean(window.GAMBA_DEBUG_BOOT);

export const tg = DEBUG_MODE ? null : (window.Telegram?.WebApp || null);

export const startParamRaw = tg?.initDataUnsafe?.start_param || "";

if (!DEBUG_MODE && tg) { tg.ready(); tg.expand(); }

window.GAMBA_API_URL = window.GAMBA_API_URL || window.API_URL || "https://jesterapi.duckdns.org";

export const initData = DEBUG_MODE ? "" : (tg?.initData || "");

const UA = navigator.userAgent || "";
export const IS_IOS = /iP(hone|od|ad)/.test(UA)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const IS_MOBILE = IS_IOS || /Android/i.test(UA);
