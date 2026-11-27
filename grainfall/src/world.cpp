#include "world.h"

#include <algorithm>
#include <cmath>

using namespace grain;

namespace {

constexpr int W = World::W, H = World::H, N = World::N;

const int KIND[MaterialCount] = {0, 1, 2, 3, 3, 4, 4, 4, 1, 2, 2, 2, 5, 2, 1, 6, 4, 2,
                                 3, 3, 3, 3, 3, 2, 3, 1, 1};
const double DENS[MaterialCount] = {0, 99, 5, 2, 3, 0, 0, 0, 99, 1.5, 5, 7, 4, 1, 99, 0, 0, 4,
                                    2.5, 2.2, 3, 3.5, 1.2, 6, 4, 99, 99};

// Liquids: the chance to move each step (viscosity) and how far they spread
// sideways in one go.
double visc(int t) {
    switch (t) {
    case Water: return 1;
    case Lava: return .35;
    case Slime: return .3;
    case Acid: return .9;
    case Glue: return .15;
    case Caramel: return .06;
    case Alcohol: return 1;
    case Concrete: return .35;
    default: return 0;
    }
}

int disp(int t) {
    switch (t) {
    case Water: return 5;
    case Acid: return 3;
    case Alcohol: return 8;
    default: return 1;
    }
}

constexpr uint32_t C(uint32_t rgb) { return 0xFF000000u | rgb; }

struct Palette { uint32_t c[4]; };
const Palette PAL[MaterialCount] = {
    {{0, 0, 0, 0}},                                                   // Empty
    {{C(0x6b6f80), C(0x5f6373), C(0x777b8c), C(0x3d3550)}},           // Stone
    {{C(0xe3c16f), C(0xd9b45e), C(0xecca7c), C(0xcfa851)}},           // Sand
    {{C(0x2f6bd8), C(0x3577e3), C(0x2a62c9), C(0x3a80ea)}},           // Water
    {{C(0xff5a1f), C(0xff7a1a), C(0xe8400f), C(0xff9a2a)}},           // Lava
    {{C(0xffd23f), C(0xff9b21), C(0xff5e1a), C(0xfff07a)}},           // Fire
    {{C(0x3a3a48), C(0x45455a), C(0x33333f), C(0x4d4d60)}},           // Smoke
    {{C(0xb9c7d9), C(0xa7b6cb), C(0xccd8e6), C(0x9fb0c8)}},           // Steam
    {{C(0x8a5a2b), C(0x7a4e24), C(0x9a6634), C(0x6e4520)}},           // Wood
    {{C(0xe8423a), C(0xf2a03d), C(0x6cc24a), C(0xf7d26a)}},           // Food
    {{C(0x2b2b36), C(0x3a3a48), C(0x24242e), C(0x33333f)}},           // Bomb
    {{C(0xc9d3e0), C(0xaab6c6), C(0xe6edf5), C(0x8f9cb0)}},           // Sword
    {{C(0x3d7bff), C(0x3d7bff), C(0x3d7bff), C(0x3d7bff)}},           // Human
    {{C(0x9b9590), C(0x8a847f), C(0xaaa49e), C(0x7d7873)}},           // Ash
    {{C(0x8fd3cf), C(0xa8e6e2), C(0xc4f1ee), C(0x7cc4c0)}},           // Glass
    {{C(0xffffff), C(0xffffff), C(0xfffbe0), C(0xe8f6ff)}},           // Bolt
    {{C(0xfffbe0), C(0xfff27a), C(0xc8f0ff), C(0xffffff)}},           // Spark
    {{C(0xefe9d8), C(0xddd5bf), C(0xf7f2e4), C(0xcfc6ad)}},           // Bone
    {{C(0x5fe03a), C(0x4fcf2e), C(0x7af052), C(0x45b829)}},           // Slime
    {{C(0xc6ff1a), C(0xb0f00f), C(0xd8ff4d), C(0x9fe000)}},           // Acid
    {{C(0xf1efe6), C(0xe6e3d6), C(0xfaf8f0), C(0xdcd8c8)}},           // Glue
    {{C(0xa8571c), C(0x9a4c16), C(0xb56222), C(0x8c4212)}},           // Caramel
    {{C(0xcfc8f2), C(0xc2baea), C(0xdbd5f8), C(0xb8afe2)}},           // Alcohol
    {{C(0x8d8478), C(0x6f675d), C(0xa39a8c), C(0x5a544c)}},           // Gravel
    {{C(0x7d776d), C(0x746e64), C(0x857f74), C(0x6c665c)}},           // Concrete (wet)
    {{C(0xb5b0a6), C(0xaba69b), C(0xbfbab0), C(0xa19c91)}},           // Cement (set concrete)
    {{C(0xd9d2b8), C(0xcfc7aa), C(0xe0dac4), C(0xc4bc9d)}},           // DryGlue
};
const uint32_t C_HOTCARAMEL[3] = {C(0xe8a33d), C(0xf0b24a), C(0xdc9430)};
const uint32_t C_ARMED = C(0xe83a5a), C_SKIN = C(0xf1c27d), C_BLADE = C(0xe6edf5), C_FUSE = C(0xff3b3b);
const uint32_t C_CHARGE[3] = {C(0xffffff), C(0x9ff3ff), C(0x5fd0ff)};

uint32_t rgb(int r, int g, int b) { return 0xFF000000u | uint32_t(r) << 16 | uint32_t(g) << 8 | uint32_t(b); }

// The night-sky gradient behind everything, with a faint checker, and a
// brighter copy for lightning flashes.
struct Background {
    uint32_t normal[N], flash[N];
    Background() {
        for (int y = 0; y < H; ++y)
            for (int x = 0; x < W; ++x) {
                const double t = double(y) / H, r = 11 + t * 10, g = 12 + t * 12, b = 22 + t * 20;
                const int d = ((x + y) & 1) ? 2 : 0;
                normal[y * W + x] = rgb(int(r + d), int(g + d), int(b + d));
                flash[y * W + x] = rgb(int(r + 50), int(g + 50), int(b + 60));
            }
    }
};
const Background &background() { static const Background bg; return bg; }

const int N4[4][2] = {{0, -1}, {1, 0}, {0, 1}, {-1, 0}};
const int N8[8][2] = {{0, -1}, {1, 0}, {0, 1}, {-1, 0}, {1, 1}, {-1, 1}, {1, -1}, {-1, -1}};

inline bool isGas(int t) { return KIND[t] == 4; }
inline bool isSolid(int t) { return KIND[t] == 1; }
inline bool wadeable(int t) { return KIND[t] == 3 && t != Lava && t != Glue; }
inline bool diggable(int t) {
    return t == Sand || t == Stone || t == Wood || t == Glass || t == Ash || t == Bone || t == Gravel
        || t == Cement || t == DryGlue;
}
// JavaScript's Math.round, which rounds halves up.
inline int jsRound(double v) { return int(std::floor(v + .5)); }

double brushRate(int t) {
    switch (t) {
    case Sand: return .4;
    case Water: return .45;
    case Lava: return .4;
    case Fire: return .3;
    case Food: return .15;
    case Sword: return .06;
    case Bomb: return .05;
    case Gravel: return .35;
    case Slime: return .5;
    case Glue: return .5;
    case Caramel: return .55;
    case Acid: return .4;
    case Alcohol: return .45;
    case Concrete: return .5;
    default: return .4;
    }
}

uint64_t splitmix(uint64_t &s) {
    uint64_t z = (s += 0x9E3779B97F4A7C15ull);
    z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
    z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
    return z ^ (z >> 31);
}

double next(uint64_t &s) {
    // xorshift64*: fast, and plenty random for sand.
    s ^= s >> 12;
    s ^= s << 25;
    s ^= s >> 27;
    return double((s * 0x2545F4914F6CDD1Dull) >> 11) * 0x1.0p-53;
}

} // namespace

