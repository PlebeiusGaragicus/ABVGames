// The robots on the board and everything they do: walking, hopping,
// shooting, slashing, breaking apart, promoting and exploding. A port of
// the original's three.js animation code. Each animation is a generator
// that yields what it waits for (a tween, a pause, another animation), so
// it reads like the original's async functions; run() advances them every
// frame. This file shares Scene.qml's context, so it uses its ids directly.

.import "util.js" as U

var robots = []
var robotAt = []
var cos = []
var fx = []
var corpses = []

const V = U.v
const rnd = Math.random

// ----- coroutines -----

function tween(dur, fn) { return { kind: "tween", dur: Math.max(0.001, dur), fn: fn } }
function wait(d) { return tween(d, function () {}) }
function join(co) { return { kind: "join", co: co } }

function spawn(gen) {
    const co = { gen: gen, wait: null, done: false }
    cos.push(co)
    advance(co)
    return co
}

function advance(co) {
    for (;;) {
        let r
        try {
            r = co.gen.next()
        } catch (e) {
            console.warn("animation failed:", e, e.stack)
            co.done = true
            return
        }
        if (r.done) { co.done = true; return }
        const w = r.value
        if (!w) continue
        if (w.kind === "tween") { co.wait = { t: 0, dur: w.dur, fn: w.fn }; return }
        if (w.kind === "join") {
            if (w.co.done) continue
            co.wait = { join: w.co }
            return
        }
    }
}

function stopAll() {
    for (const co of cos) co.done = true
    cos = []
}

function busy() { return cos.length > 0 }

function runTasks(dt) {
    for (const co of cos.slice()) {
        if (co.done || !co.wait) continue
        const w = co.wait
        if (w.join) {
            if (w.join.done) { co.wait = null; advance(co) }
            continue
        }
        w.t += dt
        const k = Math.min(1, w.t / w.dur)
        try {
            w.fn(k)
        } catch (e) {
            console.warn("animation step failed:", e, e.stack)
        }
        if (k >= 1) { co.wait = null; advance(co) }
    }
    cos = cos.filter(function (c) { return !c.done })
}

// ----- robots -----

function baseRot(c) { return c === "w" ? Math.PI : 0 }

function makeRobot(t, c, sq) {
    const r = robotComponent.createObject(robotsRoot, { kit: kit, type: t, side: c, sq: sq })
    r.position = U.sqPos(sq)
    r.yaw = baseRot(c)
    robots.push(r)
    robotAt[sq] = r
    return r
}

function removeRobot(r) {
    const i = robots.indexOf(r)
    if (i >= 0) robots.splice(i, 1)
}

function rebuild(pieces) {
    stopAll()
    clearFx()
    for (const r of robots) r.destroy()
    robots = []
    robotAt = []
    for (let i = 0; i < 64; i++) robotAt.push(null)
    for (const p of pieces) makeRobot(p.type, p.color, p.sq)
}

function tickRobots(dt) {
    for (const r of robots) r.tick(dt)
}

function robotOn(sq) { return robotAt[sq] || null }

function toWorld(node) { return world.mapPositionFromScene(node.scenePosition) }
function chest(rob) { return rob.position.plus(V(0, 0.62, 0)) }
function muzzlePos(rob) { return rob.muzzle ? toWorld(rob.muzzle) : chest(rob) }

// ----- effects -----

function fxModel(source, props) {
    props.source = source
    return fxComponent.createObject(fxRoot, props)
}

function addFx(node, o) {
    o.node = node
    o.age = 0
    fx.push(o)
}

function clearFx() {
    for (const p of fx) if (!p.part) p.node.destroy()
    fx = []
    for (const c of corpses) c.destroy()
    corpses = []
    flashLight.brightness = 0
}

function sphereScale(r) { return V(r / 50, r / 50, r / 50) }

function sparks(p, n, speed) {
    speed = speed === undefined ? 3 : speed
    for (let i = 0; i < n; i++) {
        const v = V(rnd() - 0.5, rnd() * 0.8, rnd() - 0.5).normalized().times(speed * (0.4 + rnd()))
        const m = fxModel("#Cube", { color: "#ffd36b", position: p, scale: V(0.0002, 0.0002, 0.0007), rotation: U.aim(v) })
        addFx(m, { vel: v, g: 9, life: 0.3 + rnd() * 0.35, bounce: true })
    }
}

