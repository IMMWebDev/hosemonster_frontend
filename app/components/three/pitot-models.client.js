import {
  ACESFilmicToneMapping,
  Box3,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  Sphere,
  Spherical,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';

/**
 * The two 3D models in Monster Hardware's "Why a Pitotless Nozzle® instead of
 * a pitot tube", and the scene that shows one. Ported from the design's
 * pitot-comparison-3d.html: the shapes, sizes, materials and lighting are its.
 *
 * `.client.js`: three.js is large and only ever runs in the browser, so this
 * file is kept out of the server build and loaded by ModelViewer when a model
 * is about to scroll into view.
 */

/** A material per part, in the design's studio look. */
function createMaterials() {
  const brushed = canvasTexture((x) => {
    x.fillStyle = '#8a8a8a';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i += 1) {
      const shade = Math.random() < 0.5 ? '255,255,255' : '0,0,0';
      x.fillStyle = `rgba(${shade},${Math.random() * 0.22})`;
      x.fillRect(0, Math.random() * 512, 512, Math.random() * 1.4 + 0.3);
    }
  });
  const make = (options) =>
    new MeshStandardMaterial({envMapIntensity: 1.1, ...options});

  const aluminum = {
    color: 0xd6dade,
    metalness: 0.92,
    roughness: 0.34,
    roughnessMap: brushed,
  };
  return {
    aluminum: make(aluminum),
    aluminumOpen: make({...aluminum, side: DoubleSide}),
    brass: make({
      color: 0xd4ab55,
      metalness: 0.95,
      roughness: 0.3,
      roughnessMap: brushed,
    }),
    dark: make({color: 0x263240, metalness: 0.6, roughness: 0.4}),
    rubber: make({color: 0x1b1f24, metalness: 0, roughness: 0.92}),
    face: make({color: 0xffffff, metalness: 0, roughness: 0.35}),
    orange: make({color: 0xeb3f21, metalness: 0.1, roughness: 0.42}),
    navy: make({color: 0x1d3a54, metalness: 0.2, roughness: 0.45}),
    water: make({
      color: 0x5aa9e6,
      metalness: 0,
      roughness: 0.05,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  };
}

function canvasTexture(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  draw(canvas.getContext('2d'));
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = 8;
  return texture;
}

function mesh(geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const m = new Mesh(geometry, material);
  m.position.set(...position);
  m.rotation.set(...rotation);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Cylinders stand upright; this lays one along the outlet. */
const ALONG = [0, 0, -Math.PI / 2];
const FACING = [Math.PI / 2, 0, 0];

/* The hydrant outlet both models sit on, in metres. */
const OUTLET_RADIUS = 0.032;
const OUTLET_LENGTH = 0.09;
const OUTLET_Y = 0.06;

function outlet(M) {
  return mesh(
    new CylinderGeometry(OUTLET_RADIUS, OUTLET_RADIUS, OUTLET_LENGTH, 48),
    M.aluminum,
    [-OUTLET_LENGTH / 2, OUTLET_Y, 0],
    ALONG,
  );
}

function gauge(M, r) {
  const g = new Group();
  g.add(
    mesh(new CylinderGeometry(r, r, r * 0.55, 48), M.dark, [0, 0, 0], FACING),
    mesh(new TorusGeometry(r * 0.94, r * 0.08, 12, 48), M.aluminum, [
      0,
      0,
      r * 0.28,
    ]),
    mesh(new CircleGeometry(r * 0.86, 48), M.face, [0, 0, r * 0.281]),
  );
  for (let i = 0; i <= 8; i += 1) {
    const a = Math.PI * 1.25 - i * ((Math.PI * 1.5) / 8);
    g.add(
      mesh(
        new BoxGeometry(r * 0.04, r * 0.16, 0.001),
        M.navy,
        [Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, r * 0.283],
        [0, 0, a - Math.PI / 2],
      ),
    );
  }
  const needle = new BoxGeometry(r * 0.05, r * 0.68, 0.002);
  needle.translate(0, r * 0.3, 0);
  g.add(
    mesh(needle, M.orange, [0, 0, r * 0.285], [0, 0, -0.5]),
    mesh(
      new CylinderGeometry(r * 0.08, r * 0.08, 0.004, 16),
      M.dark,
      [0, 0, r * 0.287],
      FACING,
    ),
  );
  return g;
}

/** A handheld pitot, its blade held in an open hydrant stream. */
function handheldPitot(M) {
  const g = new Group();
  const y = OUTLET_Y;
  const blade = 0.04;
  g.add(
    outlet(M),
    mesh(
      new CylinderGeometry(
        OUTLET_RADIUS + 0.003,
        OUTLET_RADIUS + 0.003,
        0.03,
        48,
      ),
      M.brass,
      [-0.012, y, 0],
      ALONG,
    ),
    mesh(
      new CylinderGeometry(
        OUTLET_RADIUS * 0.92,
        OUTLET_RADIUS * 1.25,
        0.18,
        32,
        1,
        true,
      ),
      M.water,
      [0.09, y, 0],
      ALONG,
    ),
    mesh(new BoxGeometry(0.006, 0.045, 0.012), M.aluminum, [
      blade,
      y + 0.006,
      0,
    ]),
    mesh(
      new CylinderGeometry(0.003, 0.003, 0.008, 16),
      M.orange,
      [blade - 0.006, y - 0.012, 0],
      [0, 0, Math.PI / 2],
    ),
    mesh(new CylinderGeometry(0.005, 0.005, 0.11, 24), M.aluminum, [
      blade,
      y + 0.083,
      0,
    ]),
    mesh(new CylinderGeometry(0.011, 0.011, 0.075, 32), M.rubber, [
      blade,
      y + 0.1,
      0,
    ]),
    mesh(new CylinderGeometry(0.008, 0.008, 0.02, 24), M.brass, [
      blade,
      y + 0.148,
      0,
    ]),
  );
  const dial = gauge(M, 0.032);
  dial.position.set(blade, y + 0.19, 0);
  g.add(dial);
  return g;
}

/** A Pitotless Nozzle®, threaded onto the outlet. */
function pitotlessNozzle(M) {
  const g = new Group();
  const y = OUTLET_Y;
  g.add(
    outlet(M),
    mesh(
      new CylinderGeometry(0.044, 0.044, 0.038, 48),
      M.brass,
      [0.019, y, 0],
      ALONG,
    ),
  );
  for (let i = 0; i < 3; i += 1) {
    const a = i * ((Math.PI * 2) / 3) + Math.PI / 2;
    g.add(
      mesh(
        new BoxGeometry(0.03, 0.016, 0.012),
        M.brass,
        [0.019, y + Math.sin(a) * 0.05, Math.cos(a) * 0.05],
        [-a + Math.PI / 2, 0, 0],
      ),
    );
  }
  const profile = [
    [0, 0],
    [0.04, 0],
    [0.04, 0.03],
    [0.036, 0.06],
    [0.027, 0.095],
    [0.023, 0.11],
    [0.023, 0.118],
    [0, 0.118],
  ].map(([r, h]) => new Vector2(r, h));
  g.add(
    mesh(
      new LatheGeometry(profile, 64),
      M.aluminumOpen,
      [0.038, y, 0],
      ALONG,
    ),
    mesh(
      new CylinderGeometry(0.0412, 0.0412, 0.012, 64),
      M.orange,
      [0.055, y, 0],
      ALONG,
    ),
    mesh(new CylinderGeometry(0.009, 0.011, 0.045, 24), M.aluminum, [
      0.075,
      y + 0.052,
      0,
    ]),
    mesh(
      new CylinderGeometry(0.021, 0.026, 0.13, 32, 1, true),
      M.water,
      [0.221, y, 0],
      ALONG,
    ),
  );
  const dial = gauge(M, 0.032);
  dial.position.set(0.075, y + 0.107, 0);
  g.add(dial);
  return g;
}

const MODELS = {
  'handheld-pitot': handheldPitot,
  'pitotless-nozzle': pitotlessNozzle,
};

/** Soft panels for the metal to reflect. */
function studioReflections(renderer) {
  const room = new Scene();
  room.background = new Color(0x8d939a);
  const panel = (w, h, color, position, rotation) => {
    const m = new Mesh(
      new PlaneGeometry(w, h),
      new MeshBasicMaterial({color, side: DoubleSide}),
    );
    m.position.set(...position);
    m.rotation.set(...rotation);
    room.add(m);
  };
  panel(6, 2.2, 0xffffff, [0, 4, 0], [Math.PI / 2, 0, 0]);
  panel(2.4, 4, 0xfff6ea, [4, 1.5, 2], [0, -Math.PI / 2.6, 0]);
  panel(2.4, 4, 0xe9f1ff, [-4, 1.2, -1], [0, Math.PI / 2.4, 0]);
  panel(8, 1.2, 0x2a3340, [0, -2, 0], [-Math.PI / 2, 0, 0]);

  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.04);
  generator.dispose();
  disposeAll(room);
  return target;
}

function disposeAll(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    o.material.roughnessMap?.dispose();
    o.material.dispose();
  });
}

