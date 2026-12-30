// BROWSER SIDE: loads glTF models (.glb / .gltf) from public/. Each file is fetched once;
// every caller gets its own clone. Game logic never imports this — only views do.
import type { Group, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<Group>>();

// Path relative to public/, e.g. 'assets/weapons/rifle-basic.glb'.
export function assetUrl(path: string): string {
  return import.meta.env.BASE_URL + path;
}

// Resolves to a fresh copy of the model's scene; rejects if the file is missing or broken.
export function loadModel(path: string): Promise<Object3D> {
  let pending = cache.get(path);
  if (!pending) {
    pending = loader.loadAsync(assetUrl(path)).then((gltf) => gltf.scene);
    cache.set(path, pending);
  }
  return pending.then((scene) => scene.clone(true));
}
