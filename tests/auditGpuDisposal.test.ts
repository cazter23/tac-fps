import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  SHARED_MODEL_RESOURCE,
  createModelLoader,
  disposeOwnedResources,
  isSharedAssetObject,
  markSharedAsset,
} from '../src/assets/models.ts';
import { config } from '../src/config/index.ts';
import { createEventBus } from '../src/game/events.ts';
import type { EventBus, EventListener as GameEventListener, EventName, WeaponDef } from '../src/types/index.ts';
import { createHitMarksView } from '../src/weapons/hitMarksView.ts';
import {
  createViewModel,
  type ViewModelAssetsConfig,
  type ViewModelGame,
  type ViewModelWeapon,
} from '../src/weapons/viewModel.ts';

interface Disposable {
  dispose(): void;
}

function spyDispose(resource: Disposable): () => number {
  const original = resource.dispose.bind(resource);
  let calls = 0;
  resource.dispose = () => {
    calls += 1;
    original();
  };
  return () => calls;
}

function makeStubWeapon(id: string, reloadSeconds = 2): ViewModelWeapon {
  const weaponsById: Record<string, WeaponDef> = config.weapons;
  const baseDef = weaponsById[id] ?? config.weapons['rifle-basic'];
  return {
    def: { ...baseDef, id, reloadSeconds },
    reloading: () => false,
    reloadLeft: 0,
  };
}

function makeModelPrototype() {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry(0.1, 0.1, 0.4);
  const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const material = new THREE.MeshLambertMaterial({ color: 0x888888, map: texture });
  const body = new THREE.Mesh(geometry, material);
  body.name = 'receiver';
  root.add(body);
  return { root, body, geometry, material, texture };
}

test('createHitMarksView.dispose() disposes InstancedMesh, geometry, and material', () => {
  const scene = new THREE.Scene();
  const events = createEventBus();
  const view = createHitMarksView(scene, events, config.render.hitMarks);

  assert.ok(view.mesh.material instanceof THREE.Material);
  const meshDisposed = spyDispose(view.mesh);
  const geometryDisposed = spyDispose(view.mesh.geometry);
  const materialDisposed = spyDispose(view.mesh.material);

  assert.equal(scene.children.includes(view.mesh), true);
  view.dispose();

  assert.equal(scene.children.includes(view.mesh), false);
  assert.equal(meshDisposed(), 1);
  assert.equal(geometryDisposed(), 1);
  assert.equal(materialDisposed(), 1);

  events.emit('shot-hit', {
    weaponId: 'rifle-basic',
    point: { x: 0, y: 1, z: -2 },
    normal: { x: 0, y: 0, z: 1 },
    distance: 2,
    kind: 'wall',
  });
  assert.equal(view.mesh.count, 0);
});

test('createViewModel.dispose() disposes standIn geometry and material when no model is loaded', () => {
  const camera = new THREE.Object3D();
  const events = createEventBus();
  const rifle = makeStubWeapon('rifle-basic');
  const game: ViewModelGame = { weapons: { primary: rifle }, weapon: rifle, events };
  const assets: ViewModelAssetsConfig = {
    weapons: {
      'rifle-basic': {
        ...config.assets.weapons['rifle-basic'],
        model: null,
      },
    },
  };

  const viewModel = createViewModel(camera, game, config.render, assets);
  assert.equal(camera.children.length, 1);
  const group = camera.children[0];
  const standIn = group.children.find((child): child is THREE.Mesh => child instanceof THREE.Mesh);
  assert.ok(standIn instanceof THREE.Mesh);
  assert.ok(standIn.material instanceof THREE.Material);

  const geoDisposed = spyDispose(standIn.geometry);
  const matDisposed = spyDispose(standIn.material);

  viewModel.dispose();

  assert.equal(camera.children.length, 0);
  assert.equal(geoDisposed(), 1);
  assert.equal(matDisposed(), 1);
});

