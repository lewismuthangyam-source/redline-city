import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  GRAPHICS_PRESET_SPECS,
  computeSpeedRadialBlur,
  resolveAaMode,
} from './settings';
import type { GameSettings, QualityPreset, ResolvedAntiAliasMode } from './types';

export const RedlinePostGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uBlurAmount: { value: 0 },
    uGradeEnabled: { value: 1 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.09 },
    uShadowTint: { value: new THREE.Vector3(0.95, 0.98, 1.05) },
    uHighlightTint: { value: new THREE.Vector3(1.05, 1.01, 0.94) },
    uVignetteEnabled: { value: 1 },
    uVignetteStrength: { value: 0.30 },
    uGrainEnabled: { value: 0 },
    uGrainStrength: { value: 0.026 },
    uSunGlare: { value: 0 },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.72) },
    uSunGlareColor: { value: new THREE.Color(1.0, 0.78, 0.48) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uBlurAmount;
    uniform float uGradeEnabled;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uVignetteEnabled;
    uniform float uVignetteStrength;
    uniform float uGrainEnabled;
    uniform float uGrainStrength;
    uniform float uSunGlare;
    uniform vec2 uSunScreenPos;
    uniform vec3 uSunGlareColor;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec3 col;
      if (uBlurAmount > 0.002) {
        // Speed & nitrous radial zoom blur (8 taps weighted toward center)
        float blurRad = uBlurAmount * 0.022 * smoothstep(0.10, 0.72, dist);
        vec2 stepUv = centered * (blurRad / 7.0);
        vec3 acc = texture2D(tDiffuse, vUv).rgb * 2.0;
        acc += texture2D(tDiffuse, vUv - stepUv * 1.0).rgb;
        acc += texture2D(tDiffuse, vUv - stepUv * 2.0).rgb;
        acc += texture2D(tDiffuse, vUv - stepUv * 3.0).rgb;
        acc += texture2D(tDiffuse, vUv - stepUv * 4.0).rgb;
        acc += texture2D(tDiffuse, vUv - stepUv * 5.0).rgb;
        acc += texture2D(tDiffuse, vUv - stepUv * 6.0).rgb;
        acc += texture2D(tDiffuse, vUv - stepUv * 7.0).rgb;
        col = acc / 9.0;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      col = max(col, vec3(0.0));

      if (uGradeEnabled > 0.5) {
        // Apply grading in soft perceptual space so linear HDR highlights don't crush shadows
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float gradeMask = smoothstep(0.0, 1.0, clamp(lum / (lum + 0.55), 0.0, 1.0));
        vec3 splitTone = mix(uShadowTint, uHighlightTint, gradeMask);
        col *= splitTone;
        col = mix(vec3(lum), col, uSaturation);
        vec3 curved = pow(max(col, vec3(0.0)), vec3(0.4545));
        curved = (curved - 0.5) * uContrast + 0.5;
        col = pow(max(curved, vec3(0.0)), vec3(2.2));
      }

      if (uVignetteEnabled > 0.5) {
        float vig = smoothstep(0.36, 0.92, dist * 1.18);
        col *= 1.0 - vig * uVignetteStrength;
      }

      if (uGrainEnabled > 0.5) {
        float lumG = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float n = hash12(gl_FragCoord.xy + fract(uTime * 17.31) * 197.0) - 0.5;
        float grainMask = mix(1.0, 0.35, clamp(lumG, 0.0, 1.0));
        col += n * uGrainStrength * grainMask;
      }

      if (uSunGlare > 0.004) {
        vec2 sd = vUv - uSunScreenPos;
        float sDist = length(vec2(sd.x * 1.45, sd.y));
        // Wide soft solar veil + tight core bloom + subtle horizontal anamorphic streak
        float core = exp(-sDist * 6.5) * 0.42;
        float veil = exp(-sDist * 2.1) * 0.22;
        float streak = exp(-abs(sd.y) * 32.0) * exp(-abs(sd.x) * 2.8) * 0.16;
        col += uSunGlareColor * (core + veil + streak) * uSunGlare;
      }

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

export interface PostFxFrameStats {
  calls: number;
  tris: number;
  enabled: boolean;
  aaMode: ResolvedAntiAliasMode;
}

export class PostProcessingPipeline {
  private composer: EffectComposer | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private outputPass: OutputPass | null = null;

  private width = 1280;
  private height = 720;
  private pixelRatio = 1;
  private supportsMsaa = false;
  private active = false;
  private resolvedAa: ResolvedAntiAliasMode = 'none';
  private builtWithSamples = 0;
  private bloomEnabled = false;
  private gradeEnabled = false;
  private vignetteEnabled = false;
  private grainEnabled = false;
  private speedBlurEnabled = false;
  private disposed = false;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private isSoftwareGl: boolean,
  ) {
    this.supportsMsaa = !this.isSoftwareGl && this.renderer.capabilities.isWebGL2;
  }

  public isActive(): boolean {
    return this.active && this.composer !== null;
  }

  public getResolvedAaMode(): ResolvedAntiAliasMode {
    return this.resolvedAa;
  }

  public setSize(width: number, height: number, pixelRatio: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const pr = Math.max(0.5, pixelRatio);
    this.width = w;
    this.height = h;
    this.pixelRatio = pr;
    if (!this.composer) return;
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    if (this.bloomPass) {
      // Keep bloom at quarter resolution for natural halos and minimal fill-rate cost
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(w * pr * 0.25)),
        Math.max(1, Math.floor(h * pr * 0.25)),
      );
    }
    if (this.smaaPass) {
      this.smaaPass.setSize(Math.floor(w * pr), Math.floor(h * pr));
    }
  }

  public applySettings(settings: GameSettings, preset: QualityPreset): void {
    if (this.disposed) return;
    const spec = GRAPHICS_PRESET_SPECS[preset];
    const pfx = settings.postFx;
    const resolvedAa = resolveAaMode(settings.aaMode, preset, this.supportsMsaa);
    this.resolvedAa = resolvedAa;

    const wantsAnyEffect =
      pfx.enabled &&
      (pfx.bloom ||
        pfx.colorGrade ||
        pfx.vignette ||
        pfx.filmGrain ||
        pfx.speedBlur ||
        resolvedAa === 'smaa' ||
        resolvedAa === 'msaa4');

    this.active = wantsAnyEffect;
    this.bloomEnabled = pfx.enabled && pfx.bloom;
    this.gradeEnabled = pfx.enabled && pfx.colorGrade;
    this.vignetteEnabled = pfx.enabled && pfx.vignette;
    this.grainEnabled = pfx.enabled && pfx.filmGrain;
    this.speedBlurEnabled = pfx.enabled && pfx.speedBlur;

    if (!this.active) {
      return;
    }

    const desiredSamples = resolvedAa === 'msaa4' && this.supportsMsaa ? 4 : 0;
    if (!this.composer || this.builtWithSamples !== desiredSamples) {
      this.rebuildComposer(desiredSamples);
    }

    if (this.bloomPass) {
      this.bloomPass.enabled = this.bloomEnabled;
      this.bloomPass.strength = spec.bloomStrength > 0 ? spec.bloomStrength : 0.4;
      this.bloomPass.threshold = spec.bloomThreshold;
      this.bloomPass.radius = spec.bloomRadius;
    }

    if (this.gradePass) {
      const u = this.gradePass.uniforms;
      u.uGradeEnabled.value = this.gradeEnabled ? 1 : 0;
      u.uVignetteEnabled.value = this.vignetteEnabled ? 1 : 0;
      u.uGrainEnabled.value = this.grainEnabled ? 1 : 0;
      // Preset-tuned warm-highlight / cool-shadow grade
      if (preset === 'ultra') {
        u.uContrast.value = 1.08;
        u.uSaturation.value = 1.12;
        u.uVignetteStrength.value = 0.32;
        u.uGrainStrength.value = 0.026;
      } else if (preset === 'high') {
        u.uContrast.value = 1.07;
        u.uSaturation.value = 1.10;
        u.uVignetteStrength.value = 0.30;
        u.uGrainStrength.value = 0.028;
      } else {
        u.uContrast.value = 1.05;
        u.uSaturation.value = 1.08;
        u.uVignetteStrength.value = 0.26;
        u.uGrainStrength.value = 0.024;
      }
      this.gradePass.enabled =
        this.gradeEnabled ||
        this.vignetteEnabled ||
        this.grainEnabled ||
        this.speedBlurEnabled;
    }

    if (this.smaaPass) {
      this.smaaPass.enabled = resolvedAa === 'smaa';
    }
  }

  private rebuildComposer(samples: number): void {
    this.disposeComposerOnly();
    this.builtWithSamples = samples;

    const rw = Math.max(1, Math.floor(this.width * this.pixelRatio));
    const rh = Math.max(1, Math.floor(this.height * this.pixelRatio));
    const isWebGL2 = this.renderer.capabilities.isWebGL2;

    const rtParams: THREE.RenderTargetOptions = {
      type: isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples,
    };
    this.renderTarget = new THREE.WebGLRenderTarget(rw, rh, rtParams);
    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(rw * 0.25)),
        Math.max(1, Math.floor(rh * 0.25)),
      ),
      0.22,
      0.34,
      1.08,
    );
    // Softly cap extreme single-pixel HDR specular fireflies (e.g. clearcoat sun glints)
    // so bloom halos lights & emissives without snow-balling car roofs.
    this.bloomPass.materialHighPassFilter.fragmentShader =
      this.bloomPass.materialHighPassFilter.fragmentShader.replace(
        'vec4 texel = texture2D( tDiffuse, vUv );',
        'vec4 texel = texture2D( tDiffuse, vUv );\n\ttexel.rgb = texel.rgb / (1.0 + max(vec3(0.0), texel.rgb - vec3(1.1)) * 0.9);',
      );
    this.bloomPass.materialHighPassFilter.needsUpdate = true;
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(RedlinePostGradeShader);
    this.composer.addPass(this.gradePass);

    this.smaaPass = new SMAAPass();
    this.smaaPass.setSize(rw, rh);
    this.composer.addPass(this.smaaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  public updateUniforms(
    speedRatio: number,
    boostActive: boolean,
    timeSec: number,
    inPhotoMode: boolean,
  ): void {
    if (!this.gradePass) return;
    const u = this.gradePass.uniforms;
    u.uTime.value = timeSec;
    u.uBlurAmount.value = inPhotoMode
      ? 0
      : computeSpeedRadialBlur(speedRatio, boostActive, this.speedBlurEnabled);
  }

  public updateSunGlare(
    strength: number,
    screenX: number,
    screenY: number,
    colorHex: number,
  ): void {
    if (!this.gradePass) return;
    const u = this.gradePass.uniforms;
    u.uSunGlare.value = strength;
    if (strength > 0.004) {
      u.uSunScreenPos.value.set(screenX, screenY);
      u.uSunGlareColor.value.setHex(colorHex);
    }
  }

  public render(): PostFxFrameStats {
    const prevAutoReset = this.renderer.info.autoReset;
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    if (this.active && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const calls = this.renderer.info.render.calls;
    const tris = this.renderer.info.render.triangles;
    this.renderer.info.autoReset = prevAutoReset;
    return {
      calls,
      tris,
      enabled: this.isActive(),
      aaMode: this.resolvedAa,
    };
  }

  private disposeComposerOnly(): void {
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.smaaPass) {
      this.smaaPass.dispose();
      this.smaaPass = null;
    }
    if (this.gradePass) {
      this.gradePass.material.dispose();
      this.gradePass = null;
    }
    if (this.outputPass) {
      this.outputPass.dispose();
      this.outputPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    if (this.renderTarget) {
      this.renderTarget.dispose();
      this.renderTarget = null;
    }
    this.renderPass = null;
  }

  public dispose(): void {
    this.disposed = true;
    this.disposeComposerOnly();
  }
}
