import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

function getNodeStatus(dashboard) {
  const lowCount = dashboard?.low?.length || 0;
  const delayedFleet = dashboard?.summary?.delayed_fleet || 0;
  const delayedTasks = dashboard?.summary?.delayed_tasks || 0;
  const activeVendors = dashboard?.summary?.active_vendors ?? 3;
  const totalVendors = dashboard?.summary?.total_vendors ?? 3;
  const budgetRatio = dashboard?.budget ? dashboard.spent / dashboard.budget : 0;

  return {
    Warehouse: {
      path: '/inventory',
      color: lowCount > 2 ? 0xf43f5e : lowCount > 0 ? 0xf59e0b : 0x00e5b0,
      hex: lowCount > 2 ? '#F43F5E' : lowCount > 0 ? '#F59E0B' : '#00E5B0',
      status: lowCount > 0 ? `${lowCount} material(s) low` : 'Stock healthy',
      pos: [-4.2, -2.2, 1.2],
    },
    Procurement: {
      path: '/procurement',
      color: activeVendors < totalVendors ? 0xf59e0b : 0x00d4ff,
      hex: activeVendors < totalVendors ? '#F59E0B' : '#00D4FF',
      status: `${activeVendors}/${totalVendors} vendors active`,
      pos: [0.2, -3.8, 1.4],
    },
    Plant: {
      path: '/operations',
      color: delayedTasks > 0 ? 0xf59e0b : dashboard?.extra_shift ? 0x00e5b0 : 0x00d4ff,
      hex: delayedTasks > 0 ? '#F59E0B' : dashboard?.extra_shift ? '#00E5B0' : '#00D4FF',
      status: delayedTasks > 0 ? `${delayedTasks} stage delayed` : `${dashboard?.capacity || 30} units/day`,
      pos: [0, 0, 2.3],
    },
    Fleet: {
      path: '/transport',
      color: delayedFleet > 0 ? 0xf43f5e : 0x00e5b0,
      hex: delayedFleet > 0 ? '#F43F5E' : '#00E5B0',
      status: delayedFleet > 0 ? `${delayedFleet} vehicle delayed` : 'All routes on time',
      pos: [4.2, -1.2, 0.9],
    },
    Finance: {
      path: '/finance',
      color: budgetRatio > 0.85 ? 0xf43f5e : budgetRatio > 0.65 ? 0xf59e0b : 0x00d4ff,
      hex: budgetRatio > 0.85 ? '#F43F5E' : budgetRatio > 0.65 ? '#F59E0B' : '#00D4FF',
      status: `${Math.round(budgetRatio * 100)}% budget used`,
      pos: [-3.3, 2.4, 1.7],
    },
  };
}

