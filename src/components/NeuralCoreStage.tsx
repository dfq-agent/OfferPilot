'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Maximize2,
  Minimize2,
  Orbit,
  Shuffle,
  Sparkles,
} from 'lucide-react';

// Fallback tiny wireframe icon if lucide doesn't export WireframeIcon
function GridGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className={className}>
      <circle cx="8" cy="8" r="6" />
      <ellipse cx="8" cy="8" rx="3" ry="6" />
      <line x1="2" y1="8" x2="14" y2="8" />
    </svg>
  );
}

// Keep unused import guard clean — remove WireframeIcon cleanly below
export type MorphPresetId = 'prism' | 'magma' | 'mercury' | 'telemetry' | 'chimera';

interface MorphPreset {
  id: MorphPresetId;
  code: string;
  en: string;
  zh: string;
  subtitle: string;
  primary: string;
  secondary: string;
  emissive: string;
  rim: string;
  wireframeOpacity: number;
  pointOpacity: number;
  petalOpacity: number;
  metalness: number;
}

export const MORPH_PRESETS: MorphPreset[] = [
  {
    id: 'prism',
    code: '01',
    en: 'PRISM',
    zh: '极光琉璃',
    subtitle: 'AI 全栈与前端折射态 · 菲涅耳琉璃花瓣与星环共鸣',
    primary: '#7dd3fc',
    secondary: '#a78bfa',
    emissive: '#38bdf8',
    rim: '#e0f2fe',
    wireframeOpacity: 0.24,
    pointOpacity: 0.55,
    petalOpacity: 0.84,
    metalness: 0.15,
  },
  {
    id: 'magma',
    code: '02',
    en: 'MAGMA',
    zh: '熔岩黑曜',
    subtitle: 'Java 高并发架构态 · 黑曜外壳包裹炙热高吞吐核心',
    primary: '#1e1b24',
    secondary: '#fb923c',
    emissive: '#f97316',
    rim: '#fbbf24',
    wireframeOpacity: 0.42,
    pointOpacity: 0.72,
    petalOpacity: 0.92,
    metalness: 0.35,
  },
  {
    id: 'mercury',
    code: '03',
    en: 'MERCURY',
    zh: '液态水银',
    subtitle: 'C++ 系统内核态 · 高反射液态金属与底层指针轨环',
    primary: '#cbd5e1',
    secondary: '#64748b',
    emissive: '#94a3b8',
    rim: '#f8fafc',
    wireframeOpacity: 0.18,
    pointOpacity: 0.4,
    petalOpacity: 0.94,
    metalness: 0.9,
  },
  {
    id: 'telemetry',
    code: '04',
    en: 'TELEMETRY',
    zh: '遥测点云',
    subtitle: 'Python 算法与数据态 · 空间向量点云与高维特征星尘',
    primary: '#34d399',
    secondary: '#22d3ee',
    emissive: '#10b981',
    rim: '#a7f3d0',
    wireframeOpacity: 0.52,
    pointOpacity: 0.98,
    petalOpacity: 0.22,
    metalness: 0.1,
  },
  {
    id: 'chimera',
    code: '05',
    en: 'CHIMERA',
    zh: '千面融合态',
    subtitle: '全赛道多智能体协同 · 琉璃花瓣、熔岩脉络与点云星环共生',
    primary: '#c4b5fd',
    secondary: '#f472b6',
    emissive: '#60a5fa',
    rim: '#fef08a',
    wireframeOpacity: 0.48,
    pointOpacity: 0.85,
    petalOpacity: 0.78,
    metalness: 0.45,
  },
];

interface NeuralCoreStageProps {
  activeTrackId?: string;
  analyzing?: boolean;
  score?: number | null;
  targetRole?: string;
  onQuickScrollToForm?: () => void;
}

const TRACK_TO_PRESET: Record<string, MorphPresetId> = {
  'ai-fullstack': 'chimera',
  'java-backend': 'magma',
  'cpp-system': 'mercury',
  'python-ai': 'telemetry',
  'qa-sdet': 'prism',
};