int grain::kindOf(int material) {
    return material >= 0 && material < MaterialCount ? KIND[material] : 0;
}

World::World(uint64_t seed)
    : m_type(N, 0), m_aux(N, 0), m_shade(N, 0), m_stamp(N, 0), m_life(N, 0) {
    uint64_t s = seed;
    m_rng = splitmix(s) | 1;
    m_renderRng = splitmix(s) | 1;
    for (int i = 0; i < N; ++i)
        m_shade[i] = uint8_t(rnd() * 4);
}

double World::rnd() { return next(m_rng); }
double World::renderRnd() { return next(m_renderRng); }

void World::set(int i, int t, double l, int a) {
    m_type[i] = uint8_t(t);
    m_life[i] = int16_t(int(l));
    m_aux[i] = uint8_t(a);
    m_shade[i] = uint8_t(rnd() * 4);
    m_stamp[i] = uint8_t(m_tick);
}

void World::put(int x, int y, int material, double life, int aux) {
    const int i = at(x, y);
    if (i >= 0)
        set(i, material, life, aux);
}

void World::swap(int i, int j) {
    std::swap(m_type[i], m_type[j]);
    std::swap(m_life[i], m_life[j]);
    std::swap(m_aux[i], m_aux[j]);
    std::swap(m_shade[i], m_shade[j]);
    m_stamp[i] = m_stamp[j] = uint8_t(m_tick);
}

int World::count(int material) const {
    return int(std::count(m_type.begin(), m_type.end(), uint8_t(material)));
}

int World::describe(int x, int y) const {
    const int i = at(x, y);
    if (i < 0)
        return -1;
    return m_type[i] == Water && m_life[i] > 0 ? int(ChargedWater) : int(m_type[i]);
}

void World::clear() {
    std::fill(m_type.begin(), m_type.end(), 0);
    std::fill(m_life.begin(), m_life.end(), 0);
    std::fill(m_aux.begin(), m_aux.end(), 0);
}

