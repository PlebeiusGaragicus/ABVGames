.pragma library

// Small math helpers shared by the scene. Angles are radians, and rotations
// use three.js's XYZ Euler order, so the robots keep the original's numbers.

function quat(w, x, y, z) { return Qt.quaternion(w, x, y, z) }

function mul(a, b) {
    return quat(a.scalar * b.scalar - a.x * b.x - a.y * b.y - a.z * b.z,
                a.scalar * b.x + a.x * b.scalar + a.y * b.z - a.z * b.y,
                a.scalar * b.y - a.x * b.z + a.y * b.scalar + a.z * b.x,
                a.scalar * b.z + a.x * b.y - a.y * b.x + a.z * b.scalar)
}

function axis(x, y, z, angle) {
    const s = Math.sin(angle / 2)
    return quat(Math.cos(angle / 2), x * s, y * s, z * s)
}

// three.js Euler(x, y, z, 'XYZ') as a quaternion.
function eul(x, y, z) {
    let q = axis(1, 0, 0, x || 0)
    if (y) q = mul(q, axis(0, 1, 0, y))
    if (z) q = mul(q, axis(0, 0, 1, z))
    return q
}

function yaw(a) { return axis(0, 1, 0, a) }

// The rotation turning unit vector a onto unit vector b.
function fromTo(a, b) {
    const d = a.x * b.x + a.y * b.y + a.z * b.z
    if (d < -0.999999) {
        // Opposite: turn half way round any perpendicular axis.
        let ax = Qt.vector3d(0, 1, 0).crossProduct(a)
        if (ax.length() < 1e-6) ax = Qt.vector3d(1, 0, 0).crossProduct(a)
        ax = ax.normalized()
        return quat(0, ax.x, ax.y, ax.z)
    }
    const c = a.crossProduct(b)
    const q = quat(1 + d, c.x, c.y, c.z)
    const n = Math.sqrt(q.scalar * q.scalar + q.x * q.x + q.y * q.y + q.z * q.z)
    return quat(q.scalar / n, q.x / n, q.y / n, q.z / n)
}

// A node rotated so its +Z axis points along dir, like three.js lookAt()
// for meshes.
function aim(dir) {
    const l = dir.length()
    if (l < 1e-6) return quat(1, 0, 0, 0)
    return fromTo(Qt.vector3d(0, 0, 1), dir.times(1 / l))
}

function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2 }

function wrap(d) { return ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI }

function sqPos(sq) { return Qt.vector3d((sq & 7) - 3.5, 0, 3.5 - (sq >> 3)) }

function faceAngle(from, to) { return Math.atan2(to.x - from.x, to.z - from.z) }

function lerp(a, b, k) { return a.plus(b.minus(a).times(k)) }

function rnd() { return Math.random() }

function v(x, y, z) { return Qt.vector3d(x, y, z) }

// three.js r128 took hex colours as linear values; this is the sRGB colour
// that shows the same on screen in a colour-managed renderer.
function lin(hex) {
    const c = Qt.color(hex)
    const e = function (v) { return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055 }
    return Qt.rgba(e(c.r), e(c.g), e(c.b), 1)
}
