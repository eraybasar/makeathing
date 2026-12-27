// Rigid-body physics, shared by the viewer and the headless `simulate` command.
// Runs in decimetres and kilograms: hand-sized objects are then near 1 unit, where the solver is steady.
import { apply, add, mul, sub, cross, dot, turn, unit, pose } from './math.js';

const U = 0.01; // mm to dm
const G = 98.1;
const HOLD = 1e5; // motor strength: stiff enough that a slide does not sag under what it carries
const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });
const arr = (v) => [v.x, v.y, v.z];
export const rotate = (q, p) => { const u = [q.x, q.y, q.z], t = mul(cross(u, p), 2); return add(add(p, mul(t, q.w)), cross(u, t)); };
const times = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });
/** Degrees about X, then Y, then Z. */
const spin = (t = null) => (t ?? [0, 0, 0]).map((d, k) => { const h = (d * Math.PI) / 360, q = { x: 0, y: 0, z: 0, w: Math.cos(h) }; q['xyz'[k]] = Math.sin(h); return q; }).reduce((a, q) => times(q, a));
const inverse = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });

export const SCENE = { title: 'Set it down', about: 'Does it stand by itself?' };

/** Convex pieces standing in for a part, in its own axes (mm): one hull, or several when it is hollow or notched. Slow, so worth keeping. */
export function hulls(RAPIER, part) {
  const world = new RAPIER.World(v3([0, 0, 0])), pts = part.mesh.positions.map((v) => v * U), hull = RAPIER.ColliderDesc.convexHull(pts); let out = [];
  if (hull) {
    const c = world.createCollider(hull), solidity = (part.volume * U ** 3) / c.volume(); out = [c.shape.vertices];
    if (solidity < 0.93 && !part.stretch) { const pieces = RAPIER.ColliderDesc.convexDecomposition(pts, part.mesh.indices); if (pieces) { const s = world.createCollider(pieces).shape; if (s.shapes?.every((q) => q.vertices)) out = s.shapes.map((q) => q.vertices); } }
  }
  world.free(); return out.map((v) => Float32Array.from(v, (x) => x / U));
}

/**
 * Where a piece should stand: points spread round its underside, for a flat side with more corners than the solver looks at.
 * It keeps four corners of each piece that touches. On a round base those are often three next to each other and one across,
 * the weight falls outside them, the next step picks four more, and a standing object walks away.
 * `P` holds corners as x, y, z in mm. Nothing for a wheel, which stands on a narrow strip and must still roll.
 */
export function stands(P) {
  let low = Infinity; const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity], span = (pts, k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k]));
  for (let v = 0; v < P.length; v += 3) { low = Math.min(low, P[v + 2]); for (const k of [0, 1]) { lo[k] = Math.min(lo[k], P[v + k]); hi[k] = Math.max(hi[k], P[v + k]); } }
  const under = []; for (let v = 0; v < P.length; v += 3) if (P[v + 2] < low + 0.05) under.push([P[v], P[v + 1]]);
  if (under.length < 5 || [0, 1].some((k) => span(under, k) < (hi[k] - lo[k]) * 0.3)) return [];
  const round = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => { const a = (n * Math.PI) / 4, x = Math.cos(a), y = Math.sin(a); return under.reduce((b, p) => (p[0] * x + p[1] * y > b[0] * x + b[1] * y ? p : b)); });
  const own = [...new Set(round)]; return own.length < 5 ? [] : own.map((p) => [...p, low]);
}

/** Where joints stand when a scene opens. A spring has already sunk under what it carries, so nothing drops at the start. */
export function starting(design, scene = SCENE) {
  const start = { ...scene.start }, up = [0, 0, 1], parts = Object.fromEntries(design.parts.map((p) => [p.id, p])), joints = Object.fromEntries(design.joints.map((j) => [j.id, j]));
  for (const j of design.joints) if (j.spring && start[j.id] == null) {
    const rides = (id) => { for (let q = joints[id]; q; q = joints[q.on]) if (q === j) return true; return false; }, moved = design.instances.filter((i) => i.joint && rides(i.joint)); let v = 0;
    for (let n = 0; n < (j.type === 'hinge' ? 60 : 1); n++) {
      const now = pose(design, { ...start, [j.id]: v });
      const load = moved.reduce((sum, i) => { const p = parts[i.part], f = mul(up, -9.81 * p.mass / 1000); return sum + (j.type === 'slide' ? dot(f, j.axis) : dot(cross(sub(apply(now[i.id], p.centre), j.at), f), j.axis)); }, 0);
      const to = Math.max(j.range?.[0] ?? -Infinity, Math.min(j.range?.[1] ?? Infinity, load / j.spring.rate)); v = j.type === 'slide' ? to : v + (to - v) * 0.3;
    }
    start[j.id] = v;
  }
  return start;
}

