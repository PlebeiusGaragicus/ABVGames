#include "sound.h"

#include <QFile>
#include <QSoundEffect>
#include <QUrl>
#include <cmath>
#include <random>

namespace {

enum class Filter { Lowpass, Highpass, Bandpass };
enum class Wave { Sine, Square, Triangle };

// A small offline mixer with the two voices the original used: noise through
// a swept biquad filter, and a swept oscillator, each with an exponential
// fade like WebAudio's exponentialRampToValueAtTime(0.001).
struct Mixer {
    int rate;
    std::vector<double> out;
    std::mt19937 rng;

    Mixer(int rate, double seconds, quint32 seed) : rate(rate), out(size_t(rate * seconds), 0.0), rng(seed) {}

    static double ramp(double a, double b, double k) { return a * std::pow(b / a, std::min(1.0, k)); }

    void noise(double t0, double vol, double dur, double f0, double f1 = 150, Filter type = Filter::Lowpass) {
        std::uniform_real_distribution<double> white(-1, 1);
        // WebAudio's BiquadFilterNode defaults to Q = 1.
        const double q = 1.0;
        double x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        const int start = int(t0 * rate), n = int(dur * rate);
        for (int i = 0; i < n && start + i < int(out.size()); i++) {
            const double k = double(i) / n;
            const double f = std::min(ramp(f0, f1, k), rate * 0.45);
            const double w = 2 * M_PI * f / rate, cw = std::cos(w), alpha = std::sin(w) / (2 * q);
            double b0, b1, b2;
            const double a0 = 1 + alpha, a1 = -2 * cw, a2 = 1 - alpha;
            switch (type) {
            case Filter::Lowpass: b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; break;
            case Filter::Highpass: b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; break;
            default: b0 = alpha; b1 = 0; b2 = -alpha; break;
            }
            const double x = white(rng);
            const double y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
            x2 = x1; x1 = x; y2 = y1; y1 = y;
            out[size_t(start + i)] += y * ramp(vol, 0.001, k);
        }
    }

    void tone(double t0, Wave wave, double f0, double f1, double vol, double dur) {
        double phase = 0;
        const int start = int(t0 * rate), n = int(dur * rate);
        for (int i = 0; i < n && start + i < int(out.size()); i++) {
            const double k = double(i) / n;
            phase += ramp(f0, f1, k) / rate;
            const double p = phase - std::floor(phase);
            double v;
            switch (wave) {
            case Wave::Sine: v = std::sin(2 * M_PI * p); break;
            case Wave::Square: v = p < 0.5 ? 1 : -1; break;
            default: v = 4 * std::abs(p - 0.5) - 1; break;
            }
            out[size_t(start + i)] += v * ramp(vol, 0.001, k);
        }
    }
};

} // namespace

QStringList Sound::kinds() {
    return {"pistol", "ak", "mg", "shotgun", "launch", "boom", "sword", "clank", "step", "promo"};
}

