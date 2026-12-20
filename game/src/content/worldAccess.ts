/** A release is closed by default. Only a local development server can preview unfinished worlds. */
export const previewWorlds = import.meta.env.DEV && import.meta.env.MODE === 'workshop';
export function playableWorld(id: string): boolean {
  return id === 'little-acres' || previewWorlds;
}
