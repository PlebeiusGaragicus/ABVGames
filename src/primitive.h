#pragma once

#include <QtQuick3D/QQuick3DGeometry>

// The shapes Qt Quick 3D has no built-in mesh for, in metres and centred
// like three.js's geometries, so the robots keep the original's numbers:
// a cylinder with different top and bottom radii (a cone when the top is 0),
// an open hemisphere, a flat ring or disc facing up, an octahedron, a flat
// square, and the ground grid as lines.
class Primitive : public QQuick3DGeometry {
    Q_OBJECT
    Q_PROPERTY(QString kind READ kind WRITE setKind NOTIFY changed)
    Q_PROPERTY(double radiusTop MEMBER m_radiusTop WRITE setRadiusTop NOTIFY changed)
    Q_PROPERTY(double radiusBottom MEMBER m_radiusBottom WRITE setRadiusBottom NOTIFY changed)
    Q_PROPERTY(double height MEMBER m_height WRITE setHeight NOTIFY changed)
    Q_PROPERTY(double innerRadius MEMBER m_innerRadius WRITE setInnerRadius NOTIFY changed)
    Q_PROPERTY(int segments MEMBER m_segments WRITE setSegments NOTIFY changed)
    Q_PROPERTY(bool openEnded MEMBER m_openEnded WRITE setOpenEnded NOTIFY changed)
    Q_PROPERTY(int divisions MEMBER m_divisions WRITE setDivisions NOTIFY changed)

public:
    explicit Primitive(QQuick3DObject *parent = nullptr);

    QString kind() const { return m_kind; }
    void setKind(const QString &kind);
    void setRadiusTop(double v);
    void setRadiusBottom(double v);
    void setHeight(double v);
    void setInnerRadius(double v);
    void setSegments(int v);
    void setOpenEnded(bool v);
    void setDivisions(int v);

    // Vertex count of the last build, for tests.
    int vertexCount() const { return m_vertices; }

signals:
    void changed();

private:
    void rebuild();
    void schedule();

    QString m_kind = "cylinder";
    double m_radiusTop = 0.5, m_radiusBottom = 0.5, m_height = 1, m_innerRadius = 0.25;
    int m_segments = 14, m_divisions = 10;
    bool m_openEnded = false;
    bool m_pending = false;
    int m_vertices = 0;
};
