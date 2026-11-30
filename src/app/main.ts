import * as THREE from 'three';
import inputJson from '../data/input.json';
import {
  cameraConfig,
  car3dConfig,
  paletteConfig,
  roadConfig,
  spritesConfig,
} from '../data/render';
import { carParams, loopTrack } from '../data/sim';
import { installDev } from '../dev/install';
import { attachKeyboard } from '../input/keyboard';
import { attachPointer } from '../input/pointerDom';
import { createTouch, type TouchConfig } from '../input/touch';
import { BumpFeedback, playerLineOffset } from '../render/bumpFeedback';
import { CarView } from '../render/carModel';
import { DriftVisual, roadHalfWidthPxAt } from '../render/driftVisual';
import { cameraLineOffset, createProjection, project } from '../render/projection';
import { RoadMesh } from '../render/roadMesh';
import { buildRoadside, indexBySegment } from '../render/roadside';
import { slopePitchDeg } from '../render/roadSlope';
import { ScreenRoll } from '../render/screenRoll';
import { SpriteBatch } from '../render/spriteBatch';
import { roadPointAt, TyreMarks } from '../render/tyreMarks';
import { stepWheelSpin } from '../render/wheelSpin';
import { WheelSteer } from '../render/wheelSteer';
import { WorldSprites } from '../render/worldSprites';
import { createCar, curveAt, step } from '../sim/drive';
import { buildTrack } from '../sim/track';
import type { InputFrame } from '../sim/types';
import { FrameStats } from '../ui/frameStats';
import { FrameHud } from '../ui/hud';
import { readSpeed, Speedometer, type SpeedReading } from '../ui/speedometer';
import { Stick } from '../ui/stick';
import { installErrorCollectors, parseParams, type GameDebug } from './debug';
import { createLoop } from './loop';

const WIDTH = cameraConfig.screenWidth;
const HEIGHT = cameraConfig.screenHeight;
// Frame-time window: ~4 s at 60 Hz.
const FRAME_STATS_WINDOW = 256;
// Longest frame time fed to visual smoothing (a background tab returns with a huge dt).
const MAX_VISUAL_DT = 0.1;
const RAD_TO_DEG = 180 / Math.PI;

const errors: string[] = [];
installErrorCollectors(errors);
const params = parseParams(window.location.search);
const touchConfig: TouchConfig = inputJson;
// Dev tuning: live config objects + saved/URL diff, before anything reads them.
const tunables = installDev(
  {
    car: carParams,
    track: loopTrack,
    input: touchConfig,
    camera: cameraConfig,
    sprites: spritesConfig,
  },
  window.location.search,
);

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canvas #game missing');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);
renderer.setSize(WIDTH, HEIGHT, false);
renderer.setClearColor(paletteConfig.sky, 1);
renderer.info.autoReset = false;
// Two passes per frame (road, then the 3D car over a cleared depth buffer): clear manually.
renderer.autoClear = false;

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
camera.position.z = 1;

const track = buildTrack(loopTrack);
const view = cameraConfig;
const screenRoll = new ScreenRoll(view.screenWidth / view.screenHeight);
const overscan = spritesConfig.driftCamera;
let proj = createProjection(view, roadConfig);
let road = new RoadMesh(view, roadConfig, paletteConfig, screenRoll.uniform, overscan);
scene.add(road.mesh);
const sprites = new SpriteBatch(
  spritesConfig.capacity,
  view.screenWidth,
  view.screenHeight,
  screenRoll.uniform,
);
scene.add(sprites.mesh);
let world = new WorldSprites(spritesConfig, view, paletteConfig);
// Roadside placement is built once per track (deterministic from the seed).
const roadside = buildRoadside(track.segments.length, spritesConfig.roadside, params.seed);
const roadsideIndex = indexBySegment(roadside, track.segments.length);
// Smoke and tyre marks: drawn while the car drifts.
const driftVisual = new DriftVisual(spritesConfig.drift);
const tyreMarks = new TyreMarks(spritesConfig.tyreMarks);
// The player car is a 3D model in its own scene, drawn after the road pass.
const carView = new CarView(car3dConfig, spritesConfig.player, view, paletteConfig);
const wheelSteer = new WheelSteer();
const smokeBatch = new SpriteBatch(
  spritesConfig.drift.smokeCapacity,
  view.screenWidth,
  view.screenHeight,
  screenRoll.uniform,
  true,
);
carView.scene.add(smokeBatch.mesh);
const bump = new BumpFeedback(spritesConfig.bump);

