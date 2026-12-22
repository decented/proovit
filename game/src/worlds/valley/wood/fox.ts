import * as T from 'three';
import { sculptRig, type SculptDetail } from '@world/sculpt';
import data from '@world/sculpt/data/fox.json';

const TAU = Math.PI * 2;
const { sin, cos, abs, sqrt, acos, atan2, PI } = Math;
const clamp = T.MathUtils.clamp;
const smooth = (p: number) => { const u = clamp(p, 0, 1); return u * u * (3 - 2 * u); };
const pulse = (p: number, a: number, b: number) => p > a && p < b ? sin((p - a) * PI / (b - a)) : 0;

export function animatedFox(scene: T.Group, x: number, z: number, reduced = false, detail: SculptDetail = reduced ? 'lite' : 'full') {
  const rig = sculptRig(data, { detail });
  // Valley frames dispose their materials and meshes when redrawn. Keep the
  // farm's cached sculpt intact, and release this fox's own skeleton texture.
  const geometry = rig.mesh.geometry.clone();
  rig.mesh.geometry = geometry;
  rig.mesh.material = new T.MeshLambertMaterial({ vertexColors: true });
  geometry.addEventListener('dispose', () => rig.mesh.skeleton.dispose());
  delete rig.mesh.userData.sculpt;
  const { root, bone } = rig;
  root.name = 'Woodland fox';
  root.position.set(x, 0, z);
  scene.add(root);
  // Local contact cue for the woodland renderer, which has no shadow pass.
  // A fading edge avoids a hard ellipse on pale paths. Ignore it in picking.
  const disc = new T.CircleGeometry(1, 32);
  const colours = new Float32Array(disc.attributes.position!.count * 4);
  colours[3] = 1;
  disc.setAttribute('color', new T.BufferAttribute(colours, 4));
  const shade = new T.Mesh(disc, new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, opacity: .38,
  }));
  shade.name = 'Fox contact shadow';
  shade.rotation.x = -PI / 2;
  shade.position.set(0, .044, -.03);
  shade.scale.set(.39, .68, 1);
  shade.raycast = () => {};
  root.add(shade);
  const bodyY = bone.body!.position.y;
  const limbs = ['FL', 'FR', 'BL', 'BR'].map((name, i) => {
    const leg = bone['leg' + name]!, shin = bone['shin' + name]!, paw = bone['paw' + name]!;
    const upper = shin.position, lower = paw.position;
    const upperLength = Math.hypot(upper.y, upper.z), lowerLength = Math.hypot(lower.y, lower.z);
    const upperRest = atan2(upper.z, -upper.y), lowerRest = atan2(lower.z, -lower.y);
    const rest = leg.position.clone().add(upper).add(lower).add(bone.body!.position);
    return { leg, shin, paw, upperLength, lowerLength, upperRest, lowerRest,
      rest, planted: new T.Vector3(), ground: new T.Vector3(), previous: new T.Vector3(),
      start: new T.Vector3(), landing: new T.Vector3(), swinging: false, plantedYaw: 0, startYaw: 0, landingYaw: 0,
      y: upper.y + lower.y, z: upper.z + lower.z, phase: [0, .5, .43, .93][i]!, kneeDirection: i < 2 ? -1 : 1 };
  });
  const lids = (data.extra.lids as [string, [number, number, number], number][]).map(([name, axis, close]) => ({
    lid: bone[name]!, axis: new T.Vector3(...axis), close,
  }));

  const inverse = new T.Matrix4(), delta = new T.Vector3(), local = new T.Vector3();
  let lastTime = -1, lastYaw = 0, phase = 0, settle = 0;
  function pose(seconds: number, walking: boolean, speed = walking ? 1 : 0, sniffing = 0, distance = seconds * speed, bound = 0, liftHeight = 0) {
    if (reduced) return;
    // Leave the shadow on the soil when the fox bounds between trail markers.
    shade.position.y = .044 - liftHeight / Math.max(.1, root.scale.x);
    shade.material.opacity = .38 - .21 * bound;
    const pace = speed / Math.max(.1, root.scale.x);
    // The outer paws travel further on the little sniffing circuit. Measure
    // the fastest foot path, including the turn, in the parent's coordinates.
    root.updateMatrix();
    inverse.copy(root.matrix).invert();
    const dt = seconds - lastTime;
    const reset = lastTime < 0 || dt < 0 || dt > .26 || bound > 0;
    const scale = Math.max(.1, root.scale.x);
    let travel = 0;
    for (const limb of limbs) {
      limb.previous.copy(limb.ground);
      limb.ground.copy(limb.rest).applyMatrix4(root.matrix);
      travel = Math.max(travel, limb.ground.distanceTo(limb.previous) / scale);
      if (reset) {
        limb.planted.copy(limb.ground);
        limb.plantedYaw = root.rotation.y;
        limb.swinging = false;
      }
    }
    const stride = .18;
    const stance = .6;
    const cycleSeconds = .54;
    // After the last step allow a whole cycle to find a resting footprint,
    // then finish airborne paws without starting another swing.
    const finishSwing = (1 - stance) * cycleSeconds;
    if (reset) {
      phase = 0;
      settle = 0;
    } else if (travel > .00001) {
      phase += Math.max(travel * stance / stride, dt * 1.45);
      settle = cycleSeconds + finishSwing;
    } else if (settle > 0) {
      phase += Math.min(dt, settle) / cycleSeconds;
      settle = Math.max(0, settle - dt);
    }
    const intensity = walking ? clamp(pace / .23, 0, 1) : 0;
    const cycle = travel > .00001 || settle > 0 ? phase : distance / scale * stance / stride;
    const turn = root.rotation.y - lastYaw;
    const yawStep = atan2(sin(turn), cos(turn));
    lastTime = seconds;
    lastYaw = root.rotation.y;
    const breath = sin(seconds * TAU * .57);
    const bob = -intensity * .024 + intensity * cos(cycle * TAU * 2) * .004 + (1 - intensity) * breath * .003;
    bone.body!.position.y = bodyY + bob;
    for (const limb of limbs) {
      const q = (phase + limb.phase) % 1;
      const swing = q < stance ? 0 : (q - stance) / (1 - stance);
      // Keep a planted ankle fixed as the body translates and turns. During
      // swing, lead the moving shoulder by half a stance, then land flat.
      const advancing = !reset && travel > .00001;
      if (swing && !limb.swinging && (advancing || (settle > finishSwing && limb.planted.distanceTo(limb.ground) > .002))) {
        limb.start.copy(limb.planted);
        limb.startYaw = limb.plantedYaw;
        limb.landing.copy(limb.ground);
        limb.landingYaw = root.rotation.y;
        limb.swinging = true;
      }
      if (limb.swinging) {
        // Commit to a landing before the toes reach the floor, including
        // when the shoulder slows or changes direction during the last frames.
        if (swing && swing < .72) {
          const lead = advancing ? Math.min(.22 / Math.max(dt, .001), (.5 + (1 - swing) * (1 - stance) / stance) * stride / travel) : 0;
          delta.subVectors(limb.ground, limb.previous).multiplyScalar(lead);
          limb.landing.copy(limb.ground).add(delta);
          limb.landingYaw = root.rotation.y + yawStep * lead;
        }
        const p = smooth((swing || 1) / .94);
        limb.planted.lerpVectors(limb.start, limb.landing, p);
        const yaw = limb.landingYaw - limb.startYaw;
        limb.plantedYaw = limb.startYaw + atan2(sin(yaw), cos(yaw)) * p;
        if (!swing) limb.swinging = false;
      }
      local.copy(limb.planted).applyMatrix4(inverse).sub(limb.rest);
      const lift = limb.swinging ? sin(swing * PI) * .055 : 0;
      const step = local.z;
      // Two-bone inverse kinematics targets the paw's ankle. It keeps a bent
      // knee in flight, a straightening leg under the body and level toes on the ground.
      // Fold the paws a little during a bound, opening them again for contact.
      const down = limb.y - bob + lift * (1 - bound) + bound * .08;
      const across = local.x * (1 - bound);
      const roll = atan2(across, -down);
      const targetY = -Math.hypot(down, across);
      const targetZ = limb.z + step * (1 - bound) + bound * (limb.phase < .5 ? .045 : -.024);
      const rawLength = sqrt(targetY ** 2 + targetZ ** 2);
      const reach = clamp(rawLength, abs(limb.upperLength - limb.lowerLength) + .001, limb.upperLength + limb.lowerLength - .001);
      const angle = atan2(targetZ, -targetY);
      const shoulder = angle + limb.kneeDirection * acos(clamp((limb.upperLength ** 2 + reach ** 2 - limb.lowerLength ** 2) / (2 * limb.upperLength * reach), -1, 1));
      const kneeY = -limb.upperLength * cos(shoulder), kneeZ = limb.upperLength * sin(shoulder);
      const shinAngle = atan2(reach * sin(angle) - kneeZ, reach * cos(angle) + kneeY);
      const hipRotation = limb.upperRest - shoulder;
      const shinRotation = limb.lowerRest - shinAngle - hipRotation;
      limb.leg.rotation.set(hipRotation, 0, roll, 'ZXY');
      limb.shin.rotation.x = shinRotation;
      limb.paw.rotation.set(-hipRotation - shinRotation + lift * 3, limb.plantedYaw - root.rotation.y, -roll, 'XZY');
    }

    // Ears lead a glance, then the head follows. A sniff bends both neck and
    // head, with a little nose nod. Separate ear flicks avoid a metronome.
    const dip = sniffing * (.52 + .14 * sin(seconds * 3.7) ** 2);
    const look = (1 - intensity) * sin(seconds * .63 + .45) * .22;
    bone.neck!.rotation.set(dip + intensity * cos(cycle * TAU * 2) * .028 - bound * .14, look * .45, 0);
    bone.head!.rotation.set(dip * .73 + (1 - intensity) * sin(seconds * 1.45) * .035, look, (1 - intensity) * sin(seconds * .91 + .7) * .042);
    const earBeatL = (seconds + .4) % 4.5, earBeatR = (seconds + 2) % 5.3;
    const flickL = pulse(earBeatL, 1.2, 1.7) * sin(earBeatL * 34) * .29;
    const flickR = pulse(earBeatR, 2.7, 3.1) * sin(earBeatR * 29) * .26;
    bone.earL!.rotation.set(-dip * .18, look * .46 - .04, .055 + flickL + intensity * sin(cycle * TAU) * .055);
    bone.earR!.rotation.set(-dip * .18, look * .42 + .04, -.055 + flickR - intensity * sin(cycle * TAU) * .055);
    bone.tail!.rotation.set(.03 + intensity * .075 + sin(seconds * 1.45) * .047 - bound * .12, (intensity * sin(cycle * TAU) + (1 - intensity) * sin(seconds * 1.34)) * .18, .024 * sin(seconds * 1.63));
    bone.tailTip!.rotation.set(.05 * sin(seconds * 1.6 + .6), .15 * sin(seconds * 2.1 - .65), -.045 * sin(seconds * 1.63 + .4));
    const beat = (seconds + .82) % 4.37;
    const blink = Math.max(pulse(beat, 2.81, 2.98), Math.floor(seconds / 4.37) % 3 === 2 ? pulse(beat, 3.09, 3.23) : 0);
    for (const { lid, axis, close } of lids) lid.quaternion.setFromAxisAngle(axis, close * blink);
  }
  return { root, pose };
}
export type WoodlandFox = ReturnType<typeof animatedFox>;

