import QtQuick
import QtQuick3D
import Hattrick
import "util.js" as U

// Olive and sand tiles on a metal frame with a hazard-yellow trim, file and
// rank letters, the ground with its grid, and ammo crates around the field.
Node {
    id: board
    required property var kit

    Repeater3D {
        model: 64
        Box {
            required property int index
            readonly property int tileSq: index
            readonly property int file: index & 7
            readonly property int rank: index >> 3
            w: 1; h: 0.2; d: 1
            position: U.v(file - 3.5, -0.1, 3.5 - rank)
            mat: (file + rank) % 2 ? board.kit.tileLight : board.kit.tileDark
            castsShadows: false
        }
    }

    Box { w: 9.3; h: 0.34; d: 9.3; y: -0.19; mat: board.kit.frame; pickable: false }
    Box { w: 9.6; h: 0.12; d: 9.6; y: -0.36; mat: board.kit.hazard; pickable: false }

    Tube { kind: "plane"; rt: 40; y: -0.42; mat: board.kit.ground; castsShadows: false; pickable: false }
    Tube { kind: "grid"; rt: 40; divisions: 80; y: -0.415; mat: board.kit.gridLine; castsShadows: false; receivesShadows: false; pickable: false }

    // a–h and 1–8 on all four sides, each facing the nearer player.
    Repeater3D {
        model: 32
        Node {
            id: labelNode
            required property int index
            readonly property int i: index % 8
            readonly property int side: Math.floor(index / 8)
            readonly property string label: side < 2 ? "abcdefgh"[i] : String(i + 1)
            position: [U.v(i - 3.5, -0.015, 4.38), U.v(i - 3.5, -0.015, -4.38),
                       U.v(-4.38, -0.015, 3.5 - i), U.v(4.38, -0.015, 3.5 - i)][side]
            rotation: U.eul(-Math.PI / 2, 0, side % 2 ? Math.PI : 0)
            scale: Qt.vector3d(0.34 / 64, 0.34 / 64, 0.34 / 64)
            Text {
                x: -width / 2
                y: -height / 2
                text: labelNode.label
                color: "#ffb627"
                font.pixelSize: 44
                font.bold: true
            }
        }
    }

    Repeater3D {
        model: [
            [6.3, 3.2, 0.9, 0, 0.3], [6.6, 2.1, 0.6, 1, -0.2], [-6.4, -2.8, 0.9, 1, 0.5],
            [-6.1, -1.7, 0.55, 0, 0.1], [-6.5, 3.6, 0.7, 0, -0.4], [6.2, -3.9, 0.75, 1, 0.8]
        ]
        Box {
            required property var modelData
            w: modelData[2]; h: modelData[2]; d: modelData[2]
            position: U.v(modelData[0], -0.42 + modelData[2] / 2, modelData[1])
            rot: U.v(0, modelData[4], 0)
            mat: modelData[3] ? board.kit.crateOlive : board.kit.crateWood
            pickable: false
        }
    }
}
