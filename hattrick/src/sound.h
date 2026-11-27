#pragma once

#include <QHash>
#include <QObject>
#include <QTemporaryDir>
#include <QVector>

class QSoundEffect;

// The game's sound effects, synthesised at startup the way the original
// built them with WebAudio (filtered noise bursts and swept oscillators),
// written as WAV files to a temporary directory and played with
// QSoundEffect. Each sound has a few players so rapid fire can overlap.
class Sound : public QObject {
    Q_OBJECT
    Q_PROPERTY(bool enabled READ enabled WRITE setEnabled NOTIFY enabledChanged)
    Q_PROPERTY(QString error READ error NOTIFY errorChanged)

public:
    explicit Sound(QObject *parent = nullptr, bool load = true);

    bool enabled() const { return m_enabled; }
    void setEnabled(bool on);
    QString error() const { return m_error; }

    Q_INVOKABLE void play(const QString &kind);

    static QStringList kinds();
    // Mono 16-bit PCM at the given rate.
    static QVector<qint16> synthesize(const QString &kind, int rate = 44100, quint32 seed = 1);
    static QByteArray wav(const QVector<qint16> &pcm, int rate = 44100);

signals:
    void enabledChanged();
    void errorChanged();

private:
    void fail(const QString &message);

    bool m_enabled = true;
    QString m_error;
    QTemporaryDir m_dir;
    QHash<QString, QVector<QSoundEffect *>> m_players;
    QHash<QString, int> m_next;
};
