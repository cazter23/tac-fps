import type { BrowserInput } from '../core/input.ts';
import { createSettings, getSettings } from '../settings/settings.ts';
import { resolveBindings } from '../settings/bindings.ts';
import type { KeyBindings } from '../types/common.ts';
import type { MissionData } from '../types/mission.ts';
import type { Settings } from '../types/progression.ts';
import { button, element } from '../ui/dom.ts';
import { mountSettings } from '../ui/settings.ts';

interface PauseMenuOptions {
  hud: HTMLElement;
  canvas: HTMLCanvasElement;
  mission: MissionData;
  deployed: boolean;
  input: BrowserInput;
  initialBindings: KeyBindings;
  deploymentEnded(): boolean;
  debugCheats: boolean;
  applySettings(snapshot: Settings): void;
  unlockAudio(): void;
  onLockChange(): void;
  leaveForHub(): void;
}

const mouseLabels: Record<string, string> = { Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click' };

export function mountPauseMenu({
  hud, canvas, mission, deployed, input, initialBindings, deploymentEnded, debugCheats,
  applySettings, unlockAudio, onLockChange, leaveForHub,
}: PauseMenuOptions) {
  const lifecycle = new AbortController();
  const listen = { signal: lifecycle.signal };
  const settings = createSettings();
  let bindings = initialBindings;
  let locked = false;

  const movement = element('div', { className: 'movement' });
  const combat = element('div', { className: 'combat' });
  const settingsButton = button('Settings', openSettings);
  const hubButton = button('Operations room', event => {
    event.stopPropagation();
    leaveForHub();
  }, 'button secondary');
  const overlay = element('div', { className: 'overlay' },
    element('div', { className: 'title', text: mission.name }),
    element('div', { className: 'hint', text: 'Click to play · ' + mission.briefingText }),
    element('div', { className: 'keys' }, movement, combat,
      ...(debugCheats
        ? ['Debug: F2 spawn guard ahead (unaware) · F7 spawn guard (hostile) · F4 god mode · F6 clear guards · F3 readout · F8 jump to next map anchor']
        : [])),
    settingsButton, hubButton,
  );
  const settingsPanel = element('div', { className: 'pause-settings' });
  settingsPanel.hidden = true;
  hud.append(overlay, settingsPanel);

  function bindingLabel(action: string): string {
    const codes = bindings[action] ?? [];
    const labels = codes.map(code => mouseLabels[code] ?? code.replace(/^(Key|Digit)/, '')
      .replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1'));
    return [...new Set(labels)].join('/') || 'Unbound';
  }

  function updateSettings(snapshot: Settings): Settings {
    const nextBindings = resolveBindings(snapshot.keybindings);
    if (JSON.stringify(nextBindings) !== JSON.stringify(bindings)) {
      bindings = nextBindings;
      input.setBindings(bindings);
    }
    applySettings(snapshot);
    const move = ['move-forward', 'move-left', 'move-back', 'move-right'].map(bindingLabel).join(' ');
    movement.textContent = [
      `${move} move`, `${bindingLabel('slow-walk')} slow-walk`, `${bindingLabel('crouch')} crouch`,
      `${bindingLabel('lean-left')} / ${bindingLabel('lean-right')} lean`, `${bindingLabel('vault')} vault`,
    ].join(' · ');
    combat.textContent = [
      `${bindingLabel('fire')} fire`, `${bindingLabel('fire-mode')} semi/auto`,
      `${bindingLabel('reload')} ${deployed ? 'reload' : 'reload or restart'}`,
      `${bindingLabel('interact')} recruit hostage or use door`,
      `${bindingLabel('switch-weapon')} switch weapon`,
      `${bindingLabel('kick')} kick door`, 'Esc pause',
    ].join(' · ');
    return snapshot;
  }
  updateSettings(getSettings());

  const liveSettings = {
    getSettings,
    updateSettings: (patch: Partial<Settings>) => updateSettings(settings.updateSettings(patch)),
    resetBindings: () => updateSettings(settings.resetBindings()),
  };

  function closeSettings(): void {
    settingsPanel.hidden = true;
    overlay.style.display = 'flex';
    settingsButton.focus();
  }

  function openSettings(event: MouseEvent): void {
    event.stopPropagation();
    mountSettings(settingsPanel, { settings: liveSettings, profile: null });
    const back = button('Back to game', closeSettings, 'button back-to-game');
    settingsPanel.prepend(back);
    overlay.style.display = 'none';
    settingsPanel.hidden = false;
    back.focus();
  }

  function releasePointer(): void {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  async function lockPointer(): Promise<void> {
    if (lifecycle.signal.aborted || deploymentEnded()) return;
    unlockAudio();
    updateSettings(getSettings());
    try {
      await canvas.requestPointerLock({ unadjustedMovement: true });
    } catch {
      if (lifecycle.signal.aborted) return;
      try { await canvas.requestPointerLock(); } catch { /* user can click again */ }
    }
    if (lifecycle.signal.aborted) releasePointer();
  }

  overlay.addEventListener('click', lockPointer, listen);
  canvas.addEventListener('click', () => { if (!locked) void lockPointer(); }, listen);
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    input.releaseAll();
    input.enabled = locked;
    onLockChange();
    overlay.style.display = locked || deploymentEnded() || !settingsPanel.hidden ? 'none' : 'flex';
  }, listen);
  window.addEventListener('contextmenu', event => event.preventDefault(), listen);
  window.addEventListener('keydown', event => {
    if (!settingsPanel.hidden && event.code === 'Escape' && !event.defaultPrevented) closeSettings();
  }, listen);

  return {
    get locked() { return locked; },
    bindingLabel,
    endDeployment(): void {
      overlay.style.display = 'none';
      releasePointer();
    },
    dispose(): void {
      lifecycle.abort();
      locked = false;
      input.enabled = false;
      input.releaseAll();
      releasePointer();
      overlay.remove();
      settingsPanel.remove();
    },
  };
}
