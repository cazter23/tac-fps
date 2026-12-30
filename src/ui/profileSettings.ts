import type { ProfileStore } from '../progression/profile.ts';
import { actions, button, element } from './dom.ts';

export function createProfileSettings(profile: ProfileStore): HTMLElement {
  const json = element('textarea');
  json.rows = 8;
  json.spellcheck = false;
  const status = element('p', { className: 'profile-status' });
  status.setAttribute('role', 'status');

  const exportProgress = button('Export JSON', () => {
    json.value = profile.exportJson();
    json.focus();
    json.select();
    status.textContent = 'Profile ready to copy.';
  }, 'button secondary');

  const importProgress = button('Import and replace progress', () => {
    try {
      profile.importJson(json.value);
      status.textContent = 'Progress imported.';
    } catch {
      status.textContent = 'Could not import progress. Check the profile JSON and browser storage.';
    }
  }, 'button secondary');

  const reset = button('Reset progress', () => {
    if (!globalThis.confirm('Reset progress? This clears currency, unlocks, and operation records.')) return;
    try {
      profile.reset();
      status.textContent = 'Progress reset.';
    } catch {
      status.textContent = 'Could not reset progress. Try again.';
    }
  }, 'button secondary profile-reset');

  return element('section', { className: 'panel settings-panel profile-panel' },
    element('h2', { text: 'Profile' }),
    element('p', { className: 'muted', text: 'Copy your exported profile for a backup, or paste one to restore it.' }),
    element('label', { className: 'settings-field' }, element('span', { text: 'Profile JSON' }), json),
    actions(exportProgress, importProgress, reset),
    status);
}