// ---------- movement ----------

bool World::canSink(int t, int o) {
    if (o == Empty || isGas(o))
        return true;
    if (KIND[o] == 3)
        return DENS[t] > DENS[o] && rnd() < .6 * visc(o);
    return false;
}

bool World::stuck(int x, int y) const {
    for (const auto &d : N4) {
        const int j = at(x + d[0], y + d[1]);
        if (j >= 0 && (m_type[j] == Glue || m_type[j] == DryGlue))
            return true;
    }
    return false;
}

void World::powder(int x, int y, int i, int t) {
    if (y == H - 1)
        return;
    if (stuck(x, y) && rnd() < .97)
        return;
    const int b = i + W;
    if (canSink(t, m_type[b])) { swap(i, b); return; }
    if (t == Sword && rnd() < .6)
        return;
    if (t == Gravel && rnd() < .7)
        return;
    const int d = rnd() < .5 ? -1 : 1;
    for (const int s : {d, -d}) {
        const int nx = x + s;
        if (nx < 0 || nx >= W)
            continue;
        const int side = m_type[i + s];
        if (canSink(t, m_type[b + s]) && (side == Empty || (KIND[side] >= 3 && KIND[side] <= 4))) {
            swap(i, b + s);
            return;
        }
    }
}

void World::flow(int x, int y, int i, int t, int dispersion) {
    if (y < H - 1) {
        const int b = i + W, tb = m_type[b];
        if (tb == Empty || isGas(tb)) { swap(i, b); return; }
        if (KIND[tb] == 3 && DENS[tb] < DENS[t] && rnd() < .5 * std::min(visc(t), visc(tb)) + .02) {
            swap(i, b);
            return;
        }
        const int d = rnd() < .5 ? -1 : 1;
        for (const int s : {d, -d}) {
            const int nx = x + s;
            if (nx < 0 || nx >= W)
                continue;
            const int tj = m_type[b + s];
            if (tj == Empty || isGas(tj)) { swap(i, b + s); return; }
        }
    }
    const int d = rnd() < .5 ? -1 : 1;
    for (const int s : {d, -d}) {
        int last = -1;
        for (int n = 1; n <= dispersion; ++n) {
            const int nx = x + s * n;
            if (nx < 0 || nx >= W)
                break;
            const int tj = m_type[i + s * n];
            if (tj != Empty && !isGas(tj))
                break;
            last = i + s * n;
        }
        if (last >= 0) { swap(i, last); return; }
    }
}

void World::gasMove(int x, int y, int i) {
    if (y == 0)
        return;
    const int u = i - W, tu = m_type[u];
    if (tu == Empty) { swap(i, u); return; }
    if (KIND[tu] == 3 && rnd() < .5 * visc(tu)) { swap(i, u); return; }
    const int d = rnd() < .5 ? -1 : 1;
    for (const int s : {d, -d}) {
        const int nx = x + s;
        if (nx < 0 || nx >= W)
            continue;
        if (m_type[u + s] == Empty) { swap(i, u + s); return; }
    }
    for (const int s : {d, -d}) {
        const int nx = x + s;
        if (nx < 0 || nx >= W)
            continue;
        if (m_type[i + s] == Empty && rnd() < .5) { swap(i, i + s); return; }
    }
}

// ---------- heat, lightning, explosions ----------

void World::sparksAround(int x, int y, int n) {
    for (int k = 0; k < n; ++k) {
        const int j = at(x + int(rnd() * 5) - 2, y + int(rnd() * 5) - 2);
        if (j >= 0 && m_type[j] == Empty)
            set(j, Spark, 4 + rnd() * 6);
    }
}

void World::zap(int j) {
    set(j, Bone);
    sparksAround(j % W, j / W, 4);
}

bool World::nearHeat(int x, int y) const {
    for (const auto &d : N8) {
        const int j = at(x + d[0], y + d[1]);
        if (j < 0)
            continue;
        const int t = m_type[j];
        if (t == Fire || t == Lava || t == Spark || t == Bolt)
            return true;
    }
    return false;
}

