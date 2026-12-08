import * as THREE from 'three';

/**
 * Generates a vibrant, studio-lit iridescent environment map procedurally using PMREMGenerator.
 * Gives glossy candy, chrome, liquid, and crystal materials lush colorful specular reflections
 * without depending on any external HDRI files.
 */
export function createNeonStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#090314');

  // High-intensity neon studio softboxes surrounding the center
  const panels: Array<{ color: string; pos: [number, number, number]; rot: [number, number, number]; size: [number, number] }> = [
    { color: '#ff2a9d', pos: [0, 8, -8], rot: [Math.PI * 0.25, 0, 0], size: [18, 6] },
    { color: '#00f5ff', pos: [-9, 4, 4], rot: [0, Math.PI * 0.45, 0], size: [14, 7] },
    { color: '#ffd166', pos: [9, 5, 5], rot: [0, -Math.PI * 0.45, 0], size: [14, 7] },
    { color: '#a855f7', pos: [0, -8, 2], rot: [-Math.PI * 0.45, 0, 0], size: [18, 10] },
    { color: '#ffffff', pos: [0, 10, 4], rot: [Math.PI * 0.5, 0, 0], size: [12, 3] },
    { color: '#00ffaa', pos: [-6, -5, -7], rot: [-Math.PI * 0.2, Math.PI * 0.25, 0], size: [10, 5] },
    { color: '#ff5e3a', pos: [7, -4, -6], rot: [-Math.PI * 0.2, -Math.PI * 0.25, 0], size: [10, 5] },
  ];

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  panels.forEach((p) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(1.65),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.position.set(...p.pos);
    mesh.rotation.set(...p.rot);
    mesh.scale.set(p.size[0], p.size[1], 1);
    envScene.add(mesh);
  });

  // Glowing neon light rings inside the studio for razor-sharp chrome highlights
  const ringGeo = new THREE.TorusGeometry(9.5, 0.22, 12, 64);
  const ring1 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4fd8').multiplyScalar(1.75) }));
  ring1.rotation.x = Math.PI * 0.35;
  envScene.add(ring1);

  const ring2 = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#38f9ff').multiplyScalar(1.75) }));
  ring2.rotation.y = Math.PI * 0.4;
  ring2.rotation.x = -Math.PI * 0.25;
  envScene.add(ring2);

  const envRT = pmrem.fromScene(envScene, 0.035);

  // Clean up temporary geometries/materials
  planeGeo.dispose();
  ringGeo.dispose();
  pmrem.dispose();

  return envRT.texture;
}

/** Soft radial bloom orb sprite texture for particles & fireflies */
export function createGlowSpriteTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.2, 'rgba(255, 245, 255, 0.85)');
  grad.addColorStop(0.45, 'rgba(255, 210, 255, 0.32)');
  grad.addColorStop(0.75, 'rgba(200, 150, 255, 0.06)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** 4-point star sparkle sprite texture */
export function createStarSpriteTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  // Soft core glow
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.65);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,240,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Sharp star rays
  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(i * (Math.PI / 2));
    const rayGrad = ctx.createLinearGradient(-half, 0, half, 0);
    rayGrad.addColorStop(0, 'rgba(255,255,255,0)');
    rayGrad.addColorStop(0.42, 'rgba(255,255,255,0.65)');
    rayGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
    rayGrad.addColorStop(0.58, 'rgba(255,255,255,0.65)');
    rayGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, half * 0.94, size * 0.042, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
