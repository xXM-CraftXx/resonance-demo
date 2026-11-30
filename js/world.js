/* ================= 2.5D-WELT =================
   Alle Grafiken sind flache 2D-Pixelbilder auf Ebenen in verschiedener Tiefe.
   Nur die KAMERA ist 3D: bewegt sie sich, entsteht die Parallaxe von selbst. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Group, Mesh, PlaneGeometry, MeshBasicMaterial,
  RingGeometry, AdditiveBlending, WebGLRenderTarget, ShaderMaterial, OrthographicCamera, Vector2, Texture, NearestFilter, SRGBColorSpace, RepeatWrapping, MirroredRepeatWrapping, ClampToEdgeWrapping, Vector3, DoubleSide,
  HalfFloatType, LinearFilter
} from "three";
import { ART } from "./art.js";
import { CFG } from "./config.js";
import { keyName } from "./keys.js";
import { lightFx } from "./settings.js";

export const BW = 3, BH = 1;                            // Masse eines Klotzes (48x16 Pixel = 3:1)
export const slotCenter = i => i * BH + BH / 2;
const SOLID = 2;                                        // Ebene für alles, was im Impact Frame als Umriss erscheint
const GLOW = 3;                                         // Ebene für alles, was leuchten darf (nie die Klötze)
const SUN = 4;                                          // Ebene der unsichtbaren Lichtquelle für die Lichtstrahlen
const FRAME_DIST = 11.5;                                // so weit vor der Kamera schwebt der Vordergrund (Pflanzen am Bildrand)
const EXTEND = 40;                                      // so weit (Welt-Einheiten) setzen sich die Ebenen oben und unten fort
const SUN_AT = [232 / 320, 96 / 180];                   // wo im Himmelsbild die Sonne steht (Anteil von Breite und Höhe): dort beginnen die Strahlen
/* Impact Frame: Umrisse von Turm und Gegnern auf hellem Grund, Speedlines und ein Zackenstern am Treffpunkt */
const IMPACT_VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`;
const IMPACT_FRAGMENT = `
  uniform sampler2D scene, mask; uniform vec3 dark, light; uniform vec2 centre, res; uniform float seed, lines, star;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n * 91.345 + seed * 47.13) * 43758.5453); }
  float luma(vec2 p) { return pow(dot(texture2D(scene, p).rgb, vec3(0.299, 0.587, 0.114)), 0.4545); }
  void main() {
    vec2 p = (floor(vUv * res) + 0.5) / res, o = 1.0 / res;
    float l = luma(p), edge = max(abs(l - luma(p + vec2(o.x, 0.0))), abs(l - luma(p + vec2(0.0, o.y))));
    float m = texture2D(mask, p).a;
    float rim = max(max(texture2D(mask, p + vec2(o.x, 0.0)).a, texture2D(mask, p - vec2(o.x, 0.0)).a),
                    max(texture2D(mask, p + vec2(0.0, o.y)).a, texture2D(mask, p - vec2(0.0, o.y)).a));
    vec2 d = (p - centre) * vec2(res.x / res.y, 1.0);
    float r = length(d), a = atan(d.y, d.x) / 6.28318 + 0.5;
    float n = a * 120.0, k = floor(n), from = 0.16 + hash(k + 7.0) * 0.5;
    float stripe = step(0.5, hash(k)) * step(abs(fract(n) - 0.5), 0.5 * lines * smoothstep(from, from + 0.55, r));
    float v = 1.0 - stripe;                                              // Grund hell, Linien dunkel
    if (rim > 0.35) v = 0.0;                                             // Umriss
    if (m > 0.35) v = max(step(0.74, l), step(0.2, edge));               // Figur dunkel, Kanten und Augen hell
    float s = abs(fract(a * 13.0) - 0.5) * 2.0, spike = star * (0.35 + 1.3 * pow(s, 3.0) * (0.4 + hash(floor(a * 13.0))));
    if (r < spike) v = 1.0; else if (r < spike + 0.012) v = 0.0;
    gl_FragColor = vec4(mix(dark, light, v), 1.0);
  }`;

/* Ebenen von hinten nach vorne.
   z = Tiefe, w = Breite in der Welt, y = Unterkante, follow = wie stark die Ebene mit der Kamera hochfährt,
   drop = so weit sinkt sie bei hohem Turm höchstens ab (damit auch lange Songs nie ins Leere laufen) */
const LAYERS = [
  { name: "himmel",      z: -60,  w: 118, y: -33, follow: 1.00 },
  { name: "berge",       z: -38,  w: 84,  y: -12, follow: 0.92, drop: 5 },
  { name: "wald_hinten", z: -22,  w: 56,  y: -10, follow: 0.80, drop: 16 },
  { name: "wald_mitte",  z: -12,  w: 46,  y: -7,  follow: 0.60, drop: 60 },
  { name: "inseln",      z: -8,   w: 36,  y: 0,   follow: 0.35, tall: 4 },
  { name: "boden",       z: -0.6, w: 20,  y: 0,   follow: 0, drop: 1e9, rise: 8 },
  { name: "vordergrund", z: 6,    w: 19,  y: 0,   follow: 1, frame: true }
];
export const IMAGE_NAMES = [...LAYERS.map(l => l.name), "sockel", "ring", "stein", "normal", "hold", "destroy", "splitter", "waechter", "boss", "fluegel", "angriff", "kristall", "kristall_halb", "leuchtbaum", "leiterbahn", "rune", "echo", "narbe"];
/* Farbstimmung pro Level: färbt nur die Platzhalter ein, eigene Bilder bleiben unverändert */
/* grade = Farbstimmung der Licht-Effekte: tint färbt alles, lift hellt die Schatten in dieser Farbe auf,
   sat = Sättigung, contrast = Kontrast (1 = unverändert), ambient = Grundhelligkeit für die dynamischen Lichter;
   rays = Farbe und Stärke der Lichtstrahlen */
const THEMES = {
  /* Wurzelwald: Abendlicht wie das Startbild. Sturmgipfel: eigene Bilder über der Baumgrenze (Fels, Schnee, Sturmwolken) */
  wald:  { clear: "#0a0c2a", tint: {}, grade: { tint: [0.98, 0.98, 1.03], lift: [0.01, 0.01, 0.05], sat: 1.05, contrast: 1.08, ambient: 0.88 }, rays: { color: "#ffb48c", strength: 0.7 } },
  sturm: { clear: "#070820", tint: { himmel: "#b4b4d8", inseln: "#9894cc" },   // eigene Sturm-Bilder (js/art.js, *_sturm); Himmel leicht gedämpft, damit Blitze ihn aufhellen
           grade: { tint: [0.95, 0.96, 1.05], lift: [0.02, 0.0, 0.06], sat: 0.95, contrast: 1.08, ambient: 0.8 }, rays: { color: "#b9c4ff", strength: 0.45 } }
};

export function createWorld(canvas, fxCanvas, fxRes) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: false });
  renderer.setPixelRatio(1); renderer.setClearColor("#0a0c2a", 1);
  /* Pixelfilter NUR für Effekte: Geschosse und Trümmer (Ebene FX) werden klein gerechnet und
     pixelig vergrössert. Ein Effekt-Pixel ist so gross wie ein Pixel auf den Klötzen. */
  const FX = 1;
  const fx = new WebGLRenderer({ canvas: fxCanvas, antialias: false, alpha: true });
  fx.setPixelRatio(1); fx.setSize(fxRes[0], fxRes[1], false); fx.setClearColor("#000000", 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 16 / 9, 0.1, 300);
  const unit = new PlaneGeometry(1, 1);                 // jedes Objekt ist ein flaches Rechteck
  let theme = "wald", sky = 0, eventDim = 0;            // eventDim: Abdunkeln im Quicktime-Event (0 bis 1)
  const setDim = v => { eventDim = v; };

  const textures = {}, own = {};                        // own = vom Benutzer geladen
  function toTexture(img) {
    const t = new Texture(img); t.magFilter = NearestFilter; t.minFilter = NearestFilter; t.generateMipmaps = false;
    t.colorSpace = SRGBColorSpace; t.needsUpdate = true; return t;
  }

  /* ---------- Dynamische Lichter ----------
     Jede Grafik (über material()) bekommt einen Licht-Shader: leicht abgedunkelte Welt (ambient pro Level bei THEMES),
     dazu bis zu 16 farbige Lichtquellen. Aus Hell-Dunkel-Kanten im Bild entsteht eine Oberfläche, so wirkt das Licht plastisch.
     Lichtquellen kommen aus updateLights() (Steine, Kugeln, Echo, Wächter) und flash() (Treffer, Blitze). */
  const MAX_LIGHTS = 16;
  const LIT = {
    uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new Vector3()) },
    uLightColor: { value: Array.from({ length: MAX_LIGHTS }, () => new Vector3()) },
    uLightRadius: { value: new Array(MAX_LIGHTS).fill(1) },
    uLightCount: { value: 0 }, uAmbient: { value: 1 }, uRelief: { value: 3 }
  };
  const LIT_HEAD = `
    #define MAX_LIGHTS ${MAX_LIGHTS}
    uniform vec3 uLightPos[MAX_LIGHTS]; uniform vec3 uLightColor[MAX_LIGHTS]; uniform float uLightRadius[MAX_LIGHTS];
    uniform int uLightCount; uniform float uAmbient, uLit, uRelief; varying vec3 vWorldPos;
  `;
  const LIT_BODY = `
    if (uLit > 0.0) {
      vec3 light = vec3(uAmbient), N = vec3(0.0, 0.0, 1.0);
      bool shaped = false;
      for (int i = 0; i < MAX_LIGHTS; i++) {
        if (i >= uLightCount) break;
        vec3 d = uLightPos[i] - vWorldPos;
        float att = clamp(1.0 - length(vec3(d.xy, d.z * 0.7)) / uLightRadius[i], 0.0, 1.0);
        if (att <= 0.0) continue;                        // dieses Licht erreicht den Pixel nicht
        #ifdef USE_MAP
          if (!shaped) {                                 // Oberfläche erst ausrechnen, wenn wirklich Licht trifft
            shaped = true;
            vec2 ts = 1.0 / vec2(textureSize(map, 0));
            const vec3 W3 = vec3(0.299, 0.587, 0.114);
            float lx = dot(texture2D(map, vMapUv + vec2(ts.x, 0.0)).rgb, W3) - dot(texture2D(map, vMapUv - vec2(ts.x, 0.0)).rgb, W3);
            float ly = dot(texture2D(map, vMapUv + vec2(0.0, ts.y)).rgb, W3) - dot(texture2D(map, vMapUv - vec2(0.0, ts.y)).rgb, W3);
            N = normalize(vec3(-lx * uRelief, -ly * uRelief, 1.0));
          }
        #endif
        vec3 L = normalize(vec3(d.xy, 1.5));
        light += uLightColor[i] * att * att * (0.3 + 0.7 * max(dot(N, L), 0.0));
      }
      diffuseColor.rgb *= mix(vec3(1.0), light, uLit);
    }
  `;
  function litHook(shader) {                              // wird beim Übersetzen jedes Grafik-Shaders aufgerufen
    const mat = this;
    Object.assign(shader.uniforms, LIT);
    shader.uniforms.uLit = { get value() { const v = mat.userData.lit; return v === "kloetze" ? CFG.licht.kloetze : v ?? 1; } };   // Klötze: live aus der Konfiguration
    shader.vertexShader = "varying vec3 vWorldPos;\n" + shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n  vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = LIT_HEAD + shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n" + LIT_BODY);
  }
  function lit(m, amount = 1) { m.userData.lit = amount; m.onBeforeCompile = litHook; m.customProgramCacheKey = () => "lit"; return m; }
  const flashes = [];
  function flash(x, y, z, color, radius, power, life) {   // kurzes Licht, das ausklingt
    if (flashes.length > 24) flashes.shift();
    flashes.push({ p: new Vector3(x, y, z), c: new Color(color), radius, power, life, max: life });
  }
  const spiritLight = new Color("#dff7ea"), guardLight = new Color("#ff9ab4");
  function updateLights(dt, react) {
    for (let i = flashes.length - 1; i >= 0; i--) if ((flashes[i].life -= dt) <= 0) flashes.splice(i, 1);
    const L = CFG.licht, on = lightFx && L.lichter > 0, list = [];
    if (on) {
      for (const f of flashes) list.push([f.p, f.c, f.radius, f.power * (f.life / f.max)]);
      for (const k of ["L", "R"]) list.push([reactors[k].g.position, tint[k], 8, 0.22 + react[k] * 1.2]);   // Steine flammen bei F / J auf
      for (const s of shots) list.push([s.position, s.children[0].material.color, 4.5, 0.9]);
      if (spirit.visible) list.push([spirit.position, spiritLight, 7, 0.7]);
      if (guardian.visible) list.push([guardian.position, guardLight, 8, 0.5]);
    }
    if (list.length > MAX_LIGHTS) list.sort((a, b) => b[3] - a[3]);   // nur bei zu vielen: die stärksten zuerst
    const n = Math.min(MAX_LIGHTS, list.length);
    for (let i = 0; i < n; i++) {
      const [p, c, r, w] = list[i], k = w * L.lichter;
      LIT.uLightPos.value[i].copy(p); LIT.uLightColor.value[i].set(c.r * k, c.g * k, c.b * k); LIT.uLightRadius.value[i] = r;
    }
    LIT.uLightCount.value = n;
    LIT.uAmbient.value = on ? THEMES[theme].grade.ambient : 1;
    LIT.uRelief.value = L.relief;
  }
  const tex = name => textures[name] || (textures[name] = toTexture(ART[name]()));
  const solid = m => { m.layers.enable(SOLID); return m; };
  const material = (map, opt = {}, amount = 1) => lit(new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, ...opt }), amount);
  const blockMaterial = map => material(map, {}, "kloetze");   // Klötze: nehmen nur einen Teil des Lichts an (CFG.licht.kloetze)
  function flat(mat, w, h, order = 0) {
    const m = new Mesh(unit, mat); m.scale.set(w, h, 1); m.renderOrder = order; return m;
  }

  /* ---------- Ebenen ----------
     centre = Abstand der Plane-Mitte zur Unterkante (bzw. zur Oberkante beim Boden) */
  const layers = {};
  function buildLayer(def, img, custom) {
    const t = toTexture(img), h = def.w * img.height / img.width;
    let w = def.w, total = h, centre = h / 2;
    const copies = def.frame ? 3 : Math.max(5, Math.ceil(4 * EXTEND / def.w) | 1);   // seitlich gespiegelt, mindestens 160 breit (ungerade: Bild bleibt in der Mitte)
    t.wrapS = MirroredRepeatWrapping; t.repeat.x = copies; t.offset.x = -(copies - 1) / 2; w = def.w * copies;
    if (!def.frame) {
      if (def.tall) { t.wrapT = RepeatWrapping; t.repeat.y = def.tall; total = h * def.tall; centre = 0; }  // endlos
      else {                                            // unten wird die letzte Pixelzeile weitergezogen
        /* oben und unten wird die letzte Pixelzeile weitergezogen (der Himmel hört nie auf);
           das Bild selbst liegt im mittleren Drittel, seine Unterkante bleibt an derselben Stelle */
        const extra = Math.max(1, Math.ceil(EXTEND / h));   // so viele Bildhöhen oben und unten dazu
        t.wrapT = ClampToEdgeWrapping; t.repeat.y = 1 + 2 * extra; t.offset.y = -extra; total = h * (1 + 2 * extra);
        centre = (def.rise ? -h + h * def.rise / 64 : 0) + h / 2;   // Boden: Grasnarbe liegt auf Höhe 0
      }
    }
    const old = layers[def.name];
    if (old) { scene.remove(old.mesh); old.mesh.material.map.dispose(); old.mesh.material.dispose(); old.mesh.geometry.dispose(); }
    const mesh = new Mesh(new PlaneGeometry(w, total), material(t, { depthWrite: false, transparent: def.name !== "himmel" }));
    mesh.position.z = def.z; mesh.renderOrder = def.frame ? 10 : -100 + def.z;
    scene.add(mesh); layers[def.name] = { def, mesh, centre, h, custom: !!custom };
    tintLayer(def.name);
  }
  function tintLayer(name) {
    const l = layers[name];
    l.mesh.material.color.set(!l.custom && THEMES[theme].tint[name] || "#ffffff");
  }
  /* Bilder pro Stimmung: «sturm» hat eigene Landschaft (Fels und Schnee statt Wald), sonst die Wald-Bilder */
  const artCache = {};
  const artFor = name => { const key = theme === "sturm" && ART[name + "_sturm"] ? name + "_sturm" : name; return artCache[key] || (artCache[key] = ART[key]()); };
  let layerTheme = "wald";
  for (const def of LAYERS) buildLayer(def, artFor(def.name));
  const clearColor = new Color(THEMES.wald.clear), rayColor = new Color(THEMES.wald.rays.color);   // Farben des Levels, beim Wechsel einmal umgerechnet
  function setTheme(name) {
    theme = name in THEMES ? name : "wald";
    clearColor.set(THEMES[theme].clear); rayColor.set(THEMES[theme].rays.color);
    renderer.setClearColor(clearColor, 1);
    if (layerTheme !== theme) {                         // Landschaft tauschen (eigene PNGs bleiben)
      layerTheme = theme;
      for (const def of LAYERS) if (!layers[def.name].custom && ART[def.name + "_sturm"]) buildLayer(def, artFor(def.name));
    }
    for (const n in layers) tintLayer(n);
    for (const d of rain) d.visible = theme === "sturm";
  }

  /* ---------- Sockel, Technik-Steine, Ringe, Partikel ---------- */
  const base = solid(flat(material(tex("sockel")), 5, 1, -0.5)); base.position.set(0, -0.5, -0.05); scene.add(base);
  const reactors = {};                                  // schweben hinter dem Turm, reagieren auf F und J
  for (const [k, x] of [["L", -7.5], ["R", 7.5]]) {
    const g = new Group(), ring = flat(material(tex("ring"), { depthWrite: false }), 4.6, 4.6, -5), stone = solid(flat(material(tex("stein")), 2.4, 2.4, -4));
    stone.position.z = 0.8; g.add(ring, stone); g.position.set(x, 4, -5); scene.add(g); reactors[k] = { g, stone, ring };
  }
  const rings = [];                                     // grosse Ringe, pulsieren im Takt
  for (let i = 0; i < 5; i++) {
    const r = flat(material(tex("ring"), { depthWrite: false, opacity: 0.55 }), 17, 17, -100 - 10);
    r.userData.y = 5 + i * 17; r.position.set(i % 2 ? 3 : -3, r.userData.y, -16 - (i % 2) * 3); r.renderOrder = -100 + r.position.z; scene.add(r); rings.push(r);
  }
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const motes = [], moteMat = new MeshBasicMaterial({ color: "#ffe3c8", transparent: true, opacity: 0.8, depthWrite: false });
  for (let i = 0; i < 130; i++) {                       // schwebende Pixel in allen Tiefen
    const s = 0.06 + rnd() * 0.06, m = flat(moteMat, s, s, 0);
    m.userData.s = s; m.position.set((rnd() - .5) * 34, rnd() * 40 - 8, -20 + rnd() * 28); m.renderOrder = m.position.z < 0 ? -100 + m.position.z : 5; scene.add(m); motes.push(m);
  }

  /* ---------- Rush: dezent. Der Hintergrund bleibt, die gelandeten Klötze bekommen leuchtende Tech-Narben.
     (Die alten Rush-Effekte im Hintergrund – Bäume, Bahnen, Runen – bleiben aus: rushGoal ist immer 0.) ---------- */
  let rushGoal = 0, rush = 0, rushOn = false;
  const scars = [];
  const setRush = on => { rushOn = on; };
  const glow = name => material(tex(name), { depthWrite: false, blending: AdditiveBlending, opacity: 0, side: DoubleSide }, 0);
  const trees = [];                                     // stehen im mittleren Wald und gehen von innen nach aussen an
  const treeGlow = glow("leuchtbaum");
  [[6.4, 5.6, 0], [9.3, 8.2, 1], [12.6, 6.6, 2], [16.2, 10, 3]].forEach(([x, h, step]) => {
    for (const side of [-1, 1]) {
      const body = flat(material(tex("leuchtbaum"), { depthWrite: false, opacity: 0 }), h / 2, h, -111.9), shine = flat(treeGlow.clone(), h / 2 * 1.14, h * 1.06, -111.8);
      const off = side > 0 ? 0.35 : 0;                  // links und rechts leicht versetzt, wirkt weniger gespiegelt
      body.userData = { x: side * (x + off), h: h - off, step: step + off, shine };
      body.position.z = shine.position.z = -11.9; body.visible = shine.visible = false; scene.add(body, shine); trees.push(body);
      shine.layers.enable(GLOW);
    }
  });
  const TRACE = { inner: 2.7, w: 11, h: 1.65, y: -1.25, slice: 0.14 }, traces = [];
  for (const side of [-1, 1]) {                         // Leiterbahnen laufen vom Sockel nach aussen, ein Lichtstoss je Beat
    const line = flat(glow("leiterbahn"), TRACE.w, TRACE.h, -100.55), spark = flat(glow("leiterbahn"), TRACE.w, TRACE.h, -100.5);
    for (const m of [line, spark]) { m.material.map = m.material.map.clone(); m.material.map.needsUpdate = true; m.position.z = -0.55; m.visible = false; m.layers.enable(GLOW); scene.add(m); }
    traces.push({ side, line, spark });
  }
  const marks = [];
  for (let i = 0; i < 6; i++) {
    const m = flat(glow("rune"), 1.5, 2, -30), side = i % 2 ? 1 : -1;
    m.userData = { x: side * (10.4 - (i >> 1 === 1 ? 1.1 : 0)), y: -1.8 + (i >> 1) * 3.2, step: i >> 1 };
    m.position.z = -3; m.visible = false; m.layers.enable(GLOW); scene.add(m); marks.push(m);
  }
  const moteBase = new Color("#ffe3c8"), moteRush = new Color("#5ff5ff"), dim = new Color("#668aae"), ringRush = new Color("#4aa8c0"), shade = new Color();
  let dimmed = false;
  const forest = LAYERS.find(l => l.name === "wald_mitte");
  function animateRush(time, dt, beat, pulse, focusY) {
    for (let i = scars.length - 1; i >= 0; i--) {         // Narben pulsieren im Takt, nach dem Rush glimmen sie leise weiter
      const s = scars[i]; if (!s.parent || !s.parent.parent) { scars.splice(i, 1); continue; }
      s.material.opacity = rushOn ? 0.55 + 0.45 * pulse : 0.35;
    }
    rush += (rushGoal - rush) * Math.min(1, dt * (rushGoal ? 6 : 3));
    if (rush < 0.005) rush = 0;
    if (rush > 0 || dimmed) {
      for (const name in layers) {                      // Hintergrund dunkel, damit das Leuchten wirkt
        const l = layers[name], color = l.mesh.material.color;
        if (!(name === "himmel" && theme === "sturm")) color.set(!l.custom && THEMES[theme].tint[name] || "#ffffff");
        color.multiply(shade.copy(white).lerp(dim, rush));
      }
      for (const r of [...rings, reactors.L.ring, reactors.R.ring]) r.material.color.copy(white).lerp(ringRush, rush);
    }
    dimmed = rush > 0;
    moteMat.color.copy(moteBase).lerp(moteRush, rush);
    for (const m of motes) m.scale.setScalar(m.userData.s * (1 + rush * 0.5));
    const base = Math.max(focusY - 10.5,           // bei hohem Turm bleiben die Bäume unten im Bild
      forest.y + (focusY - 3) - Math.min((focusY - 3) * (1 - forest.follow), forest.drop) + 2.6);
    for (const body of trees) {
      const u = body.userData, open = Math.max(0, Math.min(1, rush * 2.2 - u.step * 0.3));
      body.visible = u.shine.visible = open > 0;
      body.position.x = u.shine.position.x = u.x; body.position.y = u.shine.position.y = base + u.h / 2;
      const wave = Math.max(0, 1 - (((beat * 1 - u.step * 0.12) % 1) + 1) % 1 * 2.5);   // Lichtwelle wandert nach aussen
      body.material.opacity = open; u.shine.material.opacity = open * (0.15 + 0.75 * wave);
    }
    const open = Math.min(1, rush * 1.4), travel = ((beat % 1) + 1) % 1;
    for (const { side, line, spark } of traces) {
      line.visible = spark.visible = open > 0;
      line.scale.x = side * TRACE.w * open; line.position.set(side * (TRACE.inner + TRACE.w * open / 2), TRACE.y, line.position.z);
      line.material.map.repeat.x = Math.max(0.001, open); line.material.opacity = rush * (0.6 + 0.4 * pulse);
      const at = travel * (1 - TRACE.slice);
      spark.scale.x = side * TRACE.w * TRACE.slice; spark.position.set(side * (TRACE.inner + TRACE.w * (at + TRACE.slice / 2)), TRACE.y, spark.position.z);
      spark.material.map.repeat.x = TRACE.slice; spark.material.map.offset.x = at; spark.material.opacity = rush * (1 - travel * 0.5);
    }
    for (const m of marks) {                            // fahren von aussen ein und leuchten der Reihe nach
      const u = m.userData, lit = Math.floor(Math.abs(beat)) % 3 === u.step, s = lit ? 1 + pulse * 0.25 : 1;
      m.visible = rush > 0; m.material.opacity = rush * (lit ? 1 : 0.3);
      m.position.set(u.x + Math.sign(u.x) * (1 - rush) * 5, focusY + u.y, m.position.z); m.scale.set(1.5 * s, 2 * s, 1);
    }
  }
  function crystallize(mesh, key, half) {               // Rush: Klotz behält Farbe, bekommt leuchtende Tech-Narben
    if (!mesh || mesh.userData.crystal) return;
    let map = own.narbe || tex(half ? "narbe_halb" : "narbe");
    if (mesh.userData.grown) {                          // Halte-Klotz: eigenes, oben/unten nahtloses Muster, pro Etage wiederholt
      map = tex("narbe_lang").clone(); map.wrapT = RepeatWrapping; map.repeat.y = mesh.scale.y / BH; map.needsUpdate = true;
    }
    const scar = new Mesh(mesh.geometry, material(map, { transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.9 }, 0));
    scar.userData.perFloor = !!mesh.userData.grown;     // wächst der Klotz weiter, zählt die Wiederholung mit (setGrow)
    scar.position.z = 0.02; scar.renderOrder = (mesh.renderOrder || 0) + 1; mesh.add(scar); scars.push(scar);
    mesh.userData.crystal = true;
  }

  /* ---------- Regen (nur Sturm) ---------- */
  const rain = [], rainMat = new MeshBasicMaterial({ color: "#b9bcf0", transparent: true, opacity: 0.38, depthWrite: false });
  for (let i = 0; i < 80; i++) {
    const m = flat(rainMat, 0.06, 0.55 + rnd() * 0.5, 3); m.layers.set(FX); m.rotation.z = -0.22; m.visible = false;
    m.position.set((rnd() - .5) * 40, rnd() * 26 - 8, 1 + rnd() * 3); scene.add(m); rain.push(m);
  }

  /* ---------- Klötze ---------- */
  const labels = {};
  function labelTexture(art, label, width = 192) {      // Platzhalter: Pixelbild + Tastenname
    const key = art + label;
    if (!labels[key]) {
      const c = document.createElement("canvas"); c.width = width; c.height = 64;
      const x = c.getContext("2d"); x.imageSmoothingEnabled = false; x.drawImage(ART[art](), 0, 0, width, 64);
      x.fillStyle = "#fff"; x.font = "700 30px \"Exo 2\", sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(label, width / 2, 31, width - 8);
      labels[key] = toTexture(c);
    }
    return labels[key];
  }
  const BLOCK_ART = { F: "normal", J: "normal_rechts", D: "normal_d", K: "normal_k" };        // Farbe richtet sich nach der Taste
  const HALF_ART = { F: "splitter", J: "splitter_rechts", D: "splitter_d", K: "splitter_k" };
  function makeBlock(type, side, key) {
    const k = key || (side === "L" ? "F" : "J"), art = type === "normal" ? BLOCK_ART[k] || "normal" : type;
    const label = type === "destroy" ? keyName("X") : keyName(k) + (type === "hold" ? "  HALTEN" : "");
    const mesh = solid(flat(blockMaterial(own[type] || labelTexture(art, label)), BW, BH));
    scene.add(mesh); return mesh;
  }
  function makeHalf(side, key) {                        // Splitter: halber Klotz
    const k = key || (side === "L" ? "F" : "J"), art = HALF_ART[k] || "splitter", label = keyName(k);
    const mesh = solid(flat(blockMaterial(own.splitter || labelTexture(art, label, 96)), BW / 2, BH));
    scene.add(mesh); return mesh;
  }
  function makeFloor() { const g = new Group(); scene.add(g); return g; }   // Etage aus zwei Hälften
  function clone(mesh) { const c = mesh.clone(); scene.add(c); return c; }
  /* Halte-Klotz: wird Etage für Etage aus Kacheln gebaut statt gestreckt.
     Oben der Rand (Zeilen 0–3 von hold.png), unten der Rand (Zeilen 11–15), dazwischen wiederholt sich die Mitte
     (Zeilen 4–10) nahtlos. Pro Etagenzahl wird die Textur einmal erzeugt. */
  const holdCache = {};
  let holdSrc = null;
  function holdTexture(n) {
    const src = own.hold ? own.hold.image : (holdSrc || (holdSrc = ART.hold()));
    const key = n + (own.hold ? "o" : "");
    if (holdCache[key]) return holdCache[key];
    const w = src.width, u = src.height / 16, c = document.createElement("canvas"); c.width = w; c.height = Math.round(16 * u * n);
    const x = c.getContext("2d"); x.imageSmoothingEnabled = false;
    for (let y = 4 * u; y < c.height - 5 * u; y += 7 * u) x.drawImage(src, 0, 4 * u, w, 7 * u, 0, y, w, Math.min(7 * u, c.height - 5 * u - y));   // Mitte als Kacheln
    x.drawImage(src, 0, 0, w, 4 * u, 0, 0, w, 4 * u);                                                     // oberer Rand
    x.drawImage(src, 0, 11 * u, w, 5 * u, 0, c.height - 5 * u, w, 5 * u);                                 // unterer Rand
    return (holdCache[key] = toTexture(c));
  }
  function growBlock(mesh) {                            // Halte-Klotz wächst als ein Balken
    mesh.material.dispose(); mesh.material = blockMaterial(holdTexture(1));
    mesh.geometry = new PlaneGeometry(1, 1);
    mesh.userData.grown = true; mesh.userData.holdN = 1; setGrow(mesh, 1);
  }
  function setGrow(mesh, floors) {                      // länger werden: bei jeder neuen Etage eine längere Textur, nichts wird verzerrt
    mesh.scale.y = BH * floors;
    for (const c of mesh.children) if (c.userData.perFloor) c.material.map.repeat.y = floors;   // Narben: eine pro Etage, nie gestreckt
    const n = Math.max(1, Math.ceil(floors - 0.05));
    if (mesh.userData.holdN !== n) { mesh.material.map = holdTexture(n); mesh.material.needsUpdate = true; mesh.userData.holdN = n; }
  }

  /* ---------- Bruchstücke ---------- */
  const debris = [];
  function burst(pos, color, n = 18, power = 8, gravity = 16) {
    const mat = new MeshBasicMaterial({ color, transparent: true });
    for (let i = 0; i < n; i++) {
      const m = flat(mat, 0.28, 0.28, 2); m.layers.set(FX); solid(m); m.position.copy(pos); m.position.z += 0.1; scene.add(m);
      debris.push({ m, v: new Vector3((Math.random() - .5) * power, Math.random() * power * 0.8, (Math.random() - .3) * power * 0.7), life: 0.8 + Math.random() * 0.5, gravity });
    }
  }
  const waves = [], hexagon = new RingGeometry(0.88, 1, 6);   // eckige Schockwelle bei perfekten Treffern
  function shockwave(x, y, width) {
    const m = new Mesh(hexagon, new MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }));
    m.layers.set(FX); m.renderOrder = 2; m.position.set(x, y, 0.3); scene.add(m); waves.push({ m, width, age: 0 });
    flash(x, y, 1.2, "#ffffff", 5, 1.1, 0.35);           // Perfekt: kurzer Lichtblitz am Klotz
    for (const side of [-1, 1]) {                             // Blätter fallen, Sporen steigen
      const edge = new Vector3(x + side * width / 2, y, 0.3);
      burst(edge, "#9fd48a", 5, 9, 7); burst(edge, "#fff3c4", 4, 5, -2.5);
    }
  }
  function updateWaves(dt) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i]; w.age += dt;
      const p = Math.min(1, w.age / 0.38), grow = 1 - (1 - p) * (1 - p);
      w.m.scale.set(w.width * (0.62 + grow * 0.75), 0.7 + grow * 1.7, 1); w.m.material.opacity = 1 - p;
      if (p >= 1) { scene.remove(w.m); w.m.material.dispose(); waves.splice(i, 1); }
    }
  }
  function updateDebris(dt) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i]; d.life -= dt; d.v.y -= d.gravity * dt; d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.z += dt * 5; const s = 0.28 * Math.max(0, Math.min(1, d.life * 2)); d.m.scale.set(s, s, 1);
      if (d.life <= 0) { scene.remove(d.m); debris.splice(i, 1); }
    }
  }

  /* ---------- Gegner im Quicktime-Event ---------- */
  const guardian = new Group(); scene.add(guardian); guardian.visible = false;
  const halo = flat(material(tex("ring"), { color: "#e08fa2", depthWrite: false }), 8.4, 8.4, -3);
  const guard = solid(flat(material(tex("waechter")), 5.6, 5.6, -2)); guard.position.z = 0.7;
  halo.position.z = -0.7; guardian.add(halo, guard);
  const spirit = new Group(); scene.add(spirit); spirit.visible = false;   // Tutorial: das Echo (schwebendes Licht) wirft zum Training
  const spiritBody = solid(flat(material(tex("echo"), { depthWrite: false }), 2.6, 2.6, -2));   // 24x24 Pixel
  spiritBody.position.z = 0.7; spirit.add(spiritBody);
  const shots = [];
  function makeShot(color) {                            // Farbe zeigt die Seite; eigene Bilder bleiben ungefärbt
    const group = new Group(), m = flat(material(own.angriff || tex("angriff"), { color: own.angriff ? "#ffffff" : color }), 1.5, 1.5, 1);
    m.layers.set(FX); solid(m); group.add(m); scene.add(group); shots.push(group); return group;
  }
  function removeShot(m) { scene.remove(m); const i = shots.indexOf(m); if (i >= 0) shots.splice(i, 1); }

  /* ---------- Strahlen und Blitze (pixelig) ---------- */
  const beams = new Set();
  function makeBeam(color) {
    const m = flat(new MeshBasicMaterial({ color, transparent: true, depthWrite: false }), 1, 1, 2); m.layers.set(FX); solid(m); scene.add(m); beams.add(m); return m;
  }
  function setBeam(m, a, b, width) {
    const dx = b.x - a.x, dy = b.y - a.y;
    m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); m.rotation.z = Math.atan2(dy, dx); m.scale.set(Math.hypot(dx, dy), width, 1);
  }
  function removeBeam(m) { scene.remove(m); m.material.dispose(); beams.delete(m); }
  const bolts = [];
  function lightning(x, top, z = -18) {                 // gezackter Blitz in der Ferne
    let p = new Vector3(x, top, z);
    for (let i = 0; i < 7; i++) {
      const q = new Vector3(p.x + (Math.random() - .5) * 3.4, p.y - 1.6 - Math.random(), z);
      const m = makeBeam("#eeeaff"); setBeam(m, p, q, 0.3 - i * 0.025); bolts.push({ m, life: 0.22 }); p = q;
    }
    sky = 1;
    flash(x, top - 6, z + 4, "#c9c8ff", 30, 2.2, 0.3);  // der Blitz erhellt kurz die Umgebung
  }

  /* ---------- Boss (Level 2) und seine Vorzeichen ---------- */
  function makeBoss(dark) {
    const group = new Group(), opt = { side: DoubleSide, depthWrite: false };
    const wl = flat(material(tex("fluegel"), opt), 7.5, 5, dark ? -130 : -3), wr = flat(material(tex("fluegel"), opt), 7.5, 5, dark ? -130 : -3);
    const body = flat(material(tex("boss"), opt), 5.6, 5.6, dark ? -129 : -2);
    wl.position.x = -5; wr.position.x = 5; wl.scale.x = -7.5;
    group.add(wl, wr, body); group.visible = false; scene.add(group);
    if (!dark) [wl, wr, body].forEach(solid);
    const parts = [wl, wr, body];
    if (dark) parts.forEach(m => m.material.color.set("#0b0a16"));
    const eyes = [];
    if (dark) for (const x of [-0.45, 0.45]) {
      const e = flat(new MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }), 0.5, 0.2, -128); e.position.set(x, 1.65, 0.05); group.add(e); eyes.push(e);
    }
    return { group, wl, wr, body, eyes, parts };
  }
  const boss = makeBoss(false), shadow = makeBoss(true);
  const nearWing = flat(material(tex("fluegel"), { side: DoubleSide, depthWrite: false, color: "#0b0a16" }), 17, 11, 9); nearWing.visible = false; scene.add(nearWing);
  function flap(b, time, speed, amount) { const a = Math.sin(time * speed) * amount; b.wr.rotation.z = a; b.wl.rotation.z = -a; }
  /* teaser: { type, p (0..1), focus, flash (0..1) } oder null */
  function setTeaser(t, time) {
    shadow.group.visible = false; nearWing.visible = false;
    if (!t) return;
    if (t.type === "wing") {                            // riesiger Flügel rauscht oben vorbei
      nearWing.visible = true; nearWing.position.set(22 - t.p * 44, t.focus + 6.2 - Math.sin(t.p * Math.PI) * 1.4, 4);
      nearWing.rotation.z = -0.25 + t.p * 0.5; nearWing.material.opacity = 0.92; return;
    }
    const g = shadow.group; g.visible = true;
    let x = 0, y = t.focus + 5, z = -30, s = 1.5, opacity = 0.9, eyes = 0;
    if (t.type === "silhouette") { x = -9; opacity = Math.min(1, t.flash * 1.4 + (Math.sin(t.p * 40) > 0.85 ? 0.5 : 0)); eyes = opacity; }
    if (t.type === "flyby") { x = -34 + t.p * 68; y = t.focus + 6 + Math.sin(t.p * Math.PI) * 3; s = 1.25; }
    if (t.type === "approach") { x = Math.sin(t.p * 5) * 3; z = -36 + t.p * 17; y = t.focus + 2.5 + t.p * 4; s = 1.7; opacity = 0.4 + 0.6 * t.p; eyes = Math.min(1, t.p * 2); }
    if (t.type === "circle") { x = Math.sin(t.p * Math.PI * 3) * 18; y = t.focus + 8 + Math.cos(t.p * Math.PI * 3) * 2; z = -34; s = 0.8; opacity = 0.75; }
    g.position.set(x, y, z); g.scale.setScalar(s);
    const order = -100 + z; shadow.wl.renderOrder = shadow.wr.renderOrder = order; shadow.body.renderOrder = order + 0.1;
    for (const e of shadow.eyes) { e.renderOrder = order + 0.2; e.material.opacity = eyes; }
    for (const m of shadow.parts) m.material.opacity = opacity;
    flap(shadow, time, t.type === "flyby" ? 7 : 3, 0.32);
  }

  /* ---------- eigene Bilder einsetzen ---------- */
  function setImage(name, img) {
    const probe = document.createElement("canvas"); probe.width = probe.height = 1;
    probe.getContext("2d").drawImage(img, 0, 0, 1, 1);
    probe.getContext("2d").getImageData(0, 0, 1, 1);    // wirft bei gesperrten Dateien
    const def = LAYERS.find(l => l.name === name);
    if (def) { buildLayer(def, img, true); return; }
    const t = toTexture(img); own[name] = t;
    const swap = m => { m.material.map = t; m.material.needsUpdate = true; };
    if (name === "sockel") swap(base);
    else if (name === "ring") { rings.forEach(swap); swap(reactors.L.ring); swap(reactors.R.ring); swap(halo); halo.material.color.set("#ffffff"); }
    else if (name === "stein") { swap(reactors.L.stone); swap(reactors.R.stone); }
    else if (name === "waechter") swap(guard);
    else if (name === "echo") swap(spiritBody);
    else if (name === "leuchtbaum") { for (const body of trees) { swap(body); swap(body.userData.shine); } }
    else if (name === "leiterbahn") { for (const x of traces) for (const m of [x.line, x.spark]) { m.material.map = t.clone(); m.material.map.needsUpdate = true; } }
    else if (name === "rune") marks.forEach(swap);
    else if (name === "boss") { swap(boss.body); swap(shadow.body); }
    else if (name === "fluegel") { for (const m of [boss.wl, boss.wr, shadow.wl, shadow.wr, nearWing]) swap(m); }
  }
  const ownImage = name => own[name] ? own[name].image : null;   // eigenes Bild für Anzeigen ausserhalb der 3D-Welt
  const templates = () => Object.fromEntries(IMAGE_NAMES.map(n => [n, ART[n]().toDataURL("image/png")]));

  const tint = { L: new Color("#6fb6ff"), R: new Color("#ffb25e") }, white = new Color("#ffffff");
  const frameOffset = new Vector3();
  function animate(time, dt, beat, pulse, energy, react, focusY) {
    const rise = focusY - 3;
    for (const n in layers) {
      const { def, mesh, centre, h } = layers[n], sink = rise * (1 - def.follow);
      if (def.frame) {                                  // Rahmen klebt am Bildschirm: immer zur Kamera gedreht und so gross wie das Bild
        const viewH = 2 * Math.tan(camera.fov * Math.PI / 360) * FRAME_DIST;   // sichtbare Höhe in diesem Abstand
        mesh.quaternion.copy(camera.quaternion); mesh.scale.setScalar(viewH / h * 1.06);   // 6 % Rand, damit das Wippen keine Kante zeigt
        frameOffset.set(Math.sin(time * 0.6) * 0.1, -pulse * energy * 0.12, -FRAME_DIST).applyQuaternion(camera.quaternion);
        mesh.position.copy(camera.position).add(frameOffset);
      } else if (def.tall) {                            // Bild läuft endlos nach unten durch
        mesh.position.y = focusY + def.y; mesh.material.map.offset.y = (sink / h) % 1;
      } else mesh.position.y = def.y + centre + rise - Math.min(sink, def.drop || 0);
    }
    for (const k of ["L", "R"]) {
      const r = react[k], o = reactors[k];
      o.g.position.y = focusY + 1 + Math.sin(time * 1.3 + (k === "L" ? 0 : 2)) * 0.4 + r * 0.8;
      o.g.scale.setScalar(1 + r * 0.35); o.ring.rotation.z += dt * (0.4 + energy * 1.6 + r * 6);
      o.stone.material.color.copy(white).lerp(tint[k], r);
    }
    rings.forEach((r, i) => { if (r.position.y < focusY - 28) r.position.y += 85; else if (r.position.y > focusY + 57) r.position.y -= 85; const s = 17 * (1 + pulse * (0.06 * energy + 0.1 * rush)); r.scale.set(s, s, 1); r.material.opacity = 0.55 - 0.2 * rush + 0.35 * rush * pulse; r.rotation.z += dt * (i % 2 ? -1 : 1) * (0.05 + energy * 0.35); });
    for (const m of motes) {
      m.position.y += dt * (0.4 + energy * 3.5);
      if (m.position.y > focusY + 22) m.position.y -= 40; else if (m.position.y < focusY - 20) m.position.y += 40;
    }
    halo.rotation.z -= dt * 0.9; guard.rotation.z = Math.sin(time * 1.7) * 0.06;
    flap(boss, time, 5, 0.28);
    sky *= Math.pow(0.002, dt);
    if (theme === "sturm" && layers.himmel) {          // Himmel blitzt auf
      const base = new Color(!layers.himmel.custom && THEMES.sturm.tint.himmel || "#ffffff");
      layers.himmel.mesh.material.color.copy(base).lerp(white, sky * 0.85);
      for (const d of rain) { d.position.y -= dt * (18 + energy * 10); d.position.x -= dt * 4; if (d.position.y < focusY - 9) { d.position.y += 24; d.position.x = (Math.random() - .5) * 40; } else if (d.position.y > focusY + 18) d.position.y -= 24; }
    }
    for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.life -= dt; b.m.material.opacity = Math.max(0, b.life / 0.22); if (b.life <= 0) { removeBeam(b.m); bolts.splice(i, 1); } }
    for (const s of shots) s.children[0].rotation.z += dt * 7;
    updateDebris(dt); updateWaves(dt); animateRush(time, dt, beat, pulse, focusY); updateLights(dt, react);
  }
  function clear(list) {
    for (const m of list) if (m) { scene.remove(m); if (m.userData.grown) { m.geometry.dispose(); m.material.dispose(); } }
  }
  function reset() { rush = rushGoal = 0; for (const m of [...beams]) removeBeam(m); bolts.length = 0; sky = 0; boss.group.visible = shadow.group.visible = nearWing.visible = false; for (const r of rings) r.position.y = r.userData.y; for (const s of [...shots]) removeShot(s); for (const d of debris) scene.remove(d.m); debris.length = 0; for (const w of waves) { scene.remove(w.m); w.m.material.dispose(); } waves.length = 0; guardian.visible = spirit.visible = false; flashes.length = 0; }
  const v = new Vector3();
  /* Bildpunkte: Anzeigen rechnen im Bereich 0..w (320 breit); bei breiten Bildschirmen liegt links und rechts Rand (margin, Anteil von w) */
  let margin = 0;
  const setMargin = m => { margin = m; };
  function project(x, y, z, w, h) { v.set(x, y, z).project(camera); return [((v.x + 1) / 2 * (1 + 2 * margin) - margin) * w, (1 - v.y) / 2 * h]; }
  function unproject(sx, sy, z) {                       // Bildpunkt (0 bis 1) -> Punkt in der Welt auf der Ebene z
    const p = new Vector3((sx + margin) / (1 + 2 * margin) * 2 - 1, 1 - sy * 2, 0.5).unproject(camera).sub(camera.position);
    return p.multiplyScalar((z - camera.position.z) / p.z).add(camera.position);
  }

  /* ---------- Impact Frame: Szene klein rendern, dann zweifarbig ausgeben (ein Standbild je Frame) ---------- */
  const target = () => new WebGLRenderTarget(fxRes[0], fxRes[1], { magFilter: NearestFilter, minFilter: NearestFilter });
  const shot = target(), cut = target(), flatScene = new Scene(), flatCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = { scene: { value: shot.texture }, mask: { value: cut.texture }, dark: { value: new Vector3() }, light: { value: new Vector3() },
                     centre: { value: new Vector2() }, res: { value: new Vector2(...fxRes) }, seed: { value: 0 }, lines: { value: 1 }, star: { value: 0 } };
  const screen = new Mesh(unit, new ShaderMaterial({ uniforms, vertexShader: IMPACT_VERTEX, fragmentShader: IMPACT_FRAGMENT, depthTest: false, depthWrite: false }));
  screen.frustumCulled = false; flatScene.add(screen);
  const rgb = (v, hex) => v.set(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
  let held = null;                                      // welches Standbild gerade aufgenommen ist
  function renderImpact(f) {
    if (held !== f.key) {
      held = f.key;
      camera.layers.set(0); camera.layers.enable(FX);
      renderer.setRenderTarget(shot); renderer.render(scene, camera);
      camera.layers.set(SOLID); renderer.setClearColor("#000000", 0);
      renderer.setRenderTarget(cut); renderer.render(scene, camera);
      renderer.setClearColor(clearColor, 1); camera.layers.set(0);
      const at = project(f.point.x, f.point.y, f.point.z, 1, 1);
      uniforms.centre.value.set(Math.max(0.08, Math.min(0.92, at[0])), Math.max(0.12, Math.min(0.88, 1 - at[1])));
    }
    rgb(uniforms.dark.value, f.dark); rgb(uniforms.light.value, f.light);
    uniforms.seed.value = f.seed; uniforms.lines.value = f.lines; uniforms.star.value = f.star;
    renderer.setRenderTarget(null); renderer.render(flatScene, flatCamera); fx.clear();
  }

  /* ---------- Licht-Effekte ----------
     Lichtstrahlen: Die Sonne im Himmelsbild strahlt, alles davor (Berge, Wald, Turm) wirft Schatten in die Strahlen.
     Leuchten: nur Dinge auf der Ebene GLOW (Neon im Rush) und Effekte (Blitze, Geschosse), nie die Klötze.
     Danach Farbstimmung und Vignette. Stärken in js/config.js (CFG.licht), Farben pro Level oben bei THEMES. */
  const sunTex = (() => {                                // weicher runder Lichtfleck
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new Texture(c); t.needsUpdate = true; return t;
  })();
  const sun = new Mesh(unit, new MeshBasicMaterial({ map: sunTex, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  sun.layers.set(SUN); sun.scale.set(14, 14, 1); scene.add(sun);   // nur für die Strahlen, im normalen Bild unsichtbar
  function placeSun() {                                  // dorthin, wo die Sonne im Himmelsbild gemalt ist
    const l = layers.himmel;
    sun.position.set(l.mesh.position.x + (SUN_AT[0] - 0.5) * l.def.w, l.mesh.position.y - l.h / 2 + (1 - SUN_AT[1]) * l.h, l.def.z + 0.5);
  }
  const post = (() => {
    const half = { type: HalfFloatType, magFilter: NearestFilter, minFilter: NearestFilter };   // halbe Fliesskommazahlen: keine Farbstufen
    const soft = { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter };
    const t = { scene: new WebGLRenderTarget(1, 1, half), fx: new WebGLRenderTarget(fxRes[0], fxRes[1], soft),
                glow: new WebGLRenderTarget(1, 1, soft), occ: new WebGLRenderTarget(1, 1, soft), sun: new WebGLRenderTarget(1, 1, soft),
                rays: new WebGLRenderTarget(1, 1, soft), a: new WebGLRenderTarget(1, 1, soft), b: new WebGLRenderTarget(1, 1, soft),
                acc: [new WebGLRenderTarget(1, 1, soft), new WebGLRenderTarget(1, 1, soft)] };
    let accIndex = 0, frameNo = 0, glowEmpty = false, bloomEmpty = false;
    const transparent = new Color(0);
    const pass = (fragmentShader, uniforms) => new ShaderMaterial({ uniforms, vertexShader: IMPACT_VERTEX, fragmentShader, depthTest: false, depthWrite: false });
    const bright = pass(`
      uniform sampler2D glowTex, fxTex; varying vec2 vUv;
      void main() {                                     // was leuchten darf: Neon und Effekte
        vec4 a = texture2D(glowTex, vUv), f = texture2D(fxTex, vUv);
        gl_FragColor = vec4(max(a.rgb * a.a, f.rgb * f.a), 1.0);
      }`, { glowTex: { value: t.glow.texture }, fxTex: { value: t.fx.texture } });
    const blur = pass(`
      uniform sampler2D src; uniform vec2 dir; varying vec2 vUv;
      void main() {                                     // weichzeichnen in eine Richtung (zweimal: waagrecht, senkrecht)
        vec3 s = texture2D(src, vUv).rgb * 0.227027;
        s += (texture2D(src, vUv + dir * 1.3846).rgb + texture2D(src, vUv - dir * 1.3846).rgb) * 0.316216;
        s += (texture2D(src, vUv + dir * 3.2308).rgb + texture2D(src, vUv - dir * 3.2308).rgb) * 0.070270;
        gl_FragColor = vec4(s, 1.0);
      }`, { src: { value: null }, dir: { value: new Vector2() } });
    const rays = pass(`
      uniform sampler2D sunTex, occTex; uniform vec2 center; uniform float reach, seed; varying vec2 vUv;
      void main() {                                     // Strahlen: vom Bildpunkt Richtung Sonne sammeln, was Licht ist und nicht verdeckt
        vec2 step = (vUv - center) * reach / 48.0;
        vec2 uv = vUv - step * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + seed) * 43758.5453);   // feines Rauschen statt Stufen
        float fall = 1.0; vec3 sum = vec3(0.0);
        for (int i = 0; i < 48; i++) {
          uv -= step;
          sum += texture2D(sunTex, uv).rgb * (1.0 - texture2D(occTex, uv).a) * fall;
          fall *= 0.955;
        }
        gl_FragColor = vec4(sum / 14.0, 1.0);
      }`, { sunTex: { value: t.sun.texture }, occTex: { value: t.occ.texture }, center: { value: new Vector2(0.5, 0.8) }, reach: { value: 0.85 }, seed: { value: 0 } });
    const settle = pass(`
      uniform sampler2D prev, cur; varying vec2 vUv;
      void main() { gl_FragColor = vec4(mix(texture2D(prev, vUv).rgb, texture2D(cur, vUv).rgb, 0.22), 1.0); }   // ruhig: neues Bild nur zu 22 %
    `, { prev: { value: null }, cur: { value: t.rays.texture } });
    const compose = pass(`
      uniform sampler2D scene, bloom, raysTex; uniform float glow, rayStrength, vignette, sat, contrast, aspect, dim; uniform vec3 tint, lift, rayColor; varying vec2 vUv;
      vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main() {
        vec3 c = texture2D(scene, vUv).rgb + texture2D(bloom, vUv).rgb * glow + texture2D(raysTex, vUv).rgb * rayColor * rayStrength;
        c = toSRGB(max(c, 0.0));
        c = c * tint + lift * (1.0 - c);                // Farbstimmung
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, sat);
        c = (c - 0.5) * contrast + 0.5;
        float v = smoothstep(0.55, 1.1, length((vUv - 0.5) * vec2(aspect, 1.0) * 1.15));
        c *= (1.0 - vignette * v) * (1.0 - dim * (0.12 + 0.5 * v));   // dunkle Ränder; im Event dunkler, die Mitte bleibt hell
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`, { scene: { value: t.scene.texture }, bloom: { value: t.a.texture }, raysTex: { value: t.rays.texture }, glow: { value: 0 }, rayStrength: { value: 0 },
            vignette: { value: 0 }, dim: { value: 0 }, sat: { value: 1 }, contrast: { value: 1 }, aspect: { value: 16 / 9 },
            tint: { value: new Vector3(1, 1, 1) }, lift: { value: new Vector3() }, rayColor: { value: new Color() } });
    const quad = new Mesh(unit, bright); quad.frustumCulled = false;
    const quadScene = new Scene(); quadScene.add(quad);
    const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quadScene, flatCamera); };
    const layerTo = (mask, target, hideSky, what = scene) => {   // nur bestimmte Ebenen in ein Zwischenbild, mit durchsichtigem Grund
      const lights = LIT.uLightCount.value; LIT.uLightCount.value = 0;   // Hilfsbilder brauchen kein Licht
      camera.layers.set(mask); if (hideSky) layers.himmel.mesh.visible = false;
      renderer.setRenderTarget(target); renderer.render(what, camera);
      layers.himmel.mesh.visible = true; LIT.uLightCount.value = lights;
    };
    const clearTo = target => { renderer.setRenderTarget(target); renderer.clear(); };
    function resize(w, h) {
      t.scene.setSize(w, h);
      const qw = Math.max(1, Math.round(w / 4)), qh = Math.max(1, Math.round(h / 4));   // Licht in Viertel-Auflösung
      for (const k of ["glow", "occ", "sun", "rays", "a", "b"]) t[k].setSize(qw, qh);
      for (const r of t.acc) r.setSize(qw, qh);
      compose.uniforms.aspect.value = w / h;
    }
    const sp = new Vector3();
    function render() {
      const L = CFG.licht, th = THEMES[theme], gr = th.grade;
      camera.layers.set(0); renderer.setRenderTarget(t.scene); renderer.render(scene, camera);
      renderer.setClearColor(transparent, 0);
      if (rush > 0.001) { layerTo(GLOW, t.glow); glowEmpty = false; }   // Neon gibt es nur im Rush
      else if (!glowEmpty) { clearTo(t.glow); glowEmpty = true; }
      const effectsOn = waves.length || debris.length || bolts.length || shots.length || beams.size;   // leuchtende Effekte unterwegs?
      if (effectsOn) layerTo(FX, t.fx);
      if (frameNo++ % 2 === 0) {                        // Schatten der Strahlen nur jedes 2. Bild (wird ohnehin weich gemittelt)
        layerTo(0, t.occ, true);                        // was die Sonne verdeckt (alles ausser dem Himmel)
        placeSun(); layerTo(SUN, t.sun, false, sun);   // nur die Sonne, nicht die ganze Szene
      }
      renderer.setClearColor(clearColor, 1); camera.layers.set(0);
      /* Leuchten: nur, wenn etwas leuchtet */
      if (effectsOn || !glowEmpty) {
        if (!effectsOn) clearTo(t.fx);
        draw(bright, t.a); bloomEmpty = false;
        for (const spread of [1, 2]) {
          blur.uniforms.src.value = t.a.texture; blur.uniforms.dir.value.set(spread / t.a.width, 0); draw(blur, t.b);
          blur.uniforms.src.value = t.b.texture; blur.uniforms.dir.value.set(0, spread / t.a.height); draw(blur, t.a);
        }
      } else if (!bloomEmpty) { clearTo(t.a); bloomEmpty = true; }
      /* Lichtstrahlen (übersprungen, wenn sie aus sind) */
      const rayStrength = L.strahlen * th.rays.strength * (1 + sky * 2.5);
      if (rayStrength > 0) {
        sp.copy(sun.position).project(camera);
        rays.uniforms.center.value.set((sp.x + 1) / 2, (sp.y + 1) / 2); rays.uniforms.reach.value = L.strahlenLaenge;
        rays.uniforms.seed.value = (rays.uniforms.seed.value + 0.618) % 10;
        draw(rays, t.rays);
        settle.uniforms.prev.value = t.acc[accIndex].texture; accIndex = 1 - accIndex; draw(settle, t.acc[accIndex]);
        compose.uniforms.raysTex.value = t.acc[accIndex].texture;
      }
      /* Zusammensetzen */
      const u = compose.uniforms;
      u.glow.value = L.leuchten; u.rayStrength.value = rayStrength; u.rayColor.value.copy(rayColor);
      u.vignette.value = L.vignette; u.dim.value = eventDim; u.sat.value = gr.sat + 0.12 * rush; u.contrast.value = gr.contrast + 0.04 * rush;
      u.tint.value.set(...gr.tint); u.lift.value.set(...gr.lift);
      draw(compose, null);
      camera.layers.set(FX); fx.render(scene, camera); camera.layers.set(0);   // Pixel-Effekte bleiben scharf obendrauf
    }
    return { resize, render };
  })();

  function render(impact) {
    if (impact) return renderImpact(impact);
    if (lightFx) return post.render();
    camera.layers.set(0); renderer.render(scene, camera);
    camera.layers.set(FX); fx.render(scene, camera);
    camera.layers.set(0);
  }
  function resize(w, h) {                                // volle Bildschirmauflösung
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();   // breiter Bildschirm: gleiche Höhe, mehr Welt an den Seiten
    const size = renderer.getDrawingBufferSize(new Vector2()); post.resize(size.x, size.y);
    render();
  }

  return { setMargin, renderer, scene, camera, guardian, spirit, boss, setTheme, setTeaser, lightning, makeHalf, makeFloor, clone, makeBeam, setBeam, removeBeam, makeBlock, growBlock, setGrow, burst, makeShot, removeShot, shockwave, flash, setDim, setRush, crystallize, setImage, ownImage, templates, animate, clear, reset, project, unproject,
           render, resize };
}
