#pragma once

// The rules of chess and a small computer opponent, with no GUI dependency.
// A square is rank * 8 + file, and rank 0 is White's back rank, as in the
// original Hat Trick Chess engine this is ported from.

#include <array>
#include <cstdint>
#include <random>
#include <string>
#include <vector>

namespace chess {

enum Color : int8_t { White = 0, Black = 1 };
enum Type : int8_t { None = 0, Pawn, Knight, Bishop, Rook, Queen, King };

struct Piece {
    int8_t type = None;
    int8_t color = White;
    bool empty() const { return type == None; }
    bool is(Type t, Color c) const { return type == t && color == c; }
    bool operator==(const Piece &o) const { return type == o.type && (type == None || color == o.color); }
};

struct Position {
    std::array<Piece, 64> b{};
    Color turn = White;
    // Castling rights: White king side, White queen side, Black king side,
    // Black queen side.
    bool wk = true, wq = true, bk = true, bq = true;
    int ep = -1;    // the square a pawn could capture onto en passant
    int half = 0;   // plies since the last capture or pawn move
    int full = 1;   // move number
};

struct Move {
    int from = -1, to = -1;
    int8_t promo = None;
    Piece cap;           // the captured piece, empty if none
    bool ep = false;     // an en passant capture
    int epSq = -1;       // where the pawn taken en passant stood
    char castle = 0;     // 'K' or 'Q' for castling
    bool operator==(const Move &o) const { return from == o.from && to == o.to && promo == o.promo; }
};

inline Color opp(Color c) { return c == White ? Black : White; }
inline int fileOf(int sq) { return sq & 7; }
inline int rankOf(int sq) { return sq >> 3; }

Position initial();
// Loads Forsyth-Edwards Notation; the clocks are optional. Returns false on
// anything it cannot read.
bool fromFen(const std::string &fen, Position &out);

std::string sqName(int sq);
int sqFromName(const std::string &name);
char typeChar(int type);       // 'p', 'n', 'b', 'r', 'q', 'k'
int typeFromChar(char c);

bool attacked(const Position &s, int sq, Color by);
std::vector<Move> pseudo(const Position &s);
std::vector<Move> legal(const Position &s);
Position apply(const Position &s, const Move &m);
int kingSq(const Position &s, Color c);
bool inCheck(const Position &s, Color c);
// The position as text for threefold repetition: board, side, castling and
// en passant square.
std::string key(const Position &s);
bool insufficient(const Position &s);
// Standard Algebraic Notation for m, which must be in list (legal(s)).
std::string san(const Position &s, const Move &m, const std::vector<Move> &list);

uint64_t perft(const Position &s, int depth);

// The computer opponent: negamax with alpha-beta over a material and
// placement score. A little noise keeps it from playing the same game twice.
int evaluate(const Position &s);
bool bestMove(const Position &s, int depth, std::mt19937 &rng, Move &out);

} // namespace chess
