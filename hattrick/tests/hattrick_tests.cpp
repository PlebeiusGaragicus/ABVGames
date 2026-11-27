#include <QDir>
#include <QFile>
#include <QSignalSpy>
#include <QTemporaryDir>
#include <QtTest>

#include "backend.h"
#include "chess.h"
#include "sound.h"
#include "theme.h"
#include "translator.h"

using namespace chess;

class HattrickTests : public QObject {
    Q_OBJECT

private slots:
    void perftFromTheStart()
    {
        const Position s = initial();
        QCOMPARE(perft(s, 1), uint64_t(20));
        QCOMPARE(perft(s, 2), uint64_t(400));
        QCOMPARE(perft(s, 3), uint64_t(8902));
        QCOMPARE(perft(s, 4), uint64_t(197281));
    }

    void perftKiwipete()
    {
        // Castling both ways, en passant, promotions and pins all at once.
        Position s;
        QVERIFY(fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -", s));
        QCOMPARE(perft(s, 1), uint64_t(48));
        QCOMPARE(perft(s, 2), uint64_t(2039));
        QCOMPARE(perft(s, 3), uint64_t(97862));
    }

    void perftEndgameWithEnPassantPins()
    {
        // Position 3 of the Chess Programming Wiki's perft suite.
        Position s;
        QVERIFY(fromFen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", s));
        QCOMPARE(perft(s, 1), uint64_t(14));
        QCOMPARE(perft(s, 2), uint64_t(191));
        QCOMPARE(perft(s, 3), uint64_t(2812));
        QCOMPARE(perft(s, 4), uint64_t(43238));
    }

    void fenLoaderReadsAndRejects()
    {
        Position s;
        QVERIFY(fromFen("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1", s));
        QCOMPARE(int(s.turn), int(Black));
        QCOMPARE(s.ep, sqFromName("e3"));
        QVERIFY(s.b[sqFromName("e4")].is(Pawn, White));
        QVERIFY(s.wk && s.wq && s.bk && s.bq);
        QCOMPARE(key(initial()), key([] { Position p; fromFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", p); return p; }()));
        QVERIFY(!fromFen("", s));
        QVERIFY(!fromFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq -", s));
        QVERIFY(!fromFen("rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -", s));
        QVERIFY(!fromFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq -", s));
    }

    void sanForScholarsMate()
    {
        Backend backend(nullptr, 1);
        autoFinish(backend);
        for (const char *m : {"e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6", "h5f7"}) {
            QVERIFY2(backend.playUci(m), m);
            QTRY_VERIFY(!backend.busy());
        }
        QCOMPARE(backend.moves().join(' '), QString("e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#"));
        QVERIFY(backend.over());
        QCOMPARE(backend.overKind(), QString("checkmate"));
        QCOMPARE(backend.winner(), QString("w"));
        QVERIFY(!backend.inProgress());
    }

    void sanDisambiguatesCastlesAndPromotes()
    {
        Position s;
        // Two knights can reach d2, two rooks can reach a4, a pawn can
        // promote with a capture, and White can castle short.
        QVERIFY(fromFen("1n2k3/P7/8/R7/8/R4N2/8/1N2K2R w K - 0 1", s));
        const auto list = legal(s);
        auto sanOf = [&](const char *from, const char *to, int promo = None) {
            for (const Move &m : list)
                if (m.from == sqFromName(from) && m.to == sqFromName(to) && m.promo == promo)
                    return san(s, m, list);
            return std::string("?");
        };
        QCOMPARE(QString::fromStdString(sanOf("b1", "d2")), QString("Nbd2"));
        QCOMPARE(QString::fromStdString(sanOf("a3", "a4")), QString("R3a4"));
        QCOMPARE(QString::fromStdString(sanOf("a7", "b8", Queen)), QString("axb8=Q+"));
        QCOMPARE(QString::fromStdString(sanOf("a7", "a8", Knight)), QString("a8=N"));
    }

    void castlingIsBlockedThroughCheck()
    {
        Position s;
        // A black rook on f8 covers f1, so White cannot castle king side but
        // can castle queen side.
        QVERIFY(fromFen("4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1", s));
        bool kSide = false, qSide = false;
        for (const Move &m : legal(s)) {
            if (m.castle == 'K') kSide = true;
            if (m.castle == 'Q') qSide = true;
        }
        QVERIFY(!kSide);
        QVERIFY(qSide);
    }

    void enPassantCapturesThePassedPawn()
    {
        Backend backend(nullptr, 1);
        autoFinish(backend);
        for (const char *m : {"e2e4", "a7a6", "e4e5", "d7d5"}) {
            QVERIFY(backend.playUci(m));
            QTRY_VERIFY(!backend.busy());
        }
        QSignalSpy started(&backend, &Backend::moveStarted);
        QVERIFY(backend.playUci("e5d6"));
        const QVariantMap anim = started.first().first().toMap();
        QCOMPARE(anim.value("capSq").toInt(), sqFromName("d5"));
        QCOMPARE(anim.value("victimType").toString(), QString("p"));
        QTRY_VERIFY(!backend.busy());
        QVERIFY(backend.pieceAt(sqFromName("d5")).isEmpty());
        QCOMPARE(backend.moves().last(), QString("exd6"));
        QCOMPARE(backend.takenByWhite(), QString("♟"));
    }

    void stalemateIsADraw()
    {
        Backend backend(nullptr, 1);
        QVERIFY(backend.loadFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"));
        QVERIFY(backend.over());
        QCOMPARE(backend.overKind(), QString("stalemate"));
        QVERIFY(backend.winner().isEmpty());
    }

    void fiftyMoveRule()
    {
        Backend backend(nullptr, 1);
        autoFinish(backend);
        QVERIFY(backend.loadFen("4k3/8/8/8/8/8/R7/4K3 w - - 99 80"));
        QVERIFY(!backend.over());
        QVERIFY(backend.playUci("a2a3"));
        QTRY_VERIFY(!backend.busy());
        QCOMPARE(backend.overKind(), QString("fifty"));

        // A pawn move resets the count.
        QVERIFY(backend.loadFen("4k3/8/8/8/8/8/P7/4K3 w - - 99 80"));
        QVERIFY(backend.playUci("a2a3"));
        QTRY_VERIFY(!backend.busy());
        QVERIFY(!backend.over());
    }

    void threefoldRepetition()
    {
        Backend backend(nullptr, 1);
        autoFinish(backend);
        const char *shuffle[] = {"g1f3", "g8f6", "f3g1", "f6g8"};
        for (const char *m : shuffle) {
            QVERIFY(backend.playUci(m));
            QTRY_VERIFY(!backend.busy());
        }
        QVERIFY(!backend.over());
        for (const char *m : shuffle) {
            QVERIFY(backend.playUci(m));
            QTRY_VERIFY(!backend.busy());
        }
        QCOMPARE(backend.overKind(), QString("repetition"));
    }

    void insufficientMaterial()
    {
        Position s;
        QVERIFY(fromFen("4k3/8/8/8/8/8/8/4K3 w - - 0 1", s));
        QVERIFY(insufficient(s));
        QVERIFY(fromFen("4k3/8/8/8/8/8/8/4KN2 w - - 0 1", s));
        QVERIFY(insufficient(s));
        QVERIFY(fromFen("4k3/8/8/8/8/8/8/3BKN2 w - - 0 1", s));
        QVERIFY(!insufficient(s));
        QVERIFY(fromFen("4k3/8/8/8/8/8/8/4KR2 w - - 0 1", s));
        QVERIFY(!insufficient(s));

        Backend backend(nullptr, 1);
        autoFinish(backend);
        // The king takes the last pawn and only a bishop is left.
        QVERIFY(backend.loadFen("4k3/8/8/8/8/8/3p4/4K1B1 w - - 0 1"));
        QVERIFY(backend.playUci("e1d2"));
        QTRY_VERIFY(!backend.busy());
        QCOMPARE(backend.overKind(), QString("material"));
    }

    void computerTakesAHangingQueen()
    {
        Position s;
        QVERIFY(fromFen("4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1", s));
        for (int depth : {1, 2, 4}) {
            std::mt19937 rng(depth);
            Move m;
            QVERIFY(bestMove(s, depth, rng, m));
            QCOMPARE(QString::fromStdString(sqName(m.from) + sqName(m.to)), QString("d2d5"));
        }
    }

    void computerMatesInOne()
    {
        Position s;
        QVERIFY(fromFen("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", s));
        std::mt19937 rng(3);
        Move m;
        QVERIFY(bestMove(s, 2, rng, m));
        QCOMPARE(QString::fromStdString(sqName(m.from) + sqName(m.to)), QString("a1a8"));
    }

    void undoTakesBackOnePly()
    {
        Backend backend(nullptr, 1);
        autoFinish(backend);
        QVERIFY(!backend.canUndo());
        QVERIFY(backend.playUci("e2e4"));
        QVERIFY(!backend.canUndo());   // not while the robots are walking
        QTRY_VERIFY(!backend.busy());
        QVERIFY(backend.playUci("e7e5"));
        QTRY_VERIFY(!backend.busy());
        QSignalSpy reset(&backend, &Backend::positionReset);
        backend.undo();
        QCOMPARE(reset.count(), 1);
        QCOMPARE(backend.historyLength(), 1);
        QCOMPARE(backend.turn(), QString("b"));
        QCOMPARE(backend.lastTo(), sqFromName("e4"));
        QVERIFY(backend.pieceAt(sqFromName("e5")).isEmpty());
        QCOMPARE(backend.pieceAt(sqFromName("e7")).value("type").toString(), QString("p"));
        backend.undo();
        QCOMPARE(backend.historyLength(), 0);
        QCOMPARE(QString::fromStdString(key(backend.position())), QString::fromStdString(key(initial())));
    }

    void undoAgainstTheComputerTakesBackTwoPlies()
    {
        Backend backend(nullptr, 7);
        autoFinish(backend);
        backend.setDepth(1);
        backend.setMode("ai");
        QVERIFY(backend.humanTurn());
        QVERIFY(backend.playUci("d2d4"));
        QVERIFY(!backend.humanTurn());
        QTRY_COMPARE(backend.historyLength(), 2);
        QTRY_VERIFY(backend.humanTurn());
        QCOMPARE(backend.turn(), QString("w"));
        backend.undo();
        QCOMPARE(backend.historyLength(), 0);
        QCOMPARE(backend.turn(), QString("w"));
        QVERIFY(backend.humanTurn());
    }

    void switchingToTheComputerOnBlacksTurnStartsIt()
    {
        Backend backend(nullptr, 3);
        autoFinish(backend);
        QVERIFY(backend.playUci("e2e4"));
        QTRY_VERIFY(!backend.busy());
        QCOMPARE(backend.mode(), QString("2p"));
        QVERIFY(backend.humanTurn());   // Black's human player
        backend.setMode("ai");
        QVERIFY(backend.thinking());
        QVERIFY(!backend.humanTurn());
        QVERIFY(!backend.playUci("e7e5"));   // the human can't move for it
        QTRY_COMPARE(backend.historyLength(), 2);
        QTRY_VERIFY(!backend.busy());
        QCOMPARE(backend.turn(), QString("w"));

        // Back to two players: nobody moves for Black any more.
        backend.setMode("2p");
        QVERIFY(backend.playUci("d2d4"));
        QTRY_VERIFY(!backend.busy());
        QTest::qWait(300);
        QCOMPARE(backend.historyLength(), 3);
        QVERIFY(backend.humanTurn());
    }

    void newGameDiscardsAPendingComputerMove()
    {
        Backend backend(nullptr, 5);
        autoFinish(backend);
        backend.setMode("ai");
        QVERIFY(backend.playUci("e2e4"));
        QTRY_VERIFY(backend.thinking());
        backend.newGame();
        QVERIFY(!backend.thinking());
        QTest::qWait(500);
        QCOMPARE(backend.historyLength(), 0);
        QCOMPARE(backend.turn(), QString("w"));
    }

    void movesWaitForTheAnimation()
    {
        Backend backend(nullptr, 1);
        QVERIFY(backend.playUci("e2e4"));
        QVERIFY(backend.busy());
        QVERIFY(!backend.playUci("e7e5"));
        backend.finishAnimation();
        QVERIFY(!backend.busy());
        QVERIFY(backend.playUci("e7e5"));
    }

    void targetsListEachSquareOnce()
    {
        Backend backend(nullptr, 1);
        QCOMPARE(backend.targets(sqFromName("g1")).size(), 2);
        QCOMPARE(backend.targets(sqFromName("e2")).size(), 2);
        QCOMPARE(backend.targets(sqFromName("e7")).size(), 0);
        QVERIFY(backend.loadFen("4k3/P7/8/8/8/8/8/4K3 w - - 0 1"));
        QCOMPARE(backend.targets(sqFromName("a7")).size(), 1);
        QVERIFY(backend.needsPromotion(sqFromName("a7"), sqFromName("a8")));
        QVERIFY(!backend.play(sqFromName("a7"), sqFromName("a8")));
        QSignalSpy started(&backend, &Backend::moveStarted);
        QVERIFY(backend.play(sqFromName("a7"), sqFromName("a8"), "n"));
        QCOMPARE(started.first().first().toMap().value("promo").toString(), QString("n"));
    }

    void castlingMovesTheRookToo()
    {
        Backend backend(nullptr, 1);
        QVERIFY(backend.loadFen("r3k2r/8/8/8/8/8/8/R3K2R b kq - 0 1"));
        QSignalSpy started(&backend, &Backend::moveStarted);
        QVERIFY(backend.playUci("e8c8"));
        const QVariantMap anim = started.first().first().toMap();
        QCOMPARE(anim.value("castle").toString(), QString("Q"));
        QCOMPARE(anim.value("rookFrom").toInt(), sqFromName("a8"));
        QCOMPARE(anim.value("rookTo").toInt(), sqFromName("d8"));
        QCOMPARE(anim.value("san").toString(), QString("O-O-O"));
        QCOMPARE(backend.pieceAt(sqFromName("d8")).value("type").toString(), QString("r"));
    }

    void soundsAreSynthesised()
    {
        for (const QString &kind : Sound::kinds()) {
            const auto pcm = Sound::synthesize(kind);
            QVERIFY2(pcm.size() > 1000, qPrintable(kind));
            int peak = 0;
            for (qint16 s : pcm)
                peak = qMax(peak, qAbs(int(s)));
            // The footstep is meant to be faint, as in the original.
            QVERIFY2(peak > (kind == "step" ? 200 : 1000), qPrintable(kind));
        }
        const QByteArray wav = Sound::wav(Sound::synthesize("step"));
        QVERIFY(wav.startsWith("RIFF"));
        QCOMPARE(wav.mid(8, 4), QByteArray("WAVE"));
        QCOMPARE(wav.size(), 44 + Sound::synthesize("step").size() * 2);
    }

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
        write(dir.path() + "/theme/colors.toml", "accent = \"#112233\"\n");
        Theme theme(dir.path());
        QCOMPARE(theme.accent(), QString("#112233"));
        QCOMPARE(theme.accentForeground(), QString("white"));
    }

    void themeFollowsHyprlandRounding()
    {
        QTemporaryDir dir;
        const QString response = dir.filePath("response.json"), command = dir.filePath("hyprctl");
        write(command, "#!/bin/sh\ncat '" + response.toUtf8() + "'\n");
        QVERIFY(QFile::setPermissions(command, QFile::ReadOwner | QFile::WriteOwner | QFile::ExeOwner));
        write(response, "{\"int\":0}");

        Theme theme(dir.path(), nullptr, command);
        QCOMPARE(theme.radius(), 0);
        write(response, "{\"int\":6}");
        QTRY_COMPARE(theme.radius(), 6);
    }

    void translatorFallsBackToEnglish()
    {
        QTemporaryDir dir;
        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.language(), QString("en"));
        QVERIFY(translator.translate("Main", "New game").isNull());
    }

    void translatorFollowsTheLanguageFile()
    {
        QTemporaryDir dir;
        write(dir.path() + "/language", "pt-BR\n");
        write(dir.path() + "/pt.json", R"({"Undo": "Anular", "Flip view": "Virar vista"})");
        write(dir.path() + "/pt-BR.json", R"({"Undo": "Desfazer"})");

        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.language(), QString("pt-BR"));
        QCOMPARE(translator.translate("Main", "Undo"), QString("Desfazer"));
        QCOMPARE(translator.translate("Main", "Flip view"), QString("Virar vista"));
        QVERIFY(translator.translate("Main", "Quit").isNull());
    }

    void translatorPicksPluralForms()
    {
        QTemporaryDir dir;
        write(dir.path() + "/language", "ru\n");
        write(dir.path() + "/en.json", R"({"%n moves": {"one": "%n move", "other": "%n moves"}})");
        write(dir.path() + "/ru.json", R"({"%n moves": {"one": "%n ход", "few": "%n хода", "many": "%n ходов", "other": "%n хода"}})");

        Translator translator(dir.path() + "/language", dir.path());
        QCOMPARE(translator.translate("Main", "%n moves", nullptr, 21), QString("%n ход"));
        QCOMPARE(translator.translate("Main", "%n moves", nullptr, 22), QString("%n хода"));
        QCOMPARE(translator.translate("Main", "%n moves", nullptr, 25), QString("%n ходов"));
    }

    void shippedCatalogsAreValidJson()
    {
        const QDir dir(QFINDTESTDATA("../src/i18n"));
        const auto files = dir.entryList({"*.json"});
        QVERIFY(files.size() >= 5);
        for (const QString &name : files) {
            QFile file(dir.filePath(name));
            QVERIFY(file.open(QIODevice::ReadOnly));
            QJsonParseError error;
            const auto doc = QJsonDocument::fromJson(file.readAll(), &error);
            QVERIFY2(error.error == QJsonParseError::NoError, qPrintable(name + ": " + error.errorString()));
            QVERIFY2(doc.isObject(), qPrintable(name));
        }
    }

private:
    // Stands in for the QML scene, which reports back when a move's
    // animation is over.
    static void autoFinish(Backend &backend)
    {
        QObject::connect(&backend, &Backend::moveStarted, &backend, [&backend] {
            QTimer::singleShot(0, &backend, [&backend] { backend.finishAnimation(); });
        });
    }

    static void write(const QString &path, const QByteArray &contents)
    {
        QFile file(path);
        QVERIFY(file.open(QIODevice::WriteOnly));
        file.write(contents);
    }
};

QTEST_MAIN(HattrickTests)
#include "hattrick_tests.moc"
