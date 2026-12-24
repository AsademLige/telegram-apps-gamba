import { DEBUG_MODE, initData } from './context.js';

export async function loadEnvConfig() {
  try {
    const response = await fetch('/.env');
    if (response.ok) {
      const values = {};
      for (const line of await response.text().split('\n')) {
        const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
        if (match) values[match[1]] = match[2].replace(/^["']|["']$/g, '');
      }
      window.GAMBA_API_URL = values.GAMBA_API_URL || values.API_URL || window.GAMBA_API_URL;
    }
  } catch (error) {
    console.warn("Файл .env не найден, используется значение по умолчанию");
  } finally {
    window.GAMBA_API_URL = window.GAMBA_API_URL.replace(/\/$/, "");
  }
}

export async function apiRequest(path, options = {}) {
  if (DEBUG_MODE) throw new Error("API отключён в debug-режиме");
  if (!initData) throw new Error("Telegram initData недоступен");
  const response = await fetch(`${window.GAMBA_API_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", "X-Init-Data": initData, ...(options.headers || {}) }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload.detail;
    const message = (detail && typeof detail === "object")
      ? (detail.message || detail.code || `HTTP ${response.status}`)
      : (detail || `HTTP ${response.status}`);
    const error = new Error(message);
    error.detail = detail;
    error.status = response.status;
    throw error;
  }
  return payload;
}
