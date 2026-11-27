#pragma once

// The falling-sand world: a 240 x 150 cellular automaton with no Qt
// dependency, so the physics can be stepped and checked in plain unit tests.

#include <cstdint>
#include <vector>

namespace grain {

enum Material : int {
    Empty = 0, Stone, Sand, Water, Lava, Fire, Smoke, Steam, Wood, Food,
    Bomb, Sword, Human, Ash, Glass, Bolt, Spark, Bone,
    Slime, Acid, Glue, Caramel, Alcohol, Gravel, Concrete, Cement, DryGlue,
    MaterialCount,
    // Tools and display states that are never stored in a cell.
    ChargedWater = 98, Erase = 99,
};

// How a material moves: 0 none, 1 static, 2 powder, 3 liquid, 4 gas,
// 5 person, 6 lightning bolt.
int kindOf(int material);

} // namespace grain

class World {
public:
    static constexpr int W = 240, H = 150, N = W * H;

    explicit World(uint64_t seed = 0x2545F4914F6CDD1Dull);

    // Empties the grid (cell shades are kept, as in the original).
    void clear();
    // The starting scene: hills, a water basin, a lava pocket, a dune, a
    // wooden platform with food and bombs, a sword, and six people.
    void seedScene();
    // One simulation step, bottom row first, each row in a random direction.
    void step();

    // Pours `tool` in a circle of radius `brush` around a cell, the way a
    // pointer drag does. People and lightning go in one at a time, rate
    // limited by a throttle that tickThrottle() counts down once per frame.
    void paint(int cx, int cy, int tool, int brush, bool erase);
    void paintLine(int ax, int ay, int bx, int by, int tool, int brush, bool erase);
    void resetThrottle() { m_throttle = 0; }
    void tickThrottle() { if (m_throttle > 0) --m_throttle; }

    // Direct cell access, for tests and the starting scene.
    int at(int x, int y) const { return (x < 0 || y < 0 || x >= W || y >= H) ? -1 : y * W + x; }
    int typeAt(int x, int y) const { const int i = at(x, y); return i < 0 ? -1 : m_type[i]; }
    int lifeAt(int x, int y) const { const int i = at(x, y); return i < 0 ? 0 : m_life[i]; }
    int auxAt(int x, int y) const { const int i = at(x, y); return i < 0 ? 0 : m_aux[i]; }
    void put(int x, int y, int material, double life = 0, int aux = 0);
    void setLife(int x, int y, int life) { const int i = at(x, y); if (i >= 0) m_life[i] = int16_t(life); }
    int count(int material) const;
    // What the HUD names under the cursor: a material, ChargedWater, or -1.
    int describe(int x, int y) const;

    double shake() const { return m_shake; }
    int flash() const { return m_flash; }

    struct Stats { int people = 0, armed = 0, grains = 0; };
    struct View {
        int hoverX = -1, hoverY = -1; // -1 when the pointer is off the grid
        int tool = grain::Sand;
        int brush = 3;
        uint32_t ring = 0xFFFFC93Cu;
    };
    // Draws one frame into `out` (N pixels, 0xAARRGGBB) and advances the
    // frame clock, the lightning flash and the screen shake. The shake offset
    // for this frame, in pixels, lands in shakeX/shakeY.
    Stats render(uint32_t *out, const View &view);
    double shakeX() const { return m_shakeX; }
    double shakeY() const { return m_shakeY; }

    // The 6 x 6 swatch the palette shows for a material or tool.
    static std::vector<uint32_t> swatch(int material);

private:
    double rnd();
    double renderRnd();

    void set(int i, int t, double life = 0, int aux = 0);
    void swap(int i, int j);
    bool canSink(int t, int o);
    bool stuck(int x, int y) const;
    void powder(int x, int y, int i, int t);
    void flow(int x, int y, int i, int t, int disp);
    void gasMove(int x, int y, int i);
    void burn(int j) { set(j, grain::Fire, 40, 1); }
    void sparksAround(int x, int y, int n);
    void zap(int j);
    bool nearHeat(int x, int y) const;
    void explode(int cx, int cy, int r);
    void strike(int x, int y);
    void bolt(int x, int y, int i);
    void water(int x, int y, int i);
    void lava(int x, int y, int i);
    void fire(int x, int y, int i);
    void slime(int x, int y, int i);
    void acid(int x, int y, int i);
    void glue(int x, int y, int i);
    void caramel(int x, int y, int i);
    void alcohol(int x, int y, int i);
    void concrete(int x, int y, int i);
    void gas(int x, int y, int i, int t);
    void human(int x, int y, int i);
    void birth(int x, int y);

    std::vector<uint8_t> m_type, m_aux, m_shade, m_stamp;
    std::vector<int16_t> m_life;
    int m_tick = 0;
    int m_frame = 0;
    int m_throttle = 0;
    int m_flash = 0;
    double m_shake = 0, m_shakeX = 0, m_shakeY = 0;
    uint64_t m_rng, m_renderRng;
};