// drawDistance sizes the projection and road buffers: rebuild them when it is tuned live.
let builtDrawDistance = view.drawDistance;
function rebuildForDrawDistance(): void {
  if (view.drawDistance === builtDrawDistance) return;
  builtDrawDistance = view.drawDistance;
  scene.remove(road.mesh);
  road.mesh.geometry.dispose();
  road.mesh.material.dispose();
  proj = createProjection(view, roadConfig);
  road = new RoadMesh(view, roadConfig, paletteConfig, screenRoll.uniform, overscan);
  scene.add(road.mesh);
  world = new WorldSprites(spritesConfig, view, paletteConfig);
}

const frameStats = new FrameStats(FRAME_STATS_WINDOW);
const hud = params.hud ? new FrameHud(document.body) : null;
const speedometer = new Speedometer(document.body, canvas, spritesConfig.speedometer);
const speedReading: SpeedReading = { ratio: 0, boosting: false };

// Input: one finger from the touch point (mouse = finger), arrow keys on desktop.
const touch = createTouch(touchConfig);
attachPointer(canvas, touch);
const stick = new Stick(document.body, canvas, touch, touchConfig);
const keyboard = attachKeyboard(window);
let steerOverride: number | null = null;
let backOverride = false;
const input: InputFrame = { steer: 0, back: false };

// Metres per track segment, from the one speed-feel number: segments passed per second at top speed.
const segmentM = (): number => carParams.vmaxKmh / 3.6 / carParams.roadRush;

const loop = createLoop(createCar(), (car) => {
  const k = keyboard.steer();
  input.steer = steerOverride ?? (k !== 0 ? k : touch.steer());
  const flick = touch.takeBack();
  input.back = backOverride || keyboard.back() || flick;
  step(car, input, track, carParams, segmentM(), loopTrack.curvePush);
});

let lastCalls = 0;
let lastTriangles = 0;
const game: GameDebug = {
  frames: 0,
  done: false,
  errors,
  params,
  rendererInfo: () => ({
    calls: lastCalls,
    triangles: lastTriangles,
    instances: sprites.count,
    dropped: sprites.dropped,
  }),
  frameStats: () => frameStats.summarize({ p50: 0, p99: 0, max: 0, samples: 0 }),
  state: () => ({ ...loop.curr }),
  stepTicks: (n) => loop.stepTicks(n),
  setSteer: (s) => {
    steerOverride = s;
  },
  setBack: (on) => {
    backOverride = on;
  },
  tunables,
};
window.__game = game;

// Wheel angles about their axles, rad (render fields).
let spinFront = 0;
let spinRear = 0;

