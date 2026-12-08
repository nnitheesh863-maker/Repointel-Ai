import { useEffect, useRef, useState } from 'react';
import { Box, GitBranch, Layers, Maximize2, Minimize2, Move3d } from 'lucide-react';
import * as THREE from 'three';

import {
  createGitHubCardTexture,
  createGitHubMarkTexture,
  createStudioScene,
} from '@/components/graphics/three-studio';
import { useAppStore } from '@/stores/app-store';

export interface GraphNode3D {
  id: string;
  label: string;
  layer: string;
  in_degree?: number;
  out_degree?: number;
}

export interface GraphEdge3D {
  source_file_path: string;
  target_file_path?: string | null;
}

interface RepoTopologySphere3DProps {
  nodes?: GraphNode3D[];
  edges?: GraphEdge3D[];
  heightClass?: string;
  caption?: string;
}

const LAYER_COLORS_LIGHT: Record<string, number> = {
  api: 0x0284c7,
  services: 0x10b981,
  ai_ml: 0x9333ea,
  data: 0x4f46e5,
  frontend: 0xec4899,
  tests: 0x64748b,
  config_docs: 0x94a3b8,
};

const LAYER_COLORS_DARK: Record<string, number> = {
  api: 0x38bdf8,
  services: 0x34d399,
  ai_ml: 0xc084fc,
  data: 0x818cf8,
  frontend: 0xf472b6,
  tests: 0x94a3b8,
  config_docs: 0xe0f2fe,
};

/**
 * Realistic animated 3D GitHub Repository & Dependency Constellation.
 * Renders a spinning 3D GitHub Octocat medallion core inside frosted refractive glass,
 * orbiting live-textured GitHub UI cards (Commits, PRs, AST), curved dependency tubes
 * with traveling signal packets, interactive drag-to-orbit, hover tooltips, and fullscreen expand.
 */
