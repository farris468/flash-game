import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';

const mount = document.querySelector('#game');
const distanceEl = document.querySelector('#distance');
const scoreEl = document.querySelector('#score');
const speedEl = document.querySelector('#speed');
const overlay = document.querySelector('#overlay');
const gameOver = document.querySelector('#gameOver');
const toast = document.querySelector('#toast');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111b2c);
scene.fog = new THREE.FogExp2(0x111b2c, 0.012);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 500);
camera.position.set(0, 6.2, 13.5);
camera.lookAt(0, 1.3, -8);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x9bbcff, 0x172033, 2.0));
const keyLight = new THREE.DirectionalLight(0xffe2c0, 3.1);
keyLight.position.set(-9, 18, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);
const redLight = new THREE.PointLight(0xff273e, 65, 35, 2);
redLight.position.set(0, 3, -7);
scene.add(redLight);

const roadMat = new THREE.MeshStandardMaterial({ color: 0x171b24, roughness: 0.88, metalness: 0.08 });
const road = new THREE.Mesh(new THREE.PlaneGeometry(13, 260), roadMat);
road.rotation.x = -Math.PI / 2;
road.position.set(0, -0.08, -85);
road.receiveShadow = true;
scene.add(road);

const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe52b3e, emissive: 0x8b0718, emissiveIntensity: 1.1 });
for (const x of [-6.3, 6.3]) {
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 260), edgeMat);
  edge.position.set(x, 0.02, -85);
  scene.add(edge);
}
const laneMarks = [];
const markMat = new THREE.MeshBasicMaterial({ color: 0xb8c6dc, transparent: true, opacity: 0.38 });
for (const x of [-2.15, 2.15]) {
  for (let i = 0; i < 22; i++) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 3.3), markMat);
    mark.position.set(x, 0.015, -i * 11);
    scene.add(mark);
    laneMarks.push(mark);
  }
}

const cityGroup = new THREE.Group();
scene.add(cityGroup);
const loader = new GLTFLoader();
let cityLoaded = false;
let flash = null;
let flashMixer = null;
let flashReady = false;
let flashBaseY = 0;
let flashBaseScale = new THREE.Vector3(1, 1, 1);
let runPhase = 0;
let speedAura = null;

function fitModel(object, targetHeight) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const factor = targetHeight / Math.max(size.y, 0.001);
  object.scale.setScalar(factor);
  object.position.set(-center.x * factor, -box.min.y * factor, -center.z * factor);
  return new THREE.Box3().setFromObject(object);
}

loader.load('/models/city_pack_7.glb', (gltf) => {
  const city = gltf.scene;
  city.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(city);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const factor = 100 / Math.max(size.x, size.z, 1);
  city.scale.setScalar(factor);
  city.position.set(-center.x * factor, -bounds.min.y * factor, -center.z * factor - 55);
  city.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material) {
        o.material = o.material.clone();
        if (o.material.roughness !== undefined) o.material.roughness = Math.max(0.55, o.material.roughness);
      }
    }
  });
  cityGroup.add(city);
  cityLoaded = true;
}, undefined, () => {
  showToast('CITY MODEL UNAVAILABLE — RUNNING IN TRAINING MODE');
});

loader.load('/models/the_flash.glb', (gltf) => {
  flash = gltf.scene;
  flash.updateMatrixWorld(true);
  fitModel(flash, 2.35);
  flash.position.x = 0;
  flash.position.z = 2.2;
  flash.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material && o.material.color) {
        o.material = o.material.clone();
        o.material.metalness = 0.18;
        o.material.roughness = 0.48;
      }
    }
  });
  scene.add(flash);
  flashBaseY = flash.position.y;
  flashBaseScale.copy(flash.scale);
  // The supplied Flash GLB is a static, un-rigged model (no embedded animation clips).
  // Animate the actual model procedurally: sprint bob, forward lean, banking, and speed-force trails.
  speedAura = new THREE.Group();
  const streakMat = new THREE.MeshBasicMaterial({ color: 0xffc64a, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 8; i++) {
    const streak = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.035, 1.1 + Math.random() * 1.2, 5), streakMat.clone());
    streak.rotation.x = Math.PI / 2;
    streak.position.set((Math.random() - 0.5) * 1.15, 0.35 + Math.random() * 1.65, 0.65 + Math.random() * 1.2);
    speedAura.add(streak);
  }
  flash.add(speedAura);
  flashReady = true;
}, undefined, () => showToast('HERO MODEL UNAVAILABLE'));

