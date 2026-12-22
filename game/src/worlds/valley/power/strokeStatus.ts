export type StrokeStatus = 'Off' | 'Pump' | 'Stop' | 'Skip';

export function strokeStatus(
  scheduled: readonly boolean[],
  stop: number,
  index: number,
): StrokeStatus {
  if (!Number.isInteger(index) || index < 0 || index >= scheduled.length) {
    return 'Off';
  }
  if (!scheduled[index]) {
    return 'Off';
  }
  if (stop < 0) {
    return 'Pump';
  }
  if (index === stop) {
    return 'Stop';
  }
  return index < stop ? 'Pump' : 'Skip';
}