function renderFrame(): void {
  rebuildForDrawDistance();
  // Camera follows the player car, interpolated between the last two sim states.
  const a = loop.alpha;
  const p = loop.prev;
  const c = loop.curr;
  const segM = segmentM();
  const carX = (p.n + (c.n - p.n) * a) / carParams.halfWidthM;
  const zCam = (p.s + (c.s - p.s) * a) / segM;
  const camX = carX + bump.shake;
  // The camera rides above the road at the player's line, pulled back only on steep descents.
  const lineOff = playerLineOffset(view, roadConfig, spritesConfig.player.baseY);
  const slope = car3dConfig.slope;
  const camOff = cameraLineOffset(track, zCam, lineOff, view, roadConfig, slope.eyeClearance);
  project(proj, track, zCam, camX, view, roadConfig, camOff);
  // Pitch along the road under the car; CarView pitch > 0 is nose down, so subtract.
  const slopePitch = slopePitchDeg(
    track,
    zCam + lineOff,
    slope.slopeHalfSpan,
    slope.slopePitchGain * slope.playerPitchGain,
  );
  const carY = spritesConfig.player.baseY * view.screenHeight;
  const carDx = (carX - camX) * roadHalfWidthPxAt(carY, view, roadConfig);
  // The car is shown turned only as far as it really moves across the road: the part of the
  // heading that just holds it against the curve is not shown. The drift body angle goes on top.
  const heading = p.heading + (c.heading - p.heading) * a;
  const hold = Math.atan(curveAt(track, zCam) * loopTrack.curvePush);
  let shown = heading;
  if (heading * hold > 0) {
    const m = Math.abs(heading) - Math.abs(hold);
    shown = m > 0 ? (heading > 0 ? m : -m) : 0;
  }
  const yawDeg = (shown + p.slip + (c.slip - p.slip) * a) * RAD_TO_DEG;
  carView.update(
    yawDeg,
    0,
    carDx,
    -slopePitch,
    screenRoll.total,
    0,
    0,
    0,
    wheelSteer.deg,
    spinFront,
    spinRear,
  );
  const found =
    roadPointAt(tyreMarks.left, proj, carView.rearLX, carView.rearLY) &&
    roadPointAt(tyreMarks.right, proj, carView.rearRX, carView.rearRY);
  tyreMarks.track(c.drift !== 0, found, proj.length);

  road.update(proj);
  sprites.begin();
  smokeBatch.begin();
  world.drawSmoke(smokeBatch, driftVisual, carView);
  smokeBatch.end();
  smokeBatch.mesh.visible = smokeBatch.count > 0;
  world.drawTyreMarks(sprites, proj, tyreMarks);
  world.drawRoadside(sprites, proj, roadside, roadsideIndex);
  sprites.end();
  const vmax = carParams.vmaxKmh / 3.6;
  speedometer.update(
    readSpeed(speedReading, p.speed + (c.speed - p.speed) * a, vmax),
    carParams.vmaxKmh,
  );
  renderer.info.reset();
  renderer.clear();
  renderer.render(scene, camera);
  renderer.clearDepth();
  renderer.render(carView.scene, carView.camera);
  lastCalls = renderer.info.render.calls;
  lastTriangles = renderer.info.render.triangles;
  game.frames += 1;
}

/** Smoothed render-only state of the player, advanced by the frame time. */
function updateVisuals(dt: number, alpha: number): void {
  const p = loop.prev;
  const c = loop.curr;
  driftVisual.update(dt, c.drift !== 0, c.drift);
  const speed = p.speed + (c.speed - p.speed) * alpha;
  spinFront = stepWheelSpin(spinFront, speed, carView.frontRadius, dt);
  spinRear = stepWheelSpin(spinRear, speed, carView.rearRadius, dt);
  bump.update(dt, c.wallHits);
  wheelSteer.update(p.steer + (c.steer - p.steer) * alpha, dt, car3dConfig.player);
}

let lastTime = -1;
function frame(time: number): void {
  const frameSeconds = lastTime < 0 ? 0 : (time - lastTime) / 1000;
  lastTime = time;
  if (frameSeconds > 0) frameStats.push(frameSeconds * 1000);
  loop.advance(frameSeconds);
  updateVisuals(Math.min(frameSeconds, MAX_VISUAL_DT), loop.alpha);
  renderFrame();
  stick.update();
  hud?.update(time, frameStats, lastCalls);
  if (params.frames !== null && game.frames >= params.frames) {
    game.done = true;
    return;
  }
  requestAnimationFrame(frame);
}

if (params.frames === 0) {
  renderFrame();
  game.done = true;
} else requestAnimationFrame(frame);