const SECONDS_PER_TURN = 50;
/** How far the camera may tilt, short of straight up and straight down. */
const TILT_LIMIT = 0.1;
/** Pixels a press moves before it's a drag. A finger's is past the ~15 a browser
 * waits before it takes the touch for scrolling or zooming. */
const DRAG_THRESHOLD = {mouse: 4, touch: 16};
/** What each arrow key turns by, in radians: [around, tilt]. */
const KEY_TURNS = {
  ArrowLeft: [Math.PI / 12, 0],
  ArrowRight: [-Math.PI / 12, 0],
  ArrowUp: [0, Math.PI / 18],
  ArrowDown: [0, -Math.PI / 18],
};

/**
 * Moves `camera` round `centre`: by itself while `spin` is on, and wherever
 * `turn` sends it. It eases towards where it's heading, by the clock rather
 * than by the frame, so it moves the same at 60 and 120Hz.
 *
 * Our own rather than three's OrbitControls, which stops for a touch that only
 * scrolls past, blocks pinch-zoom, has no arrow-key turning, and leaves a
 * listener on the document that keeps the whole scene in memory.
 */
function createOrbit(camera, centre, spin) {
  const view = new Spherical().setFromVector3(
    camera.position.clone().sub(centre),
  );
  const heading = {theta: view.theta, phi: view.phi};
  const orbit = {
    spin,
    turn(around, tilt) {
      heading.theta += around;
      heading.phi = Math.min(
        Math.PI - TILT_LIMIT,
        Math.max(TILT_LIMIT, heading.phi + tilt),
      );
    },
    /** @param {number} seconds - since the last update */
    update(seconds) {
      if (orbit.spin) {
        heading.theta -= (seconds * Math.PI * 2) / SECONDS_PER_TURN;
      }
      const ease = 1 - Math.exp(-10 * seconds);
      view.theta += (heading.theta - view.theta) * ease;
      view.phi += (heading.phi - view.phi) * ease;
      camera.position.setFromSpherical(view).add(centre);
      camera.lookAt(centre);
    },
  };
  return orbit;
}

