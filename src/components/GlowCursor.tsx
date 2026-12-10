/**
 * Telin NIT Operational Report Intelligence Dashboard
 * GlowCursor (IMPROVEMENT 2 — Req #20)
 *
 * Diadaptasi dari resource resmi project (folder `mouse`,
 * react-bits GlowCursor JS-CSS, render loop ogl WebGL trail).
 * Perbedaan: dirender sebagai overlay layar penuh (fixed) yang mendengarkan
 * pointer di window — TIDAK membungkus konten, sehingga:
 * - hanya efek UI/browser (pointer-events: none),
 * - tidak ikut PDF / WhatsApp image / Print / screenshot export
 *   (di luar node #telin-visual-dashboard + hidden saat body.exporting/print).
 */

import { useEffect, useRef } from 'react';
import { Mesh, Program, Renderer, Triangle } from 'ogl';
import './GlowCursor.css';

const MAX_POINTS = 64;

const VERTEX_SHADER = `
attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

#define MAX_POINTS 64

uniform vec2 uResolution;
uniform vec2 uPoints[MAX_POINTS];
uniform float uPointCount;
uniform vec3 uColor;
uniform vec3 uSecondaryColor;
uniform float uTrailWidth;
uniform float uTaper;
uniform float uGlowIntensity;
uniform float uGlowSpread;
uniform float uHotspot;
uniform float uBrightness;
uniform float uOpacity;
uniform float uPulseSpeed;
uniform float uNoiseStrength;
uniform float uTime;
uniform float uFade;

varying vec2 vUv;

float sRGB(float x) {
  if (x <= 0.00031308) return 12.92 * x;
  return 1.055 * pow(x, 1.0 / 2.4) - 0.055;
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float filmGrain(vec2 p, float time) {
  float frame = time * 18.0;
  float frameIndex = mod(floor(frame), 256.0);
  float nextFrameIndex = mod(frameIndex + 1.0, 256.0);
  float blend = fract(frame);
  blend = blend * blend * (3.0 - 2.0 * blend);
  vec2 pixel = floor(p);
  float current = hash(pixel + vec2(frameIndex * 17.0, frameIndex * 31.0));
  float next = hash(pixel + vec2(nextFrameIndex * 17.0, frameIndex * 31.0));
  return mix(current, next, blend) * 2.0 - 1.0;
}

void main() {
  vec2 pixel = vUv * uResolution;
  float denominator = max(uPointCount - 1.0, 1.0);
  float strongest = 0.0;
  float strongestCore = 0.0;
  float colorWeight = 0.0;
  vec3 colorSum = vec3(0.0);

  for (int i = 0; i < MAX_POINTS - 1; i++) {
    float index = float(i);
    float active = 1.0 - step(uPointCount - 1.0, index);
    vec2 start = uPoints[i];
    vec2 end = uPoints[i + 1];
    vec2 toPixel = pixel - start;
    vec2 segment = end - start;
    float along = clamp(dot(toPixel, segment) / max(dot(segment, segment), 0.0001), 0.0, 1.0);
    float progress = clamp((index + along) / denominator, 0.0, 1.0);
    float life = pow(max(1.0 - progress, 0.0), mix(0.55, 1.25, uTaper));
    float width = uTrailWidth * mix(1.0, 0.25, pow(progress, mix(0.55, 1.6, uTaper)));
    float distanceToTrail = length(toPixel - segment * along);
    float falloff = max(width * (0.8 + uGlowSpread * 1.4), 0.5);
    float beam = min(1.0, (falloff * falloff) / (distanceToTrail * distanceToTrail + falloff * falloff));
    float core = exp(-pow(distanceToTrail / max(width, 0.5), 2.0) * 2.5);
    float pulseAmount = min(abs(uPulseSpeed), 1.0);
    float pulse = 1.0 + sin(uTime * uPulseSpeed * 3.0 - progress * 11.0) * 0.16 * pulseAmount;
    float intensity = (core + beam * uGlowIntensity * 0.55) * life * pulse * active;
    vec3 segmentColor = mix(uColor, uSecondaryColor, progress);

    strongest = max(strongest, intensity);
    strongestCore = max(strongestCore, core * life * active);
    colorSum += segmentColor * intensity;
    colorWeight += intensity;
  }

  float grain = filmGrain(pixel, uTime);
  float noiseAmount = (1.0 - exp(-uNoiseStrength * 2.2)) * 0.4;
  float alpha = clamp(strongest * uOpacity * uFade, 0.0, 1.0);
  if (alpha < 0.0005) discard;

  vec3 color = colorSum / max(colorWeight, 0.0001);
  color = mix(color, vec3(1.0), smoothstep(0.25, 0.95, strongestCore) * uHotspot);
  float luminance = sRGB(clamp(strongest * uBrightness, 0.0, 1.0));
  luminance *= 1.0 + grain * noiseAmount;
  vec3 additiveColor = color * luminance;
  float normalAlpha = clamp(strongest * uBrightness * uOpacity * uFade, 0.0, 1.0);
  vec3 normalColor = mix(color, vec3(1.0), smoothstep(0.45, 1.0, strongestCore) * uHotspot * 0.35);
  gl_FragColor = vec4(mix(additiveColor, normalColor, 0.0), mix(alpha, normalAlpha, 0.0));
}
`;

