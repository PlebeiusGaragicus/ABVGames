#include "backend.h"

#include <QRandomGenerator>
#include <algorithm>

namespace {
constexpr int StepsPerSecond = 60;
constexpr size_t HistoryLimit = 30;
}

Backend::Backend(QObject *parent)
    : QObject(parent),
      m_world(QRandomGenerator::global()->generate64()),
      m_frame(World::W, World::H, QImage::Format_ARGB32) {
    m_world.seedScene();
    draw();

    // A precise timer near the frame rate, with a backlog, so the sim runs at
    // 60 steps a second however the timer drifts, and catches up a little
    // after a hiccup instead of racing.
    m_timer.setTimerType(Qt::PreciseTimer);
    m_timer.setInterval(1000 / StepsPerSecond / 2);
    connect(&m_timer, &QTimer::timeout, this, &Backend::onTimer);
    setRunning(true);
}

void Backend::setRunning(bool running) {
    if (running == m_timer.isActive())
        return;
    if (running) {
        m_clock.start();
        m_lastNs = 0;
        m_backlog = 0;
        m_timer.start();
    } else {
        m_timer.stop();
    }
    emit runningChanged();
}

void Backend::onTimer() {
    const qint64 now = m_clock.nsecsElapsed();
    m_backlog = std::min(m_backlog + (now - m_lastNs) * 1e-9 * StepsPerSecond, 4.0);
    m_lastNs = now;
    bool advanced = false;
    while (m_backlog >= 1) {
        m_backlog -= 1;
        advance();
        advanced = true;
    }
    if (advanced)
        emit frameReady();
}

void Backend::advance() {
    m_world.tickThrottle();
    if (m_down)
        m_world.paint(m_lastX, m_lastY, m_tool, m_brush, m_erase);
    if (!m_paused)
        m_world.step();
    draw();
}

void Backend::draw() {
    World::View view;
    view.hoverX = m_hoverX;
    view.hoverY = m_hoverY;
    view.tool = m_tool;
    view.brush = m_brush;
    view.ring = m_ring.rgba();
    m_stats = m_world.render(reinterpret_cast<uint32_t *>(m_frame.bits()), view);
    // The HUD refreshes every ten frames, as in the original, so the numbers
    // can be read while they change.
    if (++m_statsFrame % 10 == 0) {
        m_cursor = m_hoverX >= 0 ? m_world.describe(m_hoverX, m_hoverY) : -1;
        emit statsChanged();
    }
}

void Backend::setPaused(bool paused) {
    if (paused == m_paused)
        return;
    m_paused = paused;
    emit pausedChanged();
}

void Backend::setTool(int tool) {
    if (tool == m_tool)
        return;
    m_tool = tool;
    emit toolChanged();
}

void Backend::setBrush(int brush) {
    brush = std::clamp(brush, MinBrush, MaxBrush);
    if (brush == m_brush)
        return;
    m_brush = brush;
    emit brushChanged();
}

void Backend::setRingColor(const QColor &color) {
    if (color == m_ring || !color.isValid())
        return;
    m_ring = color;
    emit ringColorChanged();
}

void Backend::stepOnce() {
    m_world.step();
    draw();
    emit frameReady();
}

void Backend::clear() {
    snapshot();
    m_world.clear();
    draw();
    emit frameReady();
}

void Backend::newScene() {
    snapshot();
    m_world.seedScene();
    draw();
    emit frameReady();
}

void Backend::snapshot() {
    m_undo.push_back(m_world);
    if (m_undo.size() > HistoryLimit)
        m_undo.pop_front();
    m_redo.clear();
    emit historyChanged();
}

void Backend::undo() {
    if (m_undo.empty())
        return;
    m_redo.push_back(m_world);
    m_world = m_undo.back();
    m_undo.pop_back();
    draw();
    emit historyChanged();
    emit frameReady();
}

void Backend::redo() {
    if (m_redo.empty())
        return;
    m_undo.push_back(m_world);
    m_world = m_redo.back();
    m_redo.pop_back();
    draw();
    emit historyChanged();
    emit frameReady();
}

QStringList Backend::swatch(int material) const {
    QStringList colors;
    for (const uint32_t pixel : World::swatch(material))
        colors << QColor::fromRgba(pixel).name();
    return colors;
}

void Backend::press(int x, int y, bool erase) {
    snapshot();
    m_down = true;
    m_erase = erase;
    m_lastX = m_hoverX = x;
    m_lastY = m_hoverY = y;
    m_world.resetThrottle();
    m_world.paint(x, y, m_tool, m_brush, m_erase);
}

void Backend::move(int x, int y, bool shift) {
    const bool onGrid = x >= 0 && y >= 0 && x < World::W && y < World::H;
    m_hoverX = onGrid || m_down ? x : -1;
    m_hoverY = onGrid || m_down ? y : -1;
    if (!m_down)
        return;
    m_erase = m_erase || shift;
    m_world.paintLine(m_lastX, m_lastY, x, y, m_tool, m_brush, m_erase);
    m_lastX = x;
    m_lastY = y;
}

void Backend::release() {
    m_down = false;
}

void Backend::leave() {
    if (m_down)
        return;
    m_hoverX = m_hoverY = -1;
    m_cursor = -1;
    emit statsChanged();
}
