import { loadEnvConfig } from './api.js';
import { DEBUG_MODE } from './context.js';
import { initScene, sceneState } from './scene.js';
import { bindGame, loadState, renderCounters, syncBet } from './game.js';
import { maybeRunTutorial, resetTutorial } from './onboarding.js';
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
  // ?tutorial=1 снимает отметки пройденных столов: иначе с каждого телефона
  // обучение смотрелось бы один раз в жизни, а подкрутить его надо на каждом кадре.
  if (new URLSearchParams(window.location.search).get('tutorial') === '1') resetTutorial();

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
    // Автомат — стартовый стол: на него входят без switchMode, поэтому его тур
    // запускается здесь, а все остальные — в конце switchMode.
    maybeRunTutorial(sceneState.mode);
  } catch (error) {
    console.error('[gamba] запуск не удался', error);
    showFatal(error.message);
  }
})();
