#include "primitive.h"

#include <QTimer>
#include <QVector3D>
#include <cmath>

namespace {

struct Builder {
    QByteArray data;
    QVector3D lo{1e9f, 1e9f, 1e9f}, hi{-1e9f, -1e9f, -1e9f};
    int count = 0;

    void vertex(const QVector3D &p, const QVector3D &n) {
        const float v[6] = {p.x(), p.y(), p.z(), n.x(), n.y(), n.z()};
        data.append(reinterpret_cast<const char *>(v), sizeof v);
        lo = QVector3D(std::min(lo.x(), p.x()), std::min(lo.y(), p.y()), std::min(lo.z(), p.z()));
        hi = QVector3D(std::max(hi.x(), p.x()), std::max(hi.y(), p.y()), std::max(hi.z(), p.z()));
        count++;
    }
    // Counter-clockwise seen from the side the normals face.
    void tri(const QVector3D &a, const QVector3D &b, const QVector3D &c, const QVector3D &na,
             const QVector3D &nb, const QVector3D &nc) {
        vertex(a, na); vertex(b, nb); vertex(c, nc);
    }
    void flat(const QVector3D &a, const QVector3D &b, const QVector3D &c) {
        const QVector3D n = QVector3D::crossProduct(b - a, c - a).normalized();
        tri(a, b, c, n, n, n);
    }
};

QVector3D around(double angle, double radius, double y) {
    return QVector3D(float(std::sin(angle) * radius), float(y), float(std::cos(angle) * radius));
}

} // namespace

Primitive::Primitive(QQuick3DObject *parent) : QQuick3DGeometry(parent) {
    rebuild();
}

void Primitive::setKind(const QString &kind) { if (kind != m_kind) { m_kind = kind; schedule(); } }
void Primitive::setRadiusTop(double v) { if (v != m_radiusTop) { m_radiusTop = v; schedule(); } }
void Primitive::setRadiusBottom(double v) { if (v != m_radiusBottom) { m_radiusBottom = v; schedule(); } }
void Primitive::setHeight(double v) { if (v != m_height) { m_height = v; schedule(); } }
void Primitive::setInnerRadius(double v) { if (v != m_innerRadius) { m_innerRadius = v; schedule(); } }
void Primitive::setSegments(int v) { v = std::max(3, v); if (v != m_segments) { m_segments = v; schedule(); } }
void Primitive::setOpenEnded(bool v) { if (v != m_openEnded) { m_openEnded = v; schedule(); } }
void Primitive::setDivisions(int v) { v = std::max(1, v); if (v != m_divisions) { m_divisions = v; schedule(); } }

// QML sets the properties one by one; build once after the last of them.
void Primitive::schedule() {
    emit changed();
    if (m_pending)
        return;
    m_pending = true;
    QTimer::singleShot(0, this, [this] {
        m_pending = false;
        rebuild();
    });
}

