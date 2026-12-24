import { loadEnvConfig } from './api.js';
import { DEBUG_MODE } from './context.js';
import { initScene } from './scene.js';
import { bindGame, loadState, renderCounters, syncBet } from './game.js';
// Импорт ради эффекта: слушатель на документе регистрируется при загрузке модуля.
import './music.js';

const el = (id) => document.getElementById(id);

function setProgress(percent) {
  const bar = el('loading-bar');
  if (bar) bar.style.width = `${percent}%`;
}

function hideLoading() {
  el('loading').classList.add('hidden');
}

function showFatal(message) {
  const loading = el('loading');
  loading.classList.remove('hidden');
  loading.classList.add('fatal');
  el('loading-text').textContent = `Не удалось загрузить автомат: ${message}`;
  el('loading-bar-wrap').classList.add('hidden');
}

(async () => {
  await loadEnvConfig();
  bindGame();

  try {
    await initScene(setProgress);
    setProgress(95);

    try {
      await loadState();
    } catch (error) {
      console.error('[gamba] состояние не загрузилось', error);
      if (!DEBUG_MODE) el('result-banner').textContent = error.message || 'Нет связи с сервером';
      el('result-banner').className = 'show error';
    }

    syncBet();
    renderCounters();
    setProgress(100);
    hideLoading();
  } catch (error) {
    console.error('[gamba] запуск не удался', error);
    showFatal(error.message);
  }
})();
