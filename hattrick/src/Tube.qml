import QtQuick
import QtQuick3D
import Hattrick
import "util.js" as U

// A cylinder, cone, dome, ring or octahedron in metres (see Primitive),
// with the original's three.js Euler rotation.
Model {
    property alias kind: shape.kind
    property alias rt: shape.radiusTop
    property alias rb: shape.radiusBottom
    property alias h: shape.height
    property alias inner: shape.innerRadius
    property alias seg: shape.segments
    property alias open: shape.openEnded
    property alias divisions: shape.divisions
    property vector3d rot: Qt.vector3d(0, 0, 0)
    property Material mat
    geometry: Primitive { id: shape }
    rotation: U.eul(rot.x, rot.y, rot.z)
    materials: [mat]
    pickable: true
    castsShadows: true
    receivesShadows: true
}
