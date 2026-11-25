#include <QDir>
#include <QFile>
#include <QTemporaryDir>
#include <QtTest>

#include "backend.h"
#include "theme.h"
#include "translator.h"
#include "world.h"

using namespace grain;

class GrainfallTests : public QObject {
    Q_OBJECT

private slots:
    // ---------- physics ----------

    void sandFallsAndPiles()
    {
        World world(1);
        world.clear();
        for (int y = 0; y < 10; ++y)
            for (int x = 115; x < 125; ++x)
                world.put(x, y, Sand);
        run(world, 600);

        QCOMPARE(world.count(Sand), 100);
        // Every grain rests on something.
        for (int y = 0; y < World::H - 1; ++y)
            for (int x = 0; x < World::W; ++x)
                if (world.typeAt(x, y) == Sand)
                    QVERIFY2(world.typeAt(x, y + 1) != Empty, "a grain is floating");
        // It's a pile: taller in the middle than at its edges, and much wider
        // and lower than the block it fell as.
        const int middle = height(world, 120, Sand);
        QVERIFY(middle >= 5 && middle < 10);
        QVERIFY(height(world, 108, Sand) < middle);
        QVERIFY(height(world, 132, Sand) < middle);
        int width = 0;
        for (int x = 0; x < World::W; ++x)
            width += world.typeAt(x, World::H - 1) == Sand;
        QVERIFY(width > 12);
    }

    void gravelPilesSteeperThanSand()
    {
        World sand(2), gravel(2);
        sand.clear();
        gravel.clear();
        for (int y = 0; y < 12; ++y)
            for (int x = 114; x < 126; ++x) {
                sand.put(x, y, Sand);
                gravel.put(x, y, Gravel);
            }
        run(sand, 800);
        run(gravel, 800);
        QVERIFY(height(gravel, 120, Gravel) >= height(sand, 120, Sand));
    }

    void waterLevelsOut()
    {
        World world(3);
        world.clear();
        wall(world, 50, 100, 149, Stone);
        wall(world, 90, 100, 149, Stone);
        for (int y = 110; y < 140; ++y)
            for (int x = 51; x < 61; ++x)
                world.put(x, y, Water);
        run(world, 1500);

        QCOMPARE(world.count(Water), 300);
        int lowest = World::H, highest = 0;
        for (int x = 51; x < 90; ++x) {
            const int h = height(world, x, Water);
            lowest = std::min(lowest, h);
            highest = std::max(highest, h);
        }
        QVERIFY2(highest - lowest <= 1, qPrintable(QString("water is %1 to %2 deep").arg(lowest).arg(highest)));
    }

    void lavaAndWaterMakeStoneAndSteam()
    {
        World world(4);
        world.clear();
        for (int y = 140; y < World::H; ++y)
            for (int x = 90; x < 110; ++x)
                world.put(x, y, Water);
        world.put(100, 145, Lava);
        world.step();

        QCOMPARE(world.count(Lava), 0);
        QCOMPARE(world.count(Stone), 1);
        QVERIFY(world.count(Steam) >= 1);
    }

    void alcoholFloatsOnWater()
    {
        World world(5);
        world.clear();
        wall(world, 100, 110, 149, Glass);
        wall(world, 120, 110, 149, Glass);
        for (int x = 101; x < 120; ++x) {
            for (int y = 140; y < World::H; ++y)
                world.put(x, y, Alcohol);
            for (int y = 130; y < 140; ++y)
                world.put(x, y, Water);
        }
        run(world, 2000);

        const double alcohol = averageY(world, Alcohol), water = averageY(world, Water);
        QVERIFY(world.count(Alcohol) > 0);
        QVERIFY2(alcohol < water, qPrintable(QString("alcohol at %1, water at %2").arg(alcohol).arg(water)));
    }

    void concreteSetsAfterCuring()
    {
        World world(6);
        world.clear();
        for (int y = 140; y < 145; ++y)
            for (int x = 110; x < 120; ++x)
                world.put(x, y, Concrete);
        run(world, 100);
        QCOMPARE(world.count(Cement), 0);
        run(world, 500);
        QCOMPARE(world.count(Concrete), 0);
        QCOMPARE(world.count(Cement), 50);
    }