// Custom GLSL Iridescent Fresnel Petal Shader
const PETAL_VERTEX = `
  uniform float uTime;
  uniform float uBloom;
  uniform float uWarp;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  varying float vElev;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Organic radial curl & bloom opening along petal length (uv.y)
    float t = uv.y;
    float curl = mix(0.25, 1.38, uBloom) * pow(t, 1.55);
    float flutter = sin(uTime * (1.8 + uWarp * 4.5) + pos.x * 3.0 + t * 5.0) * (0.04 + uWarp * 0.06) * t;

    pos.z += curl * 1.15 + flutter;
    pos.y *= mix(0.76, 1.16, uBloom);
    pos.x *= 1.0 + sin(t * 3.14159) * 0.18;

    vElev = t;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PETAL_FRAGMENT = `
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uEmissive;
  uniform vec3 uRim;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uMetalness;
  uniform float uChimera;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  varying float vElev;

  void main() {
    vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
    vec3 V = normalize(vViewPos);
    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 2.4);

    // Thin-film iridescent dispersion
    float irid = sin(ndotv * 7.5 + vElev * 5.0 - uTime * 0.9) * 0.5 + 0.5;
    vec3 baseCol = mix(uPrimary, uSecondary, vElev * 0.8 + irid * 0.25);

    // Delicate glowing botanical vein lines
    float veinCenter = exp(-abs(vUv.x - 0.5) * 28.0);
    float veinRibs = pow(abs(sin(vUv.y * 28.0 - abs(vUv.x - 0.5) * 14.0)), 14.0) * 0.35;
    float coreGlow = pow(1.0 - vElev, 2.4) * 0.95;

    // Specular metallic glint
    vec3 L = normalize(vec3(2.0, 4.0, 3.0));
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), mix(18.0, 64.0, uMetalness)) * (0.45 + uMetalness * 0.85);

    vec3 col = baseCol * (0.48 + ndotv * 0.52);
    col += uEmissive * (coreGlow * 0.85 + veinCenter * 0.55 + veinRibs * (0.3 + uChimera * 0.7));
    col += uRim * fresnel * (0.95 + uChimera * 0.4);
    col += vec3(1.0, 0.98, 0.95) * spec;

    float edgeFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
    float tipFade = smoothstep(1.0, 0.86, vUv.y);
    float alpha = clamp(uOpacity * (0.55 + fresnel * 0.55) * (0.35 + edgeFade * 0.65) * (0.65 + tipFade * 0.35), 0.08, 0.96);

    gl_FragColor = vec4(col, alpha);
  }
