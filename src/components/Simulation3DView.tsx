import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AlertTriangle, Camera, RotateCcw } from 'lucide-react';
import { SimulationParams, SimulationState, ThemeMode } from '../types/simulation';

interface Simulation3DViewProps {
  params: SimulationParams;
  state: SimulationState;
  theme: ThemeMode;
  onSwitchToMonitoring: () => void;
}

type CameraPreset = 'overview' | 'ac' | 'window';

// Pre-allocated math helpers (zero GC inside animation loop)
const _colorCold = new THREE.Color('#38bdf8');
const _colorNeutral = new THREE.Color('#f8fafc');
const _colorWarm = new THREE.Color('#fb923c');
const _ambientCold = new THREE.Color('#0ea5e9');
const _ambientWarm = new THREE.Color('#ea580c');
const _skyCloudy = new THREE.Color('#94a3b8');
const _skySunny = new THREE.Color('#fef08a');
const _tempLightColor = new THREE.Color();
const _hemiSkyColor = new THREE.Color();
const _bgLight = new THREE.Color('#e2e8f0');
const _bgDark = new THREE.Color('#090d16');
const _camOffset = new THREE.Vector3();
const _camSpherical = new THREE.Spherical();
const _desiredCamPos = new THREE.Vector3(6.2, 4.3, 6.7);
const _desiredTarget = new THREE.Vector3(0, 1.15, 0);

const MAX_PARTICLES = 70;

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      return { supported: false, isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

function createWoodPlankTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#b98b5e';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, 512, 512);

  const plankHeight = 64;
  const plankCount = 512 / plankHeight;
  const baseTones = ['#b5865a', '#c09265', '#ab7d52', '#ba8c60', '#c7996c', '#b08256'];

  for (let row = 0; row < plankCount; row++) {
    const y = row * plankHeight;
    const offset = (row % 2) * 128 + (row % 3) * 42;
    for (let col = -1; col < 3; col++) {
      const x = col * 256 + offset;
      const tone = baseTones[(row * 3 + col + 4) % baseTones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, 256, plankHeight);

      // Wood grain lines
      ctx.strokeStyle = 'rgba(72, 46, 24, 0.14)';
      bCtx.strokeStyle = 'rgba(40, 40, 40, 0.25)';
      for (let g = 0; g < 10; g++) {
        const gy = y + 5 + g * 6;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(
          x + 80,
          gy + Math.sin(row + g) * 3,
          x + 170,
          gy - Math.cos(row + g) * 3,
          x + 256,
          gy
        );
        ctx.stroke();

        bCtx.lineWidth = 1;
        bCtx.beginPath();
        bCtx.moveTo(x, gy);
        bCtx.lineTo(x + 256, gy);
        bCtx.stroke();
      }

      // Plank bevel seam
      ctx.strokeStyle = 'rgba(60, 38, 18, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 256, plankHeight);

      bCtx.strokeStyle = '#202020';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(x, y, 256, plankHeight);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  return { map, bumpMap };
}

function createWovenRugTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ddd6cc';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(130, 120, 108, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Subtle geometric border
  ctx.strokeStyle = 'rgba(100, 92, 82, 0.35)';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 228);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlasterBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 120 + Math.floor(Math.random() * 24);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createThermometerScaleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 160, 512);

  ctx.strokeStyle = '#334155';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px monospace';
  ctx.textBaseline = 'middle';

  for (let temp = 18; temp <= 38; temp += 4) {
    const ratio = (temp - 18) / 20;
    const y = 450 - ratio * 400;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(56, y);
    ctx.stroke();
    ctx.fillText(`${temp}°`, 92, y);
  }

  for (let temp = 19; temp < 38; temp += 1) {
    if ((temp - 18) % 4 === 0) continue;
    const ratio = (temp - 18) / 20;
    const y = 450 - ratio * 400;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(46, y);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function drawThermostatPanelCanvas(
  ctx: CanvasRenderingContext2D,
  sensorTemp: number,
  effectiveTarget: number,
  acOn: boolean,
  acCapacity: number,
  windowOpen: boolean
) {
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, 256, 192);

  ctx.fillStyle = windowOpen ? '#dc2626' : acOn ? '#0284c7' : '#d97706';
  ctx.fillRect(0, 0, 256, 30);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    windowOpen
      ? 'TERKUNCI · JENDELA BUKA'
      : acOn
      ? `AC MENYALA · ${Math.round(acCapacity * 100)}%`
      : 'AC SIAGA · 0%',
    128,
    15
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px sans-serif';
  ctx.fillText('SENSOR TERMOSTAT', 128, 56);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 46px monospace';
  ctx.fillText(`${sensorTemp.toFixed(1)}°C`, 128, 102);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`Target ${effectiveTarget.toFixed(1)}°C`, 128, 154);
}

function createColdParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(240, 249, 255, 0.95)');
  grad.addColorStop(0.4, 'rgba(125, 211, 252, 0.55)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createSofaGroup(): THREE.Group {
  const sofa = new THREE.Group();

  const fabricMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.9,
    metalness: 0.02,
  });
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.88,
    metalness: 0.02,
  });
  const pillowWarmMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.85,
  });
  const pillowCoolMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.85,
  });
  const oakMat = new THREE.MeshStandardMaterial({
    color: 0x7c5332,
    roughness: 0.58,
    metalness: 0.05,
  });

  // Tapered legs
  [
    [-0.98, -0.34],
    [0.98, -0.34],
    [-0.98, 0.34],
    [0.98, 0.34],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.02, 0.14, 10), oakMat);
    leg.position.set(lx, 0.07, lz);
    leg.castShadow = true;
    sofa.add(leg);
  });

  // Wooden base plinth + upholstered deck
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.05, 0.84), oakMat);
  plinth.position.set(0, 0.16, 0);
  plinth.castShadow = true;
  sofa.add(plinth);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.82), fabricMat);
  deck.position.set(0, 0.25, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  sofa.add(deck);

  // 3 Seat cushions
  [-0.62, 0, 0.62].forEach((cx) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.13, 0.72), cushionMat);
    seat.position.set(cx, 0.38, 0.03);
    seat.castShadow = true;
    seat.receiveShadow = true;
    sofa.add(seat);
  });

  // Backrest frame + 3 backrest pillows
  const backFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, 0.16), fabricMat);
  backFrame.position.set(0, 0.56, -0.34);
  backFrame.castShadow = true;
  sofa.add(backFrame);

  [-0.62, 0, 0.62].forEach((cx) => {
    const backPillow = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.14), cushionMat);
    backPillow.position.set(cx, 0.62, -0.2);
    backPillow.rotation.x = -0.14;
    backPillow.castShadow = true;
    sofa.add(backPillow);
  });

  // Armrests
  [-0.98, 0.98].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.84), fabricMat);
    arm.position.set(ax, 0.44, 0);
    arm.castShadow = true;
    sofa.add(arm);
  });

  // Accent throw pillows
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.09), pillowWarmMat);
  p1.position.set(-0.76, 0.56, -0.05);
  p1.rotation.set(-0.2, 0.35, 0.12);
  p1.castShadow = true;
  sofa.add(p1);

  const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.09), pillowCoolMat);
  p2.position.set(0.76, 0.55, -0.05);
  p2.rotation.set(-0.2, -0.35, -0.12);
  p2.castShadow = true;
  sofa.add(p2);

  return sofa;
}

function createPlantGroup(): THREE.Group {
  const plant = new THREE.Group();

  const potMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.05,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x3b281c,
    roughness: 0.95,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2f6f44,
    roughness: 0.45,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.15, 0.38, 20), potMat);
  pot.position.y = 0.19;
  pot.castShadow = true;
  pot.receiveShadow = true;
  plant.add(pot);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 18), soilMat);
  soil.position.y = 0.37;
  plant.add(soil);

  // Botanical stems & angled leaves
  const leafAngles = [0, 1.1, 2.2, 3.3, 4.4, 5.4, 0.55, 2.7];
  leafAngles.forEach((ang, idx) => {
    const height = 0.35 + (idx % 3) * 0.14;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.016, height, 6),
      leafMat
    );
    stem.position.set(Math.cos(ang) * 0.05, 0.38 + height / 2, Math.sin(ang) * 0.05);
    stem.rotation.z = -Math.cos(ang) * 0.25;
    stem.rotation.x = Math.sin(ang) * 0.25;
    plant.add(stem);

    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), leafMat);
    leaf.scale.set(1.2, 0.12, 0.85);
    leaf.position.set(Math.cos(ang) * 0.17, 0.42 + height * 0.85, Math.sin(ang) * 0.17);
    leaf.rotation.y = -ang;
    leaf.rotation.z = -0.35;
    leaf.castShadow = true;
    plant.add(leaf);
  });

  return plant;
}

function createFloorLampGroup(): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const lamp = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.8,
  });
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.45,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 24), metalMat);
  base.position.y = 0.02;
  base.castShadow = true;
  lamp.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.68, 12), metalMat);
  pole.position.y = 0.86;
  pole.castShadow = true;
  lamp.add(pole);

  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.3, 24, 1, true), shadeMat);
  shade.position.y = 1.72;
  lamp.add(shade);

  return { group: lamp, bulbMat: shadeMat };
}

function createPersonGroup(
  shirtColorHex: number,
  pantsColorHex: number,
  skinHex: number,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();

  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColorHex, roughness: 0.85, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColorHex, roughness: 0.7, metalness: 0.03 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.52, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x221b18, roughness: 0.88, metalness: 0.04 });

  // Soft contact shadow directly under feet
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.55),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  group.add(shadowPlane);

  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.065, 0.19), shoeMat);
  leftShoe.position.set(-0.08, 0.033, 0.02);
  leftShoe.castShadow = true;
  group.add(leftShoe);

  const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.065, 0.19), shoeMat);
  rightShoe.position.set(0.08, 0.033, 0.02);
  rightShoe.castShadow = true;
  group.add(rightShoe);

  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.44, 6, 12), pantsMat);
  leftLeg.position.set(-0.08, 0.34, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.44, 6, 12), pantsMat);
  rightLeg.position.set(0.08, 0.34, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.34, 8, 16), shirtMat);
  torso.scale.set(1.05, 1.0, 0.72);
  torso.position.set(0, 0.88, 0);
  torso.castShadow = true;
  group.add(torso);

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.34, 6, 10), shirtMat);
  leftArm.position.set(-0.21, 0.88, 0);
  leftArm.rotation.z = 0.1;
  leftArm.castShadow = true;
  group.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.34, 6, 10), shirtMat);
  rightArm.position.set(0.21, 0.88, 0);
  rightArm.rotation.z = -0.1;
  rightArm.castShadow = true;
  group.add(rightArm);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.09, 10), skinMat);
  neck.position.set(0, 1.18, 0);
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 18), skinMat);
  head.position.set(0, 1.32, 0);
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.131, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(0, 1.335, -0.01);
  hair.rotation.x = -0.22;
  group.add(hair);

  return group;
}