const lanes = [-4.25, 0, 4.25];
let lane = 1;
let running = false;
let ended = false;
let distance = 0;
let score = 0;
let velocity = 320;
let worldSpeed = 0.72;
let jump = 0;
let slide = 0;
let spawnClock = 0;
let shake = 0;
let lastTime = 0;
let soundOn = true;
const obstacles = [];
const particles = [];
const clock = new THREE.Clock();

const obstacleMaterials = [
  new THREE.MeshStandardMaterial({ color: 0x202b3e, roughness: 0.55, metalness: 0.3 }),
  new THREE.MeshStandardMaterial({ color: 0x5c2733, roughness: 0.48, metalness: 0.25 }),
  new THREE.MeshStandardMaterial({ color: 0x343a45, roughness: 0.8 })
];

function makeObstacle() {
  const laneIndex = Math.floor(Math.random() * 3);
  const isBarrier = Math.random() > 0.42;
  const group = new THREE.Group();
  const material = obstacleMaterials[Math.floor(Math.random() * obstacleMaterials.length)];
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(isBarrier ? 2.1 : 1.65, isBarrier ? 1.25 : 2.1, 1.15),
    material
  );
  body.position.y = isBarrier ? 0.63 : 1.05;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(isBarrier ? 2.12 : 1.68, 0.12, 1.17),
    new THREE.MeshBasicMaterial({ color: 0xff334b })
  );
  stripe.position.y = isBarrier ? 0.8 : 1.35;
  group.add(stripe);
  group.position.set(lanes[laneIndex], 0, -95);
  group.userData = { laneIndex, isBarrier, passed: false };
  scene.add(group);
  obstacles.push(group);
}

function makeSpark() {
  const geo = new THREE.SphereGeometry(0.045 + Math.random() * 0.07, 6, 6);
  const mat = new THREE.MeshBasicMaterial({ color: Math.random() > 0.45 ? 0xffd66b : 0xff354c });
  const p = new THREE.Mesh(geo, mat);
  p.position.set((Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 1.8, 2.2 + Math.random() * 2);
  p.userData.life = 0.3 + Math.random() * 0.45;
  p.userData.vz = 8 + Math.random() * 13;
  scene.add(p);
  particles.push(p);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('visible'), 2200);
}

function setLane(next) {
  if (!running) return;
  lane = Math.max(0, Math.min(2, next));
}
function jumpAction() {
  if (running && jump <= 0.02 && slide <= 0) jump = 1;
}
function slideAction() {
  if (running && jump <= 0.02) slide = 0.72;
}

function startGame() {
  obstacles.forEach(o => scene.remove(o));
  obstacles.length = 0;
  particles.forEach(p => scene.remove(p));
  particles.length = 0;
  distance = 0; score = 0; velocity = 320; worldSpeed = 0.72;
  lane = 1; jump = 0; slide = 0; spawnClock = 0; shake = 0;
  running = true; ended = false;
  overlay.classList.add('hidden');
  gameOver.classList.add('hidden');
  if (flash) { flash.visible = true; flash.position.set(0, 0, 2.2); }
  updateHud();
  showToast('SPEED FORCE ONLINE');
}

function endGame() {
  if (!running) return;
  running = false; ended = true;
  document.querySelector('#finalDistance').textContent = `${Math.floor(distance)} m`;
  document.querySelector('#finalScore').textContent = score.toLocaleString('en-US');
  gameOver.classList.remove('hidden');
  if (flash) flash.visible = true;
}

function updateHud() {
  distanceEl.innerHTML = `${String(Math.floor(distance)).padStart(4, '0')}<span>m</span>`;
  scoreEl.textContent = String(score).padStart(6, '0');
  speedEl.innerHTML = `${Math.round(velocity)}<span> km/h</span>`;
}

