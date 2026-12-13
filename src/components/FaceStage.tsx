"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { applySimulation, buildFaceModel, canonicalEdges, N, type FaceModel } from "@/lib/faceModel";
import type { RegionKey } from "@/lib/db";

export type StageMode = "foto" | "malha" | "pontos";

export interface FaceStageHandle {
  snapshot(which: "antes" | "depois"): Promise<Blob | null>;
  resetView(): void;
}

interface Props {
  landmarks: number[];
  aspect: number;
  photo: Blob | string;
  sim: Partial<Record<RegionKey, number>>;
  mode: StageMode;
  compare: boolean;
  blink?: boolean;
  className?: string;
  onReady?: () => void;
}

const ROSE = new THREE.Color("#ebc7ce");
const EDGES = canonicalEdges();

interface Layer {
  geo: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  wire: THREE.LineSegments;
  dots: THREE.Points;
  mat: THREE.MeshStandardMaterial;
  wireMat: THREE.LineBasicMaterial;
}

export const FaceStage = forwardRef<FaceStageHandle, Props>(function FaceStage(
  { landmarks, aspect, photo, sim, mode, compare, blink, className, onReady },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(0.5);
  const [loaded, setLoaded] = useState(false);

  const st = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    model?: FaceModel;
    base?: Layer;
    simL?: Layer;
    raf: number;
    animating: boolean;
    dist: number;
    split: number;
    compare: boolean;
    showBase: boolean;
    mode: StageMode;
    invalidate: () => void;
  }>({
    raf: 0,
    animating: false,
    dist: 5,
    split: 0.5,
    compare,
    showBase: false,
    mode,
    invalidate: () => {},
  });

  // ---------- montagem da cena ----------
  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const s = st.current;
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = 0.7;
    controls.minAzimuthAngle = -1.05;
    controls.maxAzimuthAngle = 1.05;
    controls.minPolarAngle = Math.PI / 2 - 0.5;
    controls.maxPolarAngle = Math.PI / 2 + 0.4;

    scene.add(new THREE.HemisphereLight(0xffffff, 0xc3aec8, 0.8));
    // luz principal acompanha a câmera: a foto mantém a iluminação original de frente
    // e o relevo aparece conforme o rosto gira
    const key = new THREE.DirectionalLight(0xffffff, 1.0);
    key.position.set(-0.5, 0.6, 0);
    camera.add(key);
    camera.add(key.target);
    key.target.position.set(0, 0, -5);
    scene.add(camera);
    const rim = new THREE.DirectionalLight(0xebc7ce, 0.55);
    rim.position.set(3, 1.5, -1.5);
    scene.add(rim);

    const model = buildFaceModel(landmarks, aspect);
    const index = new THREE.BufferAttribute(model.index, 1);
    const edgeIndex = new THREE.BufferAttribute(EDGES, 1);

    const makeLayer = (dynamic: boolean): Layer => {
      const geo = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(model.base), 3);
      if (dynamic) pos.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", pos);
      geo.setAttribute("uv", new THREE.BufferAttribute(model.uv, 2));
      const col = new THREE.BufferAttribute(new Float32Array(N * 3).fill(1), 3);
      geo.setAttribute("color", col);
      geo.setIndex(index);
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        roughness: 0.92,
        metalness: 0,
        side: THREE.DoubleSide,
        vertexColors: true,
      });
      const mesh = new THREE.Mesh(geo, mat);

      const wgeo = new THREE.BufferGeometry();
      wgeo.setAttribute("position", pos);
      wgeo.setIndex(edgeIndex);
      const wireMat = new THREE.LineBasicMaterial({ color: ROSE, transparent: true, opacity: 0.55, depthWrite: false });
      const wire = new THREE.LineSegments(wgeo, wireMat);

      const pgeo = new THREE.BufferGeometry();
      pgeo.setAttribute("position", pos);
      const dots = new THREE.Points(
        pgeo,
        new THREE.PointsMaterial({ color: ROSE, size: 0.028, sizeAttenuation: true, transparent: true, opacity: 0.95 }),
      );
      const group = new THREE.Group();
      group.add(mesh, wire, dots);
      scene.add(group);
      return { geo, mesh, wire, dots, mat, wireMat };
    };

    s.renderer = renderer;
    s.scene = scene;
    s.camera = camera;
    s.controls = controls;
    s.model = model;
    s.base = makeLayer(false);
    s.simL = makeLayer(true);

    // textura com a foto
    const url = typeof photo === "string" ? photo : URL.createObjectURL(photo);
    const img = new Image();
    img.onload = () => {
      if (disposed) return;
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;
      for (const l of [s.base!, s.simL!]) {
        l.mat.map = tex;
        l.mat.needsUpdate = true;
      }
      setLoaded(true);
      onReady?.();
      s.invalidate();
    };
    img.src = url;

    const setVisible = (layer: Layer, v: boolean) => {
      layer.mesh.visible = v;
      layer.wire.visible = v && s.mode !== "foto";
      layer.dots.visible = v && s.mode === "pontos";
    };

    const render = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      if (s.compare) {
        renderer.setScissorTest(true);
        const cut = Math.round(w * s.split);
        setVisible(s.base!, true);
        setVisible(s.simL!, false);
        renderer.setScissor(0, 0, cut, h);
        renderer.render(scene, camera);
        setVisible(s.base!, false);
        setVisible(s.simL!, true);
        renderer.setScissor(cut, 0, w - cut, h);
        renderer.render(scene, camera);
        renderer.setScissorTest(false);
      } else {
        setVisible(s.base!, s.showBase);
        setVisible(s.simL!, !s.showBase);
        renderer.render(scene, camera);
      }
    };

    const frame = () => {
      s.raf = 0;
      const moving = controls.update();
      render();
      if (moving || s.animating) s.raf = requestAnimationFrame(frame);
    };
    s.invalidate = () => {
      if (!s.raf && !disposed) s.raf = requestAnimationFrame(frame);
    };
    controls.addEventListener("change", s.invalidate);
    controls.addEventListener("start", s.invalidate);

    const fit = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const dist = Math.max(1.3 / t, 1.0 / (t * camera.aspect));
      const dir = camera.position.lengthSq() ? camera.position.clone().normalize() : new THREE.Vector3(0, 0, 1);
      camera.position.copy(dir.multiplyScalar(dist));
      s.dist = dist;
      controls.minDistance = dist * 0.55;
      controls.maxDistance = dist * 1.35;
      camera.updateProjectionMatrix();
      s.invalidate();
    };
    camera.position.set(0, 0, 5);
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    fit();

    return () => {
      disposed = true;
      ro.disconnect();
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
      s.animating = false;
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
      s.base?.mat.map?.dispose();
      renderer.dispose();
      if (typeof photo !== "string") URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landmarks, aspect, photo]);

  // ---------- simulação ----------
  useEffect(() => {
    const s = st.current;
    if (!s.model || !s.simL) return;
    const pos = s.simL.geo.getAttribute("position") as THREE.BufferAttribute;
    const col = s.simL.geo.getAttribute("color") as THREE.BufferAttribute;
    applySimulation(s.model, sim, pos.array as Float32Array, col.array as Float32Array);
    pos.needsUpdate = true;
    col.needsUpdate = true;
    s.simL.geo.computeVertexNormals();
    s.simL.geo.computeBoundingSphere();
    s.invalidate();
  }, [sim, landmarks, aspect, photo]);

  // ---------- modo de visualização ----------
  useEffect(() => {
    const s = st.current;
    s.mode = mode;
    for (const l of [s.base, s.simL]) {
      if (!l) continue;
      const dim = mode === "foto" ? 1 : mode === "malha" ? 0.42 : 0.28;
      l.mat.color.setScalar(dim);
      l.wireMat.opacity = mode === "malha" ? 0.7 : 0.35;
    }
    s.invalidate();
  }, [mode, landmarks, aspect, photo]);

  useEffect(() => {
    const s = st.current;
    s.compare = compare;
    s.split = split;
    s.invalidate();
  }, [compare, split]);

  // modo "piscar": alterna antes/simulação
  useEffect(() => {
    const s = st.current;
    if (!blink || compare) {
      s.showBase = false;
      s.invalidate();
      return;
    }
    const id = window.setInterval(() => {
      s.showBase = !s.showBase;
      s.invalidate();
    }, 900);
    return () => {
      window.clearInterval(id);
      s.showBase = false;
      s.invalidate();
    };
  }, [blink, compare]);

  useImperativeHandle(ref, () => ({
    resetView() {
      const s = st.current;
      if (!s.camera || !s.controls) return;
      const cam = s.camera;
      const from = cam.position.clone();
      const to = new THREE.Vector3(0, 0, s.dist);
      const t0 = performance.now();
      s.animating = true;
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 520);
        const e = 1 - Math.pow(1 - k, 3);
        cam.position.lerpVectors(from, to, e);
        cam.lookAt(0, 0, 0);
        s.invalidate();
        if (k < 1) requestAnimationFrame(step);
        else s.animating = false;
      };
      requestAnimationFrame(step);
    },
    async snapshot(which) {
      const s = st.current;
      const { renderer, scene, camera } = s;
      if (!renderer || !scene || !camera || !s.base || !s.simL) return null;
      const prev = { pos: camera.position.clone(), aspect: camera.aspect, mode: s.mode };
      const size = new THREE.Vector2();
      renderer.getSize(size);
      const W = 720,
        H = 900;
      renderer.setPixelRatio(1);
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.position.set(0, 0, Math.max(1.3 / t, 1.0 / (t * camera.aspect)));
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      for (const l of [s.base, s.simL]) {
        l.mat.color.setScalar(1);
        l.wire.visible = false;
        l.dots.visible = false;
      }
      scene.background = new THREE.Color("#2b1631");
      s.base.mesh.visible = which === "antes";
      s.simL.mesh.visible = which === "depois";
      renderer.setScissorTest(false);
      renderer.render(scene, camera);
      const data = renderer.domElement.toDataURL("image/jpeg", 0.9);
      scene.background = null;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(size.x, size.y, false);
      camera.aspect = prev.aspect;
      camera.position.copy(prev.pos);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      s.mode = prev.mode;
      const dim = prev.mode === "foto" ? 1 : prev.mode === "malha" ? 0.42 : 0.28;
      s.base.mat.color.setScalar(dim);
      s.simL.mat.color.setScalar(dim);
      s.invalidate();
      const res = await fetch(data);
      return res.blob();
    },
  }));

  // ---------- divisor arrastável ----------
  const dragging = useRef(false);
  const onPointer = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const r = wrapRef.current!.getBoundingClientRect();
    setSplit(Math.min(0.95, Math.max(0.05, (e.clientX - r.left) / r.width)));
  };

  return (
    <div ref={wrapRef} className={`overflow-hidden ${className ?? "relative"}`}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        aria-label="Rosto 3D navegável. Arraste para girar, use dois dedos ou a rolagem para aproximar."
      />
      {!loaded && (
        <div className="absolute inset-0 grid place-items-center text-sm text-rose/80">Montando o rosto 3D…</div>
      )}
      {compare && (
        <div
          className="absolute inset-y-0 z-10 w-12 -translate-x-1/2 cursor-ew-resize touch-none"
          style={{ left: `${split * 100}%` }}
          onPointerDown={(e) => {
            dragging.current = true;
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            e.stopPropagation();
          }}
          onPointerMove={onPointer}
          onPointerUp={() => (dragging.current = false)}
          role="slider"
          aria-label="Divisor antes e simulação"
          aria-valuemin={5}
          aria-valuemax={95}
          aria-valuenow={Math.round(split * 100)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setSplit((v) => Math.max(0.05, v - 0.05));
            if (e.key === "ArrowRight") setSplit((v) => Math.min(0.95, v + 0.05));
          }}
        >
          <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-gradient-to-b from-transparent via-rose to-transparent" />
          <div className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-rose text-ameixa shadow-lg">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m9 6-6 6 6 6M15 6l6 6-6 6" />
            </svg>
          </div>
        </div>
      )}
      {compare && (
        <>
          <span className="pointer-events-none absolute left-3 top-[max(calc(env(safe-area-inset-top)+64px),76px)] rounded-full bg-black/35 px-3 py-1 text-xs font-medium text-white backdrop-blur">
            Antes
          </span>
          <span className="pointer-events-none absolute right-3 top-[max(calc(env(safe-area-inset-top)+64px),76px)] rounded-full bg-rose px-3 py-1 text-xs font-semibold text-ameixa">
            Simulação
          </span>
        </>
      )}
    </div>
  );
});
