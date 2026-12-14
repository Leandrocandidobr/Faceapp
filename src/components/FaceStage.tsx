"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { applySimulation, buildFaceModel, canonicalEdges, N, type FaceModel } from "@/lib/faceModel";
import { buildHead, buildNeck, headParams, headTopology, type HeadParams } from "@/lib/headModel";
import { skinTone } from "@/lib/faceMap";
import type { RegionKey } from "@/lib/db";

export type StageMode = "foto" | "malha" | "pontos" | "visao3d";
export type StageView = "antes" | "simulacao" | "dividir";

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
  view: StageView;
  blink?: boolean;
  head?: boolean;
  className?: string;
  onReady?: () => void;
}

const ROSE = new THREE.Color("#ebc7ce");
const MINT = new THREE.Color("#a9dcc4");
const EDGES = canonicalEdges();
const TARGET = new THREE.Vector3(0, 0.08, -0.7);
const TOPO = headTopology();

interface Layer {
  geo: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  wire: THREE.LineSegments;
  dots: THREE.Points;
  mat: THREE.MeshStandardMaterial;
  wireMat: THREE.LineBasicMaterial;
  headGeo: THREE.BufferGeometry;
  head: THREE.Mesh;
  headWire: THREE.LineSegments;
  neck: THREE.Mesh;
  neckWire: THREE.LineSegments;
}

interface Shared {
  skin: THREE.Color;
  skinMat: THREE.MeshStandardMaterial;
  darkMat: THREE.MeshStandardMaterial;
  headWireMat: THREE.LineBasicMaterial;
}

const DIM: Record<StageMode, number> = { foto: 1, malha: 0.42, pontos: 0.28, visao3d: 1 };

function styleLayer(l: Layer, sh: Shared, mode: StageMode, visible: boolean, showHead: boolean) {
  const v3d = mode === "visao3d";
  l.mesh.visible = visible;
  l.mesh.material = v3d ? sh.darkMat : l.mat;
  l.mat.color.setScalar(DIM[mode]);
  l.wire.visible = visible && mode !== "foto";
  l.wireMat.color.copy(v3d ? MINT : ROSE);
  l.wireMat.opacity = mode === "malha" ? 0.7 : v3d ? 0.85 : 0.35;
  l.dots.visible = visible && mode === "pontos";
  const h = visible && showHead;
  l.head.visible = h;
  l.neck.visible = h;
  l.head.material = v3d ? sh.darkMat : sh.skinMat;
  l.neck.material = v3d ? sh.darkMat : sh.skinMat;
  sh.skinMat.color.copy(sh.skin).multiplyScalar(DIM[mode]);
  l.headWire.visible = h && mode !== "foto";
  l.neckWire.visible = h && mode !== "foto";
  sh.headWireMat.color.copy(v3d ? MINT : ROSE);
  sh.headWireMat.opacity = v3d ? 0.5 : mode === "malha" ? 0.3 : 0.18;
}