void World::explode(int cx, int cy, int r) {
    // Bombs caught in the blast join the queue, so they chain, up to 30 blasts.
    std::vector<std::pair<int, int>> queue{{cx, cy}};
    int blasts = 0;
    m_shake = std::min(14.0, m_shake + 7);
    m_flash = std::max(m_flash, 2);
    while (!queue.empty() && blasts < 30) {
        const auto [ex, ey] = queue.back();
        queue.pop_back();
        ++blasts;
        const int j0 = at(ex, ey);
        if (j0 >= 0)
            set(j0, Empty);
        for (int dy = -r; dy <= r; ++dy)
            for (int dx = -r; dx <= r; ++dx) {
                const int d2 = dx * dx + dy * dy;
                if (d2 > r * r)
                    continue;
                const int j = at(ex + dx, ey + dy);
                if (j < 0)
                    continue;
                const int t = m_type[j];
                const double f = double(d2) / (r * r);
                if (t == Bomb) { m_type[j] = Empty; queue.push_back({ex + dx, ey + dy}); continue; }
                if (t == Stone || t == Glass || t == Cement || t == DryGlue) {
                    if (rnd() < .6 * (1 - f))
                        set(j, rnd() < .55 ? Empty : Gravel);
                    continue;
                }
                if (t == Alcohol) { set(j, Fire, 20 + rnd() * 20); continue; }
                if (t == Lava || t == Sword)
                    continue;
                if (t == Water) {
                    if (f < .6 && rnd() < .7)
                        set(j, Steam, 60 + rnd() * 40);
                    continue;
                }
                if (t == Human) { set(j, Bone); continue; }
                if (f < .55) {
                    const double v = rnd();
                    set(j, v < .55 ? Fire : (v < .8 ? Smoke : Empty), 12 + rnd() * 25);
                } else if (t == Empty) {
                    if (rnd() < .2)
                        set(j, Fire, 6 + rnd() * 14);
                } else if ((t == Wood || t == Food) && rnd() < .5) {
                    set(j, Fire, 40, t == Wood ? 1 : 0);
                }
            }
    }
}

void World::strike(int x, int y) {
    m_flash = 3;
    m_shake = std::min(14.0, m_shake + 2);
    for (int dy = -3; dy <= 3; ++dy)
        for (int dx = -3; dx <= 3; ++dx) {
            if (dx * dx + dy * dy > 10)
                continue;
            const int j = at(x + dx, y + dy);
            if (j < 0)
                continue;
            const int t = m_type[j];
            if (t == Water) m_life[j] = 45;
            else if (t == Sand && rnd() < .7) set(j, Glass);
            else if (t == Wood) set(j, Fire, 70 + rnd() * 50, 1);
            else if (t == Food || t == Alcohol) set(j, Fire, 25, 0);
            else if (t == Caramel) m_life[j] = 120;
            else if (t == Human) zap(j);
            else if (t == Bomb) { explode(x + dx, y + dy, 9); return; }
            else if (t == Empty && rnd() < .3) set(j, Spark, 4 + rnd() * 8);
        }
}

// A bolt leaps a few cells down at a time, zig-zagging, leaving sparks, and
// strikes whatever it hits.
void World::bolt(int x, int y, int i) {
    set(i, Spark, 6 + rnd() * 6);
    int cx = x, cy = y;
    const int steps = 5 + int(rnd() * 5);
    for (int s = 0; s < steps; ++s) {
        const double r = rnd();
        const int nx = std::max(0, std::min(W - 1, cx + (r < .28 ? -1 : r < .56 ? 1 : 0))), ny = cy + 1;
        if (ny >= H)
            return;
        const int j = ny * W + nx, tj = m_type[j];
        if (tj == Empty || isGas(tj)) {
            if (s == steps - 1)
                set(j, Bolt);
            else
                set(j, Spark, 6 + rnd() * 8);
            cx = nx;
            cy = ny;
        } else {
            strike(nx, ny);
            return;
        }
    }
}

// ---------- materials ----------

// Charge (life) spreads through water, fading by one each cell, and kills
// anyone it touches.
void World::water(int x, int y, int i) {
    const int c = m_life[i];
    if (c > 0) {
        for (const auto &d : N4) {
            const int j = at(x + d[0], y + d[1]);
            if (j < 0)
                continue;
            const int tj = m_type[j];
            if (tj == Water && m_life[j] < c - 1) m_life[j] = int16_t(c - 1);
            else if (tj == Human) zap(j);
        }
        m_life[i] = int16_t(c - 1);
    }
    flow(x, y, i, Water, 5);
}

void World::lava(int x, int y, int i) {
    for (const auto &d : N4) {
        const int j = at(x + d[0], y + d[1]);
        if (j < 0)
            continue;
        const int tj = m_type[j];
        if (tj == Water) { set(i, Stone); m_shade[i] = 3; set(j, Steam, 60 + rnd() * 50); return; }
        if ((tj == Wood || tj == Food) && rnd() < .1) set(j, Fire, tj == Wood ? 90 : 30, tj == Wood ? 1 : 0);
        else if (tj == Human) burn(j);
        else if (tj == Bomb) { explode(x + d[0], y + d[1], 9); return; }
        else if (tj == Sand && rnd() < .004) set(j, Glass);
        else if (tj == Alcohol) set(j, Fire, 15 + rnd() * 15);
        else if (tj == Caramel) { m_life[j] = 150; if (rnd() < .01) set(j, Fire, 40, 1); }
        else if (tj == Concrete && rnd() < .05) set(j, Cement);
        else if ((tj == Glue || tj == DryGlue || tj == Slime) && rnd() < .02) set(j, Smoke, 30);
    }
    if (y > 0 && m_type[i - W] == Empty && rnd() < .003)
        set(i - W, Fire, 8 + rnd() * 10);
    if (rnd() < .35)
        flow(x, y, i, Lava, 1);
}

