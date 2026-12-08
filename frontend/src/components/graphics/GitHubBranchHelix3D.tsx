import { useEffect, useRef, useState } from 'react';
import { GitBranch, GitMerge, Move3d } from 'lucide-react';
import * as THREE from 'three';

import { createStudioScene } from '@/components/graphics/three-studio';
import { useAppStore } from '@/stores/app-store';

interface GitHubBranchHelix3DProps {
  heightClass?: string;
  caption?: string;
}

/**
 * Realistic 3D GitHub Branch & Commit Pipeline model tailored for the Register / Workspace Creation screen.
 * Shows a brushed-metal `main` trunk, curved `feature` and `rag` branches, glowing commit orbs,
 * an emerald Pull Request merge node, and floating glass AST cubes.
 */
export function GitHubBranchHelix3D({
  heightClass = 'h-[360px]',
  caption = 'GitHub Branch, Commit & PR Merge Pipeline',
}: GitHubBranchHelix3DProps) {
  const { theme } = useAppStore();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [hoveredCommit, setHoveredCommit] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isLight = theme === 'light';
    const studio = createStudioScene(container, isLight, [0, 0.2, 5.4]);
    if (!studio) {
      setWebglUnsupported(true);
      return;
    }

    const { renderer, scene, camera, trackGeom, trackMat, dispose } = studio;
    const treeGroup = new THREE.Group();
    treeGroup.rotation.z = -0.18;
    scene.add(treeGroup);

    const interactiveMeshes: THREE.Mesh[] = [];

    // 1. Main Trunk Curve (`main` branch)
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.35, -1.6, 0),
      new THREE.Vector3(-0.35, -0.5, 0.15),
      new THREE.Vector3(-0.35, 0.55, 0.1),
      new THREE.Vector3(-0.35, 1.65, 0),
    ]);
    const mainTubeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0x4f46e5 : 0x38bdf8,
        metalness: 0.78,
        roughness: 0.2,
      }),
    );
    treeGroup.add(new THREE.Mesh(trackGeom(new THREE.TubeGeometry(mainCurve, 32, 0.055, 12, false)), mainTubeMat));

    // 2. Feature Branch Curve splitting and merging back via PR
    const featureCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.35, -1.1, 0.08),
      new THREE.Vector3(0.45, -0.45, 0.55),
      new THREE.Vector3(0.72, 0.25, 0.2),
      new THREE.Vector3(0.35, 0.9, -0.3),
      new THREE.Vector3(-0.35, 1.25, 0.05),
    ]);
    const featureTubeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0x10b981 : 0x34d399,
        metalness: 0.72,
        roughness: 0.24,
      }),
    );
    treeGroup.add(
      new THREE.Mesh(trackGeom(new THREE.TubeGeometry(featureCurve, 36, 0.038, 10, false)), featureTubeMat),
    );

    // 3. Secondary AI Indexing Branch
    const aiCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.35, -0.5, 0.15),
      new THREE.Vector3(-1.05, 0.05, -0.35),
      new THREE.Vector3(-0.95, 0.75, 0.35),
      new THREE.Vector3(-0.35, 1.25, 0.05),
    ]);
    const aiTubeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0xf59e0b : 0xfbbf24,
        metalness: 0.72,
        roughness: 0.25,
      }),
    );
    treeGroup.add(new THREE.Mesh(trackGeom(new THREE.TubeGeometry(aiCurve, 32, 0.032, 10, false)), aiTubeMat));

    // 4. Glossy PBR Commit Nodes along branches
    const commitGeo = trackGeom(new THREE.SphereGeometry(0.135, 24, 24));
    const commitSpecs = [
      { pos: [-0.35, -1.1, 0.08] as const, color: 0x38bdf8, label: 'Initial Repository Connect' },
      { pos: [-0.35, -0.1, 0.14] as const, color: 0x38bdf8, label: 'main · Tree-sitter AST Sync' },
      { pos: [0.68, 0.22, 0.22] as const, color: 0x34d399, label: 'feature/rag · Hybrid Retrieval' },
      { pos: [0.38, 0.86, -0.26] as const, color: 0x34d399, label: 'feature/rag · Citation Gate' },
      { pos: [-1.02, 0.12, -0.3] as const, color: 0xc084fc, label: 'ml/risk · Churn Scoring' },
      { pos: [-0.35, 1.25, 0.05] as const, color: 0x34d399, label: 'Pull Request Merged -> HEAD' },
    ];

    commitSpecs.forEach((c) => {
      const mat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: c.color,
          metalness: 0.3,
          roughness: 0.16,
          clearcoat: 1.0,
          emissive: c.color,
          emissiveIntensity: 0.18,
        }),
      );
      const mesh = new THREE.Mesh(commitGeo, mat);
      mesh.position.set(c.pos[0], c.pos[1], c.pos[2]);
      mesh.userData = { commitLabel: c.label };
      treeGroup.add(mesh);
      interactiveMeshes.push(mesh);
    });

    // 5. Floating Glass AST Code Cubes orbiting the Git tree
    const cubeGeo = trackGeom(new THREE.BoxGeometry(0.24, 0.24, 0.24));
    const cubeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isLight ? 0xe0f2fe : 0x7dd3fc,
        metalness: 0.1,
        roughness: 0.1,
        transmission: 0.76,
        thickness: 0.5,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.65,
      }),
    );
    const orbitCubes: THREE.Mesh[] = [];
    [
      [1.28, -0.65, -0.2],
      [-1.35, 0.95, 0.2],
      [1.1, 1.15, 0.35],
    ].forEach((pos) => {
      const cube = new THREE.Mesh(cubeGeo, cubeMat);
      cube.position.set(pos[0], pos[1], pos[2]);
      treeGroup.add(cube);
      orbitCubes.push(cube);
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let rotVelY = 0.004;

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
        rotVelY = (e.clientX - prevX) * 0.005;
        treeGroup.rotation.y += rotVelY;
        treeGroup.rotation.x = Math.max(
          -0.65,
          Math.min(0.65, treeGroup.rotation.x + (e.clientY - prevY) * 0.004),
        );
        prevX = e.clientX;
        prevY = e.clientY;
        return;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      setHoveredCommit(hits.length > 0 ? String(hits[0].object.userData.commitLabel ?? '') : null);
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
        treeGroup.rotation.y += rotVelY;
        rotVelY += (0.0038 - rotVelY) * 0.04;
        treeGroup.rotation.x *= 0.96;
      }
      orbitCubes.forEach((cube, i) => {
        cube.rotation.x = t * 0.45 + i;
        cube.rotation.y = t * 0.6 + i;
      });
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
          <GitBranch className="h-3.5 w-3.5 text-accent" />
          {caption}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-accent/25 bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent">
          <Move3d className="h-3 w-3" />
          Git Branch 3D
        </span>
      </div>

      {hoveredCommit && (
        <div className="pointer-events-none absolute left-4 top-14 z-10 rounded-md border border-strong bg-surface/95 px-2.5 py-1 font-mono text-[11px] text-primary shadow-md">
          <span className="font-semibold text-accent">commit</span> · {hoveredCommit}
        </div>
      )}

      {webglUnsupported ? (
        <div className={`flex ${heightClass} items-center justify-center bg-elevated/35 p-6`}>
          <svg viewBox="0 0 240 160" className="h-40 w-60" fill="none">
            <line x1="88" y1="26" x2="88" y2="134" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
            <path d="M88 106 C135 95, 148 70, 88 46" stroke="#A855F7" strokeWidth="2.5" fill="none" />
            <circle cx="88" cy="106" r="6" fill="#38BDF8" />
            <circle cx="122" cy="76" r="6" fill="#A855F7" />
            <circle cx="88" cy="46" r="7" fill="#34D399" />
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
          <GitMerge className="h-3.5 w-3.5 text-signal" />
          main · feature · PR merge
        </span>
        <span className="text-muted">Drag to orbit</span>
      </div>
    </div>
  );
}
