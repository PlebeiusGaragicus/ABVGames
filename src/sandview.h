#pragma once

#include <QPointer>
#include <QQuickItem>

#include "backend.h"

// Shows the world scaled up with nearest-neighbour filtering, so every cell
// stays a crisp square, letterboxed to keep the 240:150 aspect, shaken by
// explosions. It also turns the pointer into pours: left-drag pours,
// right-drag or Shift erases, and the wheel sizes the brush.
class SandView : public QQuickItem {
    Q_OBJECT
    Q_PROPERTY(Backend *source READ backend WRITE setBackend NOTIFY backendChanged)
    Q_PROPERTY(QRectF gridRect READ gridRect NOTIFY gridRectChanged)

public:
    explicit SandView(QQuickItem *parent = nullptr);

    Backend *backend() const { return m_backend; }
    void setBackend(Backend *backend);
    QRectF gridRect() const;

signals:
    void backendChanged();
    void gridRectChanged();

protected:
    QSGNode *updatePaintNode(QSGNode *old, UpdatePaintNodeData *) override;
    void geometryChange(const QRectF &now, const QRectF &before) override;
    void mousePressEvent(QMouseEvent *event) override;
    void mouseMoveEvent(QMouseEvent *event) override;
    void mouseReleaseEvent(QMouseEvent *event) override;
    void hoverMoveEvent(QHoverEvent *event) override;
    void hoverLeaveEvent(QHoverEvent *event) override;
    void wheelEvent(QWheelEvent *event) override;

private:
    QPoint cellAt(const QPointF &position) const;

    QPointer<Backend> m_backend;
    int m_wheel = 0;
};