function update(dt) {
  if (!running) return;
  const boost = Math.min(distance / 950, 1.6);
  worldSpeed = 0.72 + boost * 0.42;
  velocity = 320 + Math.min(distance * 0.18, 430);
  distance += worldSpeed * dt * 18;
  score += Math.floor(worldSpeed * dt * 24);

  laneMarks.forEach(mark => {
    mark.position.z += worldSpeed * dt * 42;
    if (mark.position.z > 12) mark.position.z -= 242;
  });

  if (flash) {
    const targetX = lanes[lane];
    flash.position.x += (targetX - flash.position.x) * Math.min(1, dt * 11);
    flash.position.y = jump > 0 ? Math.sin((1 - jump) * Math.PI) * 2.25 : 0;
    if (jump > 0) jump = Math.max(0, jump - dt * 1.55);
    if (slide > 0) {
      slide = Math.max(0, slide - dt * 1.5);
      flash.scale.y = flashBaseScale.y * (1 - Math.sin((1 - slide / 0.72) * Math.PI) * 0.45);
    } else flash.scale.y += (flashBaseScale.y - flash.scale.y) * dt * 10;
    flash.rotation.z += ((lane === 0 ? 0.1 : lane === 2 ? -0.1 : 0) - flash.rotation.z) * dt * 8;
    flash.position.z = 2.2 + Math.sin(performance.now() * 0.012) * 0.035;
    // A continuous sprint cycle applied to the supplied 3D Flash model.
    runPhase += dt * (11 + boost * 5);
    const sprint = Math.sin(runPhase);
    flash.rotation.x = -0.12 + Math.sin(runPhase * 2) * 0.035;
    flash.rotation.y = Math.sin(runPhase) * 0.045;
    flash.position.y = (jump > 0 ? Math.sin((1 - jump) * Math.PI) * 2.25 : 0) + Math.sin(runPhase * 2) * 0.045;
    flash.scale.x = flashBaseScale.x * (1 + Math.sin(runPhase * 2) * 0.018);
    if (speedAura) {
      speedAura.visible = true;
      speedAura.rotation.z = Math.sin(runPhase * 0.5) * 0.12;
      speedAura.children.forEach((streak, i) => {
        streak.position.z = 0.55 + ((i * 0.29 + (runPhase * 0.18) % 1.6) % 1.6);
        streak.material.opacity = 0.25 + (0.5 + 0.5 * Math.sin(runPhase + i)) * 0.65;
      });
    }
  }

  spawnClock += dt;
  const spawnEvery = Math.max(0.78, 1.42 - boost * 0.22);
  if (spawnClock > spawnEvery) { spawnClock = 0; makeObstacle(); }

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.position.z += worldSpeed * dt * 42;
    if (!o.userData.passed && o.position.z > 4) {
      o.userData.passed = true;
      score += 100;
    }
    if (Math.abs(o.position.z - 2.2) < 1.15 && o.userData.laneIndex === lane) {
      const cleared = o.userData.isBarrier ? jump > 0.35 : slide > 0.25;
      if (!cleared) { shake = 0.5; endGame(); break; }
    }
    if (o.position.z > 18) {
      scene.remove(o); obstacles.splice(i, 1);
    }
  }

  if (Math.random() < 0.58) makeSpark();
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.position.z += p.userData.vz * dt;
    p.position.x += (Math.random() - 0.5) * dt * 2;
    p.userData.life -= dt;
    p.material.opacity = Math.max(0, p.userData.life * 2);
    if (p.userData.life <= 0 || p.position.z > 15) {
      scene.remove(p); p.geometry.dispose(); p.material.dispose(); particles.splice(i, 1);
    }
  }
  camera.position.x += (lanes[lane] * 0.12 - camera.position.x) * dt * 2;
  camera.position.y = 6.2 + Math.sin(performance.now() * 0.006) * 0.06;
  camera.lookAt(flash ? flash.position.x * 0.25 : 0, 1.25, -8);
  redLight.intensity = 55 + Math.sin(performance.now() * 0.015) * 12;
  updateHud();
}

function animate(time) {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.04);
  update(dt);
  if (flash && !running && !ended) {
    flash.position.y = flashBaseY + Math.sin(time * 0.0015) * 0.025;
    flash.rotation.x += (0 - flash.rotation.x) * 0.04;
    flash.rotation.y += (0 - flash.rotation.y) * 0.04;
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') setLane(lane - 1);
  if (e.code === 'ArrowRight' || e.code === 'KeyD') setLane(lane + 1);
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') jumpAction();
  if (e.code === 'ArrowDown' || e.code === 'KeyS') slideAction();
});
document.querySelector('#startBtn').addEventListener('click', startGame);
document.querySelector('#restartBtn').addEventListener('click', startGame);
document.querySelector('#soundBtn').addEventListener('click', (e) => {
  soundOn = !soundOn;
  e.currentTarget.textContent = `SOUND: ${soundOn ? 'ON' : 'OFF'}`;
  showToast(soundOn ? 'SOUND ENABLED' : 'SOUND MUTED');
});

let touchX = null, touchY = null;
renderer.domElement.addEventListener('touchstart', (e) => {
  touchX = e.changedTouches[0].clientX;
  touchY = e.changedTouches[0].clientY;
}, { passive: true });
renderer.domElement.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  const dy = e.changedTouches[0].clientY - touchY;
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 25) setLane(lane + (dx > 0 ? 1 : -1));
  else if (Math.abs(dy) > 25) dy < 0 ? jumpAction() : slideAction();
  touchX = touchY = null;
}, { passive: true });

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
});
updateHud();