/** Build a world. RAPIER must be initialised. With `wait`, what the scene itself drives, pushes or throws holds off until `begin()`. */
export function createSim(RAPIER, design, scene = SCENE, { wait = false } = {}) {
  const world = new RAPIER.World(v3([0, 0, -G])), dt = 1 / 120;
  world.timestep = dt; world.numSolverIterations = 8; world.numInternalPgsIterations = 4; // fewer, and a joint riding on another light part creeps
  const tilt = scene.tilt ?? [0, 0]; // degrees about X and Y
  const lean = (t) => { const [a, b] = t.map((d) => (d * Math.PI) / 180); world.gravity = v3(mul(unit([Math.sin(b), -Math.sin(a), Math.cos(a) * Math.cos(b)].map((v, k) => (k === 2 ? -v : v))), G)); };
  lean(tilt);
  const begun = starting(design, scene), at = pose(design, begun), parts = Object.fromEntries(design.parts.map((p) => [p.id, p])), joints = Object.fromEntries(design.joints.map((j) => [j.id, j]));
  // One body for everything rigid, one for each joint, one for each loose part.
  const groups = {};
  for (const i of design.instances) { const id = i.joint ?? (parts[i.part].loose ? i.id : 'base'); (groups[id] ??= []).push(i); }
  let low = Infinity;
  for (const i of design.instances) { const P = parts[i.part].mesh.positions; for (let v = 0; v < P.length; v += 3) low = Math.min(low, apply(at[i.id], [P[v], P[v + 1], P[v + 2]])[2]); }
  const lift = scene.anchor ? 0 : -low + (scene.drop ?? 0.3), shift = [0, 0, lift];
  const friction = scene.friction ?? 0.6, bodies = {}, warnings = [];
  const OBJECT = 0x0001ffff & 0xffff, tag = (member, sees) => ((member << 16) | sees) >>> 0;
  for (const [id, members] of Object.entries(groups)) {
    const fixed = scene.anchor && id === 'base', loose = !joints[id] && id !== 'base';
    const body = world.createRigidBody((fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()).setCcdEnabled(true).setAngularDamping(0.05).setCanSleep(false));
    for (const i of members) {
      const p = parts[i.part], made = (p.hulls ??= hulls(RAPIER, p)).map((P) => { const pts = new Float32Array(P.length); for (let v = 0; v < P.length; v += 3) pts.set(mul(add(apply(at[i.id], [P[v], P[v + 1], P[v + 2]]), shift), U), v); const d = RAPIER.ColliderDesc.convexHull(pts); return d && world.createCollider(d, body); }).filter(Boolean);
      if (!made.length) { warnings.push(`${i.id} is too thin to collide`); continue; }
      const all = made.reduce((s, c) => s + c.volume(), 0);
      for (const c of made) {
        c.setMass(((p.mass / 1000) * c.volume()) / all); c.setFriction(p.material === 'Rubber' || p.material === 'TPU' ? 1 : friction); c.setRestitution(0.1);
        // Jointed pieces of one object pass through each other: clearances are the clash check's job.
        c.setCollisionGroups(loose ? tag(4, 0xffff) : tag(2, OBJECT & ~2)); c.instance = i.id;
        // Tiny balls a hair below the flat side carry it: each is a contact of its own, so all of them count, at every step.
        const P = c.shape.vertices.map((v) => v / U), feet = stands(P), mid = [0, 1].map((k) => feet.reduce((t, f) => t + f[k], 0) / feet.length);
        for (const f of feet) { const d = Math.hypot(f[0] - mid[0], f[1] - mid[1]) || 1, r = Math.min(0.5, d / 4), at = [0, 1].map((k) => f[k] - ((f[k] - mid[k]) / d) * r); world.createCollider(RAPIER.ColliderDesc.ball(r * U).setTranslation(...mul([...at, f[2] + r - 0.05], U)).setDensity(0).setFriction(c.friction()).setRestitution(0.1).setCollisionGroups(c.collisionGroups()), body).instance = i.id; }
      }
    }
    bodies[id] = { id, body, members, kind: fixed ? 'fixed' : loose ? 'loose' : 'part' };
  }
  const links = design.joints.filter((j) => groups[j.id]).map((j) => {
    let on = j.on; while (on && !bodies[on]) on = joints[on].on;
    const parent = bodies[on ?? 'base'], child = bodies[j.id];
    if (!parent) return null;
    // Where a slide is anchored means nothing physically, but far from the part it is a false lever.
    child.body.recomputeMassPropertiesFromColliders(); const anchor = j.type === 'slide' ? child.body.worldCom() : v3(mul(add(j.at, shift), U)), axis = v3(j.axis);
    const link = world.createImpulseJoint(j.type === 'hinge' ? RAPIER.JointData.revolute(anchor, anchor, axis) : RAPIER.JointData.prismatic(anchor, anchor, axis), parent.body, child.body, true);
    link.setContactsEnabled(false);
    const start = begun[j.id] ?? 0, scale = j.type === 'hinge' ? Math.PI / 180 : U;
    if (j.range) link.setLimits((j.range[0] - start) * scale, (j.range[1] - start) * scale);
    return { ...j, link, parent, child, scale, start, turns: 0, last: 0, drive: null, rest: start, lock: null };
  }).filter(Boolean);
  // What a joint can hold before it slips. Friction 20 carries the parts it moves held straight out, so the number means the same at any size.
  for (const l of links) {
    const moved = links.filter((k) => { for (let q = k; q; q = links.find((n) => n.child === q.parent)) if (q === l) return true; return false; }).map((k) => k.child);
    const axis = unit(l.axis); let reach = 0, mass = 0;
    for (const b of moved) { b.body.recomputeMassPropertiesFromColliders(); mass += b.body.mass(); for (const i of b.members) { const P = parts[i.part].mesh.positions; for (let v = 0; v < P.length; v += 3) { const w = sub(apply(at[i.id], [P[v], P[v + 1], P[v + 2]]), l.at); reach = Math.max(reach, Math.hypot(...sub(w, mul(axis, dot(w, axis))))); } } }
    // A small link that carries much more than itself, such as the ball under a bobbing head, is too easy to turn for the solver: the
    // load flips it past its stops. It gets a tenth of what it carries as resistance to turning, and no weight.
    const load = (mass * (reach * U) ** 2) / 3, own = l.child.body; if (moved.length > 1 && Math.min(...arr(own.principalInertia())) < load / 10) { own.setAdditionalMassProperties(1e-7, own.localCom(), v3([load / 10, load / 10, load / 10]), { x: 0, y: 0, z: 0, w: 1 }, true); own.recomputeMassPropertiesFromColliders(); }
    // N per mm and N·mm per degree, in the units used here.
    if (l.spring) { const k = l.type === 'hinge' ? l.spring.rate / 10 / l.scale : l.spring.rate * 10 / U, heavy = l.type === 'hinge' ? mass * (reach * U) ** 2 / 3 : mass; l.coil = { k, c: 2 * l.spring.damping * Math.sqrt(k * heavy) }; }
    l.most = ((l.friction ?? 1) / 20) * mass * G * (l.type === 'hinge' ? reach * U : 1);
  }
  // Turning a joint also turns whatever is geared to it, so their friction adds up, through the gearing.
  const drag = (l) => l.most + links.filter((k) => k.follows?.joint === l.id).reduce((sum, k) => sum + drag(k) * Math.abs((k.follows.ratio ?? 1) * (k.scale / l.scale)), 0);
  for (const [l, most] of links.map((k) => [k, drag(k)])) l.holds = most;
  const reading = (l) => {
    const qa = l.parent.body.rotation(), qb = l.child.body.rotation();
    if (l.type === 'slide') { const a = mul(add(l.at, shift), U), pa = add(rotate(qa, a), arr(l.parent.body.translation())), pb = add(rotate(qb, a), arr(l.child.body.translation())); return l.start + dot(sub(pb, pa), rotate(qa, l.axis)) / U; }
    const side = unit(cross(l.axis, Math.abs(l.axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])), r = rotate(inverse(qa), rotate(qb, side));
    const angle = Math.atan2(dot(cross(side, r), l.axis), dot(side, r)); let d = angle - l.last;
    if (d > Math.PI) l.turns--; if (d < -Math.PI) l.turns++;
    l.last = angle; return l.start + ((angle + l.turns * 2 * Math.PI) * 180) / Math.PI;
  };
  const thrown = [], props = (scene.props ?? []).map((p, n) => {
    const id = p.id ?? `prop${n + 1}`, mass = p.mass ?? 100, pieces = (p.shapes ?? [{ ...p, at: null, turn: null }]).map((q) => {
      const s = q.size, k = q.shape ?? 'box', r = spin(q.turn); if (!Array.isArray(s) || !s.every((v) => v > 0)) throw new Error(`Prop "${id}" needs a size in mm.`);
      const d = k === 'ball' ? RAPIER.ColliderDesc.ball((s[0] / 2) * U) : k === 'cylinder' ? RAPIER.ColliderDesc.cylinder((s[1] / 2) * U, (s[0] / 2) * U).setRotation(times(r, { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })) : RAPIER.ColliderDesc.cuboid((s[0] / 2) * U, (s[1] / 2) * U, (s[2] / 2) * U).setRotation(r);
      return [d.setTranslation(...mul(q.at ?? [0, 0, 0], U)), k === 'ball' ? (Math.PI / 6) * s[0] ** 3 : k === 'cylinder' ? (Math.PI / 4) * s[0] ** 2 * s[1] : s[0] * s[1] * s[2]];
    }), all = pieces.reduce((t, q) => t + q[1], 0);
    const body = world.createRigidBody((p.fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()).setTranslation(...mul(add(p.at, shift), U)).setRotation(spin(p.turn)).setCcdEnabled(true).setCanSleep(false));
    if (p.velocity) thrown.push(() => body.setLinvel(v3(mul(p.velocity, U)), true));
    for (const [desc, share] of pieces) { if (!p.fixed) desc.setMass(((mass / 1000) * share) / all); world.createCollider(desc.setFriction(p.friction ?? 0.5).setRestitution(p.bounce ?? 0.2).setCollisionGroups(tag(8, 0xffff)), body); }
    const entry = { id, body, prop: { shape: 'box', color: '#8aa0a8', ...p }, kind: p.fixed ? 'fixed' : 'prop', members: [] };
    bodies[id] = entry; return entry;
  });
  const floor = scene.anchor ? Math.min(0, low - (scene.place === 'wall' ? 90 : 5)) : 0; // an anchored object must not rub on the floor
  if (scene.floor !== false) world.createCollider(RAPIER.ColliderDesc.cuboid(200, 200, 1).setTranslation(0, 0, -1 + floor * U).setFriction(friction).setCollisionGroups(tag(1, 0xffff)));
  for (const b of Object.values(bodies)) b.body.recomputeMassPropertiesFromColliders();
  const start = Object.fromEntries(Object.values(bodies).map((b) => [b.id, { com: arr(b.body.worldCom()) }]));
  let time = 0;
  const drive = (id, spec) => { const l = links.find((k) => k.id === id); if (!l) throw new Error(`Scene drives "${id}", which is not a joint that moves a part.`); l.drive = spec; l.rest = reading(l); loosen(); };
  // At rest, joints are locked: a motor alone lets a standing object creep, a little every step. Anything that disturbs it lets go of them again.
  let quiet = 0, still = null, held = null;
  // What decides the load on a joint: which way each part leans, where slides stand, how hard a hand pulls, and where props are.
  // Not where the object is: while motors hold it, a standing figure glides, and it would keep itself awake that way.
  const seen = () => ({ parts: Object.values(bodies).filter((b) => b.kind !== 'fixed').map((b) => ({ b: b.body, q: b.body.rotation(), t: b.kind === 'part' ? null : arr(b.body.translation()) })), slides: links.filter((l) => l.type === 'slide').map((l) => [l, l.now]), pull: held?.pull() ?? null });
  const stirred = () => !still || (still.pull ? !held || Math.hypot(...sub(held.pull(), still.pull)) > 3 * U : !!held) || still.slides.some(([l, v]) => Math.abs(l.now - v) > 0.6)
    || still.parts.some(({ b, t, q }) => { const r = b.rotation(); return (t && Math.hypot(...sub(arr(b.translation()), t)) > 0.6 * U) || Math.abs(q.x * r.x + q.y * r.y + q.z * r.z + q.w * r.w) < 0.99996; });
  const turning = (l) => !!l.drive?.speed || !!(l.follows && turning(links.find((k) => k.id === l.follows.joint) ?? {}));
  const places = () => Object.values(bodies).filter((b) => b.kind !== 'fixed').map((b) => arr(b.body.translation())); let stood = null;
  const loosen = () => { quiet = 0; still = null; for (const l of links) if (l.lock) { world.removeImpulseJoint(l.lock, true); l.lock = null; } };
  const lock = (l) => { const a = l.parent.body, b = l.child.body, qa = a.rotation(), c = arr(b.worldCom()), into = (o) => v3(rotate(inverse(o.rotation()), sub(c, arr(o.translation())))); l.lock = world.createImpulseJoint(RAPIER.JointData.fixed(into(a), times(inverse(qa), b.rotation()), into(b), { x: 0, y: 0, z: 0, w: 1 }), a, b, true); l.lock.setContactsEnabled(false); l.link.configureMotorPosition(0, 0, 0); }; // a motor left pushing against the lock would shove the object along
  const spec = (d) => (typeof d === 'number' ? { speed: d } : d);
  const pushes = [], known = (p) => { if (!bodyOf(p.part)) throw new Error(`Scene pushes "${p.part}", which is not a part, joint or prop.`); return p; }; (scene.push ?? []).forEach(known);
  let waiting = false;
  const begin = () => { waiting = false; for (const [id, d] of Object.entries(scene.drive ?? {})) drive(id, spec(d)); for (const p of scene.push ?? []) pushes.push({ ...p, from: time + (p.from ?? 0), to: time + (p.to ?? Infinity) }); for (const f of thrown) f(); };
  for (const j of Object.keys(scene.drive ?? {})) if (!links.some((l) => l.id === j)) throw new Error(`Scene drives "${j}", which is not a joint that moves a part.`);
  // Holding a joint where it already is moves nothing, so that never waits.
  const moves = Object.entries(scene.drive ?? {}).some(([id, d]) => { const q = spec(d); return q?.to != null ? Math.abs(q.to - (scene.start?.[id] ?? 0)) > 0.5 : !!q?.speed; }) || (scene.push ?? []).length > 0 || thrown.length > 0;
  /** Something the person can set off at any moment: { drive: { joint: speed | { to } | null }, push: { part, at, force, for } }. */
  const act = (a) => { for (const [id, d] of Object.entries(a.drive ?? {})) drive(id, spec(d)); for (const p of a.push ? [a.push].flat() : []) pushes.push(known({ ...p, from: time + (p.after ?? 0), to: time + (p.after ?? 0) + (p.for ?? 0.2) })); };
  for (const a of scene.actions ?? []) { for (const j of Object.keys(a.drive ?? {})) if (!links.some((l) => l.id === j)) throw new Error(`Action "${a.label}" drives "${j}", which is not a joint that moves a part.`); for (const p of a.push ? [a.push].flat() : []) known(p); if (!a.label) throw new Error('Every action needs a label.'); }
  function bodyOf(name) { return bodies[name] ?? Object.values(bodies).find((b) => b.members.some((i) => i.id === name || i.part === name)); }
  /** Take hold of a body at a point (mm) and pull it about. The pull is a spring the solver works out itself: applied as a force from outside, it shakes light parts to pieces. */
  function hold(id, at) {
    held?.release(); const b = bodyOf(id).body, total = Object.values(bodies).filter((e) => e.kind !== 'fixed' && !e.prop).reduce((t, e) => t + e.body.mass(), 0), m = bodyOf(id).prop ? b.mass() : Math.min(total, b.mass() * 6);
    const spot = rotate(inverse(b.rotation()), sub(mul(at, U), arr(b.translation()))), point = () => add(rotate(b.rotation(), spot), arr(b.translation())), grip = bodyOf(id).kind === 'part' ? 260 : 1200, far = (G * 5) / grip; let goal = mul(at, U);
    const palm = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...goal)), spring = world.createImpulseJoint(RAPIER.JointData.spring(0, m * grip, m * 2 * Math.sqrt(grip), v3([0, 0, 0]), v3(spot)), palm, b, true);
    held = {
      // Never further ahead than its strength allows. Jointed parts get a gentler grip, or the hand upsets the whole object before the joint turns.
      reach() { const p = point(), d = sub(goal, p), n = Math.hypot(...d); palm.setNextKinematicTranslation(v3(n > far ? add(p, mul(d, far / n)) : goal)); },
      pull: () => sub(goal, point()), move(to) { goal = mul(to, U); }, line: () => [mul(point(), 1 / U), mul(goal, 1 / U)],
      release() { if (held !== this) return; held = null; world.removeImpulseJoint(spring, true); world.removeRigidBody(palm); },
    };
    return held;
  }
  const value = (l) => (l.now = reading(l));

  if (wait && moves) waiting = true; else begin();

  function step() {
    for (const l of links) value(l);
    if (pushes.some((p) => time >= p.from && time < p.to) || stirred()) { loosen(); still = seen(); } else if (++quiet === 30) for (const l of links) if (!turning(l) && (l.friction !== 0 || l.drive)) lock(l);
    // Nothing went anywhere for half a second more: it stands, until something disturbs it.
    if (quiet === 60) stood = places();
    if (quiet >= 120 && !held && !links.some(turning)) {
      if (quiet === 120) { if (places().some((p, n) => Math.hypot(...sub(p, stood[n])) > 0.6 * U)) quiet = 59; else for (const b of Object.values(bodies)) if (b.kind !== 'fixed') { b.body.setLinvel(v3([0, 0, 0]), true); b.body.setAngvel(v3([0, 0, 0]), true); } }
      if (quiet >= 120) { time += dt; return; }
    }
    for (const b of Object.values(bodies)) if (b.kind !== 'fixed') { b.body.resetForces(true); b.body.resetTorques(true); }
    for (const p of pushes) if (time >= p.from && time < p.to) { const b = bodyOf(p.part).body, w = add(rotate(b.rotation(), mul(add(p.at ?? [0, 0, 0], shift), U)), arr(b.translation())); b.addForceAtPoint(v3(mul(p.force, 10)), v3(w), true); }
    held?.reach();
    for (const l of links) {
      if (l.lock) continue;
      const lead = l.follows && links.find((k) => k.id === l.follows.joint), hinge = l.type === 'hinge', springs = !lead && (!l.drive || l.drive.to != null);
      if (l.springs !== springs) { l.springs = springs; l.link.configureMotorModel(springs ? RAPIER.MotorModel.ForceBased : RAPIER.MotorModel.AccelerationBased); }
      l.link.setMotorMaxForce(springs && !l.drive && !l.coil ? l.holds : 1e9);
      if (lead) l.link.configureMotorVelocity(((lead.now - (lead.before ?? lead.now)) * (l.follows.ratio ?? 1) / dt + ((lead.now * (l.follows.ratio ?? 1) - l.now) * 0.25) / dt) * l.scale, HOLD);
      else if (l.coil && !l.drive) l.link.configureMotorPosition(-l.start * l.scale, l.coil.k, l.coil.c);
      else if (!springs) l.link.configureMotorVelocity(l.drive.speed * l.scale, l.drive.strength ?? HOLD);
      else {
        // A stiff spring to where the joint should stand. Told to go somewhere, that place travels there; otherwise it is friction:
        // the spring is never stronger than the joint can hold, so pulled harder it slips and stands anew.
        const give = l.drive ? (hinge ? 10 : 2) : hinge ? 0.5 : 0.05, pace = (l.drive?.speed ?? (hinge ? 180 : 100)) * dt;
        if (l.drive) l.rest += Math.max(-pace, Math.min(pace, Math.max(l.range?.[0] ?? -Infinity, Math.min(l.range?.[1] ?? Infinity, l.drive.to)) - l.rest));
        l.rest = Math.max(l.now - give, Math.min(l.now + give, l.rest));
        let to = (l.rest - l.start) * l.scale; if (hinge) to = Math.atan2(Math.sin(to), Math.cos(to)); // the motor counts within one turn
        const stiff = l.drive || l.holds > 0; l.link.configureMotorPosition(to, stiff ? 1e5 : 0, stiff ? 100 : 0);
      }
    }
    for (const l of links) l.before = l.now;
    world.step(); time += dt;
  }
  const report = () => Object.fromEntries(Object.values(bodies).filter((b) => b.kind !== 'fixed').map((b) => {
    const q = b.body.rotation(), up = rotate(q, [0, 0, 1])[2], com = arr(b.body.worldCom()), d = mul(sub(com, start[b.id].com), 1 / U);
    return [b.id, { moved: Math.hypot(d[0], d[1]), shift: d, dropped: -d[2], tilt: (Math.acos(Math.max(-1, Math.min(1, up))) * 180) / Math.PI, speed: Math.hypot(...arr(b.body.linvel())) / U, spin: Math.hypot(...arr(b.body.angvel())) }];
  }));
  return {
    world, bodies, links, props, lift, floor, warnings, step, drive, act, begin, lean: (t) => { loosen(); lean(t); }, get waiting() { return waiting; }, bodyOf, hold, report, get time() { return time; },
    /** Transform that takes a point at the design's rest pose (mm) to where physics has it now (mm). */
    frame(b) { const t = arr(b.body.translation()); return { q: b.body.rotation(), t: add(mul(t, 1 / U), rotate(b.body.rotation(), shift)) }; },
    joints: () => Object.fromEntries(links.map((l) => [l.id, value(l)])), free: () => world.free(), shift, rest: at, start: begun, unit: U,
  };
}