export function RepoTopologySphere3D({
  nodes = [],
  edges = [],
  heightClass = 'h-[420px]',
  caption = 'GitHub Repository · 3D Animated Constellation',
}: RepoTopologySphere3DProps) {
  const { theme } = useAppStore();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<{ label: string; layer: string } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isLight = theme === 'light';
    const studio = createStudioScene(container, isLight, [0, 0.35, 5.75]);
    if (!studio) {
      setWebglUnsupported(true);
      return;
    }

    const { renderer, scene, camera, trackGeom, trackMat, trackTex, dispose } = studio;
    const layerPalette = isLight ? LAYER_COLORS_LIGHT : LAYER_COLORS_DARK;
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Central 3D GitHub Octocat Emblem Medallion spinning inside glass shell
    const ghTex = trackTex(createGitHubMarkTexture(isLight));
    const rimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0x0284c7 : 0x38bdf8,
        metalness: 0.85,
        roughness: 0.2,
      }),
    );
    const faceMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: ghTex,
        metalness: 0.2,
        roughness: 0.18,
        clearcoat: 1.0,
      }),
    );
    const medallion = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.72, 0.72, 0.14, 48)), [
      rimMat,
      faceMat,
      faceMat,
    ]);
    medallion.rotation.x = Math.PI / 2;
    medallion.castShadow = true;
    rootGroup.add(medallion);

    // Inner geodesic wireframe cage
    const cage = new THREE.Mesh(
      trackGeom(new THREE.IcosahedronGeometry(0.95, 1)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: isLight ? 0x7dd3fc : 0xbae6fd,
          metalness: 0.9,
          roughness: 0.2,
          wireframe: true,
          transparent: true,
          opacity: 0.38,
        }),
      ),
    );
    rootGroup.add(cage);

    // 2. Translucent Frosted Glass GitHub Outer Sphere
    const glassShell = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(1.18, 48, 48)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: isLight ? 0xe0f2fe : 0x1e3a6e,
          metalness: 0.05,
          roughness: 0.1,
          transmission: 0.74,
          thickness: 0.85,
          ior: 1.45,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: isLight ? 0.44 : 0.42,
        }),
      ),
    );
    rootGroup.add(glassShell);

    // 3. Fibonacci lattice micro-beads
    const phi = Math.PI * (3 - Math.sqrt(5));
    const dotCount = 180;
    const dotPositions = new Float32Array(dotCount * 3);
    for (let i = 0; i < dotCount; i++) {
      const y = 1 - (i / (dotCount - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = phi * i;
      const r = 1.56;
      dotPositions[i * 3] = Math.cos(theta) * radiusAtY * r;
      dotPositions[i * 3 + 1] = y * r;
      dotPositions[i * 3 + 2] = Math.sin(theta) * radiusAtY * r;
    }
    const dotGeom = trackGeom(new THREE.BufferGeometry());
    dotGeom.setAttribute('position', new THREE.BufferAttribute(dotPositions, 3));
    const dotMat = trackMat(
      new THREE.PointsMaterial({
        color: isLight ? 0x38bdf8 : 0xbae6fd,
        size: 0.032,
        transparent: true,
        opacity: isLight ? 0.55 : 0.65,
      }),
    );
    rootGroup.add(new THREE.Points(dotGeom, dotMat));

    // 4. Dual Gimbal Rings
    const ring1 = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(2.14, 0.018, 16, 110)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: isLight ? 0x0284c7 : 0x38bdf8,
          metalness: 0.85,
          roughness: 0.22,
        }),
      ),
    );
    ring1.rotation.x = Math.PI * 0.36;
    ring1.rotation.y = Math.PI * 0.12;
    rootGroup.add(ring1);

    const ring2 = new THREE.Mesh(
      trackGeom(new THREE.TorusGeometry(2.42, 0.013, 16, 110)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: isLight ? 0x9333ea : 0xc084fc,
          metalness: 0.82,
          roughness: 0.24,
        }),
      ),
    );
    ring2.rotation.x = -Math.PI * 0.28;
    ring2.rotation.z = Math.PI * 0.18;
    rootGroup.add(ring2);

    // 5. Three Orbiting 3D GitHub Image Cards (Commit Graph, PR Check, AST Code)
    const cardGeom = trackGeom(new THREE.BoxGeometry(0.86, 0.5, 0.032));
    const cardSideMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0xbae6fd : 0x26447a,
        metalness: 0.6,
        roughness: 0.25,
      }),
    );
    const orbitCards: Array<{ mesh: THREE.Mesh; radius: number; speed: number; offset: number; yAmp: number }> = [];
    const cardDefs = [
      { tag: 'GITHUB COMMITS', title: '36 Synced', metric: '+1,240 / -318 churn', color: '#38BDF8', r: 2.46, s: 0.36, o: 0, yAmp: 0.45 },
      { tag: 'PULL REQUESTS', title: 'PR Diff Check', metric: 'Tests & Blast Radius', color: '#34D399', r: 2.52, s: 0.36, o: 2.1, yAmp: -0.4 },
      { tag: 'HYBRID RAG', title: 'Citation Gate', metric: 'file.py:L14-L42', color: '#A855F7', r: 2.42, s: 0.36, o: 4.2, yAmp: 0.32 },
    ];
    cardDefs.forEach((cd) => {
      const tex = trackTex(createGitHubCardTexture(cd.tag, cd.title, cd.metric, cd.color, isLight));
      const frontBack = trackMat(
        new THREE.MeshPhysicalMaterial({
          map: tex,
          roughness: 0.2,
          clearcoat: 0.9,
        }),
      );
      const cardMesh = new THREE.Mesh(cardGeom, [
        cardSideMat,
        cardSideMat,
        cardSideMat,
        cardSideMat,
        frontBack,
        frontBack,
      ]);
      scene.add(cardMesh);
      orbitCards.push({ mesh: cardMesh, radius: cd.r, speed: cd.s, offset: cd.o, yAmp: cd.yAmp });
    });

    // 6. Glossy Repository File Nodes + Curved Dependency Tubes + Animated Data Pulses
    const nodePositions = new Map<string, THREE.Vector3>();
    const activeNodes =
      nodes.length > 0
        ? nodes.slice(0, 32)
        : [
            { id: 'github/main.py', label: 'main.py', layer: 'api' },
            { id: 'github/agents/graph.py', label: 'graph.py', layer: 'ai_ml' },
            { id: 'github/rag/hybrid_retriever.py', label: 'hybrid_retriever.py', layer: 'ai_ml' },
            { id: 'github/ingestion/pipeline.py', label: 'pipeline.py', layer: 'services' },
            { id: 'github/ml/risk_model.py', label: 'risk_model.py', layer: 'ai_ml' },
            { id: 'github/db/mongo.py', label: 'mongo.py', layer: 'data' },
            { id: 'frontend/src/App.tsx', label: 'App.tsx', layer: 'frontend' },
            { id: 'tests/test_pipeline.py', label: 'test_pipeline.py', layer: 'tests' },
          ];

    const sphereGeo = trackGeom(new THREE.SphereGeometry(0.088, 24, 24));
    const interactiveMeshes: THREE.Mesh[] = [];

    activeNodes.forEach((n, idx) => {
      const y = 1 - ((idx + 0.5) / activeNodes.length) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = phi * (idx * 7 + 3);
      const radius = 1.76 + (idx % 3) * 0.11;
      const pos = new THREE.Vector3(
        Math.cos(theta) * rad * radius,
        y * radius,
        Math.sin(theta) * rad * radius,
      );
      nodePositions.set(n.id, pos);
      const color = layerPalette[n.layer] ?? layerPalette.api;
      const mat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color,
          metalness: 0.28,
          roughness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.1,
          emissive: color,
          emissiveIntensity: 0.18,
        }),
      );
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.copy(pos);
      mesh.castShadow = true;
      mesh.userData = { nodeLabel: n.id, nodeLayer: n.layer };
      rootGroup.add(mesh);
      interactiveMeshes.push(mesh);
    });

    const edgePairs: Array<[THREE.Vector3, THREE.Vector3]> = [];
    if (edges.length > 0) {
      edges.slice(0, 28).forEach((e) => {
        const a = nodePositions.get(e.source_file_path);
        const b = e.target_file_path ? nodePositions.get(e.target_file_path) : undefined;
        if (a && b && a.distanceTo(b) > 0.05) {
          edgePairs.push([a, b]);
        }
      });
    } else {
      const vecs = Array.from(nodePositions.values());
      for (let i = 0; i < vecs.length; i++) {
        edgePairs.push([vecs[i], vecs[(i + 1) % vecs.length]]);
        edgePairs.push([vecs[i], vecs[(i + 3) % vecs.length]]);
      }
    }

    const tubeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isLight ? 0x0284c7 : 0x7dd3fc,
        metalness: 0.55,
        roughness: 0.25,
        transparent: true,
        opacity: isLight ? 0.55 : 0.5,
      }),
    );

    const curves: THREE.QuadraticBezierCurve3[] = [];
    edgePairs.forEach(([a, b]) => {
      const mid = a.clone().add(b).multiplyScalar(0.5).normalize().multiplyScalar(1.96);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      curves.push(curve);
      rootGroup.add(new THREE.Mesh(trackGeom(new THREE.TubeGeometry(curve, 18, 0.011, 6, false)), tubeMat));
    });

    // Traveling glowing signal pulse spheres moving along the dependency curves
    const pulseGeo = trackGeom(new THREE.SphereGeometry(0.038, 12, 12));
    const pulseMatViolet = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xa855f7 }),
    );
    const pulseMatCyan = trackMat(
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    const pulses: Array<{ mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; speed: number; phase: number }> = [];
    curves.slice(0, 12).forEach((curve, i) => {
      const mesh = new THREE.Mesh(pulseGeo, i % 2 === 0 ? pulseMatViolet : pulseMatCyan);
      rootGroup.add(mesh);
      pulses.push({ mesh, curve, speed: 0.35 + (i % 3) * 0.12, phase: i * 0.23 });
    });

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let rotVelX = 0;
    let rotVelY = 0.0028;
    let highlightedMesh: THREE.Mesh | null = null;

    const onPointerDown = (ev: PointerEvent) => {
      isDragging = true;
      prevX = ev.clientX;
      prevY = ev.clientY;
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onPointerMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        rotVelY = (ev.clientX - prevX) * 0.0045;
        rotVelX = (ev.clientY - prevY) * 0.0045;
        rootGroup.rotation.y += rotVelY;
        rootGroup.rotation.x = Math.max(-1.1, Math.min(1.1, rootGroup.rotation.x + rotVelX));
        prevX = ev.clientX;
        prevY = ev.clientY;
        return;
      }

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      const nextMesh = hits.length > 0 ? (hits[0].object as THREE.Mesh) : null;
      if (highlightedMesh && highlightedMesh !== nextMesh) {
        highlightedMesh.scale.setScalar(1);
      }
      highlightedMesh = nextMesh;
      if (nextMesh) {
        nextMesh.scale.setScalar(1.45);
        setHoveredNode({
          label: String(nextMesh.userData.nodeLabel ?? ''),
          layer: String(nextMesh.userData.nodeLayer ?? ''),
        });
      } else {
        setHoveredNode(null);
      }
    };
    const onPointerLeave = () => {
      isDragging = false;
      if (highlightedMesh) {
        highlightedMesh.scale.setScalar(1);
        highlightedMesh = null;
      }
      setHoveredNode(null);
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    let frameId = 0;
    const startTimeMs = performance.now();
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const elapsed = (performance.now() - startTimeMs) * 0.001;
      if (!isDragging) {
        rootGroup.rotation.y += rotVelY;
        rootGroup.rotation.x += rotVelX;
        rotVelY += (0.0026 - rotVelY) * 0.04;
        rotVelX *= 0.92;
      }
      medallion.rotation.z = elapsed * 0.55;
      cage.rotation.x = elapsed * 0.22;
      ring1.rotation.z += 0.003;
      ring2.rotation.y -= 0.0025;

      // Orbit the 3D GitHub cards smoothly around the sphere
      orbitCards.forEach((c) => {
        const angle = elapsed * c.speed + c.offset;
        c.mesh.position.set(
          Math.cos(angle) * c.radius,
          Math.sin(angle * 1.4) * c.yAmp,
          Math.sin(angle) * c.radius * 0.72,
        );
        c.mesh.lookAt(camera.position);
      });

      // Animate data pulses traveling along dependency curves
      pulses.forEach((p) => {
        const u = (elapsed * p.speed + p.phase) % 1;
        p.mesh.position.copy(p.curve.getPointAt(u));
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      dispose();
    };
  }, [nodes, edges, theme, isFullscreen]);

  const wrapperClass = isFullscreen
    ? 'fixed inset-0 z-50 flex flex-col glass-panel'
    : 'relative overflow-hidden rounded-2xl glass-panel';

  const stageHeightClass = isFullscreen ? 'flex-1 h-full min-h-0' : heightClass;

  return (
    <div className={wrapperClass}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle bg-elevated/45 px-4 py-2.5 text-xs backdrop-blur-md">
        <span className="inline-flex items-center gap-2 font-mono text-secondary">
          <GitBranch className="h-3.5 w-3.5 text-accent" />
          {caption}
        </span>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1 font-mono text-[10px] text-muted sm:inline-flex">
            <Move3d className="h-3 w-3" />
            Drag to orbit · Hover nodes
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-accent/25 bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent">
            <Box className="h-3 w-3" />
            GitHub 3D
          </span>
          <button
            type="button"
            aria-label={isFullscreen ? 'Exit full screen' : 'Expand 3D full screen'}
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="rounded-md border border-subtle bg-surface p-1 text-secondary transition-colors hover:border-accent/50 hover:text-accent"
            title={isFullscreen ? 'Exit full screen (ESC)' : 'View full screen'}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {hoveredNode && (
        <div className="pointer-events-none absolute left-4 top-14 z-10 rounded-md border border-strong bg-surface/95 px-2.5 py-1 font-mono text-[11px] text-primary shadow-md backdrop-blur-sm">
          <span className="font-semibold text-accent">{hoveredNode.layer}</span> · {hoveredNode.label}
        </div>
      )}

      {webglUnsupported ? (
        <div className={`flex ${stageHeightClass} items-center justify-center bg-elevated/35 p-6 text-center backdrop-blur-md`}>
          <svg viewBox="0 0 280 180" className="h-44 w-72 text-accent" fill="none">
            <defs>
              <radialGradient id="sphere-core-grad" cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#E0F2FE" />
                <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#A855F7" stopOpacity="0.9" />
              </radialGradient>
            </defs>
            <circle cx="140" cy="90" r="62" stroke="currentColor" strokeOpacity="0.32" strokeDasharray="4 4" />
            <ellipse cx="140" cy="90" rx="92" ry="32" stroke="#38BDF8" strokeOpacity="0.5" transform="rotate(-18 140 90)" />
            <ellipse cx="140" cy="90" rx="84" ry="26" stroke="#C084FC" strokeOpacity="0.45" transform="rotate(22 140 90)" />
            <circle cx="140" cy="90" r="24" fill="url(#sphere-core-grad)" />
            <circle cx="88" cy="68" r="5" fill="#34D399" />
            <circle cx="192" cy="108" r="5" fill="#38BDF8" />
            <circle cx="162" cy="50" r="4.5" fill="#C084FC" />
          </svg>
        </div>
      ) : (
        <div
          ref={containerRef}
          className={`w-full ${stageHeightClass} cursor-grab active:cursor-grabbing bg-[radial-gradient(circle_at_50%_45%,rgba(56,189,248,0.2),rgba(168,85,247,0.12)_45%,rgba(15,29,56,0.14)_75%)]`}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle bg-elevated/40 px-4 py-2 font-mono text-[11px] text-secondary backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#38bdf8]" /> API
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#34d399]" /> Services
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#c084fc]" /> AI/RAG
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#818cf8]" /> Data
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#f472b6]" /> Frontend
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-muted">
          <Layers className="h-3 w-3" />
          {nodes.length || 8} nodes
        </span>
      </div>
    </div>
  );
}