    void acidDoesNotEatGlass()
    {
        World world(7);
        world.clear();
        cup(world, Glass);
        fillCup(world, Acid);
        const int glass = world.count(Glass), acid = world.count(Acid);
        run(world, 2000);
        QCOMPARE(world.count(Glass), glass);
        QCOMPARE(world.count(Acid), acid);
    }

    void acidEatsStoneAndIsUsedUp()
    {
        World world(8);
        world.clear();
        cup(world, Stone);
        fillCup(world, Acid);
        const int stone = world.count(Stone), acid = world.count(Acid);
        run(world, 2000);
        QVERIFY(world.count(Stone) < stone);
        QVERIFY(world.count(Acid) < acid);
    }

    void bombNextToFireExplodes()
    {
        World world(9);
        world.clear();
        world.put(120, 149, Bomb);
        world.put(121, 149, Fire, 40, 1);
        // A second bomb in the blast goes off too.
        world.put(114, 149, Bomb);
        world.step();
        QCOMPARE(world.count(Bomb), 0);
        QVERIFY(world.shake() > 0);
        QVERIFY(world.flash() > 0);
    }

    void lightningGlassesSand()
    {
        World world(10);
        world.clear();
        for (int y = 140; y < World::H; ++y)
            for (int x = 100; x < 140; ++x)
                world.put(x, y, Sand);
        world.put(120, 100, Bolt);
        run(world, 20);
        QVERIFY(world.count(Glass) > 0);
        QCOMPARE(world.count(Bolt), 0);
    }

    void lightningChargesWaterAndKillsSwimmers()
    {
        World world(11);
        world.clear();
        for (int y = 140; y < World::H; ++y)
            for (int x = 100; x < 140; ++x)
                world.put(x, y, Water);
        world.put(120, 130, Bolt);
        bool charged = false;
        for (int i = 0; i < 10 && !charged; ++i) {
            world.step();
            for (int x = 100; x < 140; ++x)
                charged = charged || world.describe(x, 140) == ChargedWater || world.describe(x, 141) == ChargedWater;
        }
        QVERIFY(charged);
        world.put(110, 139, Human);
        // The charge spreads through the water and reaches the swimmer.
        world.put(110, 140, Water, 40);
        world.step();
        QCOMPARE(world.count(Human), 0);
        QVERIFY(world.count(Bone) >= 1);
    }

    void personEatsThreeMealsAndBreeds()
    {
        World world(12);
        world.clear();
        world.put(100, 149, Human);
        world.put(99, 149, Food);
        world.put(101, 149, Food);
        world.put(99, 148, Food);
        world.step();
        QCOMPARE(world.count(Food), 0);
        QCOMPARE(world.count(Human), 2);
    }

    void personPicksUpSwordAndDigs()
    {
        World world(13);
        world.clear();
        for (int x = 0; x < World::W; ++x)
            world.put(x, 149, Stone);
        world.put(100, 148, Human, 0, 1); // facing right
        world.put(101, 148, Sword);
        world.step();
        QVERIFY(world.auxAt(100, 148) & 16);
        QCOMPARE(world.count(Sword), 0);
        // A wall of sand two cells high can't be climbed; an armed person
        // digs through it.
        for (int y = 140; y < 149; ++y)
            world.put(110, y, Sand);
        for (int y = 140; y < 149; ++y)
            world.put(111, y, Stone);
        const int sand = world.count(Sand);
        run(world, 600);
        QVERIFY(world.count(Sand) < sand);
    }

    void gluedPersonDrownsUnderWater()
    {
        World world(14);
        world.clear();
        for (int x = 0; x < World::W; ++x)
            world.put(x, 149, Stone);
        world.put(100, 148, Human);
        world.put(99, 148, DryGlue);
        world.put(101, 148, DryGlue);
        for (int y = 120; y < 148; ++y)
            for (int x = 95; x < 106; ++x)
                if (world.typeAt(x, y) == Empty)
                    world.put(x, y, Water);
        wall(world, 94, 120, 148, Stone);
        wall(world, 106, 120, 148, Stone);
        run(world, 205);
        QCOMPARE(world.count(Human), 0);
        QCOMPARE(world.typeAt(100, 148), int(Bone));
    }

