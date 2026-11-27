QT += core gui qml quick quickcontrols2 quick3d multimedia concurrent dbus

CONFIG += c++17 release
TARGET = hattrick
TEMPLATE = app

HEADERS += \
    src/backend.h \
    src/chess.h \
    src/primitive.h \
    src/sound.h \
    src/theme.h \
    src/translator.h

SOURCES += \
    src/main.cpp \
    src/backend.cpp \
    src/chess.cpp \
    src/primitive.cpp \
    src/sound.cpp \
    src/theme.cpp \
    src/translator.cpp

RESOURCES += src/resources.qrc
