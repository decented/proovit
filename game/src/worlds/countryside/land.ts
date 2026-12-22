import {playCamera} from '../playCamera';
import { newPlaces, type Place } from '../valley/contract';
import { landmarks, addLandmarks, villageGifts } from './landmarks';
import * as T from 'three';
import { factoryRenderer } from '../robot-factory/renderer';
import { scenery } from './scenery';
import { stationSignals, track, train } from './track';
import {
  cameraTrack, centres, circuitLength, headingOf, journeyPath, placeOnLine, stationDistance, trackDistance,
} from './line';
import { t } from '@content/strings';
import type { Cargo, LandView as RailwayLandView, Stop } from '@core/session/railway';
import type { Flag } from '@core/session/village';

export type { Stop } from '@core/session/railway';
export type Project = Cargo | 'festival';
export interface LandView extends RailwayLandView {
  /** An overview used as the countryside's front door. */
  home?: boolean;
  /** Destination to zoom out from when entering the overview. */
  homeFrom?: Home;
  gifts?: Partial<Record<Place, number>>;
  project?: Project;
  pattern?: { seeds: number; produce: number };
  bunting?: readonly (Flag | null)[];
  selectedFlag?: number;
  allocation?: readonly number[];
}
const stopName: Record<Stop, string> = {
  farm: 'rail.play.stop.farm',
  village: 'rail.play.stop.village',
  depot: 'rail.play.stop.depot',
  factory: 'rail.play.stop.factory',
};
const stopPoint: Record<Stop, T.Vector3> = {
  farm: new T.Vector3(-34, 5, -15),
  village: new T.Vector3(-2, 5, -4),
  depot: new T.Vector3(15, 5, 3),
  factory: new T.Vector3(35, 7, 4),
};
type Home = Stop | Place;
function sitesFor<V>(fn:(id:Place,x:number,z:number)=>V) {
  return Object.fromEntries(newPlaces.map(id=>[id,fn(id,...landmarks[id])])) as Record<Place,V>;
}
const homeStopName: Record<Home, string> = {
  ...sitesFor(id=>'play.'+id),
  farm: 'village.farm',
  village: 'village.name',
  depot: 'rail.play.stop.depot',
  factory: 'village.factory',
};
const homeStopPoint: Record<Home, T.Vector3> = {
  ...sitesFor((_,x,z)=>new T.Vector3(x,6,z)),
  farm: new T.Vector3(-34, 7, -15.5),
  village: new T.Vector3(-1.2, 6.2, -8.7),
  depot: new T.Vector3(15, 6.4, 3),
  factory: new T.Vector3(35, 8.5, 4),
};
// Ground footprints include the outdoor working areas as well as the buildings.
const homeAreas: Record<Home, { min: T.Vector2; max: T.Vector2; height: number }> = {
  ...sitesFor((_,x,z)=>({min:new T.Vector2(x-6,z-5),max:new T.Vector2(x+6,z+5),height:6})),
  farm: { min: new T.Vector2(-44, -28), max: new T.Vector2(-19, 11.5), height: 5 },
  village: { min: new T.Vector2(-12, -14), max: new T.Vector2(9.5, -3.4), height: 4.6 },
  depot: { min: new T.Vector2(9.5, -2), max: new T.Vector2(23.5, 9.6), height: 4.6 },
  factory: { min: new T.Vector2(26.5, -3), max: new T.Vector2(42, 10), height: 6.6 },
};
// The focal parts of each locale. Peripheral fields and woodland can continue beyond the viewport.
const homeFraming = [
  new T.Vector3(-42, 0, -22), new T.Vector3(-21, 0, -8),
  new T.Vector3(-38, 0, 2), new T.Vector3(-12, 0, -14),
  new T.Vector3(8, 0, 0), new T.Vector3(10, 0, -1),
  new T.Vector3(23, 0, 9), new T.Vector3(27, 0, -3),
  new T.Vector3(41, 0, 10), ...Object.values(homeStopPoint), new T.Vector3(39,0,27),new T.Vector3(-28,0,21),new T.Vector3(-9,0,-30),
];
// A closer view of each destination includes its building and immediate working area.
const homeClose: Record<Home, { target: T.Vector3; width: number; height: number }> = {
  ...sitesFor((_,x,z)=>({target:new T.Vector3(x,1,z),width:17,height:14})),
  farm: { target: new T.Vector3(-34.5, 1.3, -15.5), width: 20, height: 14 },
  village: { target: new T.Vector3(-1.2, 1.2, -8), width: 23, height: 13 },
  depot: { target: new T.Vector3(15.8, 1.4, 4), width: 15, height: 11 },
  factory: { target: new T.Vector3(35, 2, 4), width: 17, height: 12 },
};
const homeZoomDuration = 650;
type HomeZoom = { stop: Home; elapsed: number; out: boolean };
const projectName: Record<Project, string> = {
  seeds: 'village.seeds',
  parts: 'village.parts',
  produce: 'village.produce',
  festival: 'village.festival',
};
const projectPoint: Record<Project, T.Vector3> = {
  seeds: new T.Vector3(-6.4, 1.3, -6.9),
  parts: new T.Vector3(-3.7, 2.2, -9.2),
  produce: new T.Vector3(3.8, 2.65, -6.5),
  festival: new T.Vector3(-0.3, 3.05, -6.15),
};
const villageFraming = [
  new T.Vector3(-10.7, 0, -12), new T.Vector3(7.2, 0, -13),
  new T.Vector3(9.8, 0, -5), new T.Vector3(-9.6, 0, -3.9),
  ...Object.values(projectPoint),
];
type Shot = { target: T.Vector3; offset: T.Vector3; width: number; height: number };
function shot(
  x: number,
  z: number,
  y: number,
  dx: number,
  dy: number,
  dz: number,
  width: number,
  height: number,
): Shot {
  return { target: new T.Vector3(x, y, z), offset: new T.Vector3(dx, dy, dz), width, height };
}
const shots: Record<LandView['focus'], Shot> = {
  map: shot(0, -3, 0, 0, 67, 35, 121, 48),
  station: shot(-2, -0.5, 0.65, 1, 8.8, 11, 15.5, 10.0),
  goods: shot(-7.1, 5.2, 0.65, -3, 8.8, 10, 12.0, 9.7),
  signals: shot(7.55, 1.0, 1.25, 2.3, 6.7, 10, 8.1, 6.9),
  depot: shot(15.7, 5.1, 1.15, 4, 10, 12, 14.5, 10),
  village: shot(-1.15, -7.8, 1.05, -0.6, 13.7, 14, 23, 13),
};
const projectShots: Record<Project, Shot> = {
  seeds: shot(-5.2, -7.0, 0.45, -0.3, 12, 2.4, 6.3, 4.8),
  parts: shot(-3.75, -9.15, 0.85, -0.4, 10, 4.8, 7, 5),
  produce: shot(3.35, -6.4, 1.0, 0.5, 9.5, 4.5, 6.5, 5),
  festival: shot(-1.5, -6.15, 2.4, 0, 10.0, 9.0, 9.4, 6.0),
};