`;

export function NeuralCoreStage({
  activeTrackId,
  analyzing = false,
  score = null,
  targetRole,
}: NeuralCoreStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [presetId, setPresetId] = useState<MorphPresetId>('chimera');
  const [bloom, setBloom] = useState(0.72);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [wireframeBoost, setWireframeBoost] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [seed, setSeed] = useState(0x7a59);

  // Sync preset smoothly when user picks a CS track in the form
  useEffect(() => {
    if (activeTrackId && TRACK_TO_PRESET[activeTrackId]) {
      setPresetId(TRACK_TO_PRESET[activeTrackId]);
    }
  }, [activeTrackId]);

  const preset = MORPH_PRESETS.find((p) => p.id === presetId) || MORPH_PRESETS[4];

  // Mutable live refs read inside Three.js RAF loop (zero React re-init flicker!)
  const stateRef = useRef({
    preset,
    bloom,
    autoOrbit,
    wireframeBoost,
    analyzing,
    seed,
  });
  stateRef.current = { preset, bloom, autoOrbit, wireframeBoost, analyzing, seed };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 2.35, 7.2);
    camera.lookAt(0, 0.1, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const root = new THREE.Group();
    scene.add(root);

    // 1. Build sculpted procedural botanical-neural petal geometry
    function createPetalGeometry() {
      const geo = new THREE.PlaneGeometry(0.95, 2.55, 16, 28);
      geo.translate(0, 1.275, 0); // pivot at base
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const t = y / 2.55; // 0..1 along petal
        // Taper gracefully into pointed crystalline lotus blade
        const widthProfile = Math.sin(Math.pow(t, 0.72) * Math.PI) * (1.0 - t * 0.12);
        const cuppedZ = -Math.pow(Math.abs(x) / 0.475, 2.0) * 0.22 * Math.sin(t * Math.PI);
        pos.setX(i, x * widthProfile);
        pos.setZ(i, cuppedZ);
      }
      geo.computeVertexNormals();
      return geo;
    }

    const petalGeo = createPetalGeometry();
    const petalUniforms = {
      uTime: { value: 0 },
      uBloom: { value: stateRef.current.bloom },
      uWarp: { value: 0 },
      uPrimary: { value: new THREE.Color(stateRef.current.preset.primary) },
      uSecondary: { value: new THREE.Color(stateRef.current.preset.secondary) },
      uEmissive: { value: new THREE.Color(stateRef.current.preset.emissive) },
      uRim: { value: new THREE.Color(stateRef.current.preset.rim) },
      uOpacity: { value: stateRef.current.preset.petalOpacity },
      uMetalness: { value: stateRef.current.preset.metalness },
      uChimera: { value: 1.0 },
    };

    const petalMat = new THREE.ShaderMaterial({
      vertexShader: PETAL_VERTEX,
      fragmentShader: PETAL_FRAGMENT,
      uniforms: petalUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#93c5fd'),
      wireframe: true,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const flowerGroup = new THREE.Group();
    flowerGroup.position.y = -0.35;
    root.add(flowerGroup);

    const PETAL_COUNT = 36;
    const GOLDEN_ANGLE = 2.399963229728653;
    const petalPivots: Array<{ pivot: THREE.Group; layer: number; baseTilt: number; angle: number }> = [];

    for (let i = 0; i < PETAL_COUNT; i++) {
      const layer = i / PETAL_COUNT; // 0 inner -> 1 outer
      const angle = i * GOLDEN_ANGLE;
      const pivot = new THREE.Group();
      pivot.rotation.y = angle;

      const mesh = new THREE.Mesh(petalGeo, petalMat);
      const scale = 0.42 + layer * 0.78;
      mesh.scale.set(scale * (1.05 - layer * 0.15), scale, scale);
      pivot.add(mesh);

      // Every 3rd petal gets architectural glowing wireframe overlay (signature Chimera look!)
      if (i % 3 === 0 || i < 8) {
        const wMesh = new THREE.Mesh(petalGeo, wireMat);
        wMesh.scale.copy(mesh.scale).multiplyScalar(1.015);
        pivot.add(wMesh);
      }

      const baseTilt = 0.22 + layer * 0.92;
      pivot.rotation.x = baseTilt;
      pivot.position.y = (1 - layer) * 0.32;
      flowerGroup.add(pivot);
      petalPivots.push({ pivot, layer, baseTilt, angle });
    }

    // 2. Sculpted Wireframe Calyx Cone underneath the blossom (iconic inverted lattice!)
    const calyxGeo = new THREE.ConeGeometry(1.18, 2.25, 22, 10, true);
    calyxGeo.rotateX(Math.PI);
    const calyxMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f472b6'),
      wireframe: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const calyxMesh = new THREE.Mesh(calyxGeo, calyxMat);
    calyxMesh.position.y = -1.05;
    flowerGroup.add(calyxMesh);

    // 3. Radiant Luminous Core Plasma + Inner Stamen Sparks
    const coreGeo = new THREE.IcosahedronGeometry(0.46, 3);
    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fef3c7'),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.y = 0.42;
    flowerGroup.add(coreMesh);

    // Stamen glowing pollen points
    const stamenCount = 160;
    const stamenPos = new Float32Array(stamenCount * 3);
    for (let i = 0; i < stamenCount; i++) {
      const r = 0.18 + Math.random() * 0.72;
      const th = Math.random() * Math.PI * 2;
      stamenPos[i * 3] = Math.cos(th) * r;
      stamenPos[i * 3 + 1] = 0.35 + Math.random() * 0.78;
      stamenPos[i * 3 + 2] = Math.sin(th) * r;
    }
    const stamenGeo = new THREE.BufferGeometry();
    stamenGeo.setAttribute('position', new THREE.BufferAttribute(stamenPos, 3));
    const stamenMat = new THREE.PointsMaterial({
      color: '#fef08a',
      size: 0.065,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const stamenPoints = new THREE.Points(stamenGeo, stamenMat);
    flowerGroup.add(stamenPoints);

    // 4. Architectural Orbital Telemetry Rings + 4 Multi-Agent Satellite Orbs
    const ringsGroup = new THREE.Group();
    root.add(ringsGroup);

    const ringConfigs = [
      { r: 3.35, tiltX: 1.25, tiltZ: 0.18, color: '#60a5fa', opacity: 0.28 },
      { r: 4.15, tiltX: 1.48, tiltZ: -0.26, color: '#a78bfa', opacity: 0.2 },
      { r: 2.75, tiltX: 1.02, tiltZ: 0.42, color: '#34d399', opacity: 0.24 },
    ];
    const orbitalRings: THREE.LineLoop[] = [];
    ringConfigs.forEach((rc) => {
      const pts: THREE.Vector3[] = [];
      const segs = 128;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * rc.r, Math.sin(a) * rc.r, 0));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.LineBasicMaterial({
        color: rc.color,
        transparent: true,
        opacity: rc.opacity,
        blending: THREE.AdditiveBlending,
      });
      const loop = new THREE.LineLoop(g, m);
      loop.rotation.x = rc.tiltX;
      loop.rotation.z = rc.tiltZ;
      ringsGroup.add(loop);
      orbitalRings.push(loop);
    });

    // 4 Orbiting Agent Satellites (Outline / Critic / Interviewer / Coach)
    const satColors = ['#38bdf8', '#14b8a6', '#a78bfa', '#fbbf24'];
    const satGeo = new THREE.SphereGeometry(0.085, 16, 16);
    const satellites = satColors.map((col, idx) => {
      const m = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
      const orb = new THREE.Mesh(satGeo, m);
      root.add(orb);
      return { orb, radius: 2.85 + idx * 0.36, speed: 0.45 + idx * 0.14, phase: idx * 1.57 };
    });

    // 5. Deep-Space Floating Point Cloud & Starfield (2,400 particles)
    const starCount = 2400;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    const palette = [new THREE.Color('#93c5fd'), new THREE.Color('#c4b5fd'), new THREE.Color('#fef08a'), new THREE.Color('#5eead4')];

    for (let i = 0; i < starCount; i++) {
      const isCloud = i < 900;
      const rad = isCloud ? 1.4 + Math.random() * 2.4 : 4.2 + Math.random() * 11.0;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = (rad * Math.cos(phi)) * (isCloud ? 0.55 : 0.75);
      starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % palette.length];
      starCols[i * 3] = c.r;
      starCols[i * 3 + 1] = c.g;
      starCols[i * 3 + 2] = c.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.045,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    root.add(starField);

    // Smooth Mouse Drag Orbit & Hover Parallax
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let targetRotY = 0;
    let targetRotX = 0.08;
    let curRotY = 0;
    let curRotX = 0.08;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      targetRotY += dx * 0.007;
      targetRotX = Math.max(-0.55, Math.min(0.65, targetRotX + dy * 0.005));
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Target colors for smooth live morphing
    const tmpPrimary = new THREE.Color();
    const tmpSecondary = new THREE.Color();
    const tmpEmissive = new THREE.Color();
    const tmpRim = new THREE.Color();

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const s = stateRef.current;

      // Smoothly interpolate shader uniforms toward current preset!
      tmpPrimary.set(s.preset.primary);
      tmpSecondary.set(s.preset.secondary);
      tmpEmissive.set(s.preset.emissive);
      tmpRim.set(s.preset.rim);

      petalUniforms.uTime.value = elapsed;
      petalUniforms.uPrimary.value.lerp(tmpPrimary, 0.06);
      petalUniforms.uSecondary.value.lerp(tmpSecondary, 0.06);
      petalUniforms.uEmissive.value.lerp(tmpEmissive, 0.06);
      petalUniforms.uRim.value.lerp(tmpRim, 0.06);

      const targetBloom = s.analyzing ? 0.92 + Math.sin(elapsed * 5.0) * 0.08 : s.bloom;
      petalUniforms.uBloom.value += (targetBloom - petalUniforms.uBloom.value) * 0.08;

      const targetWarp = s.analyzing ? 1.0 : 0.0;
      petalUniforms.uWarp.value += (targetWarp - petalUniforms.uWarp.value) * 0.08;
      petalUniforms.uOpacity.value += (s.preset.petalOpacity - petalUniforms.uOpacity.value) * 0.07;
      petalUniforms.uMetalness.value += (s.preset.metalness - petalUniforms.uMetalness.value) * 0.07;
      petalUniforms.uChimera.value +=
        ((s.preset.id === 'chimera' ? 1.0 : 0.25) - petalUniforms.uChimera.value) * 0.06;

      const targetWireOp = s.wireframeBoost
        ? Math.min(0.85, s.preset.wireframeOpacity + 0.35)
        : s.preset.wireframeOpacity;
      wireMat.opacity += (targetWireOp - wireMat.opacity) * 0.08;
      wireMat.color.lerp(tmpRim, 0.06);
      calyxMat.color.lerp(tmpEmissive, 0.06);
      calyxMat.opacity += (targetWireOp * 0.9 - calyxMat.opacity) * 0.08;
      starMat.opacity += (s.preset.pointOpacity - starMat.opacity) * 0.06;

      // Animate petal angles with bloom + seed offset
      const seedTwist = ((s.seed % 100) / 100) * 0.25;
      for (const p of petalPivots) {
        const dynamicTilt =
          p.baseTilt * (0.48 + petalUniforms.uBloom.value * 0.85) +
          Math.sin(elapsed * 1.15 + p.angle) * 0.04;
        p.pivot.rotation.x = dynamicTilt;
        p.pivot.rotation.y = p.angle + seedTwist * p.layer * 4.0;
      }

      // Spin core, rings & satellites
      const spinMult = s.analyzing ? 3.8 : 1.0;
      if (s.autoOrbit && !isDragging) {
        targetRotY += dt * 0.22 * spinMult;
      }
      curRotY += (targetRotY - curRotY) * 0.08;
      curRotX += (targetRotX - curRotX) * 0.08;

      root.rotation.y = curRotY;
      root.rotation.x = curRotX;
      flowerGroup.position.y = -0.35 + Math.sin(elapsed * 1.3) * 0.07;
      coreMesh.scale.setScalar(0.92 + Math.sin(elapsed * (s.analyzing ? 8 : 2.6)) * 0.12);
      stamenPoints.rotation.y = -elapsed * 0.25 * spinMult;
      starField.rotation.y = elapsed * 0.035;

      orbitalRings.forEach((ring, idx) => {
        ring.rotation.z += dt * (0.12 + idx * 0.06) * (idx % 2 === 0 ? 1 : -1) * spinMult;
      });

      satellites.forEach((sat) => {
        const a = elapsed * sat.speed * spinMult + sat.phase;
        sat.orb.position.set(
          Math.cos(a) * sat.radius,
          Math.sin(a * 1.4) * 0.65,
          Math.sin(a) * sat.radius
        );
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      petalGeo.dispose();
      petalMat.dispose();
      wireMat.dispose();
      calyxGeo.dispose();
      calyxMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      stamenGeo.dispose();
      stamenMat.dispose();
      satGeo.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
    };
  }, []);

  const handleShuffle = () => {
    setSeed((Math.random() * 0xffff) | 0);
    setBloom(Number((0.45 + Math.random() * 0.48).toFixed(2)));
    const nextIdx = (MORPH_PRESETS.findIndex((p) => p.id === presetId) + 1) % MORPH_PRESETS.length;
    setPresetId(MORPH_PRESETS[nextIdx].id);
  };

  return (
    <section
      className={`relative overflow-hidden rounded-3xl border border-white/[0.09] bg-[#05070C] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.85)] transition-all duration-500 ${
        zenMode ? 'h-[640px]' : 'h-[430px] sm:h-[470px]'
      }`}
    >
      {/* Interactive 3D WebGL Canvas */}
      <div
        ref={mountRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
      />

      {/* Atmospheric Radial Vignette */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_28%,rgba(5,7,12,0.82)_100%)]" />

      {/* Top-Left Editorial Title HUD (FLORA // MORPH inspired!) */}
      <div className="pointer-events-none absolute top-5 left-6 z-10 max-w-md">
        <div className="font-mono text-[11px] font-semibold tracking-[0.28em] text-blue-300/90 uppercase">
          OFFERPILOT // NEURAL STUDIO
        </div>
        <h1 className="mt-1.5 text-2xl font-light tracking-[0.06em] text-white sm:text-3xl">
          多智能体求职与{' '}
          <span className="font-semibold bg-gradient-to-r from-cyan-200 via-white to-violet-200 bg-clip-text text-transparent">
            数字人模拟考场
          </span>
        </h1>
        <p className="mt-1.5 hidden text-xs leading-relaxed text-slate-300/80 sm:block">
          拖拽旋转 3D 神经核心 · 全计算机方向简历诊断 · MCP 源码核验 · 达 70 分门控解锁代码手撕
        </p>
      </div>

      {/* Top-Right Telemetry HUD */}
      <div className="pointer-events-none absolute top-5 right-6 z-10 hidden text-right md:block">
        <div className="flex items-center justify-end gap-2 font-mono text-xs text-slate-300">
          <span className="text-slate-500">{preset.code} // {preset.en}</span>
          <span className="text-base font-bold tracking-wider text-white">{preset.zh}</span>
        </div>
        <p className="mt-1 max-w-[290px] text-[11px] text-slate-400">{preset.subtitle}</p>
        <div className="tabular-nums mt-2.5 flex items-center justify-end gap-3 font-mono text-[10px] tracking-wider text-slate-400">
          <span>VTX <strong className="text-slate-200">18,432</strong></span>
          <span>PTL <strong className="text-slate-200">36</strong></span>
          <span>PTC <strong className="text-slate-200">2,560</strong></span>
          <span>SEED <strong className="text-cyan-300">#{seed.toString(16).toUpperCase().padStart(4, '0')}</strong></span>
        </div>
        <div className="mt-1 flex items-center justify-end gap-2 font-mono text-[10px] tracking-widest text-emerald-300/90">
          <span>{analyzing ? 'HYPER_SCAN // ACTIVE' : score !== null ? `SCORE // ${score} PTS` : 'AGENTS // 04 STANDBY'}</span>
          {targetRole && <span className="text-slate-500">· {targetRole.slice(0, 14)}</span>}
        </div>
      </div>

      {/* Bottom Floating Architectural HUD Dock */}
      <div className="absolute right-4 bottom-4 left-4 z-10 mx-auto max-w-3xl">
        <div className="overflow-hidden rounded-2xl border border-white/12 bg-[#070A12]/80 shadow-2xl backdrop-blur-xl">
          {/* Row 1: Bloom Slider + Quick Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 px-3.5 py-2">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[10px] font-semibold tracking-widest text-slate-400">
                BLOOM 绽放度
              </span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.01}
                value={bloom}
                onChange={(e) => setBloom(Number(e.target.value))}
                className="h-1 w-24 cursor-pointer accent-cyan-300 sm:w-32"
              />
              <span className="tabular-nums font-mono text-[10px] font-bold text-cyan-200">
                {Math.round(bloom * 100)}%
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-slate-200 transition hover:border-cyan-400/40 hover:bg-white/10"
              >
                <Shuffle className="h-3 w-3 text-cyan-300" />
                重组
              </button>
              <button
                type="button"
                onClick={() => setAutoOrbit((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${
                  autoOrbit
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-400'
                }`}
              >
                <Orbit className="h-3 w-3" />
                巡展
              </button>
              <button
                type="button"
                onClick={() => setWireframeBoost((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${
                  wireframeBoost
                    ? 'border-violet-400/45 bg-violet-500/20 text-violet-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-400'
                }`}
              >
                <GridGlyph className="h-3 w-3" />
                线框
              </button>
              <button
                type="button"
                onClick={() => setZenMode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition ${
                  zenMode
                    ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                }`}
              >
                {zenMode ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                {zenMode ? '收起' : 'ZEN 沉浸'}
              </button>
            </div>
          </div>

          {/* Row 2: 5 Morph Preset Tabs */}
          <div className="grid grid-cols-5 divide-x divide-white/[0.07]">
            {MORPH_PRESETS.map((p) => {
              const active = p.id === presetId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPresetId(p.id)}
                  className={`group relative px-2 py-2 text-left transition ${
                    active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  {active && (
                    <span className="absolute top-0 right-0 left-0 h-[2px] bg-gradient-to-r from-cyan-400 via-blue-400 to-violet-400" />
                  )}
                  <div className="truncate font-mono text-[9.5px] tracking-wider text-slate-400">
                    {p.code} {p.en}
                  </div>
                  <div
                    className={`mt-0.5 truncate text-[11px] font-semibold ${
                      active ? 'text-white' : 'text-slate-300 group-hover:text-white'
                    }`}
                  >
                    {p.zh}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subtle Analyzing Overlay Banner */}
      {analyzing && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-[#070B14]/90 px-4 py-2 font-mono text-xs font-bold tracking-wider text-cyan-200 shadow-2xl backdrop-blur-md">
            <Sparkles className="h-4 w-4 animate-spin text-cyan-300" />
            NEURAL_SCAN // 出题官与 MCP 正在深度扫描源码与简历...
          </div>
        </div>
      )}
    </section>
  );
}
