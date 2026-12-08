import * as THREE from 'three';

export interface StudioSceneContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  trackGeom: <T extends THREE.BufferGeometry>(geom: T) => T;
  trackMat: <T extends THREE.Material>(mat: T) => T;
  trackTex: <T extends THREE.Texture>(tex: T) => T;
  dispose: () => void;
}

function createStudioEnvTexture(isLight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    if (isLight) {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, '#e0f2fe');
      grad.addColorStop(0.75, '#eef2ff');
      grad.addColorStop(1, '#dbeafe');
    } else {
      grad.addColorStop(0, '#e0f2fe');
      grad.addColorStop(0.4, '#3b2b7a');
      grad.addColorStop(0.75, '#19315e');
      grad.addColorStop(1, '#0b152b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(72, 26, 46, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(125,211,252,0.85)';
    ctx.beginPath();
    ctx.ellipse(196, 36, 36, 12, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a high-resolution GitHub Octocat silhouette medallion texture for 3D discs/shields.
 */
export function createGitHubMarkTexture(isLight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Soft metallic rose-porcelain backdrop
    const bgGrad = ctx.createRadialGradient(210, 190, 30, 256, 256, 256);
    if (isLight) {
      bgGrad.addColorStop(0, '#ffffff');
      bgGrad.addColorStop(0.6, '#eff6ff');
      bgGrad.addColorStop(1, '#c7d2fe');
    } else {
      bgGrad.addColorStop(0, '#38bdf8');
      bgGrad.addColorStop(0.55, '#3730a3');
      bgGrad.addColorStop(1, '#0f1d38');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle concentric ring accent
    ctx.strokeStyle = isLight ? 'rgba(79,70,229,0.4)' : 'rgba(125,211,252,0.55)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(256, 256, 226, 0, Math.PI * 2);
    ctx.stroke();

    // Draw scaled Octocat-inspired GitHub emblem centered in 512x512
    ctx.save();
    ctx.translate(106, 108);
    ctx.scale(12.5, 12.5);
    const octo = new Path2D(
      'M12 0.5C5.37 0.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.21.08 1.85 1.24 1.85 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.82 1.1.82 2.22v3.29c0 .32.22.7.83.58C20.56 22.3 24 17.8 24 12.5 24 5.87 18.63 0.5 12 0.5z',
    );
    ctx.fillStyle = isLight ? '#4f46e5' : '#f8fbff';
    ctx.fill(octo);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a crisp floating 3D GitHub intelligence UI card texture (Commits, PR, AST).
 */
export function createGitHubCardTexture(
  tag: string,
  title: string,
  metric: string,
  accentHex: string,
  isLight: boolean,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = isLight ? '#ffffff' : '#1b1215';
    ctx.fillRect(0, 0, 512, 300);

    // Top accent bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 512, 16);

    // Border
    ctx.strokeStyle = isLight ? '#f6d5da' : '#4f333d';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 294);

    // Badge pill
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(28, 42, 180, 38);
    ctx.globalAlpha = 1;

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 20px monospace';
    ctx.fillText(tag, 42, 68);

    // Card title
    ctx.fillStyle = isLight ? '#1f1619' : '#fff1f2';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(title, 28, 138);

    // Metric highlight
    ctx.fillStyle = isLight ? '#5c474e' : '#d4b6be';
    ctx.font = '24px monospace';
    ctx.fillText(metric, 28, 192);

    // Decorative mini activity bars
    const bars = [0.45, 0.72, 0.95, 0.6, 0.85, 0.55, 0.9];
    bars.forEach((h, i) => {
      ctx.fillStyle = i % 2 === 0 ? accentHex : '#10b981';
      ctx.globalAlpha = 0.78;
      ctx.fillRect(28 + i * 32, 265 - h * 46, 20, h * 46);
    });
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Initializes a WebGL renderer with ACES Filmic tone mapping, soft shadows,
 * procedural studio reflections, and 3-point lighting tailored to light/dark mode.
 */
export function createStudioScene(
  container: HTMLElement,
  isLight: boolean,
  cameraPosition: [number, number, number] = [0, 0.35, 5.5],
): StudioSceneContext | null {
  if (typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom')) {
    return null;
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  const width = container.clientWidth || 540;
  const height = container.clientHeight || 360;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isLight ? 1.15 : 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studioTex = createStudioEnvTexture(isLight);
  const envRT = pmrem.fromEquirectangular(studioTex);
  scene.environment = envRT.texture;

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
  camera.position.set(...cameraPosition);

  const hemiLight = new THREE.HemisphereLight(
    isLight ? 0xffffff : 0xe0f2fe,
    isLight ? 0xc7d2fe : 0x172554,
    isLight ? 1.15 : 1.0,
  );
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, isLight ? 2.3 : 2.1);
  keyLight.position.set(4.5, 6.0, 5.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(512, 512);
  scene.add(keyLight);

  const coralRim = new THREE.PointLight(0xa855f7, 11, 14);
  coralRim.position.set(-4.2, -1.8, 3.2);
  scene.add(coralRim);

  const mintFill = new THREE.PointLight(0x38bdf8, 8, 14);
  mintFill.position.set(3.5, -2.5, -3.5);
  scene.add(mintFill);

  const geoms: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const onResize = () => {
    const w = container.clientWidth || 540;
    const h = container.clientHeight || 360;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  return {
    renderer,
    scene,
    camera,
    trackGeom: <T extends THREE.BufferGeometry>(geom: T): T => {
      geoms.push(geom);
      return geom;
    },
    trackMat: <T extends THREE.Material>(mat: T): T => {
      mats.push(mat);
      return mat;
    },
    trackTex: <T extends THREE.Texture>(tex: T): T => {
      texs.push(tex);
      return tex;
    },
    dispose: () => {
      window.removeEventListener('resize', onResize);
      geoms.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((tx) => tx.dispose());
      studioTex.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
