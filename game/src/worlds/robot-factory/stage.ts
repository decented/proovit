import { factoryRenderer } from './renderer';
import * as T from 'three';
import { feel } from '@tuning/index';
import { block, discard, factoryRobot } from '@world/factoryRobot';
import { currentCourse, trace, type Workshop } from '@core/session/factory';

export function stage(host: HTMLElement, completed: number) {
  const renderer = factoryRenderer();
  const scene = new T.Scene();
  scene.background = new T.Color('#214955');
  const camera = new T.OrthographicCamera(-3.3, 3.3, 2.65, -2.65, 0.1, 50);
  camera.position.set(0, 10, 7);
  camera.lookAt(0, 0.42, -0.24);
  const sun = new T.DirectionalLight('#fff2dc', 2.4);
  sun.position.set(-4, 9, 3);
  scene.add(sun, new T.HemisphereLight('#fffcf1', '#adbedd', 1.85));
  const cube = (c: string, x: number, y: number, z: number, w: number, h: number, d: number) =>
    block(scene, c, x, y, z, w, h, d);
  cube('#335364', 0, -0.3, 0, 7, 0.5, 6);
  cube('#267579', 0, 0.76, -2.53, 7, 2, 0.24);
  for (const side of [-1, 1]) {
    cube('#e5ad54', side * 2.21, 0.05, 0, 0.13, 0.08, 4);
    cube('#427882', side * 2.83, 0.21, -0.12, 0.9, 0.69, 4.2);
    cube('#ca8c57', side * 2.83, 0.6, -0.12, 1, 0.13, 4.22);
    for (let i = 0; i < 4; i++) cube('#274452', side * 2.78, 0.69, i - 1.6, 0.77, 0.09, 0.76);
    for (let i = 0; i < 3; i++) {
      cube('#c1efef', side * (i + 0.52), 1.2, -2.39, 0.88, 0.87, 0.09);
      cube('#fff4cf', side * (i + 0.52), 1.9, -2.28, 0.88, 0.11, 0.32);
    }
    for (let i = 0; i < 4; i++)
      cube(i % 2 ? '#fcb94f' : '#eb7652', side * 2.83, 0.81, -1.76 + i * 0.127, 0.55, 0.2, 0.08);
    for (let i = 0; i < 3; i++) cube('#99c4c6', side * 2.83, 0.86, -0.81 + i * 0.197, 0.44, 0.27, 0.16);
  }
  for (let i = 0; i < Math.min(6, completed); i++) cube('#ffb54d', i - 2.5, 0.44, -2.2, 0.65, 0.56, 0.42);
  for (let i = 0; i < 16; i++)
    cube(
      (i + Math.floor(i / 4)) % 2 ? '#92c1bf' : '#b2d7c9',
      (i % 4) - 1.5,
      0,
      Math.floor(i / 4) - 1.5,
      0.973,
      0.13,
      0.973,
    );
  const moving = new T.Group();
  scene.add(moving);
  const render = () => renderer.render(scene, camera);
  const resize = () => {
    const w = Math.min(1200, Math.ceil(host.clientWidth * Math.min(devicePixelRatio, 2)));
    renderer.setSize(w, Math.round((w * 5.3) / 6.6), false);
    render();
  };
  let animation = 0;
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  host.append(renderer.domElement);
  resize();
  return {
    show(w: Workshop, step: number, animate = false) {
      cancelAnimationFrame(animation);
      discard(moving);
      moving.clear();
      scene.add(moving);
      const p = trace(w, step);
      const course = currentCourse(w);
      for (const i of course.crates) {
        const x = (i % 4) - 1.5,
          z = Math.floor(i / 4) - 1.5;
        block(moving, '#b56c3e', x, 0.39, z, 0.8, 0.67, 0.8);
        for (const dx of [-0.24, 0.24]) block(moving, '#ffc17c', x + dx, 0.405, z, 0.094, 0.703, 0.818);
      }
      const x = (course.target % 4) - 1.5;
      block(moving, '#ffc447', x, 0.08, -1.5, 0.94, 0.03, 0.94);
      if (w.tank) {
        block(moving, '#af592d', x, 0.23, -1.5, 0.42, 0.34, 0.42);
        for (const side of [-1, 1])
          block(moving, '#328744', x + side * 0.12, 0.48, -1.5, 0.17, 0.4, 0.2).rotation.z = -side * 0.7;
      } else if (!p.arrived) {
        block(moving, '#fffaf2', x, 0.12, -1.5, 0.48, 0.06, 0.58).rotation.y = 0.32;
        block(moving, '#dd5243', x, 0.16, -1.5, 0.32, 0.03, 0.09).rotation.y = 0.32;
      }
      const bot = factoryRobot(w, w.wheels);
      bot.position.set((p.cell % 4) - 1.5, 0.08, Math.floor(p.cell / 4) - 1.5);
      bot.rotation.y = Math.PI - (p.direction * Math.PI) / 2;
      moving.add(bot);
      block(bot, '#153645', 0, 0.705, 0.23, 0.2, 0.04, 0.07);
      block(bot, '#153645', 0, 0.705, 0.286, 0.09, 0.04, 0.07);
      if (animate && step > 0 && !p.blocked) {
        const from = trace(w, step - 1);
        const end = bot.position.clone();
        const start = new T.Vector3((from.cell % 4) - 1.5, 0.08, Math.floor(from.cell / 4) - 1.5);
        const rotation = bot.quaternion.clone();
        const origin = new T.Quaternion().setFromAxisAngle(
          new T.Vector3(0, 1, 0),
          Math.PI - (from.direction * Math.PI) / 2,
        );
        const began = performance.now();
        function frame(now: number) {
          const f = Math.min(1, (now - began) / (feel.factoryStepMs * 0.8));
          const ease = f * f * (3 - 2 * f);
          const travelled = bot.position.distanceTo(start);
          bot.position.lerpVectors(start, end, ease);
          bot.roll(bot.position.distanceTo(start) - (f === 0 ? 0 : travelled));
          bot.quaternion.slerpQuaternions(origin, rotation, ease);
          render();
          if (f < 1) animation = requestAnimationFrame(frame);
        }
        frame(began);
      } else render();
    },
    destroy() {
      cancelAnimationFrame(animation);
      observer.disconnect();
      discard(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