function smoke(p, size, life, color) {
    size = size || 0.12
    const m = fxModel("#Sphere", { color: color || "#5b5e66", alpha: 0.55, position: p, scale: sphereScale(size) })
    addFx(m, { vel: V((rnd() - 0.5) * 0.4, 0.4 + rnd() * 0.4, (rnd() - 0.5) * 0.4), life: life || 1.3, r0: size, grow: size * 3, fade: 0.55 })
}

function flashAt(p, brightness) {
    flashLight.position = p.times(100)
    flashLight.brightness = Math.max(flashLight.brightness, brightness)
}

function muzzleFlash(p, size) {
    size = size || 0.07
    const m = fxModel("#Sphere", { color: "#fff0a0", alpha: 0.9, position: p, scale: sphereScale(size) })
    addFx(m, { life: 0.06 })
    flashAt(p, 3)
}

function explosion(p, big) {
    big = big || 1
    sound.play("boom")
    scene.shake = Math.max(scene.shake, 0.35 * big)
    flashLight.position = p.plus(V(0, 0.4, 0)).times(100)
    flashLight.brightness = 14 * big
    const colors = ["#fff1a8", "#ffb627", "#ff6a2b", "#ff4d1a"]
    for (let i = 0; i < 9; i++) {
        const q = p.plus(V((rnd() - 0.5) * 0.4, rnd() * 0.3, (rnd() - 0.5) * 0.4))
        const m = fxModel("#Sphere", { color: colors[i % 4], alpha: 1, position: q, scale: sphereScale(0.15 * big) })
        addFx(m, { vel: V((rnd() - 0.5) * 1.5, rnd() * 1.6, (rnd() - 0.5) * 1.5), life: 0.35 + rnd() * 0.35,
                   r0: 0.15 * big, grow: (0.5 + rnd() * 0.5) * big, fade: 1 })
    }
    for (let i = 0; i < 10; i++)
        smoke(p.plus(V((rnd() - 0.5) * 0.6, rnd() * 0.4, (rnd() - 0.5) * 0.6)), 0.18 * big, 1.6 + rnd(), "#3e4047")
    sparks(p, 26, 5)
}

// Every model of a robot, found through the node tree.
function partsOf(node, out) {
    for (const c of node.children) {
        if (!c) continue
        if (c.materials !== undefined && (c.geometry || String(c.source) !== "")) out.push(c)
        partsOf(c, out)
    }
    return out
}

// The robot falls to pieces: each part keeps where it was in the world and
// flies off, tumbles, bounces on the board and shrinks away.
function breakApart(rob, power, origin) {
    removeRobot(rob)
    rob.dead = true
    const parts = partsOf(rob, [])
    const placed = parts.map(function (m) {
        return { m: m, pos: toWorld(m), rot: m.sceneRotation, scale: m.sceneScale.times(0.01) }
    })
    for (const it of placed) {
        const m = it.m
        m.parent = fxRoot
        m.position = it.pos
        m.rotation = it.rot
        m.scale = it.scale
        m.pickable = false
        let dir = it.pos.minus(origin)
        dir = V(dir.x, 0, dir.z)
        if (dir.length() < 1e-2) dir = V(rnd() - 0.5, 0, rnd() - 0.5)
        dir = dir.normalized().times(power * (0.4 + rnd() * 0.8))
        dir = V(dir.x, power * (0.4 + rnd() * 0.8) + 1, dir.z)
        addFx(m, { part: rob, base: it.scale, vel: dir, g: 9.8, bounce: true, shrinkEnd: true,
                   ang: V((rnd() - 0.5) * 14, (rnd() - 0.5) * 14, (rnd() - 0.5) * 14), life: 2.2 + rnd() * 0.9 })
    }
    rob.visible = false
    rob.partsLeft = placed.length
    corpses.push(rob)
    if (!placed.length) dispose(rob)
    sound.play("clank")
}

function dispose(rob) {
    const i = corpses.indexOf(rob)
    if (i >= 0) corpses.splice(i, 1)
    rob.destroy()
}

