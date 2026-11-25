QT += core gui quick quickcontrols2 testlib dbus concurrent multimedia
CONFIG += c++17 testcase
TARGET = hattrick_tests
TEMPLATE = app

INCLUDEPATH += ../src

HEADERS += ../src/backend.h ../src/chess.h ../src/sound.h ../src/theme.h ../src/translator.h
SOURCES += hattrick_tests.cpp ../src/backend.cpp ../src/chess.cpp ../src/sound.cpp ../src/theme.cpp ../src/translator.cpp
