import QtQuick
import QtQuick3D

// A sphere of radius r metres.
Model {
    property real r: 0.5
    property Material mat
    source: "#Sphere"
    scale: Qt.vector3d(r / 50, r / 50, r / 50)
    materials: [mat]
    pickable: true
    castsShadows: true
    receivesShadows: true
}
