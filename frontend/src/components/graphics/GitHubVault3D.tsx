import { useEffect, useRef, useState } from 'react';
import { Lock, Move3d, ShieldCheck } from 'lucide-react';
import * as THREE from 'three';

import { createStudioScene } from '@/components/graphics/three-studio';
import { useAppStore } from '@/stores/app-store';

interface GitHubVault3DProps {
  heightClass?: string;
  caption?: string;
}

/**
 * Realistic 3D GitHub Security Vault & OAuth Prism model tailored for the Sign-In screen.
 * Combines an anodized octagonal GitHub shield chassis, refractive glass biometric lens,
 * glowing emerald JWT core, and counter-rotating security token rings.
 */
export function GitHubVault3D({
  heightClass = 'h-[360px]',
  caption = 'GitHub OAuth & JWT Session Vault',
}: GitHubVault3DProps) {
  const { theme } = useAppStore();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [hoveredPart, setHoveredPart] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isLight = theme === 'light';
    const studio = createStudioScene(container, isLight, [0, 0.2, 5.2]);
    if (!studio) {
      setWebglUnsupported(true);
      return;
    }

    const { renderer, scene, camera, trackGeom, trackMat, dispose } = studio;
    const vaultGroup = new THREE.Group();
    scene.add(vaultGroup);

    const interactiveMeshes: THREE.Mesh[] = [];

    // 1. Octagonal GitHub Shield Vault Medallion
    const shieldGeo = trackGeom(new THREE.CylinderGeometry(1.22, 1.22, 0.24, 8));
    const shieldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isLight ? 0xe0f2fe : 0x1e3a6e,
        metalness: 0.72,
        roughness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      }),
    );
    const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.rotation.x = Math.PI / 2;
    shieldMesh.userData = { partName: 'Encrypted GitHub Credential Vault' };
    vaultGroup.add(shieldMesh);
    interactiveMeshes.push(shieldMesh);

    // Outer beveled coral-rose bezel ring
    const bezelGeo = trackGeom(new THREE.TorusGeometry(1.26, 0.055, 18, 64));
    const bezelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0x4f46e5 : 0x38bdf8,
        metalness: 0.88,
        roughness: 0.18,
      }),
    );
    vaultGroup.add(new THREE.Mesh(bezelGeo, bezelMat));

    // 2. Central Refractive Glass Lens + Glowing Emerald Auth Core
    const lensGeo = trackGeom(new THREE.SphereGeometry(0.68, 36, 36));
    const lensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.05,
        roughness: 0.08,
        transmission: 0.8,
        thickness: 0.8,
        ior: 1.48,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.58,
      }),
    );
    const lensMesh = new THREE.Mesh(lensGeo, lensMat);
    lensMesh.position.z = 0.14;
    vaultGroup.add(lensMesh);

    const coreGeo = trackGeom(new THREE.OctahedronGeometry(0.36, 0));
    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        metalness: 0.6,
        roughness: 0.2,
        emissive: 0x059669,
        emissiveIntensity: 0.55,
      }),
    );
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.z = 0.14;
    coreMesh.userData = { partName: 'JWT + Argon2 Verified Token Core' };
    vaultGroup.add(coreMesh);
    interactiveMeshes.push(coreMesh);

    // 3. Git Branch Prongs docked on top of the Vault (Git tree emblem in 3D)
    const stemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0x4f46e5 : 0x7dd3fc,
        metalness: 0.85,
        roughness: 0.2,
      }),
    );
    const beadMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x10b981,
        metalness: 0.3,
        roughness: 0.15,
        clearcoat: 1.0,
      }),
    );

    const branchCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.35, -0.25, 0.2),
      new THREE.Vector3(0.05, 0.15, 0.34),
      new THREE.Vector3(0.38, 0.35, 0.2),
    );
    const branchTube = trackGeom(new THREE.TubeGeometry(branchCurve, 20, 0.032, 10, false));
    vaultGroup.add(new THREE.Mesh(branchTube, stemMat));

    const commitGeo = trackGeom(new THREE.SphereGeometry(0.09, 20, 20));
    [
      { pos: [-0.35, -0.25, 0.22] as const, label: 'Repository OAuth Scope' },
      { pos: [0.38, 0.35, 0.22] as const, label: 'Signed Branch Access' },
      { pos: [0, 0.48, 0.22] as const, label: 'Protected Workspace' },
    ].forEach((node) => {
      const m = new THREE.Mesh(commitGeo, beadMat);
      m.position.set(node.pos[0], node.pos[1], node.pos[2]);
      m.userData = { partName: node.label };
      vaultGroup.add(m);
      interactiveMeshes.push(m);
    });

    // 4. Two Counter-Rotating Security Rings
    const outerRingGeo = trackGeom(new THREE.TorusGeometry(1.78, 0.02, 16, 96));
    const outerRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0x9333ea : 0xc084fc,
        metalness: 0.84,
        roughness: 0.22,
      }),
    );
    const ringA = new THREE.Mesh(outerRingGeo, outerRingMat);
    ringA.rotation.x = Math.PI * 0.32;
    ringA.rotation.y = Math.PI * 0.18;
    vaultGroup.add(ringA);

    const ringB = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(2.04, 0.015, 16, 96)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: isLight ? 0x10b981 : 0x34d399,
          metalness: 0.8,
          roughness: 0.25,
        }),
      ),
    );
    ringB.rotation.x = -Math.PI * 0.28;
    ringB.rotation.z = Math.PI * 0.22;
    vaultGroup.add(ringB);

    // Drag-to-rotate + raycast hover
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let velY = 0.004;
    let velX = 0;

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onUp = () => {
      isDragging = false;
    };
    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        velY = (e.clientX - prevX) * 0.005;
        velX = (e.clientY - prevY) * 0.005;
        vaultGroup.rotation.y += velY;
        vaultGroup.rotation.x = Math.max(-0.9, Math.min(0.9, vaultGroup.rotation.x + velX));
        prevX = e.clientX;
        prevY = e.clientY;
        return;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      setHoveredPart(hits.length > 0 ? String(hits[0].object.userData.partName ?? '') : null);
    };

    container.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    container.addEventListener('pointermove', onMove);

    let frameId = 0;
    const startTimeMs = performance.now();
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = (performance.now() - startTimeMs) * 0.001;
      if (!isDragging) {
        vaultGroup.rotation.y = Math.sin(t * 0.45) * 0.42 + velY * 8;
        velY *= 0.94;
        vaultGroup.rotation.x *= 0.94;
      }
      coreMesh.rotation.y = t * 0.9;
      coreMesh.rotation.x = t * 0.5;
      ringA.rotation.z += 0.004;
      ringB.rotation.y -= 0.0035;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      container.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      container.removeEventListener('pointermove', onMove);
      dispose();
    };
  }, [theme]);

  return (
    <div className="relative overflow-hidden rounded-2xl glass-panel">
      <div className="flex items-center justify-between border-b border-subtle bg-elevated/45 px-4 py-2.5 text-xs backdrop-blur-md">
        <span className="inline-flex items-center gap-2 font-mono text-secondary">
          <Lock className="h-3.5 w-3.5 text-accent" />
          {caption}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-accent/25 bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent">
          <Move3d className="h-3 w-3" />
          GitHub Vault 3D
        </span>
      </div>

      {hoveredPart && (
        <div className="pointer-events-none absolute left-4 top-14 z-10 rounded-md border border-strong bg-surface/95 px-2.5 py-1 font-mono text-[11px] text-primary shadow-md">
          <span className="font-semibold text-signal">Verified</span> · {hoveredPart}
        </div>
      )}

      {webglUnsupported ? (
        <div className={`flex ${heightClass} items-center justify-center bg-elevated/35 p-6`}>
          <svg viewBox="0 0 240 160" className="h-40 w-60" fill="none">
            <polygon points="120,24 168,46 168,104 120,136 72,104 72,46" fill="rgba(56,189,248,0.12)" stroke="#38BDF8" strokeWidth="2" />
            <circle cx="120" cy="80" r="22" fill="#A855F7" fillOpacity="0.18" stroke="#A855F7" strokeWidth="2" />
            <path d="M112 80 L118 86 L130 72" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      ) : (
        <div
          ref={containerRef}
          className={`w-full ${heightClass} cursor-grab active:cursor-grabbing bg-[radial-gradient(circle_at_50%_45%,rgba(56,189,248,0.16),rgba(168,85,247,0.08)_50%,transparent_72%)]`}
        />
      )}

      <div className="flex items-center justify-between border-t border-subtle bg-elevated/40 px-4 py-2 font-mono text-[11px] text-secondary backdrop-blur-md">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-signal" />
          Fernet Token Vault · Argon2id
        </span>
        <span className="text-muted">Drag to inspect</span>
      </div>
    </div>
  );
}
