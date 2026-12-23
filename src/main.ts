import './styles/main.css';
import { createGameEngine } from './core/engine';

const appRoot = document.getElementById('app');

if (!appRoot) {
  throw new Error('Could not find #app root element.');
}

const engine = createGameEngine();
engine.mount(appRoot);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    engine.dispose();
  });
}