export const FaceStage = forwardRef<FaceStageHandle, Props>(function FaceStage(
  { landmarks, aspect, photo, sim, mode, view, blink, head = true, className, onReady },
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
    hp?: HeadParams;
    base?: Layer;
    simL?: Layer;
    shared?: Shared;
    raf: number;
    animating: boolean;
    dist: number;
    split: number;
    view: StageView;
    showBase: boolean;
    showHead: boolean;
    mode: StageMode;
    invalidate: () => void;
  }>({
    raf: 0,
    animating: false,
    dist: 5,
    split: 0.5,
    view,
    showBase: false,
    showHead: head,
    mode,
    invalidate: () => {},
  });

  // ---------- montagem da cena ----------
  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const s = st.current;
    let disposed = false;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    const controls = new OrbitControls(camera, canvas);
    // gira em torno de um ponto entre o rosto e o centro da cabeça: o perfil fica enquadrado
    controls.target.copy(TARGET);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = 0.7;
    // com a cabeça aproximada dá para girar até o perfil (~95°)
    controls.minAzimuthAngle = -1.65;
    controls.maxAzimuthAngle = 1.65;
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
    const hp = headParams(model.base);
    const index = new THREE.BufferAttribute(model.index, 1);
    const edgeIndex = new THREE.BufferAttribute(EDGES, 1);

    const shared: Shared = {
      skin: new THREE.Color("#c9a08c"),
      skinMat: new THREE.MeshStandardMaterial({ color: "#c9a08c", roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
      darkMat: new THREE.MeshStandardMaterial({ color: "#2a1630", roughness: 1, metalness: 0, side: THREE.DoubleSide }),
      headWireMat: new THREE.LineBasicMaterial({ color: ROSE, transparent: true, opacity: 0.3, depthWrite: false }),
    };

    const neckPos = new Float32Array(TOPO.neckCount * 3);
    buildNeck(hp, neckPos);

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

      // cabeça aproximada (cor sólida), costurada no contorno do rosto
      const headGeo = new THREE.BufferGeometry();
      const hpos = new THREE.BufferAttribute(new Float32Array(TOPO.headCount * 3), 3);
      if (dynamic) hpos.setUsage(THREE.DynamicDrawUsage);
      buildHead(model.base, hp, hpos.array as Float32Array);
      headGeo.setAttribute("position", hpos);
      headGeo.setIndex(new THREE.BufferAttribute(TOPO.headIndex, 1));
      headGeo.computeVertexNormals();
      const headM = new THREE.Mesh(headGeo, shared.skinMat);
      const hwGeo = new THREE.BufferGeometry();
      hwGeo.setAttribute("position", hpos);
      hwGeo.setIndex(new THREE.BufferAttribute(TOPO.headEdges, 1));
      const headWire = new THREE.LineSegments(hwGeo, shared.headWireMat);

      const neckGeo = new THREE.BufferGeometry();
      const npos = new THREE.BufferAttribute(neckPos, 3);
      neckGeo.setAttribute("position", npos);
      neckGeo.setIndex(new THREE.BufferAttribute(TOPO.neckIndex, 1));
      neckGeo.computeVertexNormals();
      const neck = new THREE.Mesh(neckGeo, shared.skinMat);
      const nwGeo = new THREE.BufferGeometry();
      nwGeo.setAttribute("position", npos);
      nwGeo.setIndex(new THREE.BufferAttribute(TOPO.neckEdges, 1));
      const neckWire = new THREE.LineSegments(nwGeo, shared.headWireMat);

      const group = new THREE.Group();
      group.add(neck, headM, mesh, neckWire, headWire, wire, dots);
      scene.add(group);
      return { geo, mesh, wire, dots, mat, wireMat, headGeo, head: headM, headWire, neck, neckWire };
    };

    s.renderer = renderer;
    s.scene = scene;
    s.camera = camera;
    s.controls = controls;
    s.model = model;
    s.hp = hp;
    s.shared = shared;
    s.base = makeLayer(false);
    s.simL = makeLayer(true);

    // textura com a foto + tom de pele médio para a cabeça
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
      try {
        const k = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const [r, g, b] = skinTone(landmarks, ctx.getImageData(0, 0, c.width, c.height));
        if (r + g + b > 30) shared.skin.setRGB((r / 255) * 0.94, (g / 255) * 0.94, (b / 255) * 0.94, THREE.SRGBColorSpace);
      } catch {
        /* mantém o tom neutro */
      }
      setLoaded(true);
      onReady?.();
      s.invalidate();
    };
    img.src = url;

    const render = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      const sh = s.shared!;
      if (s.view === "dividir") {
        // esquerda: foto original | direita: malha da simulação
        renderer.setScissorTest(true);
        const cut = Math.round(w * s.split);
        styleLayer(s.simL!, sh, "foto", false, false);
        styleLayer(s.base!, sh, "foto", true, s.showHead);
        renderer.setScissor(0, 0, cut, h);
        renderer.render(scene, camera);
        styleLayer(s.base!, sh, "foto", false, false);
        styleLayer(s.simL!, sh, s.mode === "foto" ? "malha" : s.mode, true, s.showHead);
        renderer.setScissor(cut, 0, w - cut, h);
        renderer.render(scene, camera);
        renderer.setScissorTest(false);
      } else {
        const antes = s.showBase || s.view === "antes";
        styleLayer(s.base!, sh, s.mode, antes, s.showHead);
        styleLayer(s.simL!, sh, s.mode, !antes, s.showHead);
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
      const dist = Math.max(1.55 / t, 1.2 / (t * camera.aspect));
      const off = camera.position.clone().sub(controls.target);
      const dir = off.lengthSq() ? off.normalize() : new THREE.Vector3(0, 0, 1);
      camera.position.copy(controls.target).add(dir.multiplyScalar(dist));
      s.dist = dist;
      controls.minDistance = dist * 0.55;
      controls.maxDistance = dist * 1.6;
      camera.updateProjectionMatrix();
      s.invalidate();
    };
    camera.position.set(TARGET.x, TARGET.y, TARGET.z + 5);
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
      const mats = new Set<THREE.Material>([shared.skinMat, shared.darkMat, shared.headWireMat]);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => mats.add(x));
        else if (mat) mats.add(mat);
      });
      for (const l of [s.base, s.simL]) if (l) mats.add(l.mat);
      mats.forEach((m) => m.dispose());
      s.base?.mat.map?.dispose();
      renderer.dispose();
      if (typeof photo !== "string") URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landmarks, aspect, photo]);

  // ---------- simulação ----------
  useEffect(() => {
    const s = st.current;
    if (!s.model || !s.simL || !s.hp) return;
    const pos = s.simL.geo.getAttribute("position") as THREE.BufferAttribute;
    const col = s.simL.geo.getAttribute("color") as THREE.BufferAttribute;
    applySimulation(s.model, sim, pos.array as Float32Array, col.array as Float32Array);
    pos.needsUpdate = true;
    col.needsUpdate = true;
    s.simL.geo.computeVertexNormals();
    s.simL.geo.computeBoundingSphere();
    // a cabeça acompanha o contorno simulado (mandíbula, queixo)
    const hpos = s.simL.headGeo.getAttribute("position") as THREE.BufferAttribute;
    buildHead(pos.array as Float32Array, s.hp, hpos.array as Float32Array);
    hpos.needsUpdate = true;
    s.simL.headGeo.computeVertexNormals();
    s.simL.headGeo.computeBoundingSphere();
    s.invalidate();
  }, [sim, landmarks, aspect, photo]);

  useEffect(() => {
    const s = st.current;
    s.mode = mode;
    s.view = view;
    s.split = split;
    s.showHead = head;
    s.invalidate();
  }, [mode, view, split, head, landmarks, aspect, photo]);

  // modo "piscar": alterna antes/simulação
  useEffect(() => {
    const s = st.current;
    if (!blink || view === "dividir") {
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
  }, [blink, view]);

  useImperativeHandle(ref, () => ({
    resetView() {
      const s = st.current;
      if (!s.camera || !s.controls) return;
      const cam = s.camera;
      const from = cam.position.clone();
      const to = TARGET.clone().add(new THREE.Vector3(0, 0, s.dist));
      const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const t0 = performance.now();
      s.animating = true;
      const step = () => {
        const k = calmo ? 1 : Math.min(1, (performance.now() - t0) / 520);
        const e = 1 - Math.pow(1 - k, 3);
        cam.position.lerpVectors(from, to, e);
        cam.lookAt(TARGET);
        s.invalidate();
        if (k < 1) requestAnimationFrame(step);
        else s.animating = false;
      };
      requestAnimationFrame(step);
    },
    async snapshot(which) {
      const s = st.current;
      const { renderer, scene, camera, shared } = s;
      if (!renderer || !scene || !camera || !s.base || !s.simL || !shared) return null;
      const prev = { pos: camera.position.clone(), aspect: camera.aspect };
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
      // a imagem salva mostra só o rosto da foto (sem a cabeça aproximada)
      styleLayer(s.base, shared, "foto", which === "antes", false);
      styleLayer(s.simL, shared, "foto", which === "depois", false);
      scene.background = new THREE.Color("#2b1631");
      renderer.setScissorTest(false);
      renderer.render(scene, camera);
      const data = renderer.domElement.toDataURL("image/jpeg", 0.9);
      scene.background = null;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(size.x, size.y, false);
      camera.aspect = prev.aspect;
      camera.position.copy(prev.pos);
      camera.lookAt(TARGET);
      camera.updateProjectionMatrix();
      s.invalidate();
      const res = await fetch(data);
      return res.blob();
    },
  }));

  // ---------- divisória arrastável (mouse, toque e teclado) ----------
  const dragging = useRef(false);
  const moveTo = (clientX: number) => {
    const r = wrapRef.current!.getBoundingClientRect();
    setSplit(Math.min(0.95, Math.max(0.05, (clientX - r.left) / r.width)));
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
      {view === "dividir" && (
        <div
          className="absolute inset-y-0 z-10 w-12 -translate-x-1/2 cursor-ew-resize touch-none"
          style={{ left: `${split * 100}%` }}
          onPointerDown={(e) => {
            dragging.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            e.stopPropagation();
            moveTo(e.clientX);
          }}
          onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
          role="slider"
          aria-label="Divisória entre antes e simulação"
          aria-valuemin={5}
          aria-valuemax={95}
          aria-valuenow={Math.round(split * 100)}
          aria-valuetext={`${Math.round(split * 100)}% antes`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setSplit((v) => Math.max(0.05, v - 0.05));
            if (e.key === "ArrowRight") setSplit((v) => Math.min(0.95, v + 0.05));
            if (e.key === "Home") setSplit(0.05);
            if (e.key === "End") setSplit(0.95);
          }}
        >
          <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-white/85 shadow-[0_0_8px_rgb(0_0_0/0.35)]" />
          <div className="absolute left-1/2 top-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-ameixa shadow-lg">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m9 6-6 6 6 6M15 6l6 6-6 6" />
            </svg>
          </div>
        </div>
      )}
      {view === "dividir" && (
        <>
          <span className="pointer-events-none absolute bottom-[76px] left-3 rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white backdrop-blur">
            Antes
          </span>
          <span className="pointer-events-none absolute bottom-[76px] right-3 rounded-full bg-rose px-3 py-1 text-xs font-semibold text-ameixa">
            Simulação
          </span>
        </>
      )}
    </div>
  );
});
