import { renderScene, sceneNames } from './renders/index.mjs';

window.__sceneNames = sceneNames;
window.__render = async (name, opts = {}) => {
  const result = await renderScene(name, opts);
  if (typeof result === 'string') return result;
  return result.toDataURL('image/png');
};
window.__ready = true;