function updateFx(dt) {
    const keep = []
    for (const p of fx) {
        p.age += dt
        const k = p.age / p.life
        const n = p.node
        if (k >= 1) {
            if (p.part) {
                n.visible = false
                if (--p.part.partsLeft <= 0) dispose(p.part)
            } else {
                n.destroy()
            }
            continue
        }
        keep.push(p)
        if (p.vel) {
            if (p.g) p.vel = V(p.vel.x, p.vel.y - p.g * dt, p.vel.z)
            let pos = n.position.plus(p.vel.times(dt))
            if (p.bounce) {
                const floor = (Math.abs(pos.x) < 4.65 && Math.abs(pos.z) < 4.65) ? 0.02 : -0.4
                if (pos.y < floor) {
                    pos = V(pos.x, floor, pos.z)
                    p.vel = V(p.vel.x * 0.6, -p.vel.y * 0.3, p.vel.z * 0.6)
                    if (p.ang) p.ang = p.ang.times(0.55)
                }
            }
            n.position = pos
        }
        if (p.ang) n.rotation = U.mul(n.rotation, U.eul(p.ang.x * dt, p.ang.y * dt, p.ang.z * dt))
        if (p.grow) n.scale = sphereScale(p.r0 + p.grow * k)
        if (p.fade) n.alpha = p.fade * (1 - k)
        if (p.shrinkEnd && k > 0.8) n.scale = p.base.times(Math.max(0.001, 1 - (k - 0.8) / 0.2))
    }
    fx = keep
}

// ----- robot actions -----

function* rotateTo(rob, ang, dur) {
    dur = dur || 0.22
    const start = rob.yaw
    const d = U.wrap(ang - start)
    if (Math.abs(d) < 0.01) return
    yield tween(dur, function (k) { rob.yaw = start + d * U.ease(k) })
}

function* walk(rob, to, hop) {
    const from = rob.position, dist = from.minus(to).length()
    if (dist < 0.01) return
    yield* rotateTo(rob, U.faceAngle(from, to), 0.18)
    const dur = hop ? 0.75 : Math.max(0.35, dist / 2.6)
    rob.walking = !hop
    let lastStep = 0
    yield tween(dur, function (k) {
        const e = U.ease(k)
        let p = U.lerp(from, to, e)
        if (hop) {
            p = V(p.x, Math.sin(k * Math.PI) * 1.1, p.z)
            rob.hopTilt = Math.sin(k * Math.PI * 2) * 0.25
        }
        rob.position = p
        rob.walkPhase = e * dist * 7
        const stepN = Math.floor(rob.walkPhase / Math.PI)
        if (stepN !== lastStep) { lastStep = stepN; sound.play("step") }
    })
    rob.position = V(to.x, 0, to.z)
    rob.hopTilt = 0
    rob.walking = false
    if (hop) { sound.play("step"); scene.shake = Math.max(scene.shake, 0.05) }
}

function* bullet(rob, target, spread, victim) {
    const from = muzzlePos(rob)
    const to = target.plus(V((rnd() - 0.5) * spread, (rnd() - 0.5) * spread, (rnd() - 0.5) * spread))
    const m = fxModel("#Cube", { color: rob.side === "w" ? "#ffe27a" : "#ff6a4d", position: from,
                                  scale: V(0.00022, 0.00022, 0.0032), rotation: U.aim(to.minus(from)) })
    yield tween(Math.max(0.04, from.minus(to).length() / 32), function (k) { m.position = U.lerp(from, to, k) })
    m.destroy()
    sparks(to, 4, 2.5)
    if (victim && !victim.dead) victim.jolt = 1
}

const GUNS = {
    pistol: { n: 2, gap: 0.26, spread: 0.08, s: "pistol", kick: 0.04 },
    ak: { n: 7, gap: 0.085, spread: 0.16, s: "ak", kick: 0.03 },
    mg: { n: 15, gap: 0.055, spread: 0.2, s: "mg", kick: 0.015 },
    shotgun: { n: 1, gap: 0.1, spread: 0.32, pellets: 9, s: "shotgun", kick: 0.08 }
}