// Fire with aux 1 is fixed: it burns in place on fuel, licks upward, and
// leaves ash. Loose fire drifts up like a gas and goes out.
void World::fire(int x, int y, int i) {
    const bool fixed = m_aux[i] == 1;
    for (const auto &d : N4) {
        const int j = at(x + d[0], y + d[1]);
        if (j < 0)
            continue;
        const int tj = m_type[j];
        if (tj == Water) {
            set(i, Steam, 50 + rnd() * 40);
            if (rnd() < .3)
                set(j, Steam, 50 + rnd() * 40);
            return;
        }
        if (tj == Wood && rnd() < .03) set(j, Fire, 60 + rnd() * 60, 1);
        else if (tj == Food && rnd() < .08) set(j, Fire, 25 + rnd() * 20, 0);
        else if (tj == Alcohol && rnd() < .6) set(j, Fire, 10 + rnd() * 15, 0);
        else if (tj == Caramel) { m_life[j] = std::max<int16_t>(m_life[j], 90); if (rnd() < .004) set(j, Fire, 50, 1); }
        else if ((tj == Glue || tj == DryGlue) && rnd() < .01) set(j, Fire, 40, 1);
        else if (tj == Human) burn(j);
        else if (tj == Bomb) { explode(x + d[0], y + d[1], 9); return; }
    }
    if (--m_life[i] <= 0) {
        if (fixed)
            set(i, rnd() < .45 ? Ash : Smoke, 40 + rnd() * 30);
        else
            set(i, rnd() < .3 ? Smoke : Empty, 30 + rnd() * 30);
        return;
    }
    if (fixed) {
        if (y > 0 && m_type[i - W] == Empty && rnd() < .15)
            set(i - W, Fire, 5 + rnd() * 8);
        return;
    }
    if (rnd() < .6)
        gasMove(x, y, i);
}

// Slime is thick and cohesive: grains next to other slime hold on, so it
// clumps and hangs in strings.
void World::slime(int x, int y, int i) {
    int hold = 0;
    for (const int s : {-1, 1}) {
        const int j = at(x + s, y);
        if (j >= 0 && m_type[j] == Slime)
            ++hold;
    }
    const int up = at(x, y - 1);
    if (up >= 0 && m_type[up] == Slime)
        ++hold;
    if (hold && rnd() < .25 * hold)
        return;
    if (rnd() < visc(Slime))
        flow(x, y, i, Slime, disp(Slime));
}

// Acid is runny, eats one neighbour at a time and is used up doing it. Glass
// holds it.
void World::acid(int x, int y, int i) {
    const auto &d = N4[int(rnd() * 4)];
    const int j = at(x + d[0], y + d[1]);
    if (j >= 0) {
        const int tj = m_type[j];
        if (tj == Water) {
            if (rnd() < .005)
                set(i, Water);
        } else if (tj == Human) {
            set(j, Bone);
        } else if (tj != Empty && tj != Acid && tj != Glass && !isGas(tj) && tj != Bolt) {
            const bool hard = tj == Stone || tj == Cement || tj == Sword || tj == Gravel;
            if (rnd() < (hard ? .015 : .08)) {
                set(j, rnd() < .3 ? Smoke : Empty, 20 + rnd() * 20);
                if (rnd() < .35) {
                    set(i, rnd() < .4 ? Smoke : Empty, 20);
                    return;
                }
            }
        }
    }
    if (rnd() < visc(Acid))
        flow(x, y, i, Acid, disp(Acid));
}

// Glue is very thick, clings to walls and solids, grabs grains, and dries
// hard after a while.
void World::glue(int x, int y, int i) {
    if (++m_life[i] > 450 + m_shade[i] * 60) {
        set(i, DryGlue);
        return;
    }
    for (const auto &d : N4) {
        const int j = at(x + d[0], y + d[1]);
        if (j >= 0 && (isSolid(m_type[j]) || m_type[j] == Human) && rnd() < .92)
            return;
    }
    if (rnd() < visc(Glue))
        flow(x, y, i, Glue, disp(Glue));
}

// Caramel barely moves when cool. Heat (life) thins it out, and it slowly
// cools again.
void World::caramel(int x, int y, int i) {
    const bool hot = m_life[i] > 0;
    if (hot)
        --m_life[i];
    if (rnd() < (hot ? .7 : visc(Caramel)))
        flow(x, y, i, Caramel, hot ? 2 : 1);
}

// Alcohol is thinner and lighter than water, so it floats on top. It
// evaporates slowly and burns fast.
void World::alcohol(int x, int y, int i) {
    if (y > 0 && m_type[i - W] == Empty && rnd() < .0008) {
        set(i, Empty);
        return;
    }
    flow(x, y, i, Alcohol, disp(Alcohol));
}