test('createViewModel.dispose() disposes procedural hands without disposing shared GLTF resources', async () => {
  const prototype = makeModelPrototype();
  const sharedGeoDisposed = spyDispose(prototype.geometry);
  const sharedMatDisposed = spyDispose(prototype.material);
  const sharedTexDisposed = spyDispose(prototype.texture);

  const loader = createModelLoader(async () => prototype.root);
  const camera = new THREE.Object3D();
  const events = createEventBus();
  const rifle = makeStubWeapon('rifle-basic');
  const game: ViewModelGame = { weapons: { primary: rifle }, weapon: rifle, events };

  const viewModel = createViewModel(
    camera,
    game,
    config.render,
    config.assets,
    undefined,
    path => loader.load(path),
  );

  // Flush the model load microtask queue so the cloned GLTF and procedural hands attach.
  await new Promise<void>(resolve => { setImmediate(resolve); });

  assert.equal(camera.children.length, 1);
  const group = camera.children[0];
  const sharedMeshes: THREE.Mesh[] = [];
  const proceduralMeshes: THREE.Mesh[] = [];
  group.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (isSharedAssetObject(obj)) sharedMeshes.push(obj);
    else proceduralMeshes.push(obj);
  });

  assert.equal(sharedMeshes.length, 1, 'cloned GLTF mesh is tagged as shared');
  assert.equal(sharedMeshes[0].geometry, prototype.geometry);
  assert.equal(sharedMeshes[0].material, prototype.material);
  assert.ok(proceduralMeshes.length >= 4, 'procedural hand arms and palms are attached and untagged');

  const proceduralGeos = new Set<THREE.BufferGeometry>(proceduralMeshes.map(mesh => mesh.geometry));
  const proceduralMats = new Set<THREE.Material>();
  for (const mesh of proceduralMeshes) {
    if (Array.isArray(mesh.material)) {
      for (const material of mesh.material) proceduralMats.add(material);
    } else {
      proceduralMats.add(mesh.material);
    }
  }
  const geoSpies = [...proceduralGeos].map(spyDispose);
  const matSpies = [...proceduralMats].map(spyDispose);

  viewModel.dispose();

  assert.equal(camera.children.length, 0);
  for (const count of geoSpies) assert.equal(count(), 1, 'each procedural hand geometry is disposed once');
  for (const count of matSpies) assert.equal(count(), 1, 'each procedural hand material is disposed once');
  assert.equal(sharedGeoDisposed(), 0, 'cached GLTF geometry must not be disposed');
  assert.equal(sharedMatDisposed(), 0, 'cached GLTF material must not be disposed');
  assert.equal(sharedTexDisposed(), 0, 'cached GLTF texture must not be disposed');
});

test('createViewModel ignores late-resolving model loads after dispose()', async () => {
  let resolveModel: ((model: THREE.Object3D) => void) | undefined;
  const deferred = new Promise<THREE.Object3D>(resolve => { resolveModel = resolve; });
  const camera = new THREE.Object3D();
  const events = createEventBus();
  const rifle = makeStubWeapon('rifle-basic');
  const game: ViewModelGame = { weapons: { primary: rifle }, weapon: rifle, events };

  const viewModel = createViewModel(
    camera,
    game,
    config.render,
    config.assets,
    undefined,
    () => deferred,
  );
  const group = camera.children[0];
  const standIn = group.children.find((child): child is THREE.Mesh => child instanceof THREE.Mesh);
  assert.ok(standIn instanceof THREE.Mesh);
  assert.ok(standIn.material instanceof THREE.Material);
  const standInGeoDisposed = spyDispose(standIn.geometry);
  const standInMatDisposed = spyDispose(standIn.material);

  viewModel.dispose();
  assert.equal(standInGeoDisposed(), 1);
  assert.equal(standInMatDisposed(), 1);

  assert.ok(resolveModel);
  resolveModel(markSharedAsset(makeModelPrototype().root));
  await new Promise<void>(resolve => { setImmediate(resolve); });

  assert.equal(camera.children.length, 0);
  assert.equal(group.children.length, 0);
  assert.equal(standInGeoDisposed(), 1, 'standIn is not double-disposed on late resolve');
});

test('createViewModel reacts to weapon-switched, supports direct fallback, and unsubscribes on dispose', () => {
  const camera = new THREE.Object3D();
  const events = createEventBus();
  const rifle = makeStubWeapon('rifle-basic');
  const pistol = makeStubWeapon('pistol-basic');
  const game: ViewModelGame = { weapons: { primary: rifle, secondary: pistol }, weapon: rifle, events };
  const noModelAssets: ViewModelAssetsConfig = {
    weapons: {
      'rifle-basic': { ...config.assets.weapons['rifle-basic'], model: null },
      'pistol-basic': { ...config.assets.weapons['pistol-basic'], model: null },
    },
  };

  const viewModel = createViewModel(camera, game, config.render, noModelAssets);
  const [rifleGroup, pistolGroup] = camera.children;
  const travel = config.render.viewModel.switchTravelSeconds;

  viewModel.update(0.016);
  assert.equal(rifleGroup.visible, true);
  assert.equal(pistolGroup.visible, false);
  const restY = rifleGroup.position.y;

  // Emitting 'weapon-switched' drives the switch-lower transition even before/without polling mutation.
  events.emit('weapon-switched', { from: 'rifle-basic', to: 'pistol-basic' });
  viewModel.update(travel * 0.5);
  assert.equal(rifleGroup.visible, true, 'still lowering previous weapon mid-switch');
  assert.ok(rifleGroup.position.y < restY, 'weapon dips during switch-lower');

  viewModel.update(travel * 0.6);
  assert.equal(rifleGroup.visible, false);
  assert.equal(pistolGroup.visible, true, 'swaps to new weapon at bottom of dip');

  viewModel.update(travel);
  assert.equal(pistolGroup.position.y, restY, 'raises new weapon back to rest');

  // Direct mutation fallback without emitting 'weapon-switched'.
  game.weapon = pistol;
  viewModel.update(0.016);
  game.weapon = rifle;
  viewModel.update(travel);
  assert.equal(rifleGroup.visible, true, 'fallback polling switches back to rifle');
  assert.equal(pistolGroup.visible, false);

  // Dispose unsubscribes 'weapon-switched' listener.
  const originalOn = events.on;
  let activeListeners = 0;
  const trackedBus = createEventBus();
  const wrappedBus: EventBus = {
    ...trackedBus,
    on<K extends EventName>(name: K, fn: GameEventListener<K>): () => void {
      if (name === 'weapon-switched') activeListeners += 1;
      const unsub = trackedBus.on(name, fn);
      return () => {
        if (name === 'weapon-switched') activeListeners -= 1;
        unsub();
      };
    },
  };
  assert.equal(typeof originalOn, 'function');

  viewModel.dispose();

  const trackedVm = createViewModel(
    new THREE.Object3D(),
    { weapons: { primary: rifle, secondary: pistol }, weapon: rifle, events: wrappedBus },
    config.render,
    noModelAssets,
  );
  assert.equal(activeListeners, 1);
  trackedVm.dispose();
  assert.equal(activeListeners, 0, 'dispose() unsubscribes weapon-switched listener');
});

