import QtQuick

// The original's 6 x 6 pixel swatch for a material, framed in black.
Rectangle {
    id: root
    property int material
    readonly property var pixels: backend.swatch(material)
    implicitWidth: 20
    implicitHeight: 20
    color: "black"

    Grid {
        anchors.fill: parent
        anchors.margins: 1
        columns: 6
        Repeater {
            model: 36
            delegate: Rectangle {
                required property int index
                width: (root.width - 2) / 6
                height: (root.height - 2) / 6
                color: root.pixels[index]
            }
        }
    }
}