const hexToRgb = (hex: string): [number, number, number] => {
  let value = (hex || '').replace('#', '').trim();
  if (value.length === 3)
    value = value
      .split('')
      .map(char => char + char)
      .join('');
  const parsed = Number.parseInt(value || '67e8f9', 16);
  return [((parsed >> 16) & 255) / 255, ((parsed >> 8) & 255) / 255, (parsed & 255) / 255];
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export interface GlowCursorProps {
  color?: string;
  secondaryColor?: string;
  trailLength?: number;
  trailWidth?: number;
  trailTaper?: number;
  followSpeed?: number;
  glowIntensity?: number;
  glowSpread?: number;
  hotspot?: number;
  brightness?: number;
  opacity?: number;
  pulseSpeed?: number;
  noiseStrength?: number;
  idleTimeout?: number;
  fadeDuration?: number;
  enabled?: boolean;
}

export const GlowCursor: React.FC<GlowCursorProps> = ({
  color = '#67E8F9',
  secondaryColor = '#A78BFA',
  trailLength = 40,
  trailWidth = 8,
  trailTaper = 0.8,
  followSpeed = 0.16,
  glowIntensity = 1.9,
  glowSpread = 1.2,
  hotspot = 0.65,
  brightness = 1.25,
  opacity = 0.55,
  pulseSpeed = 1.1,
  noiseStrength = 0.035,
  idleTimeout = 700,
  fadeDuration = 900,
  enabled = true
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    color, secondaryColor, trailLength, trailWidth, trailTaper, followSpeed,
    glowIntensity, glowSpread, hotspot, brightness, opacity, pulseSpeed,
    noiseStrength, idleTimeout, fadeDuration, enabled
  });
  propsRef.current = {
    color, secondaryColor, trailLength, trailWidth, trailTaper, followSpeed,
    glowIntensity, glowSpread, hotspot, brightness, opacity, pulseSpeed,
    noiseStrength, idleTimeout, fadeDuration, enabled
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(pointer: coarse)').matches) return; // skip touch device

    const cfg = propsRef.current;
    const renderer = new Renderer({
      canvas,
      alpha: true,
      dpr: Math.min(window.devicePixelRatio || 1, 1.5)
    });
    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);

    // BUGFIX ogl 1.0.11: uniform array WAJIB plain JS Array — Float32Array tidak
    // lolos pengecekan 'Array.isArray(uniform.value)' di Program.use() sehingga
    // uPoints dianggap 'not supplied' (100+ warning, trail kosong abadi).
    // plain Array juga lebih cepat untuk path flatten() ogl.
    const pointData = new Array(MAX_POINTS * 2).fill(0);
    const points = Array.from({ length: MAX_POINTS }, () => ({ x: 0, y: 0 }));
    const target = { x: 0, y: 0 };
    const head = { x: 0, y: 0 };

    const program = new Program(gl, {
      vertex: VERTEX_SHADER,
      fragment: FRAGMENT_SHADER,
      uniforms: {
        uResolution: { value: [1, 1] },
        uPoints: { value: pointData },
        uPointCount: { value: cfg.trailLength },
        uColor: { value: hexToRgb(cfg.color) },
        uSecondaryColor: { value: hexToRgb(cfg.secondaryColor) },
        uTrailWidth: { value: cfg.trailWidth },
        uTaper: { value: cfg.trailTaper },
        uGlowIntensity: { value: cfg.glowIntensity },
        uGlowSpread: { value: cfg.glowSpread },
        uHotspot: { value: cfg.hotspot },
        uBrightness: { value: cfg.brightness },
        uOpacity: { value: cfg.opacity },
        uPulseSpeed: { value: cfg.pulseSpeed },
        uNoiseStrength: { value: cfg.noiseStrength },
        uTime: { value: 0 },
        uFade: { value: 0 }
      },
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const mesh = new Mesh(gl, { geometry: new Triangle(gl), program });

    let initialized = false;
    let fade = 0;
    let lastInputTime = performance.now();
    let lastFrameTime = performance.now();
    let raf = 0;
    let destroyed = false;
    let pointerInside = false;

    const resize = () => {
      const width = Math.max(window.innerWidth, 1);
      const height = Math.max(window.innerHeight, 1);
      renderer.setSize(width, height);
      program.uniforms.uResolution.value = [width, height];
    };

    const updatePointer = (event: PointerEvent) => {
      const x = clamp(event.clientX, 0, window.innerWidth);
      const y = clamp(window.innerHeight - event.clientY, 0, window.innerHeight);
      if (!initialized) {
        target.x = x; target.y = y;
        head.x = x; head.y = y;
        for (const p of points) { p.x = x; p.y = y; }
        initialized = true;
        fade = 1;
      }        target.x = x;
        target.y = y;
        pointerInside = true; // pointer bergerak di dalam halaman
        lastInputTime = performance.now();
    };

    const render = (now: number) => {
      if (destroyed) return;
      const c = propsRef.current;
      const delta = Math.min((now - lastFrameTime) / 16.667, 3);
      lastFrameTime = now;

      if (initialized) {
        const headEase = 1 - Math.pow(1 - clamp(c.followSpeed, 0.01, 0.99), delta);
        const chainBase = clamp(0.28 + c.followSpeed * 0.35, 0.08, 0.92);
        const chainEase = 1 - Math.pow(1 - chainBase, delta);
        head.x += (target.x - head.x) * headEase;
        head.y += (target.y - head.y) * headEase;
        points[0].x = head.x;
        points[0].y = head.y;
        for (let i = 1; i < MAX_POINTS; i++) {
          points[i].x += (points[i - 1].x - points[i].x) * chainEase;
          points[i].y += (points[i - 1].y - points[i].y) * chainEase;
        }
        for (let i = 0; i < MAX_POINTS; i++) {
          pointData[i * 2] = points[i].x;
          pointData[i * 2 + 1] = points[i].y;
        }
      }

      const idleFor = now - lastInputTime;
      const shouldFade = !pointerInside || idleFor > c.idleTimeout;
      const fadeStep = (16.667 * delta) / Math.max(c.fadeDuration, 16);
      const fadeTarget = initialized && c.enabled && !shouldFade ? 1 : 0;
      fade += (fadeTarget - fade) * Math.min(1, fadeStep * 7);

      program.uniforms.uPointCount.value = clamp(Math.round(c.trailLength), 2, MAX_POINTS);
      program.uniforms.uColor.value = hexToRgb(c.color);
      program.uniforms.uSecondaryColor.value = hexToRgb(c.secondaryColor);
      program.uniforms.uTrailWidth.value = Math.max(c.trailWidth, 0.1);
      program.uniforms.uTaper.value = clamp(c.trailTaper, 0, 1);
      program.uniforms.uGlowIntensity.value = Math.max(c.glowIntensity, 0);
      program.uniforms.uGlowSpread.value = Math.max(c.glowSpread, 0);
      program.uniforms.uHotspot.value = clamp(c.hotspot, 0, 1);
      program.uniforms.uBrightness.value = Math.max(c.brightness, 0);
      program.uniforms.uOpacity.value = clamp(c.opacity, 0, 1);
      program.uniforms.uPulseSpeed.value = c.pulseSpeed;
      program.uniforms.uNoiseStrength.value = clamp(c.noiseStrength, 0, 1);
      program.uniforms.uTime.value = now * 0.001;
      program.uniforms.uFade.value = fade;

      renderer.render({ scene: mesh });
      if (!destroyed) raf = requestAnimationFrame(render);
    };

    // BUGFIX: 'pointerenter' tidak bubble — listener di window TIDAK PERNAH
    // terpicu sehingga pointerInside selamanya false dan fade selalu 0 (efek
    // tak pernah tampak). 'pointerover' yang bubble; plus setelah pointermove
    // pertama pointer pasti berada di dalam halaman (di-set di updatePointer).
    const onEnter = () => { pointerInside = true; };
    const onLeave = () => { pointerInside = false; lastInputTime = performance.now(); };
    window.addEventListener('pointermove', updatePointer, { passive: true });
    window.addEventListener('pointerover', onEnter);
    document.addEventListener('pointerleave', onLeave);
    window.addEventListener('resize', resize);
    resize();
    raf = requestAnimationFrame(render);

    return () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', updatePointer);
      window.removeEventListener('pointerover', onEnter);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', resize);
      mesh.geometry.remove();
      program.remove();
    };
  }, []);

  if (!enabled) return null;

  return (
    <div className="glow-cursor-layer" data-no-export="true" aria-hidden="true">
      <canvas ref={canvasRef} className="glow-cursor-layer__canvas" />
    </div>
  );
};

export default GlowCursor;
