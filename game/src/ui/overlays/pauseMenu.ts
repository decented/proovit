/**
 * Pause menu — resume, settings, "hearing things" note, fullscreen, and
 * exit-to-lobby via silent save (motivation brief D11: stop always wins,
 * instantly, with no dialogue and no guilt).
 */

import type { AudioPromptService } from '@core/ports';
import { h, iconLabel, button, overlay, toggleRow } from './dom';

export interface PauseMenuDeps {
  audio: AudioPromptService;
  dayNumber: number;
  onAnimalHomes: () => void;
  onGarden?: () => void;
  picnic?: { key: string; open: () => void };
  onArrange?: () => void;
  onProjects?: () => void;
  onWorlds?: () => void;
  onVillage?: () => void;
  onResume: () => void;
  onSettings: () => void;
  /** Orchestrator performs the silent save, then returns to the lobby. */
  onExitToLobby: () => void;
  /** Music and sounds switches, shown under the day when given. */
  sound?: {
    musicMuted: boolean;
    effectsMuted: boolean;
    onToggleMusic: () => void;
    onToggleEffects: () => void;
  };
}

export interface PauseMenuApi {
  el: HTMLElement;
  destroy(): void;
}

export function createPauseMenu(deps: PauseMenuDeps): PauseMenuApi {
  const parts = overlay({ titleKey: 'pause.title', audio: deps.audio });

  const stack = h('div', 'la-stack');
  const dayLabel = h('div');
  dayLabel.replaceChildren(iconLabel({key:'shell.lobby.day', slots:{day:deps.dayNumber}, audio:deps.audio}));
  stack.append(dayLabel);

  // Rows read "Play …": on means it plays, so the value is NOT muted.
  if (deps.sound) {
    const sound = deps.sound;
    stack.append(
      toggleRow({ key: 'settings.playMusic', value: !sound.musicMuted, audio: deps.audio, onChange: () => sound.onToggleMusic() }),
      toggleRow({ key: 'settings.playSounds', value: !sound.effectsMuted, audio: deps.audio, onChange: () => sound.onToggleEffects() }),
    );
  }

  stack.appendChild(
    button({ key: 'pause.resume', kind: 'primary', audio: deps.audio, onPress: deps.onResume }),
  );
  stack.appendChild(
    button({ key: 'pause.settings', kind: 'secondary', audio: deps.audio, onPress: deps.onSettings }),
  );

  stack.append(button({key:'homes.title',audio:deps.audio,onPress:deps.onAnimalHomes}));
  if (deps.onArrange) stack.append(button({key:'layout.title',audio:deps.audio,onPress:deps.onArrange}));

  if (deps.onGarden) stack.append(button({ key: 'garden.title', audio: deps.audio, onPress: deps.onGarden }));
  if (deps.picnic) stack.append(button({ key: deps.picnic.key, audio: deps.audio, onPress: deps.picnic.open }));

  const fullscreenBtn = button({
    key: 'settings.fullscreen',
    kind: 'secondary',
    audio: deps.audio,
    onPress: () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      else void document.documentElement.requestFullscreen?.().catch(() => undefined);
    },
  });
  stack.appendChild(fullscreenBtn);

  if (deps.onVillage) stack.append(button({ key: 'village.name', audio: deps.audio, onPress: deps.onVillage }));
  if (deps.onProjects) stack.append(button({ key: 'station.farm', audio: deps.audio, onPress: deps.onProjects }));
  if (deps.onWorlds) stack.append(button({ key: 'worlds.choose', audio: deps.audio, onPress: deps.onWorlds }));
  // Save and return in one action.
  stack.appendChild(
    button({ key: 'pause.saveLeave', kind: 'secondary', audio: deps.audio, onPress: deps.onExitToLobby }),
  );

  // How-to-hear-things note (accessibility brief D17: hold-to-hear discovery).
  const hearNote = h('div', 'la-quiet-line');
  hearNote.appendChild(iconLabel({ key: 'pause.howToHear.title', audio: deps.audio, tag: 'h3' }));
  hearNote.appendChild(iconLabel({ key: 'pause.howToHear.body', audio: deps.audio, tag: 'p' }));
  stack.appendChild(hearNote);

  parts.body.appendChild(stack);

  return {
    el: parts.root,
    destroy() {
      parts.root.remove();
    },
  };
}
