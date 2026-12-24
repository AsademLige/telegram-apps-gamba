// ?debug=1 — автономный запуск без Telegram и API, спины считает local_play.js.
export const DEBUG_MODE = Boolean(window.GAMBA_DEBUG_BOOT);

export const tg = DEBUG_MODE ? null : (window.Telegram?.WebApp || null);

// Чат для ачивок и лога побед приходит как startapp=<chat_id>.
export const startParamRaw = tg?.initDataUnsafe?.start_param || "";

if (!DEBUG_MODE && tg) { tg.ready(); tg.expand(); }

window.GAMBA_API_URL = window.GAMBA_API_URL || window.API_URL || "https://jesterapi.duckdns.org";

export const initData = DEBUG_MODE ? "" : (tg?.initData || "");
