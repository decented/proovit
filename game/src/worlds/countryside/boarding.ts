// One threshold, with time for the following passenger to clear the first.
// The return path runs the same choreography backwards so people at the back
// of the group step out first and the near row cannot block them.
import { MathUtils, Vector3 } from 'three';

const gap = 0.7;
const approach = 1.12;
const cross = 0.77;
const door = 0.21;
export const passengerSeconds = (count: number) => door * 2 + approach + cross + gap * (count - 1);
const clamp = (p: number) => MathUtils.clamp(p, 0, 1);
const smooth = (p: number) => MathUtils.smoothstep(p, 0, 1);

export function passengerPath(
  seconds: number,
  boarding: boolean,
  count: number,
  index: number,
  stand: Vector3,
  step: Vector3,
  inside: Vector3,
  waitingYaw: number,
) {
  const duration = passengerSeconds(count);
  const time = (boarding ? seconds : duration - seconds) - gap * index - door;
  const p = clamp(time / approach);
  const q = clamp((time - approach) / cross);
  const location = stand.clone().lerp(step, p).lerp(inside, q);
  // Plant on the two actual coach treads before passing the threshold.
  location.y =
    step.y +
    (inside.y - step.y) *
      (0.3 * smooth((q - 0.1) / 0.18) + 0.3 * smooth((q - 0.33) / 0.17) + 0.4 * smooth((q - 0.52) / 0.2));
  const first = step.clone().sub(stand);
  const last = inside.clone().sub(step);
  const direction = boarding ? 1 : -1;
  const speed =
    time <= 0 || time >= approach + cross
      ? 0
      : time < approach
        ? first.length() / approach
        : Math.hypot(last.x, last.z) / cross;
  const mix = smooth((time - approach + 0.2) / 0.32);
  const tangent = first.normalize().lerp(last.normalize(), mix).multiplyScalar(direction);
  const turn = Math.atan2(tangent.x, tangent.z) - waitingYaw;
  const yaw = waitingYaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * smooth((time + 0.2) / 0.24);
  return { location, yaw, speed, seated: q === 1 };
}