// Wet concrete pours like sludge, gets stiffer as it cures, then sets into
// solid concrete.
void World::concrete(int x, int y, int i) {
    const int age = ++m_life[i], cure = 320 + m_shade[i] * 50;
    if (age > cure) {
        set(i, Cement);
        return;
    }
    if (rnd() < visc(Concrete) * (1 - double(age) / cure))
        flow(x, y, i, Concrete, disp(Concrete));
}

// Smoke and steam rise and fade; steam rains back down as water when it
// fades or reaches the top.
void World::gas(int x, int y, int i, int t) {
    if (--m_life[i] <= 0) {
        if (t == Steam && rnd() < .4)
            set(i, Water);
        else
            set(i, Empty);
        return;
    }
    if (t == Steam && y < 4 && rnd() < .02) {
        set(i, Water);
        return;
    }
    if (rnd() < .7)
        gasMove(x, y, i);
}

// A person's aux bits: 1 facing right, 2-8 meals eaten (0 to 2), 16 armed.
// Life counts how long they've been under liquid.
void World::human(int x, int y, int i) {
    int a = m_aux[i];
    bool glued = false, tipsy = false;
    for (const auto &d : N8) {
        const int j = at(x + d[0], y + d[1]);
        if (j < 0)
            continue;
        const int tj = m_type[j];
        if (tj == Lava || tj == Fire || tj == Spark || tj == Bolt) { burn(i); return; }
        if (tj == Water && m_life[j] > 0) { zap(i); return; }
        if (tj == Acid) { set(i, Bone); return; }
        if (tj == Glue || tj == DryGlue) glued = true;
        if (tj == Alcohol) tipsy = true;
        if (tj == Food || (tj == Caramel && rnd() < .15)) {
            set(j, Empty);
            int fed = ((a >> 1) & 7) + 1;
            if (fed >= 3) {
                fed = 0;
                birth(x, y);
            }
            a = (a & ~14) | (fed << 1);
        } else if (tj == Sword && !(a & 16)) {
            set(j, Empty);
            a |= 16;
        }
    }
    m_aux[i] = uint8_t(a);
    const int above = y > 0 ? int(m_type[i - W]) : int(Empty);
    if (wadeable(above)) {
        if (++m_life[i] > 200) {
            set(i, Bone);
            return;
        }
    } else if (m_life[i] > 0) {
        m_life[i] -= 2;
    }
    if (glued)
        return;

    if (y < H - 1) {
        const int b = i + W, tb = m_type[b];
        if (tb == Empty || isGas(tb)) { swap(i, b); return; }
        if (wadeable(tb) && rnd() < .25 * visc(tb)) { swap(i, b); return; }
    }
    if (wadeable(above) && rnd() < .5 * visc(above)) { swap(i, i - W); return; }
    if (rnd() > .35)
        return;
    if (rnd() < (tipsy ? .3 : .01))
        a ^= 1;
    const int dir = (a & 1) ? 1 : -1, nx = x + dir;
    if (nx < 0 || nx >= W) { m_aux[i] = uint8_t(a ^ 1); return; }
    const int j = i + dir, tj = m_type[j];
    const int below = y < H - 1 ? int(m_type[j + W]) : int(Stone);
    if (tj == Lava || tj == Fire || tj == Acid || below == Lava || below == Acid) { m_aux[i] = uint8_t(a ^ 1); return; }
    m_aux[i] = uint8_t(a);
    if (tj == Empty || isGas(tj)) { swap(i, j); return; }
    if (wadeable(tj)) {
        if (rnd() < visc(tj))
            swap(i, j);
        return;
    }
    // Climb a one-cell step when there's headroom.
    if (y > 0 && m_type[j - W] == Empty && m_type[i - W] == Empty) { swap(i, j - W); return; }
    // Armed people dig through what blocks them.
    if ((a & 16) && diggable(tj)) {
        if (rnd() < .5)
            set(j, Empty);
        return;
    }
    m_aux[i] = uint8_t(a ^ 1);
}

void World::birth(int x, int y) {
    static const int spots[5][2] = {{0, -1}, {-1, 0}, {1, 0}, {-1, -1}, {1, -1}};
    for (const auto &d : spots) {
        const int j = at(x + d[0], y + d[1]);
        if (j >= 0 && m_type[j] == Empty) {
            set(j, Human, 0, rnd() < .5 ? 1 : 0);
            return;
        }
    }
}