export default function Twin({ go, dashboard }) {
  const mountRef = useRef(null);
  const controlsRef = useRef(null);
  const cameraRef = useRef(null);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(null);

  const nodeMeta = getNodeStatus(dashboard);

  const setView = (preset) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    if (preset === 'top') {
      cam.position.set(0, 12.5, 0.1);
    } else if (preset === 'side') {
      cam.position.set(9.5, 5.2, 7.5);
    } else {
      cam.position.set(0, 7.8, 10.2);
    }
    ctrl.target.set(0, 0, 0);
    ctrl.update();
  };

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const width = el.clientWidth || 720;
    const height = 380;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 7.8, 10.2);
    cameraRef.current = camera;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 5;
    controls.maxDistance = 18;
    controlsRef.current = controls;

    // Ground grid + perimeter ring
    const grid = new THREE.GridHelper(16, 16, 0x1e4e6e, 0x0e2238);
    scene.add(grid);

    const ringGeo = new THREE.RingGeometry(2.0, 2.08, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff, side: THREE.DoubleSide, transparent: true, opacity: 0.45 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    scene.add(ring);

    const boxes = [];
    const pulses = [];

    Object.entries(nodeMeta).forEach(([name, info], idx) => {
      const [x, z, h] = info.pos;
      const geo = new THREE.BoxGeometry(1.85, h, 1.45);
      const mat = new THREE.MeshBasicMaterial({
        color: info.color,
        transparent: true,
        opacity: 0.24,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, h / 2, z);
      mesh.userData = { name, ...info };

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: info.color, transparent: true, opacity: 0.9 })
      );
      mesh.add(edges);
      scene.add(mesh);
      boxes.push(mesh);

      // Floating crisp label sprite
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 84;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(7, 16, 29, 0.85)';
      ctx.fillRect(20, 8, 280, 62);
      ctx.strokeStyle = info.hex;
      ctx.lineWidth = 3;
      ctx.strokeRect(20, 8, 280, 62);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 26px Inter, system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(name, 160, 48);

      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true })
      );
      sprite.scale.set(2.5, 0.65, 1);
      sprite.position.set(x, h + 0.65, z);
      scene.add(sprite);

      if (name !== 'Plant') {
        const start = new THREE.Vector3(x, 0.12, z);
        const end = new THREE.Vector3(0, 0.12, 0);
        const lineGeo = new THREE.BufferGeometry().setFromPoints([start, end]);
        scene.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: info.color, transparent: true, opacity: 0.55 })));

        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 12, 12),
          new THREE.MeshBasicMaterial({ color: info.color })
        );
        scene.add(dot);
        pulses.push([dot, start, end, idx]);
      }
    });

    // Subtle ambient particle field
    const pts = Array.from({ length: 180 }, () =>
      new THREE.Vector3((Math.random() - 0.5) * 18, Math.random() * 5 + 0.5, (Math.random() - 0.5) * 16)
    );
    scene.add(
      new THREE.Points(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.05, transparent: true, opacity: 0.45 })
      )
    );

    const raycaster = new THREE.Raycaster();
    let activeMesh = null;
    let pointerDownPos = null;

    const pick = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObjects(boxes, false)[0]?.object || null;
    };

    const onMove = (e) => {
      activeMesh = pick(e);
      renderer.domElement.style.cursor = activeMesh ? 'pointer' : 'grab';
      setHovered(activeMesh ? activeMesh.userData : null);
    };

    const onDown = (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onUp = (e) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist < 6) {
        const hit = pick(e);
        if (hit?.userData?.path) go(hit.userData.path);
      }
      pointerDownPos = null;
    };

    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const observer = new ResizeObserver(() => {
      if (!el.clientWidth) return;
      camera.aspect = el.clientWidth / height;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, height);
    });
    observer.observe(el);

    let rafId = 0;
    let simTime = 0;
    let lastTs = performance.now();

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const dt = now - lastTs;
      lastTs = now;

      if (!pausedRef.current) {
        simTime += dt;
        ring.rotation.z += 0.004;
      }

      boxes.forEach((m) => {
        const isHit = m === activeMesh;
        m.material.opacity = isHit ? 0.65 : 0.24;
        const targetScale = isHit ? 1.07 : 1.0;
        m.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.14);
      });

      pulses.forEach(([dot, a, b, idx]) => {
        const phase = (simTime / 2200 + idx * 0.23) % 1;
        dot.position.lerpVectors(a, b, phase);
      });

      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      renderer.dispose();
      el.innerHTML = '';
    };
  }, [
    dashboard?.low?.join(','),
    dashboard?.summary?.delayed_fleet,
    dashboard?.summary?.delayed_tasks,
    dashboard?.summary?.active_vendors,
    dashboard?.spent,
    dashboard?.budget,
    dashboard?.extra_shift,
    go,
  ]);

  return (
    <div className="relative rounded-2xl border border-slate-800 bg-[#050C17] overflow-hidden">
      {/* Controls bar */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <button onClick={() => setView('iso')} className="px-2.5 py-1 text-xs rounded-lg bg-slate-900/85 border border-slate-700 text-slate-200 hover:border-cyan-400 transition">
          Iso
        </button>
        <button onClick={() => setView('top')} className="px-2.5 py-1 text-xs rounded-lg bg-slate-900/85 border border-slate-700 text-slate-200 hover:border-cyan-400 transition">
          Top
        </button>
        <button onClick={() => setView('side')} className="px-2.5 py-1 text-xs rounded-lg bg-slate-900/85 border border-slate-700 text-slate-200 hover:border-cyan-400 transition">
          Angle
        </button>
        <button
          onClick={() => setPaused((p) => !p)}
          className="px-2.5 py-1 text-xs rounded-lg bg-slate-900/85 border border-slate-700 text-cyan-300 hover:border-cyan-400 transition"
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
      </div>

      {/* Live node status legend */}
      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap gap-1.5 pointer-events-none">
        {Object.entries(nodeMeta).map(([name, info]) => (
          <div
            key={name}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-800 text-[11px] text-slate-300"
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: info.hex }} />
            <span className="font-medium text-white">{name}:</span>
            <span>{info.status}</span>
          </div>
        ))}
      </div>

      {/* Hover inspector */}
      {hovered && (
        <div className="absolute top-3 left-3 z-10 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-cyan-500/40 backdrop-blur-md shadow-xl pointer-events-none">
          <div className="text-xs font-semibold text-cyan-300">{hovered.name} Module</div>
          <div className="text-sm font-medium text-white mt-0.5">{hovered.status}</div>
          <div className="text-[11px] text-slate-400 mt-1">Click building to inspect →</div>
        </div>
      )}

      <div ref={mountRef} className="w-full h-[380px]" />
    </div>
  );
}