QVector<qint16> Sound::synthesize(const QString &kind, int rate, quint32 seed) {
    const double length = kind == "boom" ? 1.15 : kind == "launch" ? 0.55 : kind == "sword" ? 0.5
                        : kind == "promo" ? 0.4 : kind == "shotgun" ? 0.4 : 0.3;
    Mixer m(rate, length, seed);
    using F = Filter;
    using W = Wave;
    if (kind == "pistol") { m.noise(0, 0.35, 0.14, 5000, 300); m.tone(0, W::Square, 220, 60, 0.05, 0.06); }
    else if (kind == "ak") { m.noise(0, 0.3, 0.11, 3800, 250); }
    else if (kind == "mg") { m.noise(0, 0.32, 0.09, 2400, 200); m.tone(0, W::Square, 120, 50, 0.04, 0.05); }
    else if (kind == "shotgun") { m.noise(0, 0.6, 0.35, 3000, 120); m.tone(0, W::Sine, 140, 40, 0.3, 0.25); }
    else if (kind == "launch") { m.noise(0, 0.35, 0.5, 800, 3000, F::Bandpass); }
    else if (kind == "boom") { m.noise(0, 0.8, 1.1, 1200, 60); m.tone(0, W::Sine, 90, 28, 0.6, 0.8); }
    else if (kind == "sword") { m.tone(0, W::Triangle, 2200, 1300, 0.12, 0.45); m.noise(0, 0.12, 0.12, 9000, 2000, F::Highpass); }
    else if (kind == "clank") { m.tone(0, W::Square, 330, 140, 0.05, 0.12); m.noise(0.05, 0.12, 0.2, 2500, 400); }
    else if (kind == "step") { m.noise(0, 0.05, 0.05, 900, 200); }
    else if (kind == "promo") {
        for (int i = 0; i < 4; i++) {
            const double f = 440 * std::pow(1.26, i);
            m.tone(i * 0.08, W::Square, f, f, 0.05, 0.12);
        }
    }

    QVector<qint16> pcm(int(m.out.size()));
    for (int i = 0; i < pcm.size(); i++) {
        // WebAudio sums voices without limiting; a soft clip keeps the loud
        // ones (the explosion) from wrapping around.
        const double v = std::tanh(m.out[size_t(i)] * 1.1);
        pcm[i] = qint16(std::lround(v * 32000));
    }
    return pcm;
}

QByteArray Sound::wav(const QVector<qint16> &pcm, int rate) {
    QByteArray out;
    auto u32 = [&](quint32 v) { for (int i = 0; i < 4; i++) out.append(char((v >> (8 * i)) & 0xff)); };
    auto u16 = [&](quint16 v) { out.append(char(v & 0xff)); out.append(char(v >> 8)); };
    const quint32 bytes = quint32(pcm.size() * 2);
    out.append("RIFF"); u32(36 + bytes); out.append("WAVE");
    out.append("fmt "); u32(16); u16(1); u16(1); u32(quint32(rate)); u32(quint32(rate * 2)); u16(2); u16(16);
    out.append("data"); u32(bytes);
    for (qint16 s : pcm) u16(quint16(s));
    return out;
}

Sound::Sound(QObject *parent, bool load) : QObject(parent) {
    if (!load)
        return;
    if (!m_dir.isValid()) {
        fail(tr("Sound is off: no temporary directory for the sound effects."));
        return;
    }
    const QStringList fast{"ak", "mg", "step", "pistol"};
    for (const QString &kind : kinds()) {
        const QString path = m_dir.filePath(kind + ".wav");
        QFile file(path);
        if (!file.open(QIODevice::WriteOnly) || file.write(wav(synthesize(kind))) < 0) {
            fail(tr("Sound is off: could not write the sound effects."));
            return;
        }
        file.close();
        const int count = fast.contains(kind) ? 6 : 2;
        for (int i = 0; i < count; i++) {
            auto *effect = new QSoundEffect(this);
            effect->setSource(QUrl::fromLocalFile(path));
            effect->setVolume(0.8f);
            connect(effect, &QSoundEffect::statusChanged, this, [this, effect] {
                if (effect->status() == QSoundEffect::Error)
                    fail(tr("Sound is off: the sound effects could not be played."));
            });
            m_players[kind].append(effect);
        }
    }
}

void Sound::setEnabled(bool on) {
    if (on == m_enabled)
        return;
    m_enabled = on;
    emit enabledChanged();
}

void Sound::fail(const QString &message) {
    if (m_error == message)
        return;
    m_error = message;
    emit errorChanged();
}

void Sound::play(const QString &kind) {
    if (!m_enabled)
        return;
    auto it = m_players.find(kind);
    if (it == m_players.end() || it->isEmpty())
        return;
    int &next = m_next[kind];
    QSoundEffect *effect = it->at(next % it->size());
    next = (next + 1) % it->size();
    effect->play();
}