const OCCUPANT_SLOTS: Array<{
  x: number;
  z: number;
  rotY: number;
  shirt: number;
  pants: number;
  skin: number;
}> = [
  { x: -1.1, z: 0.72, rotY: 0.45, shirt: 0x0284c7, pants: 0x1e293b, skin: 0xe6b89c },
  { x: 1.05, z: 0.65, rotY: -0.55, shirt: 0xd97706, pants: 0x334155, skin: 0xd49c79 },
  { x: 0.05, z: 1.48, rotY: Math.PI, shirt: 0x059669, pants: 0x1e293b, skin: 0xf1cbb5 },
  { x: -1.68, z: -0.35, rotY: 0.95, shirt: 0x7c3aed, pants: 0x334155, skin: 0xc68b67 },
  { x: 1.65, z: -0.2, rotY: -0.9, shirt: 0xe11d48, pants: 0x1e293b, skin: 0xe6b89c },
  { x: -0.7, z: -0.42, rotY: 0.25, shirt: 0x0d9488, pants: 0x334155, skin: 0xd9a788 },
  { x: 0.65, z: -0.45, rotY: -0.25, shirt: 0x2563eb, pants: 0x1e293b, skin: 0xefcab3 },
  { x: -1.55, z: 1.45, rotY: 0.75, shirt: 0xc026d3, pants: 0x334155, skin: 0xb97c57 },
  { x: 1.55, z: 1.45, rotY: -0.75, shirt: 0xea580c, pants: 0x1e293b, skin: 0xe6b89c },
  { x: -0.05, z: -0.55, rotY: 0.05, shirt: 0x4f46e5, pants: 0x334155, skin: 0xd49c79 },
];

