QT += core gui quick quickcontrols2 testlib dbus
CONFIG += c++17 testcase
TARGET = grainfall_tests
TEMPLATE = app

INCLUDEPATH += ../src

HEADERS += ../src/backend.h ../src/theme.h ../src/translator.h ../src/world.h
SOURCES += grainfall_tests.cpp ../src/backend.cpp ../src/theme.cpp ../src/translator.cpp ../src/world.cpp
