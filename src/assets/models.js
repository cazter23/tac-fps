// BROWSER SIDE: loads glTF models (.glb / .gltf) from public/. Each file is fetched once;
// every caller gets its own clone. Game logic never imports this — only views do.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map();   // path -> Promise<THREE.Object3D>

// Path relative to public/, e.g. 'assets/weapons/rifle-basic.glb'.
export function assetUrl(path) {
  return import.meta.env.BASE_URL + path;
}

// Resolves to a fresh copy of the model's scene; rejects if the file is missing or broken.
export function loadModel(path) {
  if (!cache.has(path)) {
    cache.set(path, loader.loadAsync(assetUrl(path)).then((gltf) => gltf.scene));
  }
  return cache.get(path).then((scene) => scene.clone(true));
}