// A little sniffing circuit: the fox slows as it approaches a smell, looks
// round with its ears and nose, then sets off. It returns to its first spot.
// radius is in world units so callers can keep the cub inside its own patch.
export function potterFox(fox: WoodlandFox, time: number, x: number, z: number, radius = .24, firstYaw?: number) {
  const period = 10.4;
  const elapsed = Math.max(0, time);
  const visit = Math.floor(elapsed / period);
  const u = elapsed % period;
  // Continue in the same direction through the home pause. Reversing at
  // every lap used to rotate all four planted feet through half a turn.
  const direction = firstYaw !== undefined && firstYaw < 0 ? -1 : 1;
  // Sniff a slightly different patch each time.
  const localRadius = radius * (1 + .08 * sin(visit * 2.1));
  const firstWait = 1.5 + .28 * sin(visit * 1.7);
  const secondWait = 6.3 + .21 * sin(visit * 2.3);
  let angle = 0, angularVelocity = 0;
  const firstWalk = u >= firstWait && u < 4.3;
  const secondWalk = u >= secondWait && u < 9.1;
  if (firstWalk || secondWalk) {
    const duration = firstWalk ? 4.3 - firstWait : 9.1 - secondWait;
    const p = (u - (firstWalk ? firstWait : secondWait)) / duration;
    angle = (secondWalk ? PI : 0) + PI * smooth(p);
    angularVelocity = PI / duration * 6 * p * (1 - p);
  } else if (u >= 9.1) angle = TAU;
  else if (u >= 4.3) angle = PI;
  fox.root.position.set(x + direction * localRadius * sin(angle), 0, z + localRadius * (1 - cos(angle)));
  const heading = direction * (PI / 2 - angle);
  const previousHeading = visit ? direction * PI / 2 : firstYaw ?? heading;
  const delta = Math.atan2(sin(previousHeading - heading), cos(previousHeading - heading));
  fox.root.rotation.y = heading + delta * (1 - smooth(u / .82));
  const pivot = !visit && u < .82 && abs(delta) > .05;
  const pivotTravel = abs(delta) * .18;
  const pivotSpeed = pivot ? pivotTravel * 6 * (u / .82) * (1 - u / .82) / .82 : 0;
  const distance = pivot ? pivotTravel * smooth(u / .82) : angle * localRadius;
  // Brief pause to listen before lowering its nose; then a small anticipation
  // lift before taking the next step. The gait remains distance driven.
  // Join the end and start of this pause without a head-pose discontinuity.
  const sniff = Math.max(pulse(u, .12, firstWait - .24), pulse(u, 4.55, secondWait - .26), pulse(u, 9.25, 10.35));
  fox.pose(elapsed, firstWalk || secondWalk || pivot, angularVelocity * localRadius + pivotSpeed, sniff, distance);
}

// The miniature map can use a fixed light-detail version of the same sculpt.
export function fox(scene: T.Group, x: number, z: number) {
  return animatedFox(scene, x, z, true).root;
}
