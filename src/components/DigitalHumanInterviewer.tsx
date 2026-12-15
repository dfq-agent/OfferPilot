'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Maximize2,
  Mic,
  Minimize2,
  Radio,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AvatarEmotion } from '@/lib/agents/interview-shared';

interface DigitalHumanInterviewerProps {
  targetRole: string;
  latestAssistantText: string;
  streaming: boolean;
  emotion: AvatarEmotion;
  avgScore: number;
  criticSummary?: string;
  nextDirective?: string;
}

type AvatarVisualMode = 'hologram' | 'mesh' | 'mercury' | 'particle';

const AVATAR_MODES: Array<{ id: AvatarVisualMode; code: string; en: string; zh: string }> = [
  { id: 'hologram', code: '01', en: 'HOLOGRAM', zh: '极光全息' },
  { id: 'mesh', code: '02', en: 'NEURAL_MESH', zh: '神经拓扑' },
  { id: 'mercury', code: '03', en: 'MERCURY', zh: '液态水银' },
  { id: 'particle', code: '04', en: 'STARDUST', zh: '星尘点云' },
];

const EMOTION_META: Record<
  AvatarEmotion,
  {
    label: string;
    primaryHex: string;
    rimHex: string;
    badge: string;
    code: string;
  }
> = {
  neutral: {
    label: '专注聆听',
    primaryHex: '#38bdf8',
    rimHex: '#bae6fd',
    badge: 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200',
    code: 'STATE // LISTEN',
  },
  approving: {
    label: '赞许微笑',
    primaryHex: '#10b981',
    rimHex: '#a7f3d0',
    badge: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    code: 'STATE // APPROVE',
  },
  probing: {
    label: '深挖思索',
    primaryHex: '#818cf8',
    rimHex: '#ddd6fe',
    badge: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200',
    code: 'STATE // PROBE',
  },
  strict: {
    label: '严肃追问',
    primaryHex: '#f59e0b',
    rimHex: '#fde68a',
    badge: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    code: 'STATE // STRICT',
  },
};

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/\*\*|__|`|#+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// Custom GLSL Holographic Fresnel + Scanline Shader for Sculpted 3D Head/Bust
const HOLO_VERTEX = `
  uniform float uTime;
  uniform float uSpeak;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 pos = position;
    // Subtle lower-jaw acoustic resonance when digital human speaks
    float jawMask = smoothstep(-0.15, -0.58, pos.y) * smoothstep(0.15, 0.72, pos.z);
    pos.y -= jawMask * uSpeak * (0.045 + 0.03 * sin(uTime * 22.0));

    vLocalPos = pos;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HOLO_FRAGMENT = `
  uniform vec3 uPrimary;
  uniform vec3 uRim;
  uniform float uTime;
  uniform float uSpeak;
  uniform float uOpacity;
  uniform float uMetallic;
  uniform float uScanline;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float ndotv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndotv, 2.35);

    // Key studio directional lighting
    vec3 L1 = normalize(vec3(2.2, 3.0, 4.0));
    vec3 L2 = normalize(vec3(-3.0, 1.2, 1.8));
    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);
    vec3 H = normalize(L1 + V);
    float spec = pow(max(dot(N, H), 0.0), mix(24.0, 72.0, uMetallic));

    // Fine holographic horizontal scanlines + rising neural pulse band
    float scan = sin(vLocalPos.y * 58.0 - uTime * 3.2) * 0.5 + 0.5;
    float sweep = exp(-abs(vLocalPos.y - (mod(uTime * 0.65, 2.6) - 1.3)) * 12.0);

    vec3 baseSurface = mix(
      vec3(0.06, 0.11, 0.19) + uPrimary * (0.35 + diff1 * 0.45),
      vec3(0.75, 0.82, 0.90) * (0.38 + diff1 * 0.62),
      uMetallic
    );

    vec3 col = baseSurface;
    col += uPrimary * diff2 * 0.35;
    col += uRim * fresnel * (1.15 + uSpeak * 0.45);
    col += uRim * sweep * 0.38 * uScanline;
    col += vec3(1.0) * spec * (0.45 + uMetallic * 0.9);
    col *= mix(1.0, 0.86 + scan * 0.24, uScanline);

    float alpha = clamp(uOpacity * (0.42 + fresnel * 0.72 + uMetallic * 0.45), 0.06, 0.98);
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Procedurally sculpts an elegant, futuristic anatomical 3D human head geometry
 * from a high-subdivision sphere (cranium, cheekbones, jawline, nose bridge, brow ridge, eye sockets).
 */
function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.86, 64, 48);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Overall elongated ovoid human cranial proportions
    x *= 0.82;
    y *= 1.14;
    z *= 0.94;

    // Taper lower jawline smoothly toward chin
    if (y < 0.05) {
      const t = Math.min(1, (-y + 0.05) / 1.05);
      x *= 1.0 - t * 0.36;
      if (z > 0) {
        z *= 1.0 - t * 0.14;
      } else {
        z *= 1.0 - t * 0.35;
      }
    }

    // Cheekbone subtle fullness
    if (z > 0.1) {
      const cheek = Math.exp(-Math.pow((Math.abs(x) - 0.38) * 3.8, 2) - Math.pow((y + 0.06) * 3.6, 2));
      z += cheek * 0.075;
      x += Math.sign(x) * cheek * 0.03;

      // Subtle brow ridge
      const brow = Math.exp(-Math.pow((y - 0.24) * 7.0, 2)) * Math.exp(-Math.pow(x * 1.9, 2));
      z += brow * 0.065;

      // Gentle orbital eye socket depressions
      const socket =
        Math.exp(-Math.pow((Math.abs(x) - 0.26) * 5.8, 2) - Math.pow((y - 0.10) * 6.5, 2));
      z -= socket * 0.095;

      // Sculpted nose bridge & tip
      const nose =
        Math.exp(-Math.pow(x * 9.5, 2)) *
        Math.exp(-Math.pow((y + 0.04) * 3.6, 2)) *
        THREE.MathUtils.smoothstep(z, 0.35, 0.78);
      z += nose * 0.16;

      // Subtle lip contour ridge
      const lips =
        Math.exp(-Math.pow(x * 4.5, 2)) *
        Math.exp(-Math.pow((y + 0.36) * 9.0, 2)) *
        THREE.MathUtils.smoothstep(z, 0.3, 0.75);
      z += lips * 0.065;

      // Refined chin prominence
      const chin =
        Math.exp(-Math.pow(x * 5.2, 2)) *
        Math.exp(-Math.pow((y + 0.76) * 5.0, 2));
      z += chin * 0.09;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function DigitalHumanInterviewer({
  targetRole,
  latestAssistantText,
  streaming,
  emotion,
  avgScore,
  criticSummary,
  nextDirective,
}: DigitalHumanInterviewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [visualMode, setVisualMode] = useState<AvatarVisualMode>('hologram');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechRate, setSpeechRate] = useState<1 | 1.2>(1);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const lastSpokenRef = useRef<string>('');
  const wasStreamingRef = useRef<boolean>(false);

  const activeSpeaking = streaming || isSpeaking;
  const meta = EMOTION_META[emotion] || EMOTION_META.neutral;

  const liveRef = useRef({
    emotion,
    visualMode,
    activeSpeaking,
    primaryHex: meta.primaryHex,
    rimHex: meta.rimHex,
  });
  liveRef.current = {
    emotion,
    visualMode,
    activeSpeaking,
    primaryHex: meta.primaryHex,
    rimHex: meta.rimHex,
  };

  // Real Chinese Web Speech TTS engine
  const speakText = (raw: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = sanitizeForSpeech(raw);
    if (!clean) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'zh-CN';
    utterance.rate = speechRate;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find(
        (v) =>
          /zh[-_]?CN/i.test(v.lang) &&
          /(Xiaoxiao|Yunxi|Yunjian|Natural|Online|Google)/i.test(v.name)
      ) || voices.find((v) => /zh/i.test(v.lang));
    if (preferred) utterance.voice = preferred;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    if (streaming) {
      wasStreamingRef.current = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
      return;
    }

    if (
      wasStreamingRef.current &&
      voiceEnabled &&
      latestAssistantText.trim().length > 0 &&
      latestAssistantText !== lastSpokenRef.current
    ) {
      lastSpokenRef.current = latestAssistantText;
      wasStreamingRef.current = false;
      speakText(latestAssistantText);
    }
  }, [streaming, latestAssistantText, voiceEnabled, speechRate]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Real 3D WebGL Holographic Digital Human Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 290;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.18, 4.35);
    camera.lookAt(0, -0.05, 0);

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
    renderer.toneMappingExposure = 1.2;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const avatarRoot = new THREE.Group();
    scene.add(avatarRoot);

    const headGroup = new THREE.Group();
    headGroup.position.y = 0.28;
    avatarRoot.add(headGroup);

    const holoUniforms = {
      uPrimary: { value: new THREE.Color(liveRef.current.primaryHex) },
      uRim: { value: new THREE.Color(liveRef.current.rimHex) },
      uTime: { value: 0 },
      uSpeak: { value: 0 },
      uOpacity: { value: 0.82 },
      uMetallic: { value: 0.08 },
      uScanline: { value: 1.0 },
    };

    const holoMat = new THREE.ShaderMaterial({
      vertexShader: HOLO_VERTEX,
      fragmentShader: HOLO_FRAGMENT,
      uniforms: holoUniforms,
      transparent: true,
      depthWrite: true,
    });

    const meshOverlayMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(liveRef.current.rimHex),
      wireframe: true,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // 1. Sculpted 3D Head + Neural Topology Overlay + Cranial Point Cloud
    const headGeo = createSculptedHeadGeometry();
    const headMesh = new THREE.Mesh(headGeo, holoMat);
    headGroup.add(headMesh);

    const headWire = new THREE.Mesh(headGeo, meshOverlayMat);
    headWire.scale.setScalar(1.012);
    headGroup.add(headWire);

    const headPointsMat = new THREE.PointsMaterial({
      color: new THREE.Color(liveRef.current.rimHex),
      size: 0.028,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const headPoints = new THREE.Points(headGeo, headPointsMat);
    headPoints.scale.setScalar(1.022);
    headGroup.add(headPoints);

    // 2. Luminous Expressive Eyes + Blinking Eyelid Scales
    const eyeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#e0f2fe'),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
    const eyeGeo = new THREE.SphereGeometry(0.058, 18, 18);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.24, 0.10, 0.67);
    leftEye.scale.set(1.3, 0.72, 0.6);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.24, 0.10, 0.67);
    rightEye.scale.set(1.3, 0.72, 0.6);
    headGroup.add(leftEye, rightEye);

    // Articulated Glowing Brow Bars (React live to Critic Emotion!)
    const browGeo = new THREE.BoxGeometry(0.22, 0.022, 0.03);
    const browMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#bae6fd'),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const leftBrow = new THREE.Mesh(browGeo, browMat);
    leftBrow.position.set(-0.24, 0.25, 0.72);
    const rightBrow = new THREE.Mesh(browGeo, browMat);
    rightBrow.position.set(0.24, 0.25, 0.72);
    headGroup.add(leftBrow, rightBrow);

    // Luminous Acoustic Mouth Bar (Pulses live when speaking!)
    const mouthGeo = new THREE.CapsuleGeometry(0.016, 0.16, 8, 12);
    mouthGeo.rotateZ(Math.PI / 2);
    const mouthMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7dd3fc'),
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
    });
    const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
    mouthMesh.position.set(0, -0.35, 0.71);
    headGroup.add(mouthMesh);

    // 3. Sculpted Neck & Futuristic Tailored Shoulders Bust
    const neckGeo = new THREE.CylinderGeometry(0.27, 0.34, 0.56, 32, 8, true);
    const neckMesh = new THREE.Mesh(neckGeo, holoMat);
    neckMesh.position.y = -0.78;
    avatarRoot.add(neckMesh);

    const shoulderGeo = new THREE.SphereGeometry(1.32, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.42);
    shoulderGeo.scale(1.18, 0.56, 0.62);
    const shoulderMesh = new THREE.Mesh(shoulderGeo, holoMat);
    shoulderMesh.position.y = -1.62;
    avatarRoot.add(shoulderMesh);

    const shoulderWire = new THREE.Mesh(shoulderGeo, meshOverlayMat);
    shoulderWire.position.copy(shoulderMesh.position);
    shoulderWire.scale.setScalar(1.015);
    avatarRoot.add(shoulderWire);

    // 4. Concentric Holographic Voice Halo Rings + 4 Orbiting Multi-Agent Satellite Orbs
    const voiceRingGeo = new THREE.TorusGeometry(1.12, 0.008, 12, 96);
    const voiceRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
    });
    const voiceRing1 = new THREE.Mesh(voiceRingGeo, voiceRingMat);
    voiceRing1.position.y = 0.15;
    voiceRing1.rotation.x = 1.38;
    avatarRoot.add(voiceRing1);

    const voiceRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.006, 12, 96),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#a78bfa'),
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
      })
    );
    voiceRing2.position.y = 0.08;
    voiceRing2.rotation.x = 1.55;
    voiceRing2.rotation.y = 0.28;
    avatarRoot.add(voiceRing2);

    const satGeo = new THREE.SphereGeometry(0.045, 14, 14);
    const satSpecs = [
      { col: '#14b8a6', r: 1.24, y: 0.35, speed: 0.9, phase: 0 },
      { col: '#f59e0b', r: 1.46, y: 0.05, speed: -0.7, phase: 1.5 },
      { col: '#38bdf8', r: 1.32, y: -0.25, speed: 1.15, phase: 3.1 },
      { col: '#a78bfa', r: 1.52, y: 0.48, speed: -0.85, phase: 4.6 },
    ];
    const sats = satSpecs.map((sp) => {
      const mesh = new THREE.Mesh(
        satGeo,
        new THREE.MeshBasicMaterial({
          color: sp.col,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
        })
      );
      avatarRoot.add(mesh);
      return { mesh, ...sp };
    });

    // Ambient floating holo-dust particles
    const dustCount = 420;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 6.5;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 4.2;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 4.0 - 0.8;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#93c5fd',
      size: 0.032,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustField = new THREE.Points(dustGeo, dustMat);
    scene.add(dustField);

    // Interactive Mouse Drag & Subtle Gaze Follow
    let dragging = false;
    let lastX = 0;
    let dragRotY = 0;
    let pointerNormX = 0;
    let pointerNormY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNormX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointerNormY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      if (dragging) {
        dragRotY += (e.clientX - lastX) * 0.01;
        lastX = e.clientX;
      }
    };
    const onUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 290;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const tmpPrimary = new THREE.Color();
    const tmpRim = new THREE.Color();
    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const s = liveRef.current;

      tmpPrimary.set(s.primaryHex);
      tmpRim.set(s.rimHex);
      holoUniforms.uTime.value = t;
      holoUniforms.uPrimary.value.lerp(tmpPrimary, 0.07);
      holoUniforms.uRim.value.lerp(tmpRim, 0.07);

      const targetSpeak = s.activeSpeaking ? 1.0 : 0.0;
      holoUniforms.uSpeak.value += (targetSpeak - holoUniforms.uSpeak.value) * 0.14;

      // Apply 4 Visual Modes smoothly
      const modeTarget =
        s.visualMode === 'hologram'
          ? { op: 0.84, met: 0.08, scan: 1.0, wire: 0.16, pts: 0.25 }
          : s.visualMode === 'mesh'
          ? { op: 0.25, met: 0.05, scan: 0.5, wire: 0.62, pts: 0.55 }
          : s.visualMode === 'mercury'
          ? { op: 0.96, met: 0.92, scan: 0.12, wire: 0.04, pts: 0.05 }
          : { op: 0.12, met: 0.05, scan: 0.3, wire: 0.10, pts: 0.96 };

      holoUniforms.uOpacity.value += (modeTarget.op - holoUniforms.uOpacity.value) * 0.09;
      holoUniforms.uMetallic.value += (modeTarget.met - holoUniforms.uMetallic.value) * 0.09;
      holoUniforms.uScanline.value += (modeTarget.scan - holoUniforms.uScanline.value) * 0.09;
      meshOverlayMat.opacity += (modeTarget.wire - meshOverlayMat.opacity) * 0.09;
      meshOverlayMat.color.lerp(tmpRim, 0.08);
      headPointsMat.opacity += (modeTarget.pts - headPointsMat.opacity) * 0.09;
      headPointsMat.color.lerp(tmpRim, 0.08);

      // Natural head breathing + subtle cursor gaze + emotion nod/tilt
      const nodOffset =
        s.emotion === 'approving'
          ? Math.sin(t * 2.8) * 0.08
          : s.emotion === 'strict'
          ? -0.05
          : Math.sin(t * 1.1) * 0.025;
      const tiltZ = s.emotion === 'probing' ? 0.055 : 0;

      const targetHeadY = Math.max(-0.35, Math.min(0.35, pointerNormX * 0.18)) + Math.sin(t * 0.7) * 0.04;
      const targetHeadX = Math.max(-0.22, Math.min(0.22, pointerNormY * 0.10)) + nodOffset;
      headGroup.rotation.y += (targetHeadY - headGroup.rotation.y) * 0.06;
      headGroup.rotation.x += (targetHeadX - headGroup.rotation.x) * 0.06;
      headGroup.rotation.z += (tiltZ - headGroup.rotation.z) * 0.06;
      avatarRoot.position.y = Math.sin(t * 1.4) * 0.04;

      if (!dragging) dragRotY *= 0.94;
      avatarRoot.rotation.y += (dragRotY - avatarRoot.rotation.y) * 0.08;

      // Blink cycle every ~4.2 seconds
      const blinkCycle = t % 4.2;
      const blinkScale = blinkCycle > 4.02 ? 0.1 : 1.0;
      leftEye.scale.y = 0.72 * blinkScale;
      rightEye.scale.y = 0.72 * blinkScale;
      eyeMat.color.lerp(tmpRim, 0.08);

      // Expressive Brow Angles driven by Critic Emotion
      const targetBrowTilt =
        s.emotion === 'strict' ? -0.26 : s.emotion === 'approving' ? 0.16 : 0.04;
      leftBrow.rotation.z += (targetBrowTilt - leftBrow.rotation.z) * 0.1;
      rightBrow.rotation.z += (-targetBrowTilt - rightBrow.rotation.z) * 0.1;
      browMat.color.lerp(tmpRim, 0.08);

      // Acoustic Lip-Sync Mouth & Voice Ring Pulse
      const pulse = s.activeSpeaking
        ? 0.65 + Math.abs(Math.sin(t * 14.5)) * 1.65 + Math.abs(Math.cos(t * 9.2)) * 0.75
        : 0.35;
      mouthMesh.scale.y += (pulse - mouthMesh.scale.y) * 0.25;
      mouthMat.color.lerp(tmpPrimary, 0.1);

      const ringScale = 1.0 + (s.activeSpeaking ? Math.sin(t * 8.0) * 0.06 + 0.05 : 0);
      voiceRing1.scale.setScalar(ringScale);
      voiceRing1.rotation.z = t * (s.activeSpeaking ? 0.9 : 0.22);
      voiceRingMat.color.lerp(tmpPrimary, 0.08);
      voiceRing2.rotation.z = -t * (s.activeSpeaking ? 0.65 : 0.16);

      // Orbiting 4 Multi-Agent Satellites
      const satBoost = s.activeSpeaking ? 2.4 : 1.0;
      sats.forEach((sat) => {
        const a = t * sat.speed * satBoost + sat.phase;
        sat.mesh.position.set(
          Math.cos(a) * sat.r,
          sat.y + Math.sin(a * 1.6) * 0.14,
          Math.sin(a) * sat.r
        );
      });

      dustField.rotation.y = t * 0.04;
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      headGeo.dispose();
      holoMat.dispose();
      meshOverlayMat.dispose();
      headPointsMat.dispose();
      eyeGeo.dispose();
      eyeMat.dispose();
      browGeo.dispose();
      browMat.dispose();
      mouthGeo.dispose();
      mouthMat.dispose();
      neckGeo.dispose();
      shoulderGeo.dispose();
      voiceRingGeo.dispose();
      voiceRingMat.dispose();
      satGeo.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      renderer.dispose();
    };
  }, []);

  const handleToggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const captionPreview = useMemo(() => {
    const clean = sanitizeForSpeech(latestAssistantText);
    if (!clean) return '正在准备你的本场面试开场问题...';
    return clean.length > 86 ? `...${clean.slice(-86)}` : clean;
  }, [latestAssistantText]);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/[0.10] bg-[#05070C] text-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.85)]">
      {/* 3D WebGL Digital Human Viewport */}
      <div
        className={`relative w-full transition-all duration-500 ${
          expanded ? 'h-[420px]' : 'h-[265px]'
        }`}
      >
        <div
          ref={mountRef}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,transparent_34%,rgba(5,7,12,0.86)_100%)]" />

        {/* Top-Left HUD Badge */}
        <div className="pointer-events-none absolute top-3.5 left-4 z-10">
          <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-cyan-300/90">
            <Radio className={`h-3 w-3 ${activeSpeaking ? 'animate-pulse text-emerald-400' : ''}`} />
            DIGITAL_HUMAN // 3D WEBGL
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badge}`}>
              神态：{meta.label}
            </span>
            <span className="tabular-nums rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-slate-300">
              SCORE {avgScore}
            </span>
          </div>
        </div>

        {/* Top-Right Voice & Zen Controls */}
        <div className="absolute top-3.5 right-4 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleVoice}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10.5px] font-semibold backdrop-blur-md transition ${
              voiceEnabled
                ? 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'border-white/10 bg-black/40 text-slate-400 hover:text-white'
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {voiceEnabled ? '语音开' : '静音'}
          </button>

          <button
            type="button"
            onClick={() => setSpeechRate((r) => (r === 1 ? 1.2 : 1))}
            className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 font-mono text-[10px] font-semibold text-slate-300 backdrop-blur-md hover:bg-white/10"
          >
            {speechRate.toFixed(1)}x
          </button>

          <button
            type="button"
            onClick={() => speakText(latestAssistantText)}
            disabled={!latestAssistantText || streaming}
            className="rounded-lg border border-white/10 bg-black/40 p-1 text-slate-300 backdrop-blur-md hover:bg-white/10 disabled:opacity-35"
            title="重播本句"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg border border-white/10 bg-black/40 p-1 text-slate-300 backdrop-blur-md hover:bg-white/10"
            title="展开/收起 3D 数字人视窗"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Bottom Overlay: Live Audio Bars + 4-Mode Visual Switcher */}
        <div className="absolute right-3 bottom-3 left-3 z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#070A12]/80 px-2.5 py-1.5 backdrop-blur-md">
            <div className="flex items-end gap-0.5">
              {[0, 1, 2, 3, 4].map((b) => (
                <span
                  key={b}
                  style={{
                    animationDelay: `${b * 0.1}s`,
                    height: activeSpeaking ? `${8 + ((b * 4) % 9)}px` : '3px',
                  }}
                  className={`w-[3px] rounded-full ${
                    activeSpeaking
                      ? 'animate-voice-bar bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.9)]'
                      : 'bg-slate-600'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono text-[10px] text-slate-300">
              {streaming ? 'STREAMING' : isSpeaking ? 'VOICE_LIVE' : meta.code}
            </span>
          </div>

          <div className="flex items-center overflow-hidden rounded-xl border border-white/10 bg-[#070A12]/85 backdrop-blur-md">
            {AVATAR_MODES.map((m) => {
              const active = visualMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setVisualMode(m.id)}
                  className={`px-2 py-1 font-mono text-[10px] transition ${
                    active
                      ? 'bg-white/15 font-bold text-cyan-200'
                      : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {m.zh}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subtitles & Live Critic Directive Strip */}
      <div className="space-y-2 border-t border-white/[0.08] bg-[#070A12]/90 px-4 py-3">
        <div className="flex items-start gap-2 text-xs">
          <Mic className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <p className="line-clamp-2 text-[11.5px] leading-relaxed text-slate-200">
            <span className="mr-1.5 font-mono text-[10px] text-slate-400">[{targetRole.slice(0, 12)}]</span>
            {captionPreview}
          </p>
        </div>
        {(nextDirective || criticSummary) && (
          <div className="flex items-start gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3 py-1.5 text-[11px] text-indigo-100">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" />
            <span className="line-clamp-2">
              <strong className="text-indigo-200">Critic 实时联动指令：</strong>
              {nextDirective || criticSummary}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