void World::step() {
    // Stamps mark cells already moved this step; they're a byte, so wrap.
    if (++m_tick > 250) {
        m_tick = 1;
        std::fill(m_stamp.begin(), m_stamp.end(), 0);
    }
    for (int y = H - 1; y >= 0; --y) {
        const bool ltr = rnd() < .5;
        for (int k = 0; k < W; ++k) {
            const int x = ltr ? k : W - 1 - k, i = y * W + x, t = m_type[i];
            if (t == Empty || m_stamp[i] == m_tick)
                continue;
            switch (t) {
            case Sand: case Ash: case Bone: case Sword: case Food: case Gravel: powder(x, y, i, t); break;
            case Slime: slime(x, y, i); break;
            case Acid: acid(x, y, i); break;
            case Glue: glue(x, y, i); break;
            case Caramel: caramel(x, y, i); break;
            case Alcohol: alcohol(x, y, i); break;
            case Concrete: concrete(x, y, i); break;
            case Bomb: if (nearHeat(x, y)) explode(x, y, 9); else powder(x, y, i, t); break;
            case Water: water(x, y, i); break;
            case Lava: lava(x, y, i); break;
            case Fire: fire(x, y, i); break;
            case Smoke: case Steam: gas(x, y, i, t); break;
            case Spark: if (--m_life[i] <= 0) set(i, Empty); break;
            case Bolt: bolt(x, y, i); break;
            case Human: human(x, y, i); break;
            default: break;
            }
        }
    }
}

// ---------- brush ----------

void World::paint(int cx, int cy, int tool, int brush, bool erase) {
    const int t = erase ? Erase : tool;
    if (t == Human || t == Bolt) {
        if (m_throttle > 0)
            return;
        m_throttle = t == Human ? 8 : 6;
        const int j = at(cx, cy);
        if (j < 0)
            return;
        if (m_type[j] == Empty || isGas(m_type[j]))
            set(j, t, 0, rnd() < .5 ? 1 : 0);
        return;
    }
    const int r = brush;
    for (int dy = -r; dy <= r; ++dy)
        for (int dx = -r; dx <= r; ++dx) {
            if (dx * dx + dy * dy > r * r + r)
                continue;
            const int j = at(cx + dx, cy + dy);
            if (j < 0)
                continue;
            if (t == Erase) { set(j, Empty); continue; }
            if (m_type[j] != Empty)
                continue;
            if (t == Stone || t == Wood)
                set(j, t);
            else if (rnd() < brushRate(t))
                set(j, t, t == Fire ? 30 + rnd() * 40 : 0);
        }
}

void World::paintLine(int ax, int ay, int bx, int by, int tool, int brush, bool erase) {
    const int dx = bx - ax, dy = by - ay, n = std::max({std::abs(dx), std::abs(dy), 1});
    for (int s = 1; s <= n; ++s)
        paint(jsRound(ax + double(dx) * s / n), jsRound(ay + double(dy) * s / n), tool, brush, erase);
}

// ---------- starting scene ----------

void World::seedScene() {
    clear();
    auto ground = [](int x) { return jsRound(H - 14 - 6 * std::sin(x / 23.0) - 3 * std::sin(x / 9.0 + 1)); };
    auto cell = [this](int x, int y) -> uint8_t & { return m_type[y * W + x]; };
    for (int x = 0; x < W; ++x)
        for (int y = ground(x); y < H; ++y)
            cell(x, y) = Stone;
    // A water basin on the left.
    for (int x = 8; x < 62; ++x) {
        const int g = ground(x), depth = jsRound(14 * std::sin((x - 8) / 54.0 * M_PI));
        for (int y = g - 2; y < g + depth && y < H; ++y)
            if (y >= g)
                cell(x, y) = Water;
        for (int y = g + depth; y < g + depth + 2 && y < H; ++y)
            cell(x, y) = Stone;
    }
    for (int x = 8; x < 62; ++x) {
        const int g = ground(x);
        for (int y = g - 2; y < g; ++y)
            cell(x, y) = Water;
    }
    // A lava pocket on the right, capped by stone.
    for (int x = 180; x < 226; ++x) {
        const int g = ground(x), depth = jsRound(9 * std::sin((x - 180) / 46.0 * M_PI));
        for (int y = g; y < g + depth; ++y)
            cell(x, y) = Lava;
    }
    // A sand dune in the middle.
    for (int x = 88; x < 156; ++x) {
        const int g = ground(x), h = jsRound(16 * std::sin((x - 88) / 68.0 * M_PI));
        for (int y = g - h; y < g; ++y)
            cell(x, y) = Sand;
    }
    // A wooden platform with a food stash and a few bombs.
    const int py = 58;
    for (int x = 150; x < 196; ++x)
        cell(x, py) = cell(x, py + 1) = Wood;
    for (int y = py + 2; y < ground(152); ++y)
        cell(152, y) = cell(193, y) = Wood;
    for (int x = 160; x < 176; ++x)
        for (int y = py - 3; y < py; ++y)
            if (rnd() < .7)
                cell(x, y) = Food;
    for (int x = 182; x < 185; ++x)
        cell(x, py - 1) = Bomb;
    // A sword lying on the ground.
    cell(76, ground(76) - 1) = Sword;
    // People.
    for (const int x : {70, 80, 120, 165, 178, 40}) {
        int top = py;
        if (x != 165 && x != 178) {
            int y = 0;
            while (y < H - 1 && cell(x, y + 1) == Empty)
                ++y;
            top = y + 1;
        }
        const int j = (top - 1) * W + x;
        if (m_type[j] == Empty) {
            m_type[j] = Human;
            m_aux[j] = rnd() < .5 ? 1 : 0;
        }
    }
    for (int i = 0; i < N; ++i)
        m_shade[i] = uint8_t(rnd() * 4);
    std::fill(m_stamp.begin(), m_stamp.end(), 0);
}