export function openLand(
  host: HTMLElement,
  initial: LandView,
  reduced: boolean,
  select: (stop: Stop) => void,
  arrive: () => void,
  inspect?: (project: Project) => void,
  selectFlag?: (slot: number) => void,
  addToOrder?: (target: number) => void,
  visitExtra?: (id: Place) => void,
  beginOrder?: (target: number) => void,
) {
  const renderer = factoryRenderer();
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setClearColor('#c1e0dc');
  const scene = new T.Scene();
  scene.background = new T.Color('#d1e8de');
  const hemi = new T.HemisphereLight('#fff7e2', '#9abbb8', 1.55);
  const sun = new T.DirectionalLight('#fff0cb', 2.45);
  sun.position.set(-32, 52, 23);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -54, right: 54, top: 48, bottom: -48, near: 0.1, far: 120 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun);
  const extended = initial.home && visitExtra;
  const landscape = scenery(scene, trackDistance, initial.home);
  const minis = extended ? addLandmarks(scene) : undefined;
  if (initial.gifts) villageGifts(scene, initial.gifts);
  function visit(id: Home) {
    if (id in stopName) select(id as Stop);
    else visitExtra?.(id as Place);
  }
  scene.traverse((object) => {
    if (object instanceof T.Mesh) {
      object.castShadow = object.geometry.type !== 'PlaneGeometry';
      object.receiveShadow = true;
    }
  });
  track(scene);
  const locomotive = train(scene);
  const signals = (Object.keys(stopName) as Stop[]).map(stop => ({
    stop,
    pair: stationSignals(scene, stop, 0),
  }));
  scene.traverse((object) => {
    if (object instanceof T.Mesh) object.receiveShadow = true;
  });
  const highlights = {} as Record<Home, T.Group>;
  for (const stop of Object.keys(homeAreas) as Home[]) {
    const { min, max } = homeAreas[stop];
    const group = new T.Group();
    // Small perimeter corners mark the scene itself when a destination has focus.
    const material = new T.MeshBasicMaterial({ color: '#fff4b2', depthTest: false });
    const short = Math.min((max.x - min.x) / 5, (max.y - min.y) / 5, 2.2);
    for (const x of [min.x, max.x]) {
      for (const z of [min.y, max.y]) {
        const inwardX = x === min.x ? 1 : -1;
        const inwardZ = z === min.y ? 1 : -1;
        const horizontal = new T.Mesh(new T.PlaneGeometry(short, 0.23), material);
        horizontal.rotation.x = -Math.PI / 2;
        horizontal.position.set(x + inwardX * short / 2, 0.2, z);
        horizontal.renderOrder = 9;
        const vertical = new T.Mesh(new T.PlaneGeometry(0.23, short), material);
        vertical.rotation.x = -Math.PI / 2;
        vertical.position.set(x, 0.2, z + inwardZ * short / 2);
        vertical.renderOrder = 9;
        group.add(horizontal, vertical);
      }
    }
    group.visible = false;
    highlights[stop] = group;
    scene.add(group);
  }
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:manipulation';
  const previousPosition = host.style.position;
  const makePosition = window.getComputedStyle(host).position === 'static';
  if (makePosition) host.style.position = 'relative';
  host.append(canvas);
  const labels = document.createElement('div');
  labels.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
  host.append(labels);
  function button(key: string, label: string, activated: () => void) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = t(label);
    button.dataset.landTarget = key;
    button.style.cssText =
      'position:absolute;left:0;top:0;transform:translate(-50%,-92%);pointer-events:auto;max-width:122px;white-space:normal;text-wrap:balance;text-align:center;font:700 clamp(10px,1.5vw,14px)/1.15 system-ui,sans-serif;padding:6px 8px;border:2px solid #54705b;background:#fff6df;color:#29473f;border-radius:11px;box-shadow:0 3px 0 #3f6455a0;cursor:pointer;min-height:50px;min-width:50px';
    button.addEventListener('click', activated);
    labels.append(button);
    return button;
  }
  const stops = (Object.keys(extended ? homeStopName : stopName) as Home[]).map(stop => {
    const line = document.createElement('span');
    line.style.cssText='position:absolute;height:2px;transform-origin:left;background:#fff6df;box-shadow:0 0 2px #273b29';
    labels.prepend(line);
    return {stop, line, point:homeStopPoint[stop] && initial.home ? homeStopPoint[stop] : stopPoint[stop as Stop],
      button:button(stop, homeStopName[stop], () => selectStop(stop))};
  });
  const projects = (Object.keys(projectName) as Project[]).map((project) => {
    const leader = document.createElement('span');
    leader.setAttribute('aria-hidden', 'true');
    leader.style.cssText = 'position:absolute;height:3px;background:#58705b;box-shadow:0 0 0 1px #fff3ce;transform-origin:left center;pointer-events:none';
    labels.prepend(leader);
    return { project, point: projectPoint[project], leader, button: button(project, projectName[project], () => inspect?.(project)) };
  });
  for (const { project, button } of projects) {
    button.dataset.key = projectName[project];
    button.classList.add('vs-place-pin');
  }
  const camera = new T.OrthographicCamera(-8, 8, 6, -6, 0.1, 200);
  let width = 0,
    height = 0,
    frame = 0,
    last = performance.now(),
    disposed = false;
  let view = initial,
    journeyKey = '',
    travelStarted = 0,
    travelDuration = 0,
    travelTimer: number | undefined;
  let path: ReturnType<typeof journeyPath> | undefined;
  let finished = false;
  let trainAt = stationDistance(view);
  let highlighted: Home | undefined;
  let lastHomeDraw = 0;
  let lastVillageDraw = 0;
  let labelsDirty = true;
  const homeStarted = performance.now();
  const isHomeMap = () => Boolean(view.home && view.focus === 'map' && !view.to);
  const isVillageSquare = () => view.focus === 'village' && !view.project && !!inspect;
  let homeZoom: HomeZoom | undefined = isHomeMap() && initial.homeFrom && !reduced
    ? { stop: initial.homeFrom, elapsed: 0, out: true }
    : undefined;
  let homeZoomFinished = false;
  function selectStop(stop: Home) {
    if (disposed || homeZoom) return;
    if (!isHomeMap() || reduced || !width || !height) {
      visit(stop);
      return;
    }
    homeZoom = { stop, elapsed: 0, out: false };
    highlighted = undefined;
    canvas.style.cursor = '';
    labelsDirty = true;
    wake();
  }
  function highlight(stop: Home | undefined) {
    if (stop === highlighted || !isHomeMap() || homeZoom) return;
    highlighted = stop;
    labelsDirty = true;
    render();
  }
  for (const { stop, button } of stops) {
    button.addEventListener('focus', () => highlight(stop));
    button.addEventListener('blur', () => highlight(undefined));
    button.addEventListener('pointerenter', () => highlight(stop));
    button.addEventListener('pointerleave', () => {
      if (document.activeElement !== button) highlight(undefined);
    });
  }
  const shotFor = (view: LandView): Shot => {
    if (view.project && view.focus === 'village') return projectShots[view.project];
    if (view.focus === 'station' || (view.focus === 'goods' && view.at !== 'village')) {
      const at = placeOnLine(centres[view.at]);
      return shot(at.x, at.z - 1.25, 0.8, 1.7, 10.4, 14, 15.7, 10.5);
    }
    return shots[view.focus];
  };
  let currentShot = shotFor(view),
    wantedShot = currentShot;
  let centre = currentShot.target.clone(),
    offset = currentShot.offset.clone();
  let sizeW = currentShot.width,
    sizeH = currentShot.height;
  const travelTarget = new T.Vector3(),
    travelOffset = new T.Vector3(2, 11, 13);
  const projected = new T.Vector3();
  function locateLabel(element: HTMLButtonElement, point: T.Vector3) {
    projected.copy(point).project(camera);
    const x = (projected.x * 0.5 + 0.5) * width,
      y = (0.5 - projected.y * 0.5) * height;
    const half = element.offsetWidth / 2 + 5;
    element.style.left = String(isHomeMap() ? T.MathUtils.clamp(x, half, width - half) : x) + 'px';
    element.style.top = String(y) + 'px';
  }
  function arrangeHome() {
    const boxes: {x:number;y:number;w:number;h:number}[]=[];
    const top = (host.parentElement?.querySelector('header')?.offsetHeight || 60) + 6;
    const bottom = height - (host.parentElement?.querySelector<HTMLElement>('.valley-hint')?.offsetHeight || 40) - 12;
    for(const {button:b, point, line} of stops){
      b.style.width='max-content';b.style.overflowWrap='normal';b.style.maxWidth=width<540?'min(29vw,100px)':'122px';
      b.style.transform='none';
      projected.copy(point).project(camera);
      const u=(projected.x+1)*width/2,v=(1-projected.y)*height/2;
      const w=b.offsetWidth,h=b.offsetHeight;
      const x0=T.MathUtils.clamp(u-w/2,5,width-w-5),y0=T.MathUtils.clamp(v-h-4,top,bottom-h);
      let x=x0,y=y0,best=Infinity;
      const xs=[x0,5,width-w-5,...boxes.flatMap(r=>[r.x-w-6,r.x+r.w+6])];
      const ys=[y0,top,bottom-h,...boxes.flatMap(r=>[r.y-h-7,r.y+r.h+7])];
      for(const a of xs)for(const b of ys){
        if(a<4||a+w>width-4||b<top||b+h>bottom) continue;
        const cost=(a-x0)**2+(b-y0)**2;
        if(cost<best&&!boxes.some(r=>a<r.x+r.w+4&&a+w+4>r.x&&b<r.y+r.h+5&&b+h+5>r.y)){
          best=cost;x=a;y=b;
        }
      }
      boxes.push({x,y,w,h});
      b.style.left=x+'px';b.style.top=y+'px';
      const dx=u-x-w/2,dy=v-y-h/2;
      Object.assign(line.style,{left:x+w/2+'px',top:y+h/2+'px',width:Math.hypot(dx,dy)+'px',transform:'rotate('+Math.atan2(dy,dx)+'rad)'});
    }
  }
  function frameHome() {
    // Turn the long railway corridor towards the vertical on phones. Fit its populated
    // areas in screen space, leaving room for the header without shrinking the buildings.
    const tall = 1 - T.MathUtils.smoothstep(width / height, 0.52, 1.45);
    const angle = tall * 1.32;
    const distance = T.MathUtils.lerp(48, 45, tall);
    const homeOffset = new T.Vector3(Math.sin(angle) * distance, 60, Math.cos(angle) * distance);
    camera.position.copy(homeOffset);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const horizontal = homeFraming.map((point) => point.dot(right));
    const vertical = homeFraming.map((point) => point.dot(up));
    const minX = Math.min(...horizontal), maxX = Math.max(...horizontal);
    const minY = Math.min(...vertical), maxY = Math.max(...vertical);
    const header = Math.min(68, height * 0.2);
    let unit = Math.max((maxX - minX) / Math.max(100, width - 34),
      (maxY - minY) / Math.max(100, height - header - 76));
    const target = right.multiplyScalar((minX + maxX) / 2).addScaledVector(up, (minY + maxY) / 2);
    if (homeZoom) {
      const progress = T.MathUtils.smootherstep(homeZoom.elapsed, 0, homeZoomDuration);
      const fraction = homeZoom.out ? 1 - progress : progress;
      const close = homeClose[homeZoom.stop];
      const closeUnit = Math.min(unit, Math.max(close.width / Math.max(100, width - 34),
        close.height / Math.max(100, height - header - 76)));
      const scale = Math.pow(closeUnit / unit, fraction);
      // Move the destination steadily towards the centre of the screen as it grows.
      target.lerp(close.target, 1 - (1 - fraction) * scale);
      unit *= scale;
    }
    camera.position.copy(target).add(homeOffset);
    camera.lookAt(target);
    camera.left = -width * unit / 2;
    camera.right = width * unit / 2;
    camera.top = (height + header) * unit / 2;
    camera.bottom = (-height + header) * unit / 2;
  }
  const zoom=inspect?playCamera(host,canvas,'village',reduced,()=>{labelsDirty=true;render()}):undefined;
  function frameVillage() {
    const tall = 1 - T.MathUtils.smoothstep(width / height, 0.5, 1.3);
    const angle = tall * 1.32;
    const villageOffset = new T.Vector3(Math.sin(angle) * 22, 19, Math.cos(angle) * 22);
    camera.position.copy(villageOffset);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const horizontal = villageFraming.map(point => point.dot(right));
    const vertical = villageFraming.map(point => point.dot(up));
    const minX = Math.min(...horizontal), maxX = Math.max(...horizontal);
    const minY = Math.min(...vertical), maxY = Math.max(...vertical);
    const margin = Math.min(44, width * 0.09);
    const unit = Math.max((maxX - minX) / Math.max(120, width - margin * 2),
      (maxY - minY) / Math.max(150, height - 210));
    const target = right.multiplyScalar((minX + maxX) / 2).addScaledVector(up, (minY + maxY) / 2);
    camera.position.copy(target).add(villageOffset);
    camera.lookAt(target);
    camera.left = -width * unit / 2;
    camera.right = width * unit / 2;
    camera.top = height * unit / 2;
    camera.bottom = -height * unit / 2;
  }
  function villageLabels() {
    const occupied: { x: number; y: number; w: number; h: number }[] = [
      {x:0,y:58,w:158,h:62},
      {x:width*.23,y:height*.37,w:width*.54,h:height*.26},
    ];
    const intro = host.closest('.vs-page')?.querySelector<HTMLElement>('.vs-intro');
    const introTop = intro ? intro.getBoundingClientRect().top - host.getBoundingClientRect().top : height - 70;
    const bottom = Math.min(height - 8, introTop - 8);
    const ordered = [...projects].sort((a, b) => b.point.clone().project(camera).y - a.point.clone().project(camera).y);
    for (const { point, button, leader } of ordered) {
      projected.copy(point).project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (0.5 - projected.y * 0.5) * height;
      const w = button.offsetWidth, h = button.offsetHeight;
      const pad = 7;
      const candidates = [];
      for (const dy of [-h - 7, 8, -h * 2 - 14, h + 16, -h * 3 - 21, h * 2 + 24, -h*4-28,h*3+32, -h*5-35,h*4+40])
        for (const dx of [0, -w * .7, w * .7, -w * 1.3, w * 1.3]) candidates.push([dx, dy]);
      const boxes = candidates.map(([dx, dy]) => ({
        x: T.MathUtils.clamp(x - w / 2 + dx!, pad, width - w - pad),
        y: T.MathUtils.clamp(y + dy!, 76, bottom - h), w, h,
      }));
      const distance = (b: {x:number;y:number}) => Math.hypot(b.x + w / 2 - x, b.y + h / 2 - y);
      const box = boxes.sort((a, b) => distance(a) - distance(b)).find(b => occupied.every(o => b.x + w + pad < o.x || b.x > o.x + o.w + pad || b.y + h + pad < o.y || b.y > o.y + o.h + pad)) ?? boxes[0]!;
      occupied.push(box);
      button.style.left = box.x + w / 2 + 'px';
      button.style.top = box.y + 'px';
      const dx = box.x + w / 2 - x, dy = box.y + h / 2 - y;
      leader.style.left = x + 'px';
      leader.style.top = y + 'px';
      leader.style.width = Math.hypot(dx,dy) + 'px';
      leader.style.transform = `rotate(${Math.atan2(dy,dx)}rad)`;
    }
  }
  function render() {
    if (!width || !height || disposed) return;
    const home = isHomeMap();
    const square = isVillageSquare();
    zoom?.enable(square);
    camera.zoom=square?1/(1.1*(zoom?.distance??1)):1;
    if ((home || square) && !labelsDirty && !homeZoom) {
      renderer.render(scene, camera);
      return;
    }
    if (home) frameHome();
    else if (square) frameVillage();
    else {
      const aspect = width / height;
      const span = Math.max(sizeH, sizeW / aspect);
      camera.left = (-span * aspect) / 2;
      camera.right = (span * aspect) / 2;
      camera.top = span / 2;
      camera.bottom = -span / 2;
      camera.position.copy(centre).add(offset);
      camera.lookAt(centre);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    for (const stop of Object.keys(highlights) as Home[]) {
      highlights[stop].visible = home && highlighted === stop;
    }
    renderer.render(scene, camera);
    labels.style.visibility = home && homeZoom ? 'hidden' : '';
    if (home && homeZoom) return;
    const map = view.focus === 'map' && !view.to && (home || width >= 420);
    const sites = square;
    for (const entry of stops) {
      entry.button.hidden = !map;
      entry.button.style.display = map ? 'block' : 'none';
      const active = home ? entry.stop === highlighted : entry.stop === view.at;
      const label = t(home ? homeStopName[entry.stop] : stopName[entry.stop as Stop]);
      if (entry.button.textContent !== label) entry.button.textContent = label;
      entry.button.style.background = active ? '#347663' : '#fff5e0';
      entry.button.style.color = active ? '#ffffff' : '#29473f';
      entry.button.style.fontSize = home ? 'clamp(13px, 1.6vw, 16px)' : 'clamp(10px,1.5vw,14px)';
      entry.button.style.transform = home ? 'translate(-50%,-108%)' : 'translate(-50%,-92%)';
      entry.button.setAttribute(
        'aria-label',
        label + (!home && active ? ' (' + t('rail.play.current') + ')' : ''),
      );
      if (map) locateLabel(entry.button, home ? homeStopPoint[entry.stop] : entry.point);
    }
    if(home && extended) arrangeHome();
    for (const entry of projects) {
      entry.button.hidden = !sites;
      entry.leader.hidden = !sites;
      entry.button.style.display = sites ? 'block' : 'none';
      entry.button.style.transform = 'translateX(-50%)';
      entry.button.style.fontSize = 'clamp(.82rem,1.6vw,1rem)';
      entry.button.style.maxWidth = 'min(9rem,56vw)';
    }
    if (sites) villageLabels();
    labelsDirty = false;
  }
  function applyShot(shot: Shot, alpha: number) {
    centre.lerp(shot.target, alpha);
    offset.lerp(shot.offset, alpha);
    sizeW = T.MathUtils.lerp(sizeW, shot.width, alpha);
    sizeH = T.MathUtils.lerp(sizeH, shot.height, alpha);
  }
  function follow(position: T.Vector3, alpha: number) {
    const { weight, target } = cameraTrack(trainAt, path);
    travelTarget.copy(position);
    travelTarget.y = 0.7;
    travelOffset.set(3.1, 9.4, 15.2);
    if (target && weight) {
      travelTarget.lerp(target, weight);
      travelOffset.lerp(new T.Vector3(0, 18, 8), weight);
    }
    centre.copy(travelTarget);
    applyShot({
      target: travelTarget, offset: travelOffset, width: 18 + weight * 11, height: 12 + weight * 5,
    }, alpha);
  }
  function finish() {
    if (disposed || finished || !path) return;
    finished = true;
    if (travelTimer !== undefined) window.clearTimeout(travelTimer);
    travelTimer = undefined;
    trainAt = path.to;
    const position = locomotive.pose(trainAt, 0, false, reduced);
    follow(position, 1);
    render();
    arrive();
  }
  function wake() {
    if (!frame && !disposed) frame = requestAnimationFrame(step);
  }
  function poseHome(now: number) {
    // A decorative shuttle keeps the landscape alive. This movement has no journey or delivery state.
    const elapsed = (now - homeStarted) / 1000;
    const d = reduced ? centres.depot : centres.village + ((elapsed * 2.4) % circuitLength);
    locomotive.pose(d, now / 1000, !reduced, reduced);
    minis?.animate(reduced ? 0 : elapsed);
    landscape.animateHome(reduced ? 0 : elapsed);
  }
  function step(now: number) {
    frame = 0;
    if (disposed) return;
    const dt = Math.min(0.12, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (isHomeMap()) {
      if (homeZoom) {
        if (!homeZoomFinished) {
          // As on other camera moves, cap the change per frame on slower devices.
          homeZoom.elapsed = Math.min(homeZoomDuration, homeZoom.elapsed + dt * 1000);
          poseHome(now);
          if (homeZoom.elapsed < homeZoomDuration) {
            render();
            wake();
          } else if (homeZoom.out) {
            homeZoom = undefined;
            labelsDirty = true;
            render();
            wake();
          } else {
            // Hold the close view if the selected destination must first save or load.
            homeZoomFinished = true;
            render();
            visit(homeZoom.stop);
          }
        }
        return;
      }
      if (reduced || now - lastHomeDraw >= 32) {
        poseHome(now);
        lastHomeDraw = now;
        render();
      }
      if (!reduced) wake();
      return;
    }
    if (isVillageSquare()) {
      // Small movements need fewer frames than camera transitions and train journeys.
      // Keep this idle scene responsive on devices with software graphics too.
      if (reduced || labelsDirty || now - lastVillageDraw >= 55) {
        applyShot(wantedShot, 1);
        landscape.animateVillage(reduced ? 0 : (now - homeStarted) / 1000);
        lastVillageDraw = now;
        render();
      }
      if (!reduced) wake();
      return;
    }
    const moving = Boolean(journeyKey && !finished);
    if (moving && path) {
      const progress = reduced ? 1 : T.MathUtils.clamp((now - travelStarted) / travelDuration, 0, 1);
      trainAt = path.position(progress);
      const position = locomotive.pose(trainAt, now / 1000, progress < 1, reduced);
      follow(position, reduced ? 1 : 1 - Math.exp(-dt * 5.5));
      render();
      if (progress >= 1) {
        finish();
        return;
      }
      wake();
      return;
    }
    if (!view.to) {
      const delta =
        centre.distanceTo(wantedShot.target) +
        offset.distanceTo(wantedShot.offset) +
        Math.abs(sizeW - wantedShot.width) +
        Math.abs(sizeH - wantedShot.height);
      applyShot(wantedShot, reduced || delta < 0.065 ? 1 : 1 - Math.exp(-dt * 8));
      locomotive.pose(trainAt, 0, false, reduced);
      render();
      if (!reduced && delta >= 0.065) wake();
    }
  }
  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height || disposed) return;
    labelsDirty = true;
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1, 1280 / width, 1000 / height));
    renderer.setSize(width, height, false);
    render();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  function show(next: LandView) {
    if (disposed) return;
    const previous = view;
    view = next;
    if (!isHomeMap()) {
      homeZoom = undefined;
      homeZoomFinished = false;
    }
    highlighted = undefined;
    labelsDirty = true;
    landscape.show(view);
    locomotive.show(view);
    const villageDisplaysChanged = previous.delivered.seeds !== view.delivered.seeds ||
      previous.delivered.parts !== view.delivered.parts || previous.delivered.produce !== view.delivered.produce ||
      previous.pattern?.seeds !== view.pattern?.seeds || previous.pattern?.produce !== view.pattern?.produce;
    const visibleChange = inspect ? villageDisplaysChanged : previous.delivered !== view.delivered;
    // Placing individual seeds or flags does not need to redraw the whole landscape's shadow map.
    if (previous.green !== view.green || visibleChange || previous.project !== view.project ||
      Boolean(previous.allocation) !== Boolean(view.allocation) || view === initial)
      renderer.shadowMap.needsUpdate = true;
    const active = headingOf(view);
    for (const { stop, pair } of signals)
      pair.forEach((signal, i) => signal.show(
        stop === view.at && i === (active === 1 ? 1 : 0) && view.green && !view.to,
      ));
    if (view.to) {
      const key = view.at + '-' + view.to;
      if (journeyKey !== key) {
        if (travelTimer !== undefined) window.clearTimeout(travelTimer);
        journeyKey = key;
        finished = false;
        path = journeyPath(view, view.to);
        trainAt = path.from;
        locomotive.pose(trainAt, 0, false, reduced);
        travelStarted = performance.now();
        travelDuration = reduced ? 0 : path.duration;
        // A background tab may stop producing animation frames. Keep delivery completion independent of visibility.
        travelTimer = window.setTimeout(finish, reduced ? 0 : travelDuration + 200);
      }
    } else {
      if (travelTimer !== undefined) window.clearTimeout(travelTimer);
      travelTimer = undefined;
      path = undefined;
      journeyKey = '';
      finished = false;
      trainAt = stationDistance(view);
      currentShot = shotFor(view);
      wantedShot = currentShot;
      if (reduced) applyShot(wantedShot, 1);
      if (isHomeMap()) poseHome(performance.now());
      else locomotive.pose(trainAt, 0, false, reduced);
    }
    wake();
  }
  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2();
  const hit = new T.Vector3();
  const trainBox = new T.Box3();
  const trackPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const boundsByStop = Object.fromEntries(Object.entries(homeAreas).map(([stop, { min, max, height }]) => [
    stop, new T.Box3(new T.Vector3(min.x, 0, min.y), new T.Vector3(max.x, height, max.y)),
  ])) as Record<Home, T.Box3>;
  const railAreas = [
    new T.Box3(new T.Vector3(-8, 0, -3.4), new T.Vector3(4, 4, 2.5)),
    new T.Box3(new T.Vector3(-12, 0, 3.3), new T.Vector3(-3.5, 3.6, 9.5)),
    new T.Box3(new T.Vector3(6.3, 0, -1.8), new T.Vector3(9.5, 4.2, 3.7)),
  ];
  const projectAreas: Record<Exclude<Project, 'festival'>, T.Box3> = {
    seeds: new T.Box3(new T.Vector3(-7.2, 0, -7.65), new T.Vector3(-3.1, 1.1, -6.3)),
    parts: new T.Box3(new T.Vector3(-5.75, 0, -9.85), new T.Vector3(-1.7, 1.9, -8.6)),
    produce: new T.Box3(new T.Vector3(1.6, 0, -7.7), new T.Vector3(5.2, 2.3, -5.2)),
  };
  function homeTarget(event: MouseEvent): Home | undefined {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((event.clientY - bounds.top) / bounds.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    // All three vehicles belong to the railway wherever the shuttle is on its line.
    for (const vehicle of [locomotive.engine, locomotive.wagon, locomotive.coach.root]) {
      trainBox.setFromObject(vehicle).expandByScalar(0.65);
      if (raycaster.ray.intersectsBox(trainBox)) return 'depot';
    }
    let nearest: Home | undefined;
    let distance = Infinity;
    for (const stop of Object.keys(extended ? boundsByStop : stopName) as Home[]) {
      if (!raycaster.ray.intersectBox(boundsByStop[stop], hit)) continue;
      const d = raycaster.ray.origin.distanceTo(hit);
      if (d < distance) {
        nearest = stop;
        distance = d;
      }
    }
    for (const area of railAreas) {
      if (raycaster.ray.intersectBox(area, hit) && raycaster.ray.origin.distanceTo(hit) < distance) {
        nearest = 'depot';
        distance = raycaster.ray.origin.distanceTo(hit);
      }
    }
    if (raycaster.ray.intersectPlane(trackPlane, hit) && trackDistance(hit.x, hit.z) < 0.95)
      return 'depot';
    return nearest;
  }
  function onCanvas(event: MouseEvent) {
    if (view.to) return;
    if (isHomeMap()) {
      if (homeZoom) return;
      const stop = homeTarget(event);
      if (stop) selectStop(stop);
      return;
    }
    if (view.project === 'festival' && selectFlag) {
      const bounds = canvas.getBoundingClientRect();
      let best = 28;
      let selected: number | undefined;
      landscape.flagPoints.forEach((point, slot) => {
        projected.copy(point).project(camera);
        const x = (projected.x * 0.5 + 0.5) * width;
        const y = (0.5 - projected.y * 0.5) * height;
        const distance = Math.hypot(event.clientX - bounds.left - x, event.clientY - bounds.top - y);
        if (distance < best) {
          best = distance;
          selected = slot;
        }
      });
      if (selected !== undefined) selectFlag(selected);
      return;
    }
    if (view.project && view.project !== 'festival' && addToOrder) {
      const bounds = canvas.getBoundingClientRect();
      let closest: number | undefined;
      let best = 45;
      landscape.allocationPoints[view.project].slice(0, view.allocation?.length).forEach((point, target) => {
        projected.copy(point).project(camera);
        const x = (projected.x * 0.5 + 0.5) * width;
        const y = (0.5 - projected.y * 0.5) * height;
        const distance = Math.hypot(event.clientX - bounds.left - x, event.clientY - bounds.top - y);
        if (distance < best) { closest = target; best = distance; }
      });
      if (closest !== undefined) {
        if (view.allocation) addToOrder(closest);
        else beginOrder?.(closest);
      }
      return;
    }
    const targets = view.focus === 'map' ? stops : view.focus === 'village' && !view.project ? projects : [];
    const bounds = canvas.getBoundingClientRect();
    if (view.focus === 'village' && !view.project && inspect && landscape.flagPoints.some(point => {
      projected.copy(point).project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (0.5 - projected.y * 0.5) * height;
      return Math.hypot(event.clientX - bounds.left - x, event.clientY - bounds.top - y) < 16;
    })) {
      inspect('festival');
      return;
    }
    if (isVillageSquare()) {
      pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((event.clientY - bounds.top) / bounds.height) * 2);
      raycaster.setFromCamera(pointer, camera);
      for (const {person, site} of landscape.neighbours) {
        if (raycaster.intersectObject(person, true).some(h => h.object.parent?.visible)) {
          inspect?.(site);
          return;
        }
      }
      let nearest: Project | undefined;
      let distance = Infinity;
      for (const [project, area] of Object.entries(projectAreas)) {
        if (!raycaster.ray.intersectBox(area, hit)) continue;
        const d = raycaster.ray.origin.distanceTo(hit);
        if (d < distance) { nearest = project as Project; distance = d; }
      }
      if (nearest) { inspect?.(nearest); return; }
    }
    let selected: (typeof targets)[number] | undefined;
    let best = 44;
    for (const entry of targets) {
      projected.copy(entry.point).project(camera);
      const x = (projected.x * 0.5 + 0.5) * width,
        y = (0.5 - projected.y * 0.5) * height;
      const dist = Math.hypot(event.clientX - bounds.left - x, event.clientY - bounds.top - y);
      if (dist < best) {
        best = dist;
        selected = entry;
      }
    }
    if (selected) {
      if ('stop' in selected) visit(selected.stop);
      else inspect?.(selected.project);
    }
  }
  function onHover(event: PointerEvent) {
    if (!isHomeMap() || homeZoom || event.pointerType === 'touch') return;
    const stop = homeTarget(event);
    canvas.style.cursor = stop ? 'pointer' : '';
    highlight(stop);
  }
  function onLeave() {
    canvas.style.cursor = '';
    const focused = stops.find(({ button }) => document.activeElement === button);
    highlight(focused?.stop);
  }
  canvas.addEventListener('click', onCanvas);
  canvas.addEventListener('pointermove', onHover);
  canvas.addEventListener('pointerleave', onLeave);
  function destroy() {
    zoom?.destroy();
    if (disposed) return;
    disposed = true;
    if (frame) cancelAnimationFrame(frame);
    if (travelTimer !== undefined) window.clearTimeout(travelTimer);
    observer.disconnect();
    canvas.removeEventListener('click', onCanvas);
    canvas.removeEventListener('pointermove', onHover);
    canvas.removeEventListener('pointerleave', onLeave);
    scene.traverse((object) => {
      if (object instanceof T.Mesh) {
        if (object instanceof T.InstancedMesh) object.dispose();
        object.geometry.dispose();
        for (const material of Array.isArray(object.material) ? object.material : [object.material])
          material.dispose();
      }
    });
    landscape.textures.forEach((texture) => texture.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
    labels.remove();
    canvas.remove();
    if (makePosition) host.style.position = previousPosition;
  }
  show(initial);
  resize();
  return { show, destroy, selectStop };
}