test('models.ts marks shared assets across clones and evicts rejected loads from cache', async () => {
  const prototype = makeModelPrototype();
  let attempts = 0;
  const loader = createModelLoader(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('transient network failure');
    return prototype.root;
  });

  await assert.rejects(() => loader.load('assets/weapons/rifle-basic.glb'), /transient network failure/);
  assert.equal(attempts, 1);

  const firstClone = await loader.load('assets/weapons/rifle-basic.glb');
  const secondClone = await loader.load('assets/weapons/rifle-basic.glb');
  assert.equal(attempts, 2, 'evicted failed load retries once, then caches success');
  assert.notEqual(firstClone, secondClone);
  assert.equal(firstClone.userData[SHARED_MODEL_RESOURCE], true);
  assert.equal(isSharedAssetObject(firstClone), true);
  const firstReceiver = firstClone.getObjectByName('receiver');
  const secondReceiver = secondClone.getObjectByName('receiver');
  assert.ok(firstReceiver);
  assert.ok(secondReceiver);
  assert.equal(isSharedAssetObject(firstReceiver), true);
  assert.equal(isSharedAssetObject(secondReceiver), true);

  // Procedural child attached to a clone is NOT flagged as shared.
  const procedural = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  firstClone.add(procedural);
  assert.equal(isSharedAssetObject(procedural), false);
});

test('disposeOwnedResources preserves shared GLTF resources in scene traversal while disposing owned meshes', () => {
  const scene = new THREE.Scene();
  const shared = markSharedAsset(makeModelPrototype().root).clone(true);
  const sharedMesh = shared.getObjectByName('receiver');
  assert.ok(sharedMesh instanceof THREE.Mesh);
  assert.ok(sharedMesh.material instanceof THREE.MeshLambertMaterial);
  assert.ok(sharedMesh.material.map instanceof THREE.Texture);
  const sharedGeoDisposed = spyDispose(sharedMesh.geometry);
  const sharedMatDisposed = spyDispose(sharedMesh.material);
  const sharedTexDisposed = spyDispose(sharedMesh.material.map);

  const ownedTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  const ownedMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ map: ownedTex }),
  );
  const ownedGeoDisposed = spyDispose(ownedMesh.geometry);
  const ownedMatDisposed = spyDispose(ownedMesh.material);
  const ownedTexDisposed = spyDispose(ownedTex);

  const instanced = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial(),
    4,
  );
  const instancedDisposed = spyDispose(instanced);
  const instancedGeoDisposed = spyDispose(instanced.geometry);
  const instancedMatDisposed = spyDispose(instanced.material);

  // Attach an owned child under the shared root (like procedural hands) and top-level owned objects.
  shared.add(ownedMesh);
  scene.add(shared, instanced);

  disposeOwnedResources(scene);

  assert.equal(sharedGeoDisposed(), 0);
  assert.equal(sharedMatDisposed(), 0);
  assert.equal(sharedTexDisposed(), 0);
  assert.equal(ownedGeoDisposed(), 1);
  assert.equal(ownedMatDisposed(), 1);
  assert.equal(ownedTexDisposed(), 1);
  assert.equal(instancedDisposed(), 1);
  assert.equal(instancedGeoDisposed(), 1);
  assert.equal(instancedMatDisposed(), 1);
});
