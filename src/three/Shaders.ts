import * as THREE from 'three';

const SIMPLEX_NOISE_GLSL = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

/**
 * 1. Hyper-Liquid Iridescent Ferrofluid Shader
 * Displaces geometry smoothly with layered 3D simplex noise + audio pulse + pointer pull,
 * and renders oily thin-film iridescent rainbow highlights with glossy Fresnel rim glow.
 */
export function createLiquidCoreMaterial(
  primary: THREE.Color,
  secondary: THREE.Color,
  accent: THREE.Color
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBass: { value: 0 },
      uPulse: { value: 0 },
      uOverdrive: { value: 0 },
      uPointer: { value: new THREE.Vector3(0, 0, 3) },
      uColorA: { value: primary.clone() },
      uColorB: { value: secondary.clone() },
      uColorC: { value: accent.clone() },
    },
    vertexShader: /* glsl */ `
      ${SIMPLEX_NOISE_GLSL}
      uniform float uTime;
      uniform float uBass;
      uniform float uPulse;
      uniform float uOverdrive;
      uniform vec3 uPointer;

      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vDisp;

      float getDisp(vec3 p) {
        float freq = 1.15 + uOverdrive * 0.45;
        float n1 = snoise(p * freq + vec3(uTime * 0.42, uTime * 0.31, -uTime * 0.25));
        float n2 = snoise(p * (freq * 2.1) - vec3(uTime * 0.65, -uTime * 0.5, uTime * 0.4)) * 0.42;
        float ripple = sin(length(p - normalize(uPointer) * 2.0) * 5.0 - uTime * 4.5) * 0.08 * (1.0 + uPulse * 2.5);
        float amp = 0.32 + uBass * 0.32 + uPulse * 0.42 + uOverdrive * 0.22;
        return (n1 + n2) * amp + ripple;
      }

      void main() {
        float d = getDisp(position);
        vec3 displaced = position + normal * d;

        // Approximate perturbed normal via finite difference along tangent directions
        float eps = 0.04;
        vec3 up = abs(normal.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 tangent = normalize(cross(up, normal));
        vec3 bitangent = normalize(cross(normal, tangent));

        vec3 p1 = position + tangent * eps;
        vec3 p2 = position + bitangent * eps;
        vec3 d1 = p1 + normal * getDisp(p1);
        vec3 d2 = p2 + normal * getDisp(p2);
        vec3 calcNormal = normalize(cross(d1 - displaced, d2 - displaced));

        vDisp = d;
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(mat3(modelMatrix) * mix(normal, calcNormal, 0.72));
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBass;
      uniform float uPulse;
      uniform float uOverdrive;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uColorC;

      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vDisp;

      // Cosine iridescent rainbow palette (Inigo Quilez formula)
      vec3 iridescence(float t) {
        return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.4);

        // Thin-film soap-bubble / bismuth interference shift
        float film = ndotv * 1.45 + vDisp * 1.65 + uTime * (0.18 + uOverdrive * 0.4);
        vec3 irid = iridescence(film);

        // Blend palette colors across ridges and valleys
        float ridge = smoothstep(-0.35, 0.48, vDisp);
        vec3 baseCol = mix(uColorA, uColorB, ridge);
        baseCol = mix(baseCol, uColorC, pow(max(0.0, vDisp), 1.6) * 0.8);

        // Combine metallic palette with thin-film iridescence
        vec3 col = mix(baseCol * 0.52, irid * 0.96, 0.46 + fresnel * 0.4);

        // Dual studio specular highlights for wet candy-chrome sheen
        vec3 L1 = normalize(vec3(6.0, 8.0, 7.0));
        vec3 L2 = normalize(vec3(-7.0, -4.0, 5.0));
        vec3 H1 = normalize(L1 + V);
        vec3 H2 = normalize(L2 + V);
        float spec1 = pow(max(dot(N, H1), 0.0), 56.0);
        float spec2 = pow(max(dot(N, H2), 0.0), 32.0);

        col += vec3(1.0, 0.96, 1.0) * spec1 * 0.95;
        col += uColorB * spec2 * 0.65;

        // Luminous electric rim glow
        vec3 rimColor = mix(uColorB, uColorC, 0.5 + 0.5 * sin(uTime * 1.8));
        col += rimColor * fresnel * (0.85 + uBass * 0.55 + uPulse * 0.75 + uOverdrive * 0.55);

        // Soft filmic highlight roll-off to preserve vivid liquid-oil colors without washing out to white
        col *= 1.0 + uPulse * 0.24 + uOverdrive * 0.16;
        col = col / (1.0 + col * 0.22);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * 2. Dreamy Swirling Nebula Sky Dome Shader
 */
export function createSkyDomeMaterial(
  bgDark: THREE.Color,
  bgMid: THREE.Color,
  primary: THREE.Color,
  secondary: THREE.Color
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uOverdrive: { value: 0 },
      uBgDark: { value: bgDark.clone() },
      uBgMid: { value: bgMid.clone() },
      uPrimary: { value: primary.clone() },
      uSecondary: { value: secondary.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${SIMPLEX_NOISE_GLSL}
      uniform float uTime;
      uniform float uEnergy;
      uniform float uOverdrive;
      uniform vec3 uBgDark;
      uniform vec3 uBgMid;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float t = uTime * (0.09 + uOverdrive * 0.14);

        float n1 = snoise(d * 2.2 + vec3(t, -t * 0.7, t * 0.5));
        float n2 = snoise(d * 4.5 - vec3(t * 1.2, t * 0.9, -t * 0.6));
        float aurora = smoothstep(-0.2, 0.75, n1 * 0.65 + n2 * 0.35);

        // Vertical gradient + glowing nebula ribbons
        float horizon = 1.0 - abs(d.y);
        vec3 col = mix(uBgDark, uBgMid, pow(horizon, 1.6) * 0.85 + 0.15);

        vec3 ribbonA = uPrimary * (0.28 + uEnergy * 0.25 + uOverdrive * 0.35);
        vec3 ribbonB = uSecondary * (0.24 + uEnergy * 0.22 + uOverdrive * 0.32);

        col += ribbonA * smoothstep(0.15, 0.95, aurora) * (0.55 + horizon * 0.6);
        col += ribbonB * smoothstep(0.25, 0.98, n2 * 0.5 + 0.5) * 0.45;

        // Subtle shimmering cosmic star dust
        float starSeed = fract(sin(dot(floor(d * 190.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float star = smoothstep(0.994, 0.9995, starSeed) * (0.6 + 0.4 * sin(uTime * 3.0 + starSeed * 60.0));
        col += vec3(1.0, 0.95, 1.0) * star * 0.95;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * 3. Translucent Bioluminescent Jellyfish Bell Shader
 */
export function createJellyfishMaterial(colorA: THREE.Color, colorB: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: Math.random() * 6.28 },
      uEnergy: { value: 0 },
      uColorA: { value: colorA.clone() },
      uColorB: { value: colorB.clone() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      uniform float uEnergy;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Organic jellyfish swimming pulse: bell expands near the bottom rim
        float rimFactor = smoothstep(0.5, -0.5, pos.y);
        float pulse = sin(uTime * 2.6 + uPhase - pos.y * 2.2) * (0.16 + uEnergy * 0.1);
        pos.xz *= 1.0 + pulse * rimFactor;
        pos.y += cos(uTime * 2.6 + uPhase) * 0.08 * rimFactor;

        // Gentle radial pleats along the bell skirt
        float angle = atan(pos.z, pos.x);
        pos.xz *= 1.0 + sin(angle * 10.0 + uTime * 1.5) * 0.045 * rimFactor;

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vViewPos = -mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      uniform float uEnergy;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec2 vUv;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPos);
        float fresnel = pow(1.0 - abs(dot(N, V)), 1.9);

        float stripes = 0.5 + 0.5 * sin(vUv.x * 50.0 + uTime * 1.2 + uPhase);
        float wave = 0.5 + 0.5 * sin(vUv.y * 12.0 - uTime * 3.5 + uPhase);

        vec3 col = mix(uColorA, uColorB, vUv.y * 0.8 + fresnel * 0.45);
        col += vec3(0.95, 0.88, 1.0) * fresnel * 0.45;
        col *= 0.52 + stripes * 0.28 + wave * 0.2 + uEnergy * 0.3;

        float alpha = clamp(0.14 + fresnel * 0.68 + (1.0 - vUv.y) * 0.18, 0.0, 0.86);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * 4. Liquid Mirror Ripple Floor Shader (up to 8 live click-spawned neon ripples)
 */
export function createRippleFloorMaterial(primary: THREE.Color, secondary: THREE.Color): THREE.ShaderMaterial {
  const ripples: THREE.Vector4[] = [];
  for (let i = 0; i < 8; i++) {
    ripples.push(new THREE.Vector4(0, 0, -100, 0)); // xy = world pos, z = startTime, w = active
  }

  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: primary.clone() },
      uSecondary: { value: secondary.clone() },
      uRipples: { value: ripples },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uSecondary;
      uniform vec4 uRipples[8];
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec2 p = vWorldPos.xz;
        float distFromCenter = length(p);
        float fadeEdge = smoothstep(28.0, 4.0, distFromCenter);

        // Subtle glowing hex/grid pulse beneath the liquid mirror
        vec2 grid = abs(fract(p * 0.45 - 0.5) - 0.5) / fwidth(p * 0.45);
        float line = 1.0 - min(min(grid.x, grid.y), 1.0);

        vec3 col = mix(uPrimary, uSecondary, 0.5 + 0.5 * sin(distFromCenter * 0.3 - uTime)) * line * 0.22;

        // Ambient breathing concentric waves
        float ambRing = sin(distFromCenter * 1.4 - uTime * 2.0) * 0.5 + 0.5;
        col += uSecondary * pow(ambRing, 5.0) * 0.14;

        // Interactive click-spawned expanding neon ripples
        for (int i = 0; i < 8; i++) {
          vec4 r = uRipples[i];
          float age = uTime - r.z;
          if (age > 0.0 && age < 4.5) {
            float d = length(p - r.xy);
            float radius = age * 4.8;
            float ring = exp(-abs(d - radius) * 2.2) * (1.0 - age / 4.5);
            float innerWave = sin((d - radius) * 5.0) * 0.5 + 0.5;
            vec3 rCol = mix(uPrimary, uSecondary, mod(float(i), 2.0));
            col += rCol * ring * (1.4 + innerWave * 0.8);
          }
        }

        float alpha = clamp((0.28 + length(col) * 0.85) * fadeEdge, 0.0, 0.95);
        gl_FragColor = vec4(col + vec3(0.03, 0.01, 0.08), alpha);
      }
    `,
  });
}

