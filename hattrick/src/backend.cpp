#include "backend.h"

#include <QTimer>
#include <QtConcurrent/QtConcurrentRun>

using namespace chess;

namespace {

QString colorName(int c) { return c == White ? "w" : "b"; }
QString typeName(int t) { return t ? QString(QChar(typeChar(t))) : QString(); }

QString symbol(const Piece &p) {
    static const char16_t white[] = u" ♙♘♗♖♕♔";
    static const char16_t black[] = u" ♟♞♝♜♛♚";
    return QString(QChar(p.color == White ? white[p.type] : black[p.type]));
}

} // namespace

Backend::Backend(QObject *parent, quint32 seed) : QObject(parent), m_rng(seed) {
    connect(&m_ai, &QFutureWatcher<AiResult>::finished, this, [this] {
        const AiResult result = m_ai.result();
        if (result.game != m_game || !m_thinking)
            return;
        m_thinking = false;
        if (!result.ok) {
            emit changed();
            return;
        }
        const Move m = result.move;
        play(m.from, m.to, typeName(m.promo));
    });
    reset(initial(), {});
}

Backend::~Backend() {
    m_ai.waitForFinished();
}

bool Backend::humanTurn() const {
    return !busy() && !over() && !(m_mode == "ai" && turn() == aiColor());
}

QStringList Backend::moves() const {
    QStringList out;
    for (const Entry &e : m_history)
        out << e.san;
    return out;
}

QString Backend::taken(Color by) const {
    QString out;
    for (const Entry &e : m_history)
        if (e.mover == by && !e.move.cap.empty())
            out += symbol(e.move.cap);
    return out;
}

void Backend::setMode(const QString &mode) {
    if (mode != "2p" && mode != "ai")
        return;
    if (mode == m_mode)
        return;
    m_mode = mode;
    emit modeChanged();
    emit changed();
    maybeAI();
}

void Backend::setDepth(int depth) {
    depth = qBound(1, depth, 4);
    if (depth == m_depth)
        return;
    m_depth = depth;
    emit depthChanged();
}

QVariantList Backend::pieces() const {
    QVariantList out;
    for (int sq = 0; sq < 64; sq++) {
        const Piece &p = m_pos.b[sq];
        if (!p.empty())
            out << QVariantMap{{"sq", sq}, {"type", typeName(p.type)}, {"color", colorName(p.color)}};
    }
    return out;
}

QVariantMap Backend::pieceAt(int sq) const {
    if (sq < 0 || sq > 63 || m_pos.b[sq].empty())
        return {};
    const Piece &p = m_pos.b[sq];
    return {{"type", typeName(p.type)}, {"color", colorName(p.color)}};
}

QVariantList Backend::targets(int sq) const {
    QVariantList out;
    QList<int> seen;
    if (over())
        return out;
    for (const Move &m : legal(m_pos)) {
        if (m.from != sq || seen.contains(m.to))
            continue;
        seen << m.to;
        out << QVariantMap{{"to", m.to}, {"capture", !m.cap.empty()}};
    }
    return out;
}

bool Backend::needsPromotion(int from, int to) const {
    for (const Move &m : legal(m_pos))
        if (m.from == from && m.to == to && m.promo)
            return true;
    return false;
}

bool Backend::play(int from, int to, const QString &promo) {
    if (m_animating || m_thinking || over())
        return false;
    const int want = promo.isEmpty() ? None : typeFromChar(promo.at(0).toLatin1());
    for (const Move &m : legal(m_pos)) {
        if (m.from != from || m.to != to || m.promo != want)
            continue;
        const Piece mover = m_pos.b[from];
        commit(m);
        m_animating = true;
        const int base = mover.color == White ? 0 : 56;
        QVariantMap anim{
            {"from", m.from},
            {"to", m.to},
            {"capSq", m.ep ? m.epSq : (m.cap.empty() ? -1 : m.to)},
            {"moverType", typeName(mover.type)},
            {"moverColor", colorName(mover.color)},
            {"victimType", typeName(m.cap.type)},
            {"castle", m.castle ? QString(QChar(m.castle)) : QString()},
            {"rookFrom", m.castle == 'K' ? base + 7 : m.castle == 'Q' ? base : -1},
            {"rookTo", m.castle == 'K' ? base + 5 : m.castle == 'Q' ? base + 3 : -1},
            {"promo", typeName(m.promo)},
            {"san", m_history.last().san},
        };
        emit changed();
        emit moveStarted(anim);
        return true;
    }
    return false;
}

