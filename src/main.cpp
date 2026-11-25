// hattrick — chess with robots in hats: each piece is a robot whose hat and
// weapon say what it is, and every capture is a small firefight.

#include <QGuiApplication>
#include <QIcon>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QQuickStyle>
#include <QSurfaceFormat>
#include <QUrl>
#include <QtQuick3D/QQuick3D>

#include "backend.h"
#include "primitive.h"
#include "sound.h"
#include "theme.h"
#include "translator.h"

int main(int argc, char *argv[]) {
    // Qt 6.12's incremental garbage collector crashes (in MarkStack::drain)
    // when the scene's generator-driven animations allocate heavily, as an
    // RPG explosion does; a time limit of 0 makes every collection run to
    // completion, which the small heap here doesn't notice.
    if (qEnvironmentVariableIsEmpty("QV4_GC_TIMELIMIT"))
        qputenv("QV4_GC_TIMELIMIT", "0");

    QGuiApplication app(argc, argv);
    // Qt Quick 3D wants a modern OpenGL context with multisampling; ask for
    // the one it renders best with before the window exists.
    QSurfaceFormat::setDefaultFormat(QQuick3D::idealSurfaceFormat(4));
    app.setApplicationName("hattrick");
    app.setOrganizationName("hattrick");
    app.setApplicationVersion("0.1.0");

    // Matches the window to hattrick.desktop, so the compositor (Wayland
    // app_id) and the launcher pick up the installed icon.
    app.setDesktopFileName("hattrick");
    app.setWindowIcon(QIcon::fromTheme("hattrick"));

    QQuickStyle::setStyle("Material");

    // Installed before anything is translated, and every qsTr() binding is
    // re-evaluated when the Omarchy language changes.
    Translator translator;
    app.installTranslator(&translator);

    Theme theme;
    Backend backend;
    Sound sound;

    qmlRegisterType<Primitive>("Hattrick", 1, 0, "Primitive");

    QQmlApplicationEngine engine;
    QObject::connect(&translator, &Translator::changed, &engine, &QQmlEngine::retranslate);
    engine.rootContext()->setContextProperty("translator", &translator);
    engine.rootContext()->setContextProperty("theme", &theme);
    engine.rootContext()->setContextProperty("backend", &backend);
    engine.rootContext()->setContextProperty("sound", &sound);
    engine.load(QUrl("qrc:/Main.qml"));
    if (engine.rootObjects().isEmpty())
        return 1;

    return app.exec();
}