export const Simulation3DView: React.FC<Simulation3DViewProps> = ({
  params,
  state,
  theme,
  onSwitchToMonitoring,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const presetCamRef = useRef<((preset: CameraPreset) => void) | null>(null);
  const keyboardCamRef = useRef<((dTheta: number, dPhi: number, dRadius: number) => void) | null>(null);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<CameraPreset>('overview');

  const liveRef = useRef({
    roomTemp: state.roomTemp,
    sensorTemp: state.sensorTemp,
    effectiveOutdoorTemp: state.effectiveOutdoorTemp,
    effectiveTarget: state.effectiveTarget,
    occupants: params.occupants,
    sunlight: params.sunlight,
    windowOpen: params.windowOpen,
    acOn: state.acOn,
    acCapacity: state.acCapacity,
    isRunning: state.isRunning,
    speed: params.speed,
    theme,
  });

  liveRef.current = {
    roomTemp: state.roomTemp,
    sensorTemp: state.sensorTemp,
    effectiveOutdoorTemp: state.effectiveOutdoorTemp,
    effectiveTarget: state.effectiveTarget,
    occupants: params.occupants,
    sunlight: params.sunlight,
    windowOpen: params.windowOpen,
    acOn: state.acOn,
    acCapacity: state.acCapacity,
    isRunning: state.isRunning,
    speed: params.speed,
    theme,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) {
      setWebglError(
        'WebGL tidak tersedia atau dinonaktifkan pada browser Anda. Gunakan tab Monitoring untuk tetap memantau grafik suhu dan mengendalikan simulasi.'
      );
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(
        'Gagal menginisialisasi konteks grafis 3D WebGL. Gunakan tab Monitoring untuk tetap memantau simulasi.'
      );
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initWidth = Math.max(container.clientWidth, 320);
    const initHeight = Math.max(container.clientHeight, 380);
    renderer.setSize(initWidth, initHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(
        'Konteks grafis 3D terputus sementara. Simulasi tetap berjalan di tab Monitoring.'
      );
    };
    const handleContextRestored = () => setWebglError(null);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = (liveRef.current.theme === 'dark' ? _bgDark : _bgLight).clone();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, initWidth / initHeight, 0.1, 60);
    _desiredCamPos.set(6.2, 4.3, 6.7);
    _desiredTarget.set(0, 1.15, 0);
    camera.position.copy(_desiredCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(_desiredTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.2;
    controls.maxDistance = 12.5;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.update();

    let camAnimating = false;
    const cancelCamAnim = () => {
      camAnimating = false;
    };
    controls.addEventListener('start', cancelCamAnim);

    presetCamRef.current = (preset: CameraPreset) => {
      setActivePreset(preset);
      if (preset === 'overview') {
        _desiredCamPos.set(6.2, 4.3, 6.7);
        _desiredTarget.set(0, 1.15, 0);
      } else if (preset === 'ac') {
        _desiredCamPos.set(0.6, 2.35, 1.9);
        _desiredTarget.set(0.4, 2.0, -2.1);
      } else {
        _desiredCamPos.set(2.4, 2.2, 2.2);
        _desiredTarget.set(-2.5, 1.6, 0.1);
      }
      camAnimating = true;
    };

    keyboardCamRef.current = (dTheta: number, dPhi: number, dRadius: number) => {
      camAnimating = false;
      _camOffset.copy(camera.position).sub(controls.target);
      _camSpherical.setFromVector3(_camOffset);
      _camSpherical.theta += dTheta;
      _camSpherical.phi = THREE.MathUtils.clamp(
        _camSpherical.phi + dPhi,
        controls.minPolarAngle,
        controls.maxPolarAngle
      );
      _camSpherical.radius = THREE.MathUtils.clamp(
        _camSpherical.radius + dRadius,
        controls.minDistance,
        controls.maxDistance
      );
      _camOffset.setFromSpherical(_camSpherical);
      camera.position.copy(controls.target).add(_camOffset);
      controls.update();
    };

    // Studio & Architectural Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x786552, 0.65);
    hemiLight.position.set(0, 6, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
    keyLight.position.set(4.8, 7.2, 5.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    // Sunbeam light shining through left window (casts crisp window frame shadows)
    const sunWindowLight = new THREE.DirectionalLight(0xfef3c7, 0.9);
    sunWindowLight.position.set(-5.8, 3.2, 0.4);
    sunWindowLight.castShadow = !isSoftwareGl;
    sunWindowLight.shadow.mapSize.width = 1024;
    sunWindowLight.shadow.mapSize.height = 1024;
    sunWindowLight.shadow.camera.near = 1;
    sunWindowLight.shadow.camera.far = 14;
    sunWindowLight.shadow.camera.left = -3.5;
    sunWindowLight.shadow.camera.right = 3.5;
    sunWindowLight.shadow.camera.top = 3.5;
    sunWindowLight.shadow.camera.bottom = -3.5;
    sunWindowLight.shadow.bias = -0.0005;
    scene.add(sunWindowLight);

    // Dynamic room thermal light (blue cold -> orange hot)
    const thermalRoomLight = new THREE.PointLight(0xfb923c, 5.4, 15, 1.5);
    thermalRoomLight.position.set(0, 2.85, 0.25);
    scene.add(thermalRoomLight);

    // Warm corner lamp fill light
    const lampPointLight = new THREE.PointLight(0xfde68a, 1.4, 5.5, 1.8);
    lampPointLight.position.set(2.35, 1.7, -1.75);
    scene.add(lampPointLight);

    // Architectural Room Cutaway Group
    const roomGroup = new THREE.Group();
    scene.add(roomGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { map: woodMap, bumpMap: woodBump } = createWoodPlankTextures();
    woodMap.anisotropy = maxAniso;
    woodBump.anisotropy = maxAniso;

    const plasterBump = createPlasterBumpTexture();
    const rugTex = createWovenRugTexture();
    rugTex.anisotropy = maxAniso;
    const contactShadowTex = createContactShadowTexture();

    // Hardwood Plank Floor + Concrete Slab Edge
    const slabMesh = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 0.18, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.05 })
    );
    slabMesh.position.set(0, -0.11, 0);
    roomGroup.add(slabMesh);

    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.04, 5.0),
      new THREE.MeshStandardMaterial({
        map: woodMap,
        bumpMap: woodBump,
        bumpScale: 0.015,
        roughness: 0.42,
        metalness: 0.04,
      })
    );
    floorMesh.position.set(0, -0.02, 0);
    floorMesh.receiveShadow = true;
    roomGroup.add(floorMesh);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      bumpMap: plasterBump,
      bumpScale: 0.004,
      roughness: 0.88,
      metalness: 0.01,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.45,
      metalness: 0.08,
    });
    const oakAccentMat = new THREE.MeshStandardMaterial({
      color: 0x8b5e34,
      roughness: 0.56,
      metalness: 0.04,
    });

    // Back wall + skirting + crown trim
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.25, 0.16), wallMat);
    backWall.position.set(0, 1.625, -2.42);
    backWall.receiveShadow = true;
    roomGroup.add(backWall);

    const backBase = new THREE.Mesh(new THREE.BoxGeometry(5.64, 0.13, 0.04), trimMat);
    backBase.position.set(0.08, 0.065, -2.32);
    roomGroup.add(backBase);

    // Acoustic vertical wood slat wall feature behind AC/thermostat left section
    const slatCount = 16;
    const slatGeo = new THREE.BoxGeometry(0.05, 3.1, 0.035);
    const slatInstanced = new THREE.InstancedMesh(slatGeo, oakAccentMat, slatCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < slatCount; i++) {
      dummy.position.set(-2.35 + i * 0.095, 1.62, -2.32);
      dummy.updateMatrix();
      slatInstanced.setMatrixAt(i, dummy.matrix);
    }
    slatInstanced.instanceMatrix.needsUpdate = true;
    slatInstanced.receiveShadow = true;
    slatInstanced.castShadow = true;
    roomGroup.add(slatInstanced);

    // Left wall with window opening
    const leftWallBottom = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 5.0), wallMat);
    leftWallBottom.position.set(-2.82, 0.475, 0);
    leftWallBottom.receiveShadow = true;
    leftWallBottom.castShadow = true;
    roomGroup.add(leftWallBottom);

    const leftWallTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 5.0), wallMat);
    leftWallTop.position.set(-2.82, 2.86, 0);
    leftWallTop.receiveShadow = true;
    leftWallTop.castShadow = true;
    roomGroup.add(leftWallTop);

    const leftWallFront = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.52, 1.55), wallMat);
    leftWallFront.position.set(-2.82, 1.71, 1.725);
    leftWallFront.receiveShadow = true;
    leftWallFront.castShadow = true;
    roomGroup.add(leftWallFront);

    const leftWallBack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.52, 1.55), wallMat);
    leftWallBack.position.set(-2.82, 1.71, -1.725);
    leftWallBack.receiveShadow = true;
    leftWallBack.castShadow = true;
    roomGroup.add(leftWallBack);

    const leftBase = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 4.84), trimMat);
    leftBase.position.set(-2.72, 0.065, 0.08);
    roomGroup.add(leftBase);

    // Architectural Window Frame & Sliding Glass Pane
    const windowFrameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.3,
      metalness: 0.8,
    });
    const windowSill = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 1.98), oakAccentMat);
    windowSill.position.set(-2.79, 0.96, 0);
    windowSill.receiveShadow = true;
    roomGroup.add(windowSill);

    const windowTopTrack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 1.94), windowFrameMat);
    windowTopTrack.position.set(-2.82, 2.45, 0);
    roomGroup.add(windowTopTrack);

    const fixedPaneGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 1.46, 0.94),
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.05,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      })
    );
    fixedPaneGlass.position.set(-2.84, 1.71, -0.47);
    fixedPaneGlass.renderOrder = 2;
    roomGroup.add(fixedPaneGlass);

    const slidingWindowGroup = new THREE.Group();
    slidingWindowGroup.position.set(-2.79, 1.71, 0.47);
    roomGroup.add(slidingWindowGroup);

    const slideGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 1.44, 0.92),
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        roughness: 0.05,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    slideGlass.renderOrder = 3;
    slidingWindowGroup.add(slideGlass);

    const slideRailTop = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.94), windowFrameMat);
    slideRailTop.position.set(0, 0.71, 0);
    slidingWindowGroup.add(slideRailTop);
    const slideRailBot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.94), windowFrameMat);
    slideRailBot.position.set(0, -0.71, 0);
    slidingWindowGroup.add(slideRailBot);
    const slideStileL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.46, 0.045), windowFrameMat);
    slideStileL.position.set(0, 0, -0.45);
    slidingWindowGroup.add(slideStileL);
    const slideStileR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.46, 0.045), windowFrameMat);
    slideStileR.position.set(0, 0, 0.45);
    slidingWindowGroup.add(slideStileR);

    // Outdoor Vista Outside Window (sky backdrop + balcony sill + stylized tree foliage)
    const outdoorSkyMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide });
    const outdoorBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.0), outdoorSkyMat);
    outdoorBackdrop.rotation.y = Math.PI / 2;
    outdoorBackdrop.position.set(-3.55, 1.75, 0);
    roomGroup.add(outdoorBackdrop);

    const treeCanopyMat = new THREE.MeshStandardMaterial({ color: 0x3f7d47, roughness: 0.85 });
    const exteriorTree = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), treeCanopyMat);
    exteriorTree.position.set(-3.28, 1.55, -0.65);
    roomGroup.add(exteriorTree);

    // Volumetric-looking Sunbeam patch inside floor
    const sunPatchMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const sunPatch = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.7), sunPatchMat);
    sunPatch.rotation.x = -Math.PI / 2;
    sunPatch.position.set(-1.3, 0.014, 0);
    roomGroup.add(sunPatch);

    // Woven Area Rug + Sofa + Coffee Table + Decor + Plant + Floor Lamp
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.018, 2.2),
      new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94 })
    );
    rug.position.set(0.05, 0.012, 0.18);
    rug.receiveShadow = true;
    roomGroup.add(rug);

    const sofa = createSofaGroup();
    sofa.position.set(0.1, 0, -1.65);
    roomGroup.add(sofa);

    const plant = createPlantGroup();
    plant.position.set(-2.35, 0, -1.9);
    roomGroup.add(plant);

    const { group: floorLamp, bulbMat: lampShadeMat } = createFloorLampGroup();
    floorLamp.position.set(2.38, 0, -1.92);
    roomGroup.add(floorLamp);

    // Coffee Table with Books & Ceramic Mug
    const tableGroup = new THREE.Group();
    tableGroup.position.set(0.05, 0, 0.25);
    roomGroup.add(tableGroup);

    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.72), oakAccentMat);
    tableTop.position.set(0, 0.42, 0);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);

    const steelLegMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.3,
      metalness: 0.85,
    });
    [
      [-0.48, -0.27],
      [0.48, -0.27],
      [-0.48, 0.27],
      [0.48, 0.27],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.4, 10), steelLegMat);
      leg.position.set(lx, 0.2, lz);
      leg.castShadow = true;
      tableGroup.add(leg);
    });

    // Hardcover book stack + ceramic mug on table
    const book1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.032, 0.17),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7 })
    );
    book1.position.set(-0.26, 0.464, 0.05);
    book1.rotation.y = 0.2;
    book1.castShadow = true;
    tableGroup.add(book1);

    const book2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.026, 0.15),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 })
    );
    book2.position.set(-0.25, 0.493, 0.04);
    book2.rotation.y = 0.08;
    book2.castShadow = true;
    tableGroup.add(book2);

    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.038, 0.09, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05 })
    );
    mug.position.set(0.28, 0.492, -0.06);
    mug.castShadow = true;
    tableGroup.add(mug);

    // Beveled ExtrudeGeometry Split AC Unit
    const acGroup = new THREE.Group();
    acGroup.position.set(-0.55, 2.58, -2.24);
    roomGroup.add(acGroup);

    const acShape = new THREE.Shape();
    acShape.moveTo(-0.14, -0.2);
    acShape.lineTo(0.11, -0.2);
    acShape.quadraticCurveTo(0.15, -0.02, 0.11, 0.2);
    acShape.lineTo(-0.14, 0.2);
    acShape.closePath();

    const acChassisGeo = new THREE.ExtrudeGeometry(acShape, {
      depth: 1.64,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 3,
    });
    acChassisGeo.center();
    acChassisGeo.rotateY(Math.PI / 2);

    const acBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    const acChassis = new THREE.Mesh(acChassisGeo, acBodyMat);
    acChassis.castShadow = true;
    acGroup.add(acChassis);

    const acAccentMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.22,
      metalness: 0.9,
    });
    const acTrimStrip = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.026, 0.02), acAccentMat);
    acTrimStrip.position.set(0, 0.05, 0.145);
    acGroup.add(acTrimStrip);

    const acVentSlot = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.055, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
    );
    acVentSlot.position.set(0, -0.17, 0.09);
    acGroup.add(acVentSlot);

    const louverPivot = new THREE.Group();
    louverPivot.position.set(0, -0.19, 0.13);
    acGroup.add(louverPivot);

    const louverBlade = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.015, 0.08), acBodyMat);
    louverBlade.position.set(0, 0, 0.02);
    louverPivot.add(louverBlade);

    const acLedMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    const acLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.02), acLedMat);
    acLed.position.set(0.62, -0.04, 0.145);
    acGroup.add(acLed);

    // Occupancy Sensor Lamp
    const occSensorGroup = new THREE.Group();
    occSensorGroup.position.set(0.88, 2.78, -2.31);
    roomGroup.add(occSensorGroup);

    const occHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.55 })
    );
    occHousing.rotation.x = Math.PI / 2;
    occSensorGroup.add(occHousing);

    const occLampMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const occLampDome = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), occLampMat);
    occLampDome.position.set(0, 0, 0.03);
    occSensorGroup.add(occLampDome);

    // Wall Thermostat Control Panel
    const panelCanvas = document.createElement('canvas');
    panelCanvas.width = 256;
    panelCanvas.height = 192;
    const panelCtx = panelCanvas.getContext('2d')!;
    drawThermostatPanelCanvas(
      panelCtx,
      liveRef.current.sensorTemp,
      liveRef.current.effectiveTarget,
      liveRef.current.acOn,
      liveRef.current.acCapacity,
      liveRef.current.windowOpen
    );
    const panelTex = new THREE.CanvasTexture(panelCanvas);
    panelTex.colorSpace = THREE.SRGBColorSpace;
    panelTex.anisotropy = maxAniso;

    const panelGroup = new THREE.Group();
    panelGroup.position.set(0.88, 1.65, -2.31);
    roomGroup.add(panelGroup);

    const panelCasing = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.5, 0.05),
      new THREE.MeshPhysicalMaterial({ color: 0xf1f5f9, roughness: 0.25, metalness: 0.2, clearcoat: 0.5 })
    );
    panelCasing.castShadow = true;
    panelGroup.add(panelCasing);

    const panelScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.42),
      new THREE.MeshStandardMaterial({
        map: panelTex,
        emissiveMap: panelTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.4,
        roughness: 0.2,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    panelScreen.position.set(0, 0, 0.027);
    panelGroup.add(panelScreen);

    // Wall Thermometer
    const thermoGroup = new THREE.Group();
    thermoGroup.position.set(1.92, 1.78, -2.29);
    roomGroup.add(thermoGroup);

    const thermoPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 1.24, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.45 })
    );
    thermoPlate.castShadow = true;
    thermoGroup.add(thermoPlate);

    const scaleTex = createThermometerScaleTexture();
    scaleTex.anisotropy = maxAniso;
    const thermoFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 1.12),
      new THREE.MeshStandardMaterial({
        map: scaleTex,
        roughness: 0.35,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    thermoFace.position.set(0, 0, 0.027);
    thermoGroup.add(thermoFace);

    const mercuryMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.2,
    });

    const mercuryBulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 14), mercuryMat);
    mercuryBulb.position.set(-0.08, -0.44, 0.048);
    thermoGroup.add(mercuryBulb);

    const mercuryColumnGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.85, 12);
    mercuryColumnGeo.translate(0, 0.425, 0);
    const mercuryColumn = new THREE.Mesh(mercuryColumnGeo, mercuryMat);
    mercuryColumn.position.set(-0.08, -0.42, 0.048);
    thermoGroup.add(mercuryColumn);

    const glassTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.9, 14),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.04,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    glassTube.position.set(-0.08, 0.03, 0.048);
    glassTube.renderOrder = 3;
    thermoGroup.add(glassTube);

    const targetMarker = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.018, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.5 })
    );
    targetMarker.position.set(-0.08, 0, 0.052);
    thermoGroup.add(targetMarker);

    // 10 Pre-built Articulated Occupant Groups
    const occupantGroups: THREE.Group[] = OCCUPANT_SLOTS.map((slot) => {
      const person = createPersonGroup(slot.shirt, slot.pants, slot.skin, contactShadowTex);
      person.position.set(slot.x, 0, slot.z);
      person.rotation.y = slot.rotY;
      person.visible = false;
      roomGroup.add(person);
      return person;
    });

    // Cold Air Particle System (70 max particles, intensity scales with acCapacity)
    const particlePositions = new Float32Array(MAX_PARTICLES * 3);
    const particleVelocities = new Float32Array(MAX_PARTICLES * 3);
    const particleAges = new Float32Array(MAX_PARTICLES);

    const resetParticle = (i: number, randomAge = false) => {
      particlePositions[i * 3] = -0.55 + (Math.random() - 0.5) * 1.32;
      particlePositions[i * 3 + 1] = 2.37 - Math.random() * 0.08;
      particlePositions[i * 3 + 2] = -2.06 + Math.random() * 0.12;

      particleVelocities[i * 3] = (Math.random() - 0.5) * 0.28;
      particleVelocities[i * 3 + 1] = -(0.48 + Math.random() * 0.35);
      particleVelocities[i * 3 + 2] = 0.88 + Math.random() * 0.45;

      particleAges[i] = randomAge ? Math.random() : 0;
      if (randomAge) {
        const dtPre = particleAges[i] * 2.2;
        particlePositions[i * 3] += particleVelocities[i * 3] * dtPre;
        particlePositions[i * 3 + 1] += particleVelocities[i * 3 + 1] * dtPre;
        particlePositions[i * 3 + 2] += particleVelocities[i * 3 + 2] * dtPre;
      }
    };

    for (let i = 0; i < MAX_PARTICLES; i++) {
      resetParticle(i, true);
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleTex = createColdParticleTexture();
    const particleMat = new THREE.PointsMaterial({
      size: 0.28,
      map: particleTex,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.NormalBlending,
      color: 0xe0f2fe,
    });
    const coldParticles = new THREE.Points(particleGeo, particleMat);
    coldParticles.frustumCulled = false;
    scene.add(coldParticles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 280);
      const h = Math.max(entry.contentRect.height, 340);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let lastTime = performance.now();
    let lastPanelDraw = 0;
    let louverAngle = 0;
    let particleOpacity = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const syncState = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (syncState === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = (now = performance.now()) => {
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
      lastTime = now;

      const cur = liveRef.current;

      // Smooth damped camera preset transitions
      if (camAnimating) {
        const dampFactor = 1 - Math.exp(-6 * dt);
        camera.position.lerp(_desiredCamPos, dampFactor);
        controls.target.lerp(_desiredTarget, dampFactor);
        if (
          camera.position.distanceTo(_desiredCamPos) < 0.02 &&
          controls.target.distanceTo(_desiredTarget) < 0.02
        ) {
          camAnimating = false;
        }
      }

      // Background theme
      const targetBg = cur.theme === 'dark' ? _bgDark : _bgLight;
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(targetBg, 1 - Math.exp(-10 * dt));
      }

      // Dynamic room lighting color (cold blue <=21°C to warm orange >=32°C)
      const heatRatio = THREE.MathUtils.clamp((cur.roomTemp - 21) / 11, 0, 1);
      if (heatRatio < 0.45) {
        _tempLightColor.lerpColors(_colorCold, _colorNeutral, heatRatio / 0.45);
      } else {
        _tempLightColor.lerpColors(_colorNeutral, _colorWarm, (heatRatio - 0.45) / 0.55);
      }
      thermalRoomLight.color.lerp(_tempLightColor, 1 - Math.exp(-6 * dt));

      _hemiSkyColor.lerpColors(_ambientCold, _ambientWarm, heatRatio);
      hemiLight.color.lerp(_hemiSkyColor, 1 - Math.exp(-6 * dt));

      // Sunlight intensity on window & floor patch
      const sunRatio = THREE.MathUtils.clamp(cur.sunlight / 100, 0, 1);
      outdoorSkyMat.color.lerpColors(_skyCloudy, _skySunny, sunRatio);
      sunWindowLight.intensity = 0.1 + sunRatio * 1.75;
      sunPatchMat.opacity = sunRatio * 0.25;

      // Warm lamp glow responds slightly to dark theme
      lampShadeMat.emissiveIntensity = cur.theme === 'dark' ? 0.75 : 0.35;
      lampPointLight.intensity = cur.theme === 'dark' ? 2.2 : 1.0;

      // Sliding window animation
      const desiredSlideZ = cur.windowOpen ? -0.35 : 0.47;
      slidingWindowGroup.position.z = THREE.MathUtils.damp(
        slidingWindowGroup.position.z,
        desiredSlideZ,
        8,
        dt
      );

      // Occupancy Sensor Lamp
      if (cur.occupants > 0) {
        occLampMat.color.setHex(0x10b981);
        occLampMat.emissive.setHex(0x10b981);
        occLampMat.emissiveIntensity = 1.65;
      } else {
        occLampMat.color.setHex(0x64748b);
        occLampMat.emissive.setHex(0xf59e0b);
        occLampMat.emissiveIntensity = 0.25;
      }

      // Update Wall Thermostat Panel Texture
      if (now - lastPanelDraw > 320) {
        lastPanelDraw = now;
        drawThermostatPanelCanvas(
          panelCtx,
          cur.sensorTemp,
          cur.effectiveTarget,
          cur.acOn,
          cur.acCapacity,
          cur.windowOpen
        );
        panelTex.needsUpdate = true;
      }

      // Occupant visibility
      for (let i = 0; i < occupantGroups.length; i++) {
        const g = occupantGroups[i];
        g.visible = i < cur.occupants;
        if (g.visible && cur.isRunning) {
          g.position.y = Math.sin(now * 0.0022 + i * 1.3) * 0.007;
        }
      }

      // 3D Thermometer mercury height & target bar
      const thermoRatio = THREE.MathUtils.clamp((cur.roomTemp - 18) / 20, 0.03, 1);
      mercuryColumn.scale.y = THREE.MathUtils.damp(mercuryColumn.scale.y, thermoRatio, 8, dt);
      mercuryMat.color.lerpColors(_colorCold, _colorWarm, heatRatio);
      mercuryMat.emissive.lerpColors(_ambientCold, _ambientWarm, heatRatio);

      const targetRatio = THREE.MathUtils.clamp((cur.effectiveTarget - 18) / 20, 0, 1);
      targetMarker.position.y = -0.42 + targetRatio * 0.85;

      // AC Louver & Status LED
      const desiredLouver = cur.acOn ? 0.25 + cur.acCapacity * 0.45 : 0.02;
      louverAngle = THREE.MathUtils.damp(louverAngle, desiredLouver, 7, dt);
      louverPivot.rotation.x = louverAngle;

      if (cur.windowOpen) {
        acLedMat.color.setHex(0xef4444);
        acLedMat.emissive.setHex(0xdc2626);
      } else if (cur.acOn) {
        acLedMat.color.setHex(0x38bdf8);
        acLedMat.emissive.setHex(0x0284c7);
      } else {
        acLedMat.color.setHex(0xf59e0b);
        acLedMat.emissive.setHex(0xb45309);
      }

      // Cold Air Particles scaling dynamically with AC capacity
      const targetParticleOpacity = cur.acOn && cur.isRunning ? 0.28 + cur.acCapacity * 0.62 : 0.0;
      particleOpacity = THREE.MathUtils.damp(particleOpacity, targetParticleOpacity, 6, dt);
      particleMat.opacity = particleOpacity;
      coldParticles.visible = particleOpacity > 0.02;

      if (coldParticles.visible) {
        const activeCount = cur.acOn
          ? Math.max(12, Math.round(MAX_PARTICLES * (0.25 + cur.acCapacity * 0.75)))
          : MAX_PARTICLES;
        particleGeo.setDrawRange(0, activeCount);

        if (cur.isRunning) {
          const posAttr = particleGeo.attributes.position as THREE.BufferAttribute;
          const capSpeed = 0.55 + cur.acCapacity * 0.95;
          const pDt = dt * capSpeed;

          for (let i = 0; i < activeCount; i++) {
            particleAges[i] += pDt * 0.45;
            particlePositions[i * 3] += particleVelocities[i * 3] * pDt;
            particlePositions[i * 3 + 1] += particleVelocities[i * 3 + 1] * pDt;
            particlePositions[i * 3 + 2] += particleVelocities[i * 3 + 2] * pDt;

            if (
              particleAges[i] > 1.0 ||
              particlePositions[i * 3 + 1] < 0.25 ||
              particlePositions[i * 3 + 2] > 2.2
            ) {
              resetParticle(i, false);
            }
          }
          posAttr.needsUpdate = true;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => tick(performance.now()));
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      tick(performance.now());
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelCamAnim);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });

      woodMap.dispose();
      woodBump.dispose();
      plasterBump.dispose();
      rugTex.dispose();
      contactShadowTex.dispose();
      scaleTex.dispose();
      panelTex.dispose();
      particleTex.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const stepRot = 0.12;
    const stepZoom = 0.5;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      keyboardCamRef.current?.(-stepRot, 0, 0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      keyboardCamRef.current?.(stepRot, 0, 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      keyboardCamRef.current?.(0, -stepRot, 0);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      keyboardCamRef.current?.(0, stepRot, 0);
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      keyboardCamRef.current?.(0, 0, -stepZoom);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      keyboardCamRef.current?.(0, 0, stepZoom);
    }
  };

  if (webglError) {
    return (
      <div className="flex min-h-[460px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <AlertTriangle className="mb-3 h-10 w-10 text-amber-500" aria-hidden="true" />
        <h2 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
          Tampilan 3D Tidak Tersedia
        </h2>
        <p className="mb-5 max-w-md text-sm text-slate-600 dark:text-slate-400">
          {webglError}
        </p>
        <button
          type="button"
          onClick={onSwitchToMonitoring}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0"
        >
          Buka Tab Monitoring &amp; Grafik
        </button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Compact Top Camera & Preset Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Visualisasi Ruangan 3D
          </span>
          <span aria-hidden="true">·</span>
          <span>Putar/zoom dengan mouse, sentuhan, atau tombol panah &amp; +/−</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800"
            role="group"
            aria-label="Sudut kamera 3D"
          >
            {(
              [
                { id: 'overview', label: 'Ruangan' },
                { id: 'ac', label: 'AC & Termostat' },
                { id: 'window', label: 'Jendela' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => presetCamRef.current?.(p.id)}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activePreset === p.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Camera className="h-3 w-3" aria-hidden="true" />
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => presetCamRef.current?.('overview')}
            aria-label="Reset posisi kamera 3D"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Spacious Unobstructed 3D WebGL Viewport */}
      <div
        ref={mountRef}
        tabIndex={0}
        role="application"
        onKeyDown={handleKeyDown}
        aria-label="Kanvas simulasi ruangan 3D interaktif. Gunakan tombol panah untuk memutar kamera dan tombol plus atau minus untuk zoom."
        className="h-[460px] w-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-600 sm:h-[540px] lg:h-[600px] touch-none"
      />

      {/* Compact HUD Status Strip BELOW canvas */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <span>
          Jendela:{' '}
          <strong className={params.windowOpen ? 'text-orange-700 dark:text-orange-400' : 'text-slate-900 dark:text-slate-100'}>
            {params.windowOpen ? 'Terbuka' : 'Tertutup'}
          </strong>
        </span>
        <span>
          Sensor Hunian:{' '}
          <strong className={params.occupants > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}>
            {params.occupants > 0 ? `Hijau (${params.occupants} org)` : 'Kosong'}
          </strong>
        </span>
        <span className="font-mono tabular-nums">
          Sinar Matahari: <strong className="text-slate-900 dark:text-slate-100">{params.sunlight}%</strong>
        </span>
        <span className="font-mono tabular-nums">
          Udara Dingin:{' '}
          <strong className={state.acOn ? 'text-sky-700 dark:text-sky-400' : 'text-slate-600 dark:text-slate-400'}>
            {state.acOn ? `${Math.round(state.acCapacity * 100)}%` : 'Mati'}
          </strong>
        </span>
      </div>
    </div>
  );
};
