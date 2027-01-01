// BROWSER SIDE: loads glTF models (.glb / .gltf) from public/. Each file is fetched once;
// every caller gets its own clone. Game logic never imports this — only views do.
import { InstancedMesh, Line, Mesh, type Object3D, Points, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const SHARED_MODEL_RESOURCE = 'sharedAsset' as const;

interface DisposableResource {
  dispose(): void;
}

export interface ModelLoader {
  load(path: string): Promise<Object3D>;
}

// Tags every node in a cached GLTF prototype subtree. Object3D.clone(true) copies userData,
// while procedural children attached later (such as view-model hands) remain unmarked.
export function markSharedAsset<T extends Object3D>(root: T): T {
  root.traverse((object) => {
    object.userData[SHARED_MODEL_RESOURCE] = true;
  });
  return root;
}

export function isSharedAssetObject(object: Object3D): boolean {
  return object.userData?.[SHARED_MODEL_RESOURCE] === true;
}

function collectObjectResources(object: Object3D, target: Set<DisposableResource>): void {
  if (object instanceof InstancedMesh) target.add(object);
  if (object instanceof Mesh || object instanceof Line || object instanceof Points) {
    if (object.geometry) target.add(object.geometry);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material) continue;
      target.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof Texture) target.add(value);
      }
    }
  }
}

// Disposes GPU resources owned by non-shared nodes under root without touching resources
// shared with cached GLTF prototypes.
export function disposeOwnedResources(root: Object3D): void {
  const shared = new Set<DisposableResource>();
  const owned = new Set<DisposableResource>();
  root.traverse((object) => {
    collectObjectResources(object, isSharedAssetObject(object) ? shared : owned);
  });
  for (const resource of owned) {
    if (!shared.has(resource)) resource.dispose();
  }
}

export function createModelLoader(
  loadScene: (path: string) => Promise<Object3D>,
): ModelLoader {
  const cache = new Map<string, Promise<Object3D>>();
  return {
    load(path: string): Promise<Object3D> {
      let pending = cache.get(path);
      if (!pending) {
        let initial: Promise<Object3D>;
        try {
          initial = loadScene(path);
        } catch (err) {
          initial = Promise.reject(err);
        }
        const request = initial
          .then((scene) => markSharedAsset(scene))
          .catch((err: unknown) => {
            if (cache.get(path) === request) cache.delete(path);
            throw err;
          });
        cache.set(path, request);
        pending = request;
      }
      return pending.then((scene) => scene.clone(true));
    },
  };
}

let gltfLoader: GLTFLoader | null = null;
function getGltfLoader(): GLTFLoader {
  if (!gltfLoader) gltfLoader = new GLTFLoader();
  return gltfLoader;
}

// Path relative to public/, e.g. 'assets/weapons/rifle-basic.glb'.
export function assetUrl(path: string): string {
  return (import.meta.env?.BASE_URL ?? '/') + path;
}

const defaultLoader = createModelLoader((path) =>
  getGltfLoader().loadAsync(assetUrl(path)).then((gltf) => gltf.scene),
);

// Resolves to a fresh copy of the model's scene; rejects if the file is missing or broken.
export function loadModel(path: string): Promise<Object3D> {
  return defaultLoader.load(path);
}