/** Run a scene with nobody watching, and judge what the scene says to expect. */
export function simulate(RAPIER, design, scene = SCENE, id = 'default') {
  const sim = createSim(RAPIER, design, scene), seconds = Math.min(scene.seconds ?? 4, 30), peak = {}; let settled = null;
  while (sim.time < seconds) {
    sim.step(); let still = true;
    for (const [k, r] of Object.entries(sim.report())) { const p = (peak[k] ??= { tilt: 0, moved: 0 }); p.tilt = Math.max(p.tilt, r.tilt); p.moved = Math.max(p.moved, r.moved); if (r.speed > 3 || r.spin > 0.05) still = false; }
    if (!still) settled = null; else settled ??= sim.time;
  }
  const end = sim.report(), joints = sim.joints(), checks = [];
  const expect = scene.expect ?? (scene === SCENE ? [{ body: Object.keys(end)[0], maxTilt: 10 }] : []);
  for (const e of expect) {
    if (e.joint) { const v = joints[e.joint]; if (v === undefined) throw new Error(`Scene "${id}" expects something of joint "${e.joint}", which does not exist.`); if (e.min != null) checks.push({ what: `${e.joint} reaches at least ${e.min}`, got: v, ok: v >= e.min }); if (e.max != null) checks.push({ what: `${e.joint} stays under ${e.max}`, got: v, ok: v <= e.max }); continue; }
    const b = sim.bodyOf(e.body), r = b && end[b.id]; if (!r) throw new Error(`Scene "${id}" expects something of "${e.body}", which does not move or does not exist. Moving bodies: ${Object.keys(end).join(', ') || 'none'}.`);
    if (e.maxTilt != null) checks.push({ what: `${e.body} never leans past ${e.maxTilt} degrees`, got: peak[b.id].tilt, ok: peak[b.id].tilt <= e.maxTilt });
    if (e.maxMove != null) checks.push({ what: `${e.body} never moves more than ${e.maxMove} mm`, got: peak[b.id].moved, ok: peak[b.id].moved <= e.maxMove });
    if (e.minMove != null) checks.push({ what: `${e.body} moves at least ${e.minMove} mm`, got: r.moved, ok: r.moved >= e.minMove });
    if (e.maxDrop != null) checks.push({ what: `${e.body} never ends more than ${e.maxDrop} mm lower`, got: r.dropped, ok: r.dropped <= e.maxDrop });
  }
  const out = { id, title: scene.title ?? id, seconds, settled, bodies: end, joints, checks, warnings: sim.warnings, verdict: !checks.length ? 'no expectations set' : checks.every((c) => c.ok) ? 'estimated pass' : 'fail' };
  sim.free(); return out;
}