// ---------- rendering ----------

World::Stats World::render(uint32_t *out, const View &view) {
    ++m_frame;
    const Background &bg = background();
    const uint32_t *base = m_flash > 0 ? bg.flash : bg.normal;
    Stats stats;
    for (int i = 0; i < N; ++i) {
        const int t = m_type[i];
        if (t == Empty) { out[i] = base[i]; continue; }
        ++stats.grains;
        const int s = m_shade[i];
        switch (t) {
        case Fire: out[i] = PAL[Fire].c[int(renderRnd() * 4)]; break;
        case Spark: out[i] = PAL[Spark].c[int(renderRnd() * 4)]; break;
        case Lava: out[i] = renderRnd() < .04 ? PAL[Lava].c[3] : PAL[Lava].c[s]; break;
        case Water: out[i] = m_life[i] > 0 ? C_CHARGE[int(renderRnd() * 3)] : PAL[Water].c[s]; break;
        case Bomb: out[i] = (s == 0 && ((m_frame >> 3) & 1)) ? C_FUSE : PAL[Bomb].c[s]; break;
        case Caramel: out[i] = m_life[i] > 0 ? C_HOTCARAMEL[s % 3] : PAL[Caramel].c[s]; break;
        case Acid: out[i] = renderRnd() < .03 ? PAL[Acid].c[2] : PAL[Acid].c[s]; break;
        case Human:
            ++stats.people;
            if (m_aux[i] & 16) { ++stats.armed; out[i] = C_ARMED; }
            else out[i] = PAL[Human].c[0];
            break;
        default: out[i] = PAL[t].c[s];
        }
    }
    // People get a head, and a blade if armed, drawn into the empty cell
    // above them.
    for (int i = W; i < N; ++i) {
        if (m_type[i] != Human)
            continue;
        if (m_type[i - W] == Empty)
            out[i - W] = C_SKIN;
        if (m_aux[i] & 16) {
            const int x = i % W, d = (m_aux[i] & 1) ? 1 : -1, nx = x + d;
            if (nx >= 0 && nx < W && m_type[i - W + d] == Empty)
                out[i - W + d] = C_BLADE;
        }
    }
    // The brush ring marches; people and lightning get a single cell.
    if (view.hoverX >= 0) {
        if (view.tool != Human && view.tool != Bolt) {
            const int r = view.brush;
            for (int a = 0; a < 64; ++a) {
                const double angle = a / 64.0 * M_PI * 2;
                const int j = at(jsRound(view.hoverX + std::cos(angle) * r), jsRound(view.hoverY + std::sin(angle) * r));
                if (j >= 0 && (m_frame >> 2) % 2 == a % 2)
                    out[j] = view.ring;
            }
        } else {
            const int j = at(view.hoverX, view.hoverY);
            if (j >= 0)
                out[j] = view.ring;
        }
    }
    if (m_flash > 0)
        --m_flash;
    m_shakeX = m_shakeY = 0;
    if (m_shake > 0) {
        m_shakeX = (renderRnd() - .5) * m_shake;
        m_shakeY = (renderRnd() - .5) * m_shake;
        m_shake *= .8;
        if (m_shake < .5)
            m_shake = 0;
    }
    return stats;
}

std::vector<uint32_t> World::swatch(int t) {
    const Background &bg = background();
    std::vector<uint32_t> pixels(36);
    uint64_t s = 0x5EED0000u + uint64_t(t);
    uint64_t rng = splitmix(s) | 1;
    for (int i = 0; i < 36; ++i) {
        const int px = i % 6, py = i / 6;
        if (t == Erase) {
            pixels[i] = (px == py || px == 5 - py) ? C(0xff5a3c) : bg.normal[i * 7];
        } else if (t == Human) {
            pixels[i] = (px >= 2 && px <= 3) ? (py < 2 ? C_SKIN : py < 5 ? PAL[Human].c[0] : C(0x2b2b36)) : bg.normal[i * 7];
        } else if (t == Bolt) {
            static const int zig[6] = {3, 2, 3, 2, 1, 2};
            pixels[i] = px == zig[py] ? PAL[Bolt].c[0] : bg.normal[i * 7];
        } else if (t > 0 && t < MaterialCount) {
            pixels[i] = PAL[t].c[int(next(rng) * 4)];
        } else {
            pixels[i] = bg.normal[i * 7];
        }
    }
    return pixels;
}
