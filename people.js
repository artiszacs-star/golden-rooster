// The three people at the table: realistic 3D characters drawn on one canvas above the 2D table.
// Models: MakeHuman / humanforge assets, CC0 1.0.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const TABLE = 1, EYE = .7, FAR = 2.6; // table height, camera above it, camera distance to the dealer (metres)
let beat = 1; const ez = r => 1 - (1 - r) ** beat; // smoothing that does not depend on the frame rate
const UP = V(0, 1, 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export async function people(api) {
  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  const R = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02;
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  R.autoClear = false;
  const env = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), .04).texture;
  const cam = new T.PerspectiveCamera(30, 1, .1, 12);

  const stage = () => {
    const s = new T.Scene(); s.environment = env; s.environmentIntensity = .38;
    const key = new T.DirectionalLight('#ffe6c6', 2.5); key.position.set(-1.1, 3.6, 2.4); key.target.position.set(0, 1.2, 0);
    const warm = new T.DirectionalLight('#ffa860', 1.5); warm.position.set(1.8, 2.2, -1.6); warm.target.position.set(0, 1.4, 0);
    const felt = new T.HemisphereLight('#ffd9b0', '#2a7a5c', .55);
    s.add(key, key.target, warm, warm.target, felt); return { s, key };
  };
  const A = stage(), B = stage();
  A.key.castShadow = true; A.key.shadow.mapSize.set(1024, 1024); A.key.shadow.radius = 5; A.key.shadow.bias = -.0006; A.key.shadow.normalBias = .02;
  Object.assign(A.key.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -.9, near: .5, far: 6 });
  // the table hides the dealer below its edge and catches the shadows of her hands
  const top = new T.Mesh(new T.PlaneGeometry(8, 3), new T.ShadowMaterial({ opacity: .38, depthWrite: true }));
  top.rotation.x = -Math.PI / 2; top.position.set(0, TABLE, 1.5); top.receiveShadow = true; top.renderOrder = -1;
  const edge = new T.Mesh(new T.PlaneGeometry(8, 1), new T.MeshBasicMaterial({ colorWrite: false }));
  edge.position.set(0, TABLE - .5 + .019, 0); edge.renderOrder = -2;
  A.s.add(top, edge);

  const loader = new GLTFLoader().register(p => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'plain-images' }; }); // images through <img>, not fetch
  const load = async n => { const t = atob((await import(`./${n}.js`)).default), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return loader.parseAsync(b.buffer, ''); };
  const files = await Promise.all(['dealer', 'oscar', 'ruby'].map(load));

  function person(gltf) {
    const root = gltf.scene, bones = {}, faces = [], tips = [];
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o;
      if (!o.isMesh) return;
      o.frustumCulled = false; o.castShadow = true;
      if (o.morphTargetDictionary) faces.push(o);
      const m = o.material, n = m.name || o.name; m.envMapIntensity = 1;
      for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 4;
      if (/^body/.test(n)) { m.roughness = .52; }
      else if (/^eyes/.test(n)) { m.roughness = .22; o.renderOrder = 1; o.castShadow = false; }
      else if (/^(eyebrows|eyelashes)/.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0; o.renderOrder = 2; o.castShadow = false; }
      else if (/^clothes/.test(n)) { m.side = T.DoubleSide; m.shadowSide = T.FrontSide; }
      else if (/^hair/.test(n)) {
        const shade = x => { x.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(.35,1.,smoothstep(.05,.85,diffuseColor.a));'); }; };
        m.alphaTest = .5; m.transparent = false; m.depthWrite = true; m.side = T.DoubleSide; m.roughness = .6; if (m.normalMap) m.normalScale.setScalar(.45); shade(m);
        const soft = m.clone(); soft.alphaTest = .04; soft.transparent = true; soft.depthWrite = false; shade(soft); tips.push([o, soft]);
      }
    });
    for (const [o, soft] of tips) { const t = new T.SkinnedMesh(o.geometry, soft); t.bind(o.skeleton, o.bindMatrix); t.bindMode = o.bindMode; t.frustumCulled = false; t.renderOrder = 3; o.parent.add(t); t.position.copy(o.position); t.quaternion.copy(o.quaternion); t.scale.copy(o.scale); }
    const wp = n => bones[n].getWorldPosition(V()), P = { root, bones, face: {}, arm: {}, rest: {}, t: Math.random() * 9 };
    for (const n in bones) P.rest[n] = bones[n].quaternion.clone();
    P.headY = wp('Head').y; P.head0 = wp('Head');
    for (const side of ['Left', 'Right']) {
      const s = wp(side + 'Arm'), e = wp(side + 'ForeArm'), w = wp(side + 'Hand'), mid = wp(side + 'HandMiddle1'), ix = wp(side + 'HandIndex1'), pk = wp(side + 'HandPinky1');
      const f = mid.clone().sub(w).normalize(), across = ix.clone().sub(pk).normalize(), n = f.clone().cross(across).normalize();
      if (side == 'Left') n.negate();
      P.arm[side] = { a: e.distanceTo(s), b: w.distanceTo(e), basis: frame(f, n), hand: bones[side + 'Hand'].getWorldQuaternion(new T.Quaternion()) };
    }
    P.set = (k, v) => { for (const m of faces) { const i = m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = v; } };
    P.mix = (k, v, r = .14) => { const c = P.face[k] = (P.face[k] ?? 0) + (v - (P.face[k] ?? 0)) * ez(r); P.set(k, c); };
    return P;
  }
  // orientation from the direction of the fingers and the back of the hand
  function frame(f, up) { const z = f.clone().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); }
  const q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion();
  function turnWorld(bone, delta) { bone.getWorldQuaternion(q1); q1.premultiply(delta); bone.parent.getWorldQuaternion(q2).invert(); bone.quaternion.copy(q2.multiply(q1)); bone.updateMatrixWorld(true); }
  function aim(bone, from, to) { turnWorld(bone, q3.setFromUnitVectors(from.normalize(), to.normalize())); }
  function reset(P, names) { for (const n of names) P.bones[n].quaternion.copy(P.rest[n]); }

  function reach(P, side, target, pole, fingers, palmUp, curl) {
    const b = P.bones, m = P.arm[side], arm = b[side + 'Arm'], fore = b[side + 'ForeArm'], hand = b[side + 'Hand'];
    const S = arm.getWorldPosition(V()), d = target.clone().sub(S), L = clamp(d.length(), .12, (m.a + m.b) * .995); d.normalize();
    const c = (m.a * m.a + L * L - m.b * m.b) / (2 * L), h = Math.sqrt(Math.max(0, m.a * m.a - c * c));
    const side_ = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), E = S.clone().addScaledVector(d, c).addScaledVector(side_, h), W = S.clone().addScaledVector(d, L);
    aim(arm, fore.getWorldPosition(V()).sub(S), E.clone().sub(S));
    const e = fore.getWorldPosition(V()); aim(fore, hand.getWorldPosition(V()).sub(e), W.clone().sub(e));
    // hand orientation; half of the wrist twist goes into the forearm
    const want = frame(fingers, palmUp).multiply(m.basis.clone().invert()).multiply(m.hand);
    const ax = W.clone().sub(e).normalize(), rel = want.clone().multiply(hand.getWorldQuaternion(new T.Quaternion()).invert());
    if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
    const tw = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w);
    turnWorld(fore, new T.Quaternion().setFromAxisAngle(ax, tw * .5));
    hand.parent.getWorldQuaternion(q2).invert(); hand.quaternion.copy(q2.multiply(want)); hand.updateMatrixWorld(true);
    // fingers
    const across = V().crossVectors(palmUp, fingers).normalize(); // curling turns the fingers down, away from the back of the hand
    for (const n of ['Index', 'Middle', 'Ring', 'Pinky']) for (const i of [1, 2, 3]) {
      const f = b[side + 'Hand' + n + i]; if (!f) continue; f.quaternion.copy(P.rest[side + 'Hand' + n + i]); f.updateMatrixWorld(true);
      turnWorld(f, new T.Quaternion().setFromAxisAngle(across, curl * (i == 1 ? .8 : 1) * (n == 'Pinky' ? 1.15 : 1)));
    }
  }
  const SPINE = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'];
  function bend(P, fwd, twist, side) { for (const n of ['Spine', 'Spine1', 'Spine2']) turnWorld(P.bones[n], new T.Quaternion().setFromEuler(new T.Euler(fwd / 3, twist / 3, side / 3, 'YXZ'))); }
  function lookBy(P, yaw, pitch, roll, base) { for (const n of ['Neck', 'Head']) { const e = new T.Quaternion().setFromAxisAngle(UP, yaw / 2); const x = V(1, 0, 0).applyAxisAngle(UP, base + yaw / 2), z = V(0, 0, 1).applyAxisAngle(UP, base + yaw / 2); turnWorld(P.bones[n], new T.Quaternion().setFromAxisAngle(x, pitch / 2).multiply(new T.Quaternion().setFromAxisAngle(z, roll / 2)).multiply(e)); } }
  function face(P, t, mood, talk) {
    P.mix('mouthSmile', mood > 0 ? .72 : mood < 0 ? .05 : .34); P.mix('mouthFrown', mood < 0 ? .4 : 0);
    for (const k of ['Left', 'Right']) { P.mix('browInnerUp' + k, mood < 0 ? .9 : .6); P.mix('eyeSquint' + k, mood > 0 ? .3 : 0); }
    P.mix('jawOpen', talk ? .1 + .13 * Math.abs(Math.sin(t * 9.5) * Math.sin(t * 4.1 + 1)) : mood > 0 ? .05 : 0, .35);
    const c = (t + P.t) % 4.3, bl = !api.calm && c < .16 ? Math.sin(c / .16 * Math.PI) : -.12; P.set('eyeBlinkLeft', bl); P.set('eyeBlinkRight', bl);
  }

  const D = person(files[0]), P = [person(files[1]), person(files[2])];
  A.s.add(D.root); P.forEach(p => B.s.add(p.root));
  D.lean = 0; D.yaw = 0; D.look = 0; D.down = 0; P.forEach(p => { p.tilt = 0; p.nod = 0; });

  let w = 0, h = 0, dpr = 1, limit = 2, px = 380;
  function size() {
    const g = api.geo(); if (!g.w || !g.h) return g;
    const r = Math.min(devicePixelRatio || 1, limit);
    if (g.w != w || g.h != h || r != dpr) { w = g.w; h = g.h; dpr = r; R.setPixelRatio(r); R.setSize(w, h); }
    px = 380 * g.D * g.S; return g;
  }
  // off-axis camera: the plane of the dealer (z = 0) maps 1:1 to the page, so 2D and 3D line up
  function lens(cx, cy) {
    const n = cam.near / FAR, l = -cx / px, r = (w - cx) / px, t = cy / px - EYE, b = (cy - h) / px - EYE;
    cam.position.set(0, TABLE + EYE, FAR); cam.quaternion.identity(); cam.updateMatrixWorld(true);
    cam.projectionMatrix.makePerspective(l * n, r * n, t * n, b * n, cam.near, cam.far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  function onTable(x, y, g, up) { // page point (stage units) to a point on the felt
    const q = Math.max(.012, (y - g.TY) * g.S / px), z = Math.min(1.3, FAR * q / (EYE + q)); return V((x - g.CX) * g.S / px * (FAR - z) / FAR, TABLE + up, z);
  }
  function atDepth(x, y, z, g) { const X = (x - g.CX) * g.S / px, Y = (g.TY - y) * g.S / px - EYE, k = (FAR - z) / FAR; return V(X * k, TABLE + EYE + Y * k, z); }

  function dealer(t, g, s) {
    const calm = api.calm, tl = onTable(g.L.x, g.L.y, g, .05), tr = onTable(g.R.x, g.R.y, g, .05);
    // stand so that the crown of her head stays where the room expects it
    D.root.position.set(0, TABLE + .4 - D.headY, -.2); D.root.rotation.set(0, 0, 0); D.root.updateMatrixWorld(true);
    reset(D, SPINE); D.root.updateMatrixWorld(true);
    const far = side => { const q = side == 'Left' ? tr : tl, S = D.bones[side + 'Arm'].getWorldPosition(V()), a = D.arm[side]; return [S.distanceTo(q) - (a.a + a.b) * .93, q]; };
    const [el, ql] = far('Left'), [er, qr] = far('Right'), over = Math.max(0, el, er), q = el > er ? ql : qr;
    D.lean += (clamp(.1 + over * 1.9, 0, .75) - D.lean) * ez(.25); D.yaw += ((over > 0 ? clamp(q.x * .55, -.45, .45) : 0) - D.yaw) * ez(.2);
    bend(D, D.lean + (calm ? 0 : Math.sin(t * 1.5) * .008), D.yaw, over > 0 ? -D.yaw * .35 : 0);
    D.look += (s.look - D.look) * ez(.12); D.down += ((s.down ? .3 : -.1) - D.down) * ez(.12);
    lookBy(D, D.look * .5 - D.yaw * .6, D.down - D.lean * .75 - .1, D.look * .05 + (calm ? 0 : Math.sin(t * .7) * .02), 0);
    // her left hand is on the right of the picture
    const pose = (side, p, sx) => { const idle = Math.abs(p.z - .02) < .04, f = V(p.x * .5 - sx * (idle ? .5 : .12), -.12, 1).normalize(); reach(D, side, p, V(sx * .7, -.55, -.5), f, V(sx * .12, 1, .1), idle ? .16 : .34); };
    pose('Left', tr, 1); pose('Right', tl, -1);
    face(D, t, s.mood, s.talk);
  }
  function player(k, t, b, headAt, turn, scale, seated) {
    const p = P[k], s = k ? -1 : 1, calm = api.calm;
    p.root.scale.setScalar(scale); p.root.rotation.set(0, s * turn, 0); p.root.position.set(0, 0, 0); reset(p, SPINE); p.root.updateMatrixWorld(true);
    p.tilt += ((b.mood < 0 ? .3 : b.on ? .14 : b.mood > 0 ? -.12 : -.06) - p.tilt) * ez(.1);
    const h0 = p.bones.Head.getWorldPosition(V()); p.root.position.copy(headAt).sub(h0); p.root.updateMatrixWorld(true);
    lookBy(p, s * .12 + (calm ? 0 : Math.sin(t * .6 + k * 2) * .05), p.tilt + (calm ? 0 : Math.sin(t * 1.1 + k) * .015), s * (b.mood > 0 ? .08 : .02), s * turn);
    if (seated) {
      const f = V(Math.sin(s * turn), 0, Math.cos(turn)), side = V(f.z, 0, -f.x), ch = p.bones.Spine2.getWorldPosition(V());
      const near = k ? 'Right' : 'Left';
      for (const sd of ['Left', 'Right']) { const o = sd == 'Left' ? 1 : -1, tap = b.on && sd == near && !calm ? Math.abs(Math.sin(t * 6)) * .025 : 0;
        const q = ch.clone().addScaledVector(f, .34 * scale).addScaledVector(side, o * .1 * scale); q.y -= (.13 - tap) * scale;
        reach(p, sd, q, side.clone().multiplyScalar(o * .7).add(V(0, -1, 0)), f.clone().addScaledVector(side, -o * .45).add(V(0, -.12, 0)).normalize(), V(0, 1, 0).addScaledVector(side, o * .25).normalize(), .3); }
    }
    face(p, t + k, b.mood, b.talk);
  }
  const pics = [0, 1].map(() => { const c = document.createElement('canvas'); c.className = 'pic'; c.width = c.height = 150; return c; });
  let n = 0, slow = 0, prev = 0;
  const port = new T.PerspectiveCamera(20, 1, .1, 9);
  return {
    canvas, pics,
    draw(ms) {
      const g = size(); if (!w) return true;
      const t = ms / 1000, s = api.state(); n++; beat = prev ? clamp((ms - prev) / 16.7, .2, 40) : 1;
      if (prev && !document.hidden) { const dt = ms - prev; if (dt < 1000) slow += (dt - slow) * .04; } prev = ms;
      if (n > 90 && slow > 45 && !self.FORCE3D) { if (limit > 1) { limit = 1; n = 0; slow = 0; } else return false; } // too slow here: back to the drawing
      if (g.port && !s.solo && n % 5 == 1) { // small round portraits on phones
        const k = (n / 5 | 0) % 2, sz = 150 / dpr;
        player(k, t, s.bots[k], V(0, 1.6, 0), .62, 1, false); P[0].root.visible = !k; P[1].root.visible = !!k;
        port.position.set(0, 1.68, 1.5); port.lookAt(0, 1.655, 0); R.setViewport(0, 0, sz, sz); R.setScissor(0, 0, sz, sz); R.setScissorTest(true); R.clear(); R.render(B.s, port); R.setScissorTest(false);
        const x = pics[k].getContext('2d'); x.clearRect(0, 0, 150, 150); x.drawImage(canvas, 0, canvas.height - 150, 150, 150, 0, 0, 150, 150);
      }
      R.setViewport(0, 0, w, h); R.clear(); lens(g.CX * g.S, g.TY * g.S);
      dealer(t, g, s); R.render(A.s, cam);
      if (!g.port && !s.solo) { P[0].root.visible = P[1].root.visible = true; for (const k of [0, 1]) player(k, t, s.bots[k], atDepth(g.seat[k].x, g.seat[k].y + 20, .35, g), .78, .98 / g.D, true); R.clearDepth(); R.render(B.s, cam); }
      return true;
    }
  };
}
