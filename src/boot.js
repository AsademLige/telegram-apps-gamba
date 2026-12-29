import { loadEnvConfig } from './api.js';
import { DEBUG_MODE } from './context.js';
// Импорт раньше scene: загрузчик вешает прогресс на прототипы загрузчиков three,
// а качать начинается только внутри initScene, то есть после выгрузки всех модулей.
import { finishLoading, setLoadingProgress } from './loader.js';
import { initScene, sceneState } from './scene.js';
import { bindGame, loadState, renderCounters, syncBet } from './game.js';
import { maybeRunTutorial, resetTutorial } from './onboarding.js';
// Импорт ради эффекта: слушатель на документе регистрируется при загрузке модуля.
import './music.js';

const el = (id) => document.getElementById(id);

function hideLoading() {
  el('loading').classList.add('hidden');
}

function showFatal(message) {
  const loading = el('loading');
  loading.classList.remove('hidden');
  loading.classList.add('fatal');
  el('loading-status').textContent = `Не удалось загрузить автомат: ${message}`;
  el('loading-progress').classList.add('hidden');
}

(async () => {
  await loadEnvConfig();
  // Первая веха: связь с сервером есть, дальше полосу ведут принятые байты.
  setLoadingProgress(3);
  bindGame();
  // ?tutorial=1 снимает отметки пройденных столов: иначе с каждого телефона
  // обучение смотрелось бы один раз в жизни, а подкрутить его надо на каждом кадре.
  if (new URLSearchParams(window.location.search).get('tutorial') === '1') resetTutorial();

  try {
    await initScene();
    // Сцены готовы: полоска переводится выше байтового потолка на время /gamba/state,
    // чтобы ответ сервера не выглядел зависшей загрузкой.
    setLoadingProgress(94);
    try {
      await loadState();
    } catch (error) {
      console.error('[gamba] состояние не загрузилось', error);
      if (!DEBUG_MODE) el('result-banner').textContent = error.message || 'Нет связи с сервером';
      el('result-banner').className = 'show error';
    }

    syncBet();
    renderCounters();
    // Экран прячется, когда полоска доехала до сотки, а не когда пришли данные:
    // догоняющая анимация рисует последние проценты после последней вехи.
    await finishLoading();
    hideLoading();
    // Автомат — стартовый стол: на него входят без switchMode, поэтому его тур
    // запускается здесь, а все остальные — в конце switchMode.
    maybeRunTutorial(sceneState.mode);
  } catch (error) {
    console.error('[gamba] запуск не удался', error);
    showFatal(error.message);
  }
})();
