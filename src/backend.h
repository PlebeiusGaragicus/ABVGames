#pragma once

#include <QColor>
#include <QElapsedTimer>
#include <QImage>
#include <QObject>
#include <QStringList>
#include <QTimer>
#include <deque>

#include "world.h"

// Runs the world at 60 steps a second, turns pointer input into pours, keeps
// pours undoable, and hands each frame to the SandView. Exposed to QML as
// `backend`.
class Backend : public QObject {
    Q_OBJECT
    Q_PROPERTY(bool paused READ paused WRITE setPaused NOTIFY pausedChanged)
    Q_PROPERTY(int tool READ tool WRITE setTool NOTIFY toolChanged)
    Q_PROPERTY(int brush READ brush WRITE setBrush NOTIFY brushChanged)
    Q_PROPERTY(int people READ people NOTIFY statsChanged)
    Q_PROPERTY(int armed READ armed NOTIFY statsChanged)
    Q_PROPERTY(int grains READ grains NOTIFY statsChanged)
    Q_PROPERTY(int cursorMaterial READ cursorMaterial NOTIFY statsChanged)
    Q_PROPERTY(bool canUndo READ canUndo NOTIFY historyChanged)
    Q_PROPERTY(bool canRedo READ canRedo NOTIFY historyChanged)
    Q_PROPERTY(QColor ringColor READ ringColor WRITE setRingColor NOTIFY ringColorChanged)
    Q_PROPERTY(bool running READ running WRITE setRunning NOTIFY runningChanged)

public:
    static constexpr int MinBrush = 1, MaxBrush = 12;

    explicit Backend(QObject *parent = nullptr);

    bool paused() const { return m_paused; }
    void setPaused(bool paused);
    int tool() const { return m_tool; }
    void setTool(int tool);
    int brush() const { return m_brush; }
    void setBrush(int brush);
    int people() const { return m_stats.people; }
    int armed() const { return m_stats.armed; }
    int grains() const { return m_stats.grains; }
    int cursorMaterial() const { return m_cursor; }
    bool canUndo() const { return !m_undo.empty(); }
    bool canRedo() const { return !m_redo.empty(); }
    QColor ringColor() const { return m_ring; }
    void setRingColor(const QColor &color);
    // The 60 Hz clock; tests switch it off and call advance() themselves.
    bool running() const { return m_timer.isActive(); }
    void setRunning(bool running);

    Q_INVOKABLE void togglePause() { setPaused(!m_paused); }
    Q_INVOKABLE void stepOnce();
    Q_INVOKABLE void clear();
    Q_INVOKABLE void newScene();
    Q_INVOKABLE void undo();
    Q_INVOKABLE void redo();
    // The palette's 6 x 6 swatch for a material, as 36 colour strings.
    Q_INVOKABLE QStringList swatch(int material) const;

    // Pointer input in grid cells; cells off the grid are fine.
    void press(int x, int y, bool erase);
    void move(int x, int y, bool shift);
    void release();
    void leave();

    // One frame of the original game loop: count down the throttle, keep
    // pouring where the pointer is held, step unless paused, and draw.
    void advance();

    const QImage &frame() const { return m_frame; }
    QPointF shakeOffset() const { return {m_world.shakeX(), m_world.shakeY()}; }
    World &world() { return m_world; }

signals:
    void pausedChanged();
    void toolChanged();
    void brushChanged();
    void statsChanged();
    void historyChanged();
    void ringColorChanged();
    void runningChanged();
    void frameReady();

private:
    void onTimer();
    void draw();
    void snapshot();

    World m_world;
    QImage m_frame;
    QTimer m_timer;
    QElapsedTimer m_clock;
    qint64 m_lastNs = 0;
    double m_backlog = 0;

    bool m_paused = false;
    int m_tool = grain::Sand;
    int m_brush = 3;
    QColor m_ring = QColor("#ffc93c");
    World::Stats m_stats;
    int m_cursor = -1;
    int m_statsFrame = 0;

    bool m_down = false, m_erase = false;
    int m_lastX = 0, m_lastY = 0;
    int m_hoverX = -1, m_hoverY = -1;

    // Each pour can be undone; a snapshot is the whole world (about 216 KB).
    std::deque<World> m_undo, m_redo;
};