function* shoot(rob, victim) {
    const gun = rob.gunKind, target = chest(victim)
    if (gun === "rpg") {
        sound.play("launch")
        const from = muzzlePos(rob)
        rob.kick = 0.07
        muzzleFlash(from, 0.12)
        if (rob.back) {
            const bp = toWorld(rob.back)
            for (let i = 0; i < 6; i++) smoke(bp, 0.12, 1.1)
        }
        const rocket = rocketComponent.createObject(fxRoot, { position: from })
        const q0 = U.aim(target.minus(from))
        let spin = 0, puff = 0
        yield tween(Math.max(0.35, from.minus(target).length() / 9), function (k) {
            rocket.position = U.lerp(from, target, k * k * 0.5 + k * 0.5)
            spin += 0.3
            rocket.rotation = U.mul(q0, U.axis(0, 0, 1, spin))
            if (++puff % 2 === 0) smoke(rocket.position, 0.06, 0.9, "#9a9ca3")
        })
        rocket.destroy()
        explosion(target, 1)
        breakApart(victim, 5, target.minus(V(0, 0.3, 0)))
        return
    }
    const g = GUNS[gun]
    let last = null
    for (let i = 0; i < g.n; i++) {
        muzzleFlash(muzzlePos(rob), gun === "shotgun" ? 0.13 : 0.07)
        sound.play(g.s)
        rob.kick = g.kick
        for (let j = 0; j < (g.pellets || 1); j++) last = spawn(bullet(rob, target, g.spread, victim))
        if (gun === "mg" && i % 3 === 0) {
            // A spent casing.
            const m = fxModel("#Cube", { lit: true, position: muzzlePos(rob), scale: V(0.0002, 0.0002, 0.0007) })
            addFx(m, { vel: V((rnd() - 0.5) * 2, 1.5, (rnd() - 0.5) * 2), g: 9, life: 1, bounce: true, ang: V(10, 5, 0) })
        }
        yield wait(g.gap)
    }
    if (last) yield join(last)
    sparks(target, 16, 4)
    yield wait(0.08)
    breakApart(victim, gun === "shotgun" ? 3.5 : 2.4, U.lerp(target.minus(V(0, 0.2, 0)), rob.position, 0.15))
}

function* slash(rob, victim) {
    const a0 = rob.armRX
    yield tween(0.2, function (k) { rob.slashX = a0 + (-2.8 - a0) * U.ease(k) })
    sound.play("sword")
    yield tween(0.12, function (k) { rob.slashX = -2.8 + 3.1 * k })
    sparks(chest(victim), 22, 3.5)
    breakApart(victim, 1.6, rob.position)
    yield tween(0.25, function (k) { rob.slashX = 0.3 + (a0 - 0.3) * U.ease(k) })
    rob.slashX = NaN
}

function* promote(rob, t) {
    sound.play("promo")
    const sq = rob.sq, c = rob.side, rot = rob.yaw
    sparks(chest(rob), 30, 3)
    yield tween(0.25, function (k) { rob.pop = Math.max(0.001, 1 - k) })
    removeRobot(rob)
    rob.destroy()
    const nr = makeRobot(t, c, sq)
    nr.yaw = rot
    nr.pop = 0.01
    yield tween(0.45, function (k) {
        nr.pop = Math.max(0.01, U.ease(k) * (1 + Math.sin(k * Math.PI) * 0.25))
        nr.yaw = rot + (1 - k) * Math.PI * 2
    })
    nr.pop = 1
}

function* animateMove(m) {
    const rob = robotAt[m.from]
    if (!rob) return
    const victim = m.capSq >= 0 ? robotAt[m.capSq] : null
    robotAt[m.from] = null
    if (victim) robotAt[m.capSq] = null
    robotAt[m.to] = rob
    rob.sq = m.to
    const dest = U.sqPos(m.to), hop = m.moverType === "n"
    let rookWalk = null
    if (m.castle) {
        const rk = robotAt[m.rookFrom]
        robotAt[m.rookFrom] = null
        robotAt[m.rookTo] = rk
        if (rk) {
            rk.sq = m.rookTo
            rookWalk = spawn((function* () {
                yield wait(0.15)
                yield* walk(rk, U.sqPos(m.rookTo))
                yield* rotateTo(rk, baseRot(rk.side))
            })())
        }
    }
    if (victim) {
        yield* rotateTo(rob, U.faceAngle(rob.position, victim.position))
        yield* rotateTo(victim, U.faceAngle(victim.position, rob.position), 0.15)
        if (rob.gunKind === "sword") {
            const vp = victim.position, dir = vp.minus(rob.position).normalized()
            yield* walk(rob, vp.minus(dir.times(0.6)), hop)
            yield* slash(rob, victim)
            yield wait(0.15)
            yield* walk(rob, dest)
        } else {
            yield* shoot(rob, victim)
            yield wait(0.35)
            yield* walk(rob, dest, hop)
        }
    } else {
        yield* walk(rob, dest, hop)
    }
    if (rookWalk) yield join(rookWalk)
    if (m.promo) yield* promote(rob, m.promo)
    const now = robotAt[m.to]
    if (now) yield* rotateTo(now, baseRot(now.side))
}

// On checkmate the losing king blows up.
function* mate(kingSq) {
    const k = robotAt[kingSq]
    if (k) {
        yield wait(0.4)
        explosion(chest(k), 1.3)
        breakApart(k, 4.5, k.position)
        robotAt[kingSq] = null
    }
    yield wait(1.2)
}