void Primitive::rebuild() {
    Builder b;
    const int n = m_segments;
    const double step = 2 * M_PI / n;
    const QVector3D up(0, 1, 0), down(0, -1, 0);
    PrimitiveType primitive = PrimitiveType::Triangles;

    if (m_kind == "cylinder") {
        const double h = m_height / 2, rt = m_radiusTop, rb = m_radiusBottom;
        // The side normals lean with the slope, so cones shade smoothly.
        const double slope = (rb - rt) / m_height;
        auto normal = [&](double a) { return QVector3D(float(std::sin(a)), float(slope), float(std::cos(a))).normalized(); };
        for (int i = 0; i < n; i++) {
            const double a0 = i * step, a1 = (i + 1) * step;
            const QVector3D t0 = around(a0, rt, h), t1 = around(a1, rt, h);
            const QVector3D b0 = around(a0, rb, -h), b1 = around(a1, rb, -h);
            const QVector3D n0 = normal(a0), n1 = normal(a1);
            if (rt > 0)
                b.tri(t0, b0, t1, n0, n0, n1);
            b.tri(t1, b0, b1, n1, n0, n1);
            if (!m_openEnded) {
                if (rt > 0)
                    b.tri(QVector3D(0, float(h), 0), t0, t1, up, up, up);
                if (rb > 0)
                    b.tri(QVector3D(0, float(-h), 0), b1, b0, down, down, down);
            }
        }
    } else if (m_kind == "dome") {
        // The upper half of a sphere, open at the bottom like three.js's
        // SphereGeometry(r, 18, 10, 0, 2π, 0, π/2).
        const double r = m_radiusTop;
        const int rings = std::max(2, n / 2);
        auto point = [&](int ring, int seg) {
            const double polar = (M_PI / 2) * ring / rings, a = seg * step;
            return QVector3D(float(std::sin(polar) * std::sin(a) * r), float(std::cos(polar) * r),
                             float(std::sin(polar) * std::cos(a) * r));
        };
        for (int ring = 0; ring < rings; ring++)
            for (int seg = 0; seg < n; seg++) {
                const QVector3D p00 = point(ring, seg), p01 = point(ring, seg + 1);
                const QVector3D p10 = point(ring + 1, seg), p11 = point(ring + 1, seg + 1);
                if (ring > 0)
                    b.tri(p00, p10, p01, p00.normalized(), p10.normalized(), p01.normalized());
                b.tri(p01, p10, p11, p01.normalized(), p10.normalized(), p11.normalized());
            }
    } else if (m_kind == "ring" || m_kind == "disc") {
        const double outer = m_radiusTop, inner = m_kind == "ring" ? m_innerRadius : 0;
        for (int i = 0; i < n; i++) {
            const double a0 = i * step, a1 = (i + 1) * step;
            const QVector3D o0 = around(a0, outer, 0), o1 = around(a1, outer, 0);
            const QVector3D i0 = around(a0, inner, 0), i1 = around(a1, inner, 0);
            b.tri(i0, o0, o1, up, up, up);
            if (inner > 0)
                b.tri(i0, o1, i1, up, up, up);
        }
    } else if (m_kind == "octahedron") {
        const float r = float(m_radiusTop);
        const QVector3D px(r, 0, 0), nx(-r, 0, 0), py(0, r, 0), ny(0, -r, 0), pz(0, 0, r), nz(0, 0, -r);
        b.flat(py, pz, px); b.flat(py, px, nz); b.flat(py, nz, nx); b.flat(py, nx, pz);
        b.flat(ny, px, pz); b.flat(ny, nz, px); b.flat(ny, nx, nz); b.flat(ny, pz, nx);
    } else if (m_kind == "plane") {
        // A square of side radiusTop * 2 facing up.
        const float s = float(m_radiusTop);
        const QVector3D a(-s, 0, -s), c(s, 0, s), d(-s, 0, s), e(s, 0, -s);
        b.tri(a, d, c, up, up, up);
        b.tri(a, c, e, up, up, up);
    } else if (m_kind == "grid") {
        // Lines every metre across a square of side radiusTop * 2, flat at y 0.
        primitive = PrimitiveType::Lines;
        const float s = float(m_radiusTop);
        const int lines = m_divisions;
        for (int i = 0; i <= lines; i++) {
            const float t = -s + 2 * s * i / lines;
            b.vertex(QVector3D(t, 0, -s), up); b.vertex(QVector3D(t, 0, s), up);
            b.vertex(QVector3D(-s, 0, t), up); b.vertex(QVector3D(s, 0, t), up);
        }
    }

    clear();
    setStride(6 * sizeof(float));
    setPrimitiveType(primitive);
    addAttribute(Attribute::PositionSemantic, 0, Attribute::F32Type);
    addAttribute(Attribute::NormalSemantic, 3 * sizeof(float), Attribute::F32Type);
    setVertexData(b.data);
    if (b.count)
        setBounds(b.lo, b.hi);
    m_vertices = b.count;
    update();
}
