import { finalScenes } from './final.mjs';

export const scenes = { ...finalScenes };
export const sceneNames = Object.keys(scenes);

export async function renderScene(name, opts = {}) {
  const fn = scenes[name];
  if (!fn) throw new Error('Unknown scene: ' + name);
  return fn(opts);
}
