#include "sandview.h"

#include <QCursor>
#include <QQuickWindow>
#include <QSGImageNode>
#include <cmath>

namespace {
// Holds the image node and owns its texture, so each new frame replaces the
// last one without leaking. The image node comes from the window, so it works
// with the software renderer as well as the hardware ones.
class FrameNode : public QSGNode {
public:
    explicit FrameNode(QQuickWindow *window) : image(window->createImageNode()) {
        image->setFiltering(QSGTexture::Nearest);
        image->setOwnsTexture(false);
        appendChildNode(image);
    }
    ~FrameNode() override { delete texture; }
    void show(QSGTexture *next, const QRectF &rect) {
        image->setTexture(next);
        image->setRect(rect);
        image->setSourceRect(QRectF(QPointF(0, 0), next->textureSize()));
        delete texture;
        texture = next;
        image->markDirty(QSGNode::DirtyMaterial);
    }
    QSGImageNode *image;
    QSGTexture *texture = nullptr;
};
}

SandView::SandView(QQuickItem *parent) : QQuickItem(parent) {
    setFlag(ItemHasContents);
    setAcceptedMouseButtons(Qt::LeftButton | Qt::RightButton);
    setAcceptHoverEvents(true);
    setCursor(Qt::CrossCursor);
}

void SandView::setBackend(Backend *backend) {
    if (backend == m_backend)
        return;
    if (m_backend)
        disconnect(m_backend, nullptr, this, nullptr);
    m_backend = backend;
    if (m_backend)
        connect(m_backend, &Backend::frameReady, this, &QQuickItem::update);
    update();
    emit backendChanged();
}

QRectF SandView::gridRect() const {
    const double scale = std::min(width() / World::W, height() / World::H);
    const double w = World::W * scale, h = World::H * scale;
    return {(width() - w) / 2, (height() - h) / 2, w, h};
}

void SandView::geometryChange(const QRectF &now, const QRectF &before) {
    QQuickItem::geometryChange(now, before);
    emit gridRectChanged();
    update();
}

QSGNode *SandView::updatePaintNode(QSGNode *old, UpdatePaintNodeData *) {
    if (!m_backend || width() <= 0 || height() <= 0) {
        delete old;
        return nullptr;
    }
    auto *node = static_cast<FrameNode *>(old);
    if (!node)
        node = new FrameNode(window());
    node->show(window()->createTextureFromImage(m_backend->frame()), gridRect().translated(m_backend->shakeOffset()));
    return node;
}

QPoint SandView::cellAt(const QPointF &position) const {
    const QRectF r = gridRect();
    return {int(std::floor((position.x() - r.x()) / r.width() * World::W)),
            int(std::floor((position.y() - r.y()) / r.height() * World::H))};
}

void SandView::mousePressEvent(QMouseEvent *event) {
    if (!m_backend)
        return;
    const QPoint cell = cellAt(event->position());
    m_backend->press(cell.x(), cell.y(),
                     event->button() == Qt::RightButton || event->modifiers().testFlag(Qt::ShiftModifier));
    event->accept();
}

void SandView::mouseMoveEvent(QMouseEvent *event) {
    if (!m_backend)
        return;
    const QPoint cell = cellAt(event->position());
    m_backend->move(cell.x(), cell.y(), event->modifiers().testFlag(Qt::ShiftModifier));
}

void SandView::mouseReleaseEvent(QMouseEvent *event) {
    if (m_backend && event->buttons() == Qt::NoButton)
        m_backend->release();
    if (m_backend && !contains(event->position()))
        m_backend->leave();
}

void SandView::hoverMoveEvent(QHoverEvent *event) {
    if (!m_backend)
        return;
    const QPoint cell = cellAt(event->position());
    m_backend->move(cell.x(), cell.y(), event->modifiers().testFlag(Qt::ShiftModifier));
}

void SandView::hoverLeaveEvent(QHoverEvent *) {
    if (m_backend)
        m_backend->leave();
}

void SandView::wheelEvent(QWheelEvent *event) {
    if (!m_backend)
        return;
    // Touchpads send small deltas; a notch is 120.
    m_wheel += event->angleDelta().y();
    while (m_wheel >= 120) { m_backend->setBrush(m_backend->brush() + 1); m_wheel -= 120; }
    while (m_wheel <= -120) { m_backend->setBrush(m_backend->brush() - 1); m_wheel += 120; }
    event->accept();
}