    void woodBurnsToAsh()
    {
        World world(15);
        world.clear();
        // A plank catches slowly and can fizzle out, so light a whole log
        // along its top.
        for (int y = 146; y < World::H; ++y)
            for (int x = 100; x < 130; ++x)
                world.put(x, y, Wood);
        for (int x = 100; x < 130; ++x)
            world.put(x, 145, Fire, 40, 1);
        run(world, 3000);
        QVERIFY(world.count(Wood) < 30);
        QVERIFY(world.count(Ash) > 20);
    }

    void steamRainsBackDown()
    {
        World world(16);
        world.clear();
        for (int x = 100; x < 140; ++x)
            world.put(x, 140, Steam, 200);
        run(world, 600);
        QVERIFY(world.count(Water) > 0);
    }

    void glueDries()
    {
        World world(17);
        world.clear();
        for (int x = 100; x < 110; ++x)
            world.put(x, 149, Glue);
        run(world, 700);
        QCOMPARE(world.count(Glue), 0);
        QCOMPARE(world.count(DryGlue), 10);
    }

    void startingSceneHasEverything()
    {
        World world(18);
        world.seedScene();
        for (const int material : {Stone, Water, Lava, Sand, Wood, Food, Bomb, Sword})
            QVERIFY2(world.count(material) > 0, qPrintable(QString::number(material)));
        // Six people, unless the food stash took a spot on the platform.
        QVERIFY(world.count(Human) >= 5);
    }

    void eraserClearsTheBrush()
    {
        World world(19);
        world.seedScene();
        world.paint(120, 140, Sand, 4, true);
        for (int dy = -4; dy <= 4; ++dy)
            for (int dx = -4; dx <= 4; ++dx)
                if (dx * dx + dy * dy <= 16)
                    QCOMPARE(world.typeAt(120 + dx, 140 + dy), int(Empty));
    }

    void renderDrawsHeadsAndRing()
    {
        World world(20);
        world.clear();
        world.put(100, 149, Human);
        std::vector<uint32_t> frame(World::N);
        World::View view;
        view.hoverX = 50;
        view.hoverY = 50;
        view.ring = 0xFF123456u;
        world.render(frame.data(), view);
        world.render(frame.data(), view);
        QCOMPARE(frame[148 * World::W + 100], 0xFFF1C27Du); // the head
        QCOMPARE(frame[149 * World::W + 100], 0xFF3D7BFFu); // the body
        QVERIFY(std::count(frame.begin(), frame.end(), 0xFF123456u) > 10);
    }

    // ---------- backend ----------

    void brushStaysInRange()
    {
        Backend backend;
        backend.setRunning(false);
        backend.setBrush(40);
        QCOMPARE(backend.brush(), 12);
        backend.setBrush(-3);
        QCOMPARE(backend.brush(), 1);
    }

    void pausingStopsTheWorld()
    {
        Backend backend;
        backend.setRunning(false);
        backend.clear();
        backend.world().put(120, 10, Sand);
        backend.setPaused(true);
        backend.advance();
        QCOMPARE(backend.world().typeAt(120, 10), int(Sand));
        backend.stepOnce();
        QCOMPARE(backend.world().typeAt(120, 11), int(Sand));
    }

    void undoRestoresThePour()
    {
        Backend backend;
        backend.setRunning(false);
        backend.setPaused(true);
        backend.clear();
        backend.setTool(Stone);
        backend.press(120, 75, false);
        backend.release();
        QVERIFY(backend.world().count(Stone) > 0);
        backend.undo();
        QCOMPARE(backend.world().count(Stone), 0);
        backend.redo();
        QVERIFY(backend.world().count(Stone) > 0);
    }

    void swatchesHaveThirtySixPixels()
    {
        Backend backend;
        backend.setRunning(false);
        for (const int material : {Sand, Human, Bolt, Erase})
            QCOMPARE(backend.swatch(material).size(), 36);
    }

    // ---------- theme and language ----------

    void themeFallsBack()
    {
        QTemporaryDir dir;
        Theme theme(dir.path());
        QCOMPARE(theme.accent(), QString("#FFD60A"));
        QCOMPARE(theme.accentForeground(), QString("black"));
    }

    void themeReadsAccent()
    {
        QTemporaryDir dir;
        QDir(dir.path()).mkpath("theme");
        QFile colors(dir.path() + "/theme/colors.toml");
        QVERIFY(colors.open(QIODevice::WriteOnly));
        colors.write("accent = \"#112233\"\n");
        colors.close();

        Theme theme(dir.path());
        QCOMPARE(theme.accent(), QString("#112233"));
        QCOMPARE(theme.accentForeground(), QString("white"));
    }

