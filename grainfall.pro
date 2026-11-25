QT += core gui qml quick quickcontrols2 dbus

CONFIG += c++17 release
TARGET = grainfall
TEMPLATE = app

HEADERS += \
    src/backend.h \
    src/sandview.h \
    src/theme.h \
    src/translator.h \
    src/world.h

SOURCES += \
    src/main.cpp \
    src/backend.cpp \
    src/sandview.cpp \
    src/theme.cpp \
    src/translator.cpp \
    src/world.cpp

RESOURCES += src/resources.qrc
