/**
 * Shell barrel — the orchestrator wires these together.
 * Nothing outside src/app may import this module (architecture import rules).
 */

export { createLobby, type LobbyDeps, type LobbyApi } from './lobby';
export { createWardrobe, type WardrobeDeps, type WardrobeApi } from './wardrobe';
export { createSettings, type SettingsDeps, type SettingsApi } from './settings';
export { createParentArea, type ParentAreaDeps, type ParentAreaApi } from './parentArea';
export { createAiSettings, type AiSettingsDeps, type AiSettingsApi } from './aiSettings';
export { avatarChip } from './avatar';
export { defaultPreferences, PREFS_SCHEMA_VERSION } from './defaults';
export type { PrefsStore, ShellMetaStore } from './ports';