/**
 * Turns the model with a mouse, a finger or the arrow keys. A finger moving up
 * or down scrolls the page instead, and two still zoom it.
 *
 * @returns {() => void} stops listening
 */
function listenForTurns(container, canvas, {turn, onTurn}) {
  canvas.style.touchAction = 'pan-y pinch-zoom';
  let drag = null;

  const down = (event) => {
    // A second finger is a pinch: the first one isn't dragging after all.
    if (!event.isPrimary) drag = null;
    if (!event.isPrimary || event.button !== 0) return;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, on: false};
  };
  const move = (event) => {
    if (event.pointerId !== drag?.id) return;
    // Let go somewhere the canvas couldn't see.
    if (!(event.buttons & 1)) {
      drag = null;
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.on) {
      const isDrag =
        event.pointerType === 'touch'
          ? Math.abs(dx) > DRAG_THRESHOLD.touch && Math.abs(dx) > Math.abs(dy)
          : Math.hypot(dx, dy) > DRAG_THRESHOLD.mouse;
      if (!isDrag) return;
      drag.on = true;
      canvas.setPointerCapture(event.pointerId);
      onTurn();
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    // One turn per frame-height dragged.
    const perPixel = (Math.PI * 2) / (container.clientHeight || 1);
    turn(-dx * perPixel, -dy * perPixel);
  };
  const up = (event) => {
    if (event.pointerId === drag?.id) drag = null;
  };
  // A click would leave the focus here, and the arrow keys then turn the model
  // instead of scrolling the page. Tab still reaches it.
  const keepFocus = (event) => event.preventDefault();
  const key = (event) => {
    const by = KEY_TURNS[event.key];
    if (!by || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault(); // or the page scrolls too
    onTurn();
    turn(...by);
  };

  canvas.addEventListener('mousedown', keepFocus);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  container.addEventListener('keydown', key);
  return () => {
    canvas.removeEventListener('mousedown', keepFocus);
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    container.removeEventListener('keydown', key);
  };
}

/**
 * Shows a model in `container`, filling it, on a clear background. Throws
 * where WebGL isn't available.
 *
 * Dragging turns it, and so do the arrow keys while `container` has the focus.
 * The wheel, a vertical swipe and a pinch are left to the page, so the model
 * never traps someone scrolling past it.
 *
 * @param {HTMLElement} container
 * @param {{
 *   model: string,
 *   spin: boolean,
 *   onTurn?: () => void,
 *   onLost?: () => void,
 * }} options - `spin`: turn slowly by itself; `onTurn`: the visitor turned it;
 *   `onLost`: the browser took the graphics away (a GPU reset, a tab long in the
 *   background) — dispose of this and show something else
 * @returns {{
 *   setRunning: (running: boolean) => void,
 *   setSpin: (spin: boolean) => void,
 *   dispose: () => void,
 * }}
 */
export function showModel(container, {model, spin, onTurn, onLost}) {
  const renderer = new WebGLRenderer({antialias: true, alpha: true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  container.append(canvas);

  const scene = new Scene();
  const reflections = studioReflections(renderer);
  scene.environment = reflections.texture;
  scene.add(new HemisphereLight(0xffffff, 0xd8d2c4, 1));
  const key = new DirectionalLight(0xffffff, 2.2);
  key.position.set(4, 7, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0002;
  const fill = new DirectionalLight(0xfff4e6, 0.5);
  fill.position.set(-5, 3, -4);
  scene.add(key, fill);

  const object = MODELS[model](createMaterials());
  scene.add(object);

  // Stand back far enough to see all of it, a little above and to one side.
  const camera = new PerspectiveCamera(45, 1, 0.01, 500);
  const sphere = new Box3()
    .setFromObject(object)
    .getBoundingSphere(new Sphere());
  const distance =
    (sphere.radius / Math.tan((camera.fov * Math.PI) / 360)) * 1.35;
  camera.position
    .copy(sphere.center)
    .add(new Vector3(1, 0.55, 1.25).normalize().multiplyScalar(distance));
  const reach = sphere.radius * 3;
  Object.assign(key.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
  });
  key.shadow.camera.updateProjectionMatrix();

  const orbit = createOrbit(camera, sphere.center, spin);
  const stopListening = listenForTurns(container, canvas, {
    turn: orbit.turn,
    onTurn: () => onTurn?.(),
  });
  const lost = () => onLost?.();
  canvas.addEventListener('webglcontextlost', lost);

  const fit = () => {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  orbit.update(0);
  fit();
  const resize = new ResizeObserver(fit);
  resize.observe(container);

  let last = 0;
  const frame = (/** @type {number} */ now) => {
    // At most a tenth of a second, so it doesn't leap after a spell off screen.
    orbit.update(Math.min((now - last) / 1000, 0.1));
    last = now;
    renderer.render(scene, camera);
  };

  return {
    setRunning: (running) => renderer.setAnimationLoop(running ? frame : null),
    setSpin: (next) => {
      orbit.spin = next;
    },
    dispose: () => {
      renderer.setAnimationLoop(null);
      resize.disconnect();
      stopListening();
      canvas.removeEventListener('webglcontextlost', lost);
      disposeAll(object);
      reflections.dispose();
      renderer.dispose();
      // Browsers allow only a few at once; don't wait for a clean-up.
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