    void themeFollowsHyprlandRounding()
    {
        QTemporaryDir dir;
        const QString response = dir.filePath("response.json"), command = dir.filePath("hyprctl");
        auto write = [](const QString &path, const QByteArray &data) {
            QFile file(path);
            return file.open(QIODevice::WriteOnly) && file.write(data) == data.size();
        };
        QVERIFY(write(command, "#!/bin/sh\ncat '" + response.toUtf8() + "'\n"));
        QVERIFY(QFile::setPermissions(command, QFile::ReadOwner | QFile::WriteOwner | QFile::ExeOwner));
        QVERIFY(write(response, "{\"int\":0}"));

        Theme theme(dir.path(), nullptr, command);
        QCOMPARE(theme.radius(), 0);
        QVERIFY(write(response, "{\"int\":6}"));
        QTRY_COMPARE(theme.radius(), 6);
    }

    void translatorFallsBackToEnglish()
    {
        QTemporaryDir dir;
        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.language(), QString("en"));
        QVERIFY(translator.translate("Main", "Save").isNull());
    }

    void translatorFollowsTheLanguageFile()
    {
        QTemporaryDir dir;
        write(dir.path() + "/language", "pt-BR\n");
        write(dir.path() + "/pt.json", R"({"Save": "Guardar", "Open": "Abrir"})");
        write(dir.path() + "/pt-BR.json", R"({"Save": "Salvar"})");

        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.language(), QString("pt-BR"));
        QCOMPARE(translator.translate("Main", "Save"), QString("Salvar"));
        QCOMPARE(translator.translate("Main", "Open"), QString("Abrir"));
        QVERIFY(translator.translate("Main", "Quit").isNull());
    }

    void translatorPicksPluralForms()
    {
        QTemporaryDir dir;
        write(dir.path() + "/language", "ru\n");
        write(dir.path() + "/en.json", R"({"%n clips": {"one": "%n clip", "other": "%n clips"}})");
        write(dir.path() + "/ru.json", R"({"%n clips": {"one": "%n клип", "few": "%n клипа", "many": "%n клипов", "other": "%n клипа"}})");

        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.translate("Main", "%n clips", nullptr, 21), QString("%n клип"));
        QCOMPARE(translator.translate("Main", "%n clips", nullptr, 22), QString("%n клипа"));
        QCOMPARE(translator.translate("Main", "%n clips", nullptr, 25), QString("%n клипов"));
        QCOMPARE(Translator::pluralCategory("ar", 11), QString("many"));
        QCOMPARE(Translator::pluralCategory("ja", 1), QString("other"));
    }

private:
    static void run(World &world, int steps)
    {
        for (int i = 0; i < steps; ++i)
            world.step();
    }

    // How many cells of `material` are stacked in column x, from the bottom.
    static int height(const World &world, int x, int material)
    {
        int h = 0;
        for (int y = 0; y < World::H; ++y)
            h += world.typeAt(x, y) == material;
        return h;
    }

    static double averageY(const World &world, int material)
    {
        double sum = 0;
        int n = 0;
        for (int y = 0; y < World::H; ++y)
            for (int x = 0; x < World::W; ++x)
                if (world.typeAt(x, y) == material) {
                    sum += y;
                    ++n;
                }
        return n ? sum / n : 0;
    }

    static void wall(World &world, int x, int top, int bottom, int material)
    {
        for (int y = top; y <= bottom; ++y)
            world.put(x, y, material);
    }

    // A cup from x 100 to 120, bottom at row 140, walls up to row 120.
    static void cup(World &world, int material)
    {
        for (int x = 100; x <= 120; ++x)
            world.put(x, 140, material);
        wall(world, 100, 120, 140, material);
        wall(world, 120, 120, 140, material);
    }

    static void fillCup(World &world, int material)
    {
        for (int y = 125; y < 140; ++y)
            for (int x = 101; x < 120; ++x)
                world.put(x, y, material);
    }

    static void write(const QString &path, const QByteArray &contents)
    {
        QFile file(path);
        QVERIFY(file.open(QIODevice::WriteOnly));
        file.write(contents);
    }
};

QTEST_MAIN(GrainfallTests)
#include "grainfall_tests.moc"
