export const fairView: { focus: [number, number, number, number]; pitch: number } = {
  focus: [0.16, 0.11, 8.15, 5.6],
  pitch: 0.5,
};
export const serviceWidth: number = 9.6;

/**
 * Partial follow: the camera tracks only a small fraction of the trolley's
 * x. The cards at +-4.975 and the bank at 4.96 span almost the whole view,
 * so a large follow (the old 0.14) pushes one outer card off screen. 0.06
 * still gives a visible drift (about 0.2 world units at the start of the
 * ride) without clipping.
 */
const SERVICE_FOLLOW = 0.06;

export function serviceViewX(trolleyX: number): number {
  return trolleyX * SERVICE_FOLLOW;
}