bool Backend::playUci(const QString &uci) {
    if (uci.size() < 4)
        return false;
    const int from = sqFromName(uci.left(2).toStdString()), to = sqFromName(uci.mid(2, 2).toStdString());
    return from >= 0 && to >= 0 && play(from, to, uci.mid(4, 1));
}

void Backend::finishAnimation() {
    if (!m_animating)
        return;
    m_animating = false;
    updateStatus();
    emit changed();
    if (over()) {
        const bool mate = m_overKind == "checkmate";
        emit gameEnded(mate, mate ? kingSq(m_pos, m_pos.turn) : -1);
        return;
    }
    maybeAI();
}

void Backend::newGame() {
    reset(initial(), {});
}

void Backend::undo() {
    if (busy() || m_history.isEmpty())
        return;
    int n = 1;
    if (m_mode == "ai" && m_history.last().mover == (aiColor() == "w" ? White : Black) && m_history.size() >= 2)
        n = 2;
    QList<Move> keep;
    for (int i = 0; i < m_history.size() - n; i++)
        keep << m_history[i].move;
    reset(m_start, keep);
}

bool Backend::loadFen(const QString &fen) {
    Position s;
    if (!fromFen(fen.toStdString(), s))
        return false;
    reset(s, {});
    return true;
}

void Backend::reset(const Position &start, const QList<Move> &moves) {
    m_game++;
    m_start = start;
    m_pos = start;
    m_history.clear();
    m_reps.clear();
    m_reps.insert(QString::fromStdString(key(m_pos)), 1);
    m_thinking = false;
    m_animating = false;
    for (const Move &m : moves)
        commit(m);
    updateStatus();
    emit positionReset();
    emit changed();
    maybeAI();
}

void Backend::commit(const Move &m) {
    const auto list = legal(m_pos);
    Entry e{m_pos, m, QString::fromStdString(san(m_pos, m, list)), m_pos.turn};
    m_pos = apply(m_pos, m);
    m_history << e;
    m_reps[QString::fromStdString(key(m_pos))]++;
}

void Backend::updateStatus() {
    m_overKind.clear();
    m_winner.clear();
    if (legal(m_pos).empty()) {
        if (inCheck()) {
            m_overKind = "checkmate";
            m_winner = colorName(opp(m_pos.turn));
        } else {
            m_overKind = "stalemate";
        }
    } else if (m_pos.half >= 100) {
        m_overKind = "fifty";
    } else if (m_reps.value(QString::fromStdString(key(m_pos))) >= 3) {
        m_overKind = "repetition";
    } else if (insufficient(m_pos)) {
        m_overKind = "material";
    }
}

void Backend::maybeAI() {
    if (m_mode != "ai" || turn() != aiColor() || over() || busy())
        return;
    m_thinking = true;
    emit changed();
    const int game = m_game;
    // A short pause lets the "is aiming" chip show before the search starts.
    QTimer::singleShot(120, this, [this, game] {
        if (game != m_game || !m_thinking)
            return;
        const Position pos = m_pos;
        const int depth = m_depth;
        const quint32 seed = m_rng();
        m_ai.setFuture(QtConcurrent::run([pos, depth, seed, game] {
            std::mt19937 rng(seed);
            AiResult r;
            r.game = game;
            r.ok = bestMove(pos, depth, rng, r.move);
            return r;
        }));
    });
}
