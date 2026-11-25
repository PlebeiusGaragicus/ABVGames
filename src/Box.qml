import QtQuick
import QtQuick3D
import "util.js" as U

// A box of w × h × d metres, centred, like three.js's BoxGeometry.
Model {
    property real w: 1
    property real h: 1
    property real d: 1
    property vector3d rot: Qt.vector3d(0, 0, 0)
    property Material mat
    source: "#Cube"
    scale: Qt.vector3d(w / 100, h / 100, d / 100)
    rotation: U.eul(rot.x, rot.y, rot.z)
    materials: [mat]
    pickable: true
    castsShadows: true
    receivesShadows: true
}
