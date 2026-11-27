#include "chess.h"

#include <algorithm>
#include <cstdlib>
#include <sstream>

namespace chess {

namespace {

const int KN[8][2] = {{1, 2}, {2, 1}, {2, -1}, {1, -2}, {-1, -2}, {-2, -1}, {-2, 1}, {-1, 2}};
const int KG[8][2] = {{1, 0}, {1, 1}, {0, 1}, {-1, 1}, {-1, 0}, {-1, -1}, {0, -1}, {1, -1}};
const int RD[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
const int BD[4][2] = {{1, 1}, {1, -1}, {-1, 1}, {-1, -1}};
const char *FILES = "abcdefgh";

bool onBoard(int f, int r) { return f >= 0 && f < 8 && r >= 0 && r < 8; }

const int VAL[7] = {0, 100, 310, 330, 500, 900, 20000};

} // namespace

char typeChar(int type) { return " pnbrqk"[type < 0 || type > 6 ? 0 : type]; }

int typeFromChar(char c) {
    switch (c | 0x20) {
    case 'p': return Pawn;
    case 'n': return Knight;
    case 'b': return Bishop;
    case 'r': return Rook;
    case 'q': return Queen;
    case 'k': return King;
    }
    return None;
}

std::string sqName(int sq) { return std::string(1, FILES[sq & 7]) + char('1' + (sq >> 3)); }

int sqFromName(const std::string &name) {
    if (name.size() != 2 || name[0] < 'a' || name[0] > 'h' || name[1] < '1' || name[1] > '8')
        return -1;
    return (name[1] - '1') * 8 + (name[0] - 'a');
}

Position initial() {
    Position s;
    const int8_t back[8] = {Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook};
    for (int f = 0; f < 8; f++) {
        s.b[f] = {back[f], White};
        s.b[8 + f] = {Pawn, White};
        s.b[48 + f] = {Pawn, Black};
        s.b[56 + f] = {back[f], Black};
    }
    return s;
}

bool fromFen(const std::string &fen, Position &out) {
    std::istringstream in(fen);
    std::string board, side, castling = "-", ep = "-";
    int half = 0, full = 1;
    if (!(in >> board >> side))
        return false;
    in >> castling >> ep >> half >> full;

    Position s;
    s.wk = s.wq = s.bk = s.bq = false;
    int rank = 7, file = 0;
    for (char c : board) {
        if (c == '/') {
            if (file != 8 || rank == 0)
                return false;
            rank--;
            file = 0;
        } else if (c >= '1' && c <= '8') {
            file += c - '0';
            if (file > 8)
                return false;
        } else {
            const int t = typeFromChar(c);
            if (!t || file > 7)
                return false;
            s.b[rank * 8 + file] = {int8_t(t), (c >= 'a') ? Black : White};
            file++;
        }
    }
    if (rank != 0 || file != 8)
        return false;
    if (side == "w") s.turn = White;
    else if (side == "b") s.turn = Black;
    else return false;
    if (castling != "-") {
        for (char c : castling) {
            if (c == 'K') s.wk = true;
            else if (c == 'Q') s.wq = true;
            else if (c == 'k') s.bk = true;
            else if (c == 'q') s.bq = true;
            else return false;
        }
    }
    s.ep = ep == "-" ? -1 : sqFromName(ep);
    if (ep != "-" && s.ep < 0)
        return false;
    s.half = half;
    s.full = full;
    out = s;
    return true;
}

bool attacked(const Position &s, int sq, Color by) {
    const auto &b = s.b;
    const int f = sq & 7, r = sq >> 3;
    const int pr = by == White ? r - 1 : r + 1;
    if (pr >= 0 && pr < 8)
        for (int df : {-1, 1}) {
            const int nf = f + df;
            if (nf >= 0 && nf <= 7 && b[pr * 8 + nf].is(Pawn, by))
                return true;
        }
    for (const auto &d : KN) {
        const int nf = f + d[0], nr = r + d[1];
        if (onBoard(nf, nr) && b[nr * 8 + nf].is(Knight, by))
            return true;
    }
    for (const auto &d : KG) {
        const int nf = f + d[0], nr = r + d[1];
        if (onBoard(nf, nr) && b[nr * 8 + nf].is(King, by))
            return true;
    }
    auto slide = [&](const int (*dirs)[2], Type a) {
        for (int i = 0; i < 4; i++) {
            int nf = f + dirs[i][0], nr = r + dirs[i][1];
            while (onBoard(nf, nr)) {
                const Piece &p = b[nr * 8 + nf];
                if (!p.empty()) {
                    if (p.color == by && (p.type == a || p.type == Queen))
                        return true;
                    break;
                }
                nf += dirs[i][0];
                nr += dirs[i][1];
            }
        }
        return false;
    };
    return slide(RD, Rook) || slide(BD, Bishop);
}

std::vector<Move> pseudo(const Position &s) {
    const Color c = s.turn;
    const auto &b = s.b;
    std::vector<Move> out;
    out.reserve(48);
    auto add = [&](int from, int to, int8_t promo = None, char castle = 0) {
        Move m;
        m.from = from;
        m.to = to;
        m.cap = b[to];
        m.promo = promo;
        m.castle = castle;
        out.push_back(m);
    };
    for (int sq = 0; sq < 64; sq++) {
        const Piece p = b[sq];
        if (p.empty() || p.color != c)
            continue;
        const int f = sq & 7, r = sq >> 3;
        if (p.type == Pawn) {
            const int d = c == White ? 1 : -1, start = c == White ? 1 : 6, last = c == White ? 7 : 0, r1 = r + d;
            auto push = [&](int to) {
                if ((to >> 3) == last)
                    for (int8_t pr : {Queen, Rook, Bishop, Knight})
                        add(sq, to, pr);
                else
                    add(sq, to);
            };
            if (r1 >= 0 && r1 < 8 && b[r1 * 8 + f].empty()) {
                push(r1 * 8 + f);
                if (r == start && b[(r + 2 * d) * 8 + f].empty())
                    add(sq, (r + 2 * d) * 8 + f);
            }
            if (r1 >= 0 && r1 < 8)
                for (int df : {-1, 1}) {
                    const int nf = f + df;
                    if (nf < 0 || nf > 7)
                        continue;
                    const int to = r1 * 8 + nf;
                    if (!b[to].empty() && b[to].color != c) {
                        push(to);
                    } else if (to == s.ep) {
                        Move m;
                        m.from = sq;
                        m.to = to;
                        m.ep = true;
                        m.epSq = r * 8 + nf;
                        m.cap = b[m.epSq];
                        out.push_back(m);
                    }
                }
        } else if (p.type == Knight || p.type == King) {
            for (const auto &d : (p.type == Knight ? KN : KG)) {
                const int nf = f + d[0], nr = r + d[1];
                if (!onBoard(nf, nr))
                    continue;
                const int to = nr * 8 + nf;
                if (b[to].empty() || b[to].color != c)
                    add(sq, to);
            }
            if (p.type == King) {
                const int base = (c == White ? 0 : 7) * 8;
                const Color o = opp(c);
                const bool kSide = c == White ? s.wk : s.bk, qSide = c == White ? s.wq : s.bq;
                if (sq == base + 4 && !attacked(s, sq, o)) {
                    if (kSide && b[base + 7].is(Rook, c) && b[base + 5].empty() && b[base + 6].empty()
                        && !attacked(s, base + 5, o) && !attacked(s, base + 6, o))
                        add(sq, base + 6, None, 'K');
                    if (qSide && b[base].is(Rook, c) && b[base + 3].empty() && b[base + 2].empty()
                        && b[base + 1].empty() && !attacked(s, base + 3, o) && !attacked(s, base + 2, o))
                        add(sq, base + 2, None, 'Q');
                }
            }
        } else {
            auto slide = [&](const int (*dirs)[2]) {
                for (int i = 0; i < 4; i++) {
                    int nf = f + dirs[i][0], nr = r + dirs[i][1];
                    while (onBoard(nf, nr)) {
                        const int to = nr * 8 + nf;
                        if (!b[to].empty()) {
                            if (b[to].color != c)
                                add(sq, to);
                            break;
                        }
                        add(sq, to);
                        nf += dirs[i][0];
                        nr += dirs[i][1];
                    }
                }
            };
            if (p.type == Rook || p.type == Queen)
                slide(RD);
            if (p.type == Bishop || p.type == Queen)
                slide(BD);
        }
    }
    return out;
}

Position apply(const Position &s, const Move &m) {
    Position n = s;
    auto &b = n.b;
    const Piece p = b[m.from];
    const Color c = Color(p.color);
    b[m.from] = Piece();
    if (m.ep)
        b[m.epSq] = Piece();
    b[m.to] = m.promo ? Piece{m.promo, c} : p;
    if (m.castle) {
        const int base = c == White ? 0 : 56;
        if (m.castle == 'K') {
            b[base + 5] = b[base + 7];
            b[base + 7] = Piece();
        } else {
            b[base + 3] = b[base];
            b[base] = Piece();
        }
    }
    if (p.type == King) {
        if (c == White) n.wk = n.wq = false;
        else n.bk = n.bq = false;
    }
    for (int q : {m.from, m.to}) {
        if (q == 0) n.wq = false;
        if (q == 7) n.wk = false;
        if (q == 56) n.bq = false;
        if (q == 63) n.bk = false;
    }
    n.turn = opp(c);
    n.ep = (p.type == Pawn && std::abs(m.to - m.from) == 16) ? (m.from + m.to) / 2 : -1;
    n.half = (p.type == Pawn || !m.cap.empty()) ? 0 : s.half + 1;
    n.full = s.full + (c == Black ? 1 : 0);
    return n;
}

int kingSq(const Position &s, Color c) {
    for (int sq = 0; sq < 64; sq++)
        if (s.b[sq].is(King, c))
            return sq;
    return -1;
}

bool inCheck(const Position &s, Color c) {
    const int k = kingSq(s, c);
    return k >= 0 && attacked(s, k, opp(c));
}

std::vector<Move> legal(const Position &s) {
    std::vector<Move> out;
    for (const Move &m : pseudo(s))
        if (!inCheck(apply(s, m), s.turn))
            out.push_back(m);
    return out;
}

std::string key(const Position &s) {
    std::string k;
    k.reserve(72);
    for (const Piece &p : s.b) {
        if (p.empty()) k += '.';
        else k += p.color == White ? char(typeChar(p.type) - 32) : typeChar(p.type);
    }
    k += s.turn == White ? 'w' : 'b';
    k += s.wk ? '1' : '0';
    k += s.wq ? '1' : '0';
    k += s.bk ? '1' : '0';
    k += s.bq ? '1' : '0';
    k += std::to_string(s.ep);
    return k;
}

bool insufficient(const Position &s) {
    int count = 0, minor = 0;
    for (const Piece &p : s.b) {
        if (p.empty() || p.type == King)
            continue;
        count++;
        if (p.type == Knight || p.type == Bishop)
            minor++;
    }
    return count == 0 || (count == 1 && minor == 1);
}

namespace {

std::string suffix(const Position &s, const Move &m) {
    const Position n = apply(s, m);
    if (!inCheck(n, n.turn))
        return "";
    return legal(n).empty() ? "#" : "+";
}

} // namespace

std::string san(const Position &s, const Move &m, const std::vector<Move> &list) {
    if (m.castle)
        return std::string(m.castle == 'K' ? "O-O" : "O-O-O") + suffix(s, m);
    const Piece p = s.b[m.from];
    std::string out = p.type == Pawn ? "" : std::string(1, char(typeChar(p.type) - 32));
    if (p.type != Pawn) {
        bool any = false, sameFile = false, sameRank = false;
        for (const Move &o : list) {
            if (o.to != m.to || o.from == m.from || s.b[o.from].type != p.type)
                continue;
            any = true;
            if ((o.from & 7) == (m.from & 7)) sameFile = true;
            if ((o.from >> 3) == (m.from >> 3)) sameRank = true;
        }
        if (any)
            out += !sameFile ? std::string(1, FILES[m.from & 7])
                 : !sameRank ? std::string(1, char('1' + (m.from >> 3)))
                             : sqName(m.from);
    } else if (!m.cap.empty()) {
        out += FILES[m.from & 7];
    }
    if (!m.cap.empty())
        out += 'x';
    out += sqName(m.to);
    if (m.promo)
        out += std::string("=") + char(typeChar(m.promo) - 32);
    return out + suffix(s, m);
}

uint64_t perft(const Position &s, int depth) {
    if (depth == 0)
        return 1;
    const auto moves = legal(s);
    if (depth == 1)
        return moves.size();
    uint64_t n = 0;
    for (const Move &m : moves)
        n += perft(apply(s, m), depth - 1);
    return n;
}

int evaluate(const Position &s) {
    int sc = 0;
    for (int sq = 0; sq < 64; sq++) {
        const Piece p = s.b[sq];
        if (p.empty())
            continue;
        const int f = sq & 7, r = sq >> 3;
        const double center = std::abs(3.5 - f) + std::abs(3.5 - r);
        double v = VAL[p.type];
        if (p.type == Pawn) v += (p.color == White ? r - 1 : 6 - r) * 8 + (f >= 2 && f <= 5 ? 5 : 0);
        else if (p.type == Knight || p.type == Bishop) v += 14 - center * 4;
        else if (p.type == Queen) v += 4 - center;
        else if (p.type == King) v += p.color == White ? (r == 0 ? 10 : -10) : (r == 7 ? 10 : -10);
        sc += int(p.color == White ? v : -v);
    }
    return s.turn == White ? sc : -sc;
}

namespace {

// Captures of the most valuable piece first, so alpha-beta cuts early. The
// sort is stable, like the original's, so equal moves keep their order.
void order(std::vector<Move> &ms) {
    std::stable_sort(ms.begin(), ms.end(), [](const Move &a, const Move &b) {
        const int va = a.cap.empty() ? 0 : VAL[a.cap.type] * 10 - 1;
        const int vb = b.cap.empty() ? 0 : VAL[b.cap.type] * 10 - 1;
        return va > vb;
    });
}

// Pseudo-legal search, as in the original: a line that leaves the king
// en prise is refuted by the king's capture one ply later.
double search(const Position &s, int d, double a, double bt) {
    if (d == 0)
        return evaluate(s);
    auto ms = pseudo(s);
    order(ms);
    double best = -1e9;
    for (const Move &m : ms) {
        if (m.cap.type == King)
            return 1e6;
        const double v = -search(apply(s, m), d - 1, -bt, -a);
        if (v > best) best = v;
        if (v > a) a = v;
        if (a >= bt) break;
    }
    return best;
}

} // namespace

bool bestMove(const Position &s, int depth, std::mt19937 &rng, Move &out) {
    auto ms = legal(s);
    order(ms);
    std::uniform_real_distribution<double> noise(0, 12);
    bool found = false;
    double bestV = -1e18;
    for (const Move &m : ms) {
        const Position n = apply(s, m);
        double v;
        if (legal(n).empty())
            v = inCheck(n, n.turn) ? 1e7 : 0;
        else
            v = -search(n, depth - 1, -1e9, 1e9) + noise(rng);
        if (v > bestV) {
            bestV = v;
            out = m;
            found = true;
        }
    }
    return found;
}

} // namespace chess
