#pragma once

#include <QFutureWatcher>
#include <QHash>
#include <QObject>
#include <QStringList>
#include <QVariantList>
#include <QVariantMap>
#include <random>

#include "chess.h"

// The game: position, history, draw bookkeeping, undo, and the computer
// opponent, which searches on a worker thread. QML animates each move the
// backend commits (moveStarted) and reports back with finishAnimation(), so
// the game only moves on, or the computer only starts thinking, once the
// robots have finished fighting.
class Backend : public QObject {
    Q_OBJECT
    Q_PROPERTY(QString turn READ turn NOTIFY changed)
    Q_PROPERTY(bool inCheck READ inCheck NOTIFY changed)
    Q_PROPERTY(bool thinking READ thinking NOTIFY changed)
    Q_PROPERTY(bool busy READ busy NOTIFY changed)
    Q_PROPERTY(bool humanTurn READ humanTurn NOTIFY changed)
    Q_PROPERTY(bool over READ over NOTIFY changed)
    Q_PROPERTY(QString overKind READ overKind NOTIFY changed)
    Q_PROPERTY(QString winner READ winner NOTIFY changed)
    Q_PROPERTY(bool inProgress READ inProgress NOTIFY changed)
    Q_PROPERTY(bool canUndo READ canUndo NOTIFY changed)
    Q_PROPERTY(int historyLength READ historyLength NOTIFY changed)
    Q_PROPERTY(QStringList moves READ moves NOTIFY changed)
    Q_PROPERTY(QString takenByWhite READ takenByWhite NOTIFY changed)
    Q_PROPERTY(QString takenByBlack READ takenByBlack NOTIFY changed)
    Q_PROPERTY(int lastFrom READ lastFrom NOTIFY changed)
    Q_PROPERTY(int lastTo READ lastTo NOTIFY changed)
    Q_PROPERTY(int checkSquare READ checkSquare NOTIFY changed)
    Q_PROPERTY(QString mode READ mode WRITE setMode NOTIFY modeChanged)
    Q_PROPERTY(int depth READ depth WRITE setDepth NOTIFY depthChanged)
    Q_PROPERTY(QString aiColor READ aiColor CONSTANT)

public:
    explicit Backend(QObject *parent = nullptr, quint32 seed = std::random_device{}());
    ~Backend() override;

    QString turn() const { return m_pos.turn == chess::White ? "w" : "b"; }
    bool inCheck() const { return chess::inCheck(m_pos, m_pos.turn); }
    bool thinking() const { return m_thinking; }
    bool busy() const { return m_thinking || m_animating; }
    bool humanTurn() const;
    bool over() const { return !m_overKind.isEmpty(); }
    QString overKind() const { return m_overKind; }
    QString winner() const { return m_winner; }
    bool inProgress() const { return !m_history.isEmpty() && !over(); }
    bool canUndo() const { return !busy() && !m_history.isEmpty(); }
    int historyLength() const { return int(m_history.size()); }
    QStringList moves() const;
    QString takenByWhite() const { return taken(chess::White); }
    QString takenByBlack() const { return taken(chess::Black); }
    int lastFrom() const { return m_history.isEmpty() ? -1 : m_history.last().move.from; }
    int lastTo() const { return m_history.isEmpty() ? -1 : m_history.last().move.to; }
    int checkSquare() const { return inCheck() ? chess::kingSq(m_pos, m_pos.turn) : -1; }
    QString mode() const { return m_mode; }
    void setMode(const QString &mode);
    int depth() const { return m_depth; }
    void setDepth(int depth);
    QString aiColor() const { return "b"; }

    const chess::Position &position() const { return m_pos; }

    // Every piece on the board, as {sq, type, color} with one-letter types
    // ("k") and colours ("w").
    Q_INVOKABLE QVariantList pieces() const;
    Q_INVOKABLE QVariantMap pieceAt(int sq) const;
    // The squares the piece on sq can move to, as {to, capture}, once each.
    Q_INVOKABLE QVariantList targets(int sq) const;
    Q_INVOKABLE bool needsPromotion(int from, int to) const;
    // Commits a move for the side to move and emits moveStarted. promo is a
    // one-letter type, needed only for a pawn reaching the last rank.
    Q_INVOKABLE bool play(int from, int to, const QString &promo = {});
    // The same, from coordinate notation such as "e2e4" or "e7e8q".
    Q_INVOKABLE bool playUci(const QString &uci);
    // QML calls this when the robots have finished the move.
    Q_INVOKABLE void finishAnimation();
    Q_INVOKABLE void newGame();
    // Takes back one ply, or two against the computer so it is the human's
    // turn again.
    Q_INVOKABLE void undo();
    // Starts from a position in Forsyth-Edwards Notation, for tests.
    Q_INVOKABLE bool loadFen(const QString &fen);

signals:
    void changed();
    void modeChanged();
    void depthChanged();
    // A move was committed and should be animated. The map carries from, to,
    // capSq (-1 without a capture), moverType, moverColor, victimType,
    // castle ("K", "Q" or ""), rookFrom, rookTo, promo and san.
    void moveStarted(const QVariantMap &move);
    // The board was set up from scratch (new game or undo).
    void positionReset();
    // The game ended after the last move; on checkmate kingSq is the
    // losing king.
    void gameEnded(bool mate, int kingSq);

private:
    struct Entry {
        chess::Position prev;
        chess::Move move;
        QString san;
        chess::Color mover;
    };
    struct AiResult {
        bool ok = false;
        chess::Move move;
        int game = 0;
    };

    void reset(const chess::Position &start, const QList<chess::Move> &moves);
    void commit(const chess::Move &m);
    void updateStatus();
    void maybeAI();
    QString taken(chess::Color by) const;

    chess::Position m_start;
    chess::Position m_pos;
    QList<Entry> m_history;
    QHash<QString, int> m_reps;
    QString m_mode = "2p";
    int m_depth = 2;
    bool m_thinking = false;
    bool m_animating = false;
    QString m_overKind;
    QString m_winner;
    int m_game = 0;
    std::mt19937 m_rng;
    QFutureWatcher<AiResult> m_ai;
};