/**
 * 5. Custom Dopamine Post-Processing ShaderPass
 * Adds dynamic radial chromatic aberration, vibrancy boost, tactile vignette,
 * and subtle cinematic micro-grain.
 */
export const DopaminePostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChromatic: { value: 0.0025 },
    uOverdrive: { value: 0 },
    uPulse: { value: 0 },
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
    uniform float uChromatic;
    uniform float uOverdrive;
    uniform float uPulse;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);

      // Radial prismatic chromatic aberration — blooms outward on bursts & warp!
      float ca = (uChromatic + uPulse * 0.0085 + uOverdrive * 0.0045) * (0.35 + dist * 1.6);
      vec2 dir = dist > 0.0001 ? normalize(center) : vec2(0.0);

      float r = texture2D(tDiffuse, vUv + dir * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * ca).b;
      vec3 col = vec3(r, g, b);

      // Rich saturation / vibrancy pop
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float sat = 1.12 + uOverdrive * 0.2 + uPulse * 0.12;
      col = mix(vec3(luma), col, sat);

      // Subtle prismatic rainbow edge sheen during Overdrive
      if (uOverdrive > 0.01) {
        vec3 prism = 0.5 + 0.5 * cos(6.28318 * (dist * 1.2 - uTime * 0.6 + vec3(0.0, 0.33, 0.67)));
        col += prism * pow(dist, 2.2) * uOverdrive * 0.22;
      }

      // Soft dreamy vignette
      float vig = smoothstep(0.95, 0.28, dist);
      col *= mix(0.68, 1.0, vig);

      // Ultra-fine organic sparkle grain
      float grain = (rand(vUv + fract(uTime * 0.37)) - 0.5) * 0.022;
      col += grain;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
