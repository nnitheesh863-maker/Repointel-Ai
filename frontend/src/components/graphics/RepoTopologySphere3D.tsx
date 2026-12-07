import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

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

const LAYER_COLORS: Record<string, number> = {
  api: 0x3b82f6,
  services: 0x10b981,
  ai_ml: 0xa855f7,
  data: 0xf59e0b,
  frontend: 0x06b6d4,
  tests: 0x64748b,
  config_docs: 0x94a3b8,
};

export function RepoTopologySphere3D({
  nodes = [],
  edges = [],
  heightClass = 'h-[380px]',
  caption = 'Interactive 3D AST & Dependency Topology',
}: RepoTopologySphere3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom')) {
      setWebglUnsupported(true);
      return;
    }

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglUnsupported(true);
      return;
    }

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 380;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 5.4);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Fibonacci dot-sphere lattice (inspired by orbit-card)
    const dotCount = 260;
    const dotPositions = new Float32Array(dotCount * 3);
    const phi = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < dotCount; i++) {
      const y = 1 - (i / (dotCount - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = phi * i;
      const r = 1.68;
      dotPositions[i * 3] = Math.cos(theta) * radiusAtY * r;
      dotPositions[i * 3 + 1] = y * r;
      dotPositions[i * 3 + 2] = Math.sin(theta) * radiusAtY * r;
    }
    const dotGeom = new THREE.BufferGeometry();
    dotGeom.setAttribute('position', new THREE.BufferAttribute(dotPositions, 3));
    const dotMat = new THREE.PointsMaterial({
      color: 0x3b82f6,
      size: 0.036,
      transparent: true,
      opacity: 0.65,
    });
    const dotCloud = new THREE.Points(dotGeom, dotMat);
    rootGroup.add(dotCloud);

    // 2. Orbital telemetry rings
    const ringGeom = new THREE.TorusGeometry(2.15, 0.008, 12, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.35,
    });
    const ring1 = new THREE.Mesh(ringGeom, ringMat);
    ring1.rotation.x = Math.PI * 0.36;
    ring1.rotation.y = Math.PI * 0.12;
    rootGroup.add(ring1);

    const ring2Geom = new THREE.TorusGeometry(2.42, 0.006, 12, 96);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.25,
    });
    const ring2 = new THREE.Mesh(ring2Geom, ring2Mat);
    ring2.rotation.x = -Math.PI * 0.28;
    ring2.rotation.z = Math.PI * 0.18;
    rootGroup.add(ring2);

    // 3. Repository module nodes & dependency rays
    const nodePositions = new Map<string, THREE.Vector3>();
    const activeNodes =
      nodes.length > 0
        ? nodes.slice(0, 36)
        : [
            { id: 'app/main.py', label: 'main.py', layer: 'api' },
            { id: 'app/agents/graph.py', label: 'graph.py', layer: 'ai_ml' },
            { id: 'app/rag/hybrid_retriever.py', label: 'hybrid_retriever.py', layer: 'ai_ml' },
            { id: 'app/ingestion/pipeline.py', label: 'pipeline.py', layer: 'services' },
            { id: 'app/ml/risk_model.py', label: 'risk_model.py', layer: 'ai_ml' },
            { id: 'app/db/mongo.py', label: 'mongo.py', layer: 'data' },
            { id: 'frontend/src/App.tsx', label: 'App.tsx', layer: 'frontend' },
            { id: 'tests/test_pipeline.py', label: 'test_pipeline.py', layer: 'tests' },
          ];

    const sphereGeo = new THREE.SphereGeometry(0.068, 16, 16);
    activeNodes.forEach((n, idx) => {
      const y = 1 - ((idx + 0.5) / activeNodes.length) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = phi * (idx * 7 + 3);
      const radius = 1.78 + ((idx % 3) * 0.12);
      const pos = new THREE.Vector3(
        Math.cos(theta) * rad * radius,
        y * radius,
        Math.sin(theta) * rad * radius,
      );
      nodePositions.set(n.id, pos);
      const color = LAYER_COLORS[n.layer] ?? 0x3b82f6;
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.copy(pos);
      rootGroup.add(mesh);
    });

    const linePoints: THREE.Vector3[] = [];
    if (edges.length > 0) {
      edges.slice(0, 48).forEach((e) => {
        const a = nodePositions.get(e.source_file_path);
        const b = e.target_file_path ? nodePositions.get(e.target_file_path) : undefined;
        if (a && b) {
          linePoints.push(a, b);
        }
      });
    } else {
      const vecs = Array.from(nodePositions.values());
      for (let i = 0; i < vecs.length; i++) {
        linePoints.push(vecs[i], vecs[(i + 1) % vecs.length]);
        linePoints.push(vecs[i], vecs[(i + 3) % vecs.length]);
      }
    }

    if (linePoints.length > 0) {
      const lineGeom = new THREE.BufferGeometry().setFromPoints(linePoints);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.4,
      });
      const lines = new THREE.LineSegments(lineGeom, lineMat);
      rootGroup.add(lines);
    }

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((ev.clientX - rect.left) / rect.width - 0.5) * 0.9;
      pointerY = ((ev.clientY - rect.top) / rect.height - 0.5) * 0.6;
    };
    container.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      rootGroup.rotation.y += 0.0028;
      rootGroup.rotation.x += (pointerY - rootGroup.rotation.x) * 0.04;
      rootGroup.rotation.z += (-pointerX * 0.35 - rootGroup.rotation.z) * 0.04;
      ring1.rotation.z += 0.003;
      ring2.rotation.y -= 0.0022;
      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      container.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      dotGeom.dispose();
      dotMat.dispose();
      ringGeom.dispose();
      ringMat.dispose();
      ring2Geom.dispose();
      ring2Mat.dispose();
      sphereGeo.dispose();
      renderer?.dispose();
    };
  }, [nodes, edges]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-strong bg-surface">
      <div className="flex items-center justify-between border-b border-subtle bg-elevated/70 px-4 py-2 text-xs">
        <span className="font-mono text-secondary">{caption}</span>
        <span className="rounded bg-accent-soft px-2 py-0.5 font-mono text-[11px] text-accent">
          WebGL 3D
        </span>
      </div>
      {webglUnsupported ? (
        <div className={`flex ${heightClass} items-center justify-center bg-canvas p-6 text-center`}>
          <svg viewBox="0 0 240 160" className="h-40 w-60 text-accent" fill="none">
            <circle cx="120" cy="80" r="54" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="4 4" />
            <ellipse cx="120" cy="80" rx="78" ry="28" stroke="#10B981" strokeOpacity="0.45" transform="rotate(-18 120 80)" />
            <circle cx="120" cy="80" r="6" fill="#3B82F6" />
            <circle cx="78" cy="60" r="4" fill="#10B981" />
            <circle cx="164" cy="96" r="4" fill="#A855F7" />
          </svg>
        </div>
      ) : (
        <div
          ref={containerRef}
          className={`w-full ${heightClass} cursor-grab active:cursor-grabbing bg-[radial-gradient(circle_at_50%_45%,rgba(59,130,246,0.12),transparent_68%)]`}
        />
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-subtle bg-elevated/40 px-4 py-2 font-mono text-[11px] text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#3b82f6]" /> API
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#10b981]" /> Services
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#a855f7]" /> AI/RAG
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#f59e0b]" /> Data
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#06b6d4]" /> Frontend
        </span>
      </div>
    </div>
  );
}
