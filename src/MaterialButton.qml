import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

// One palette entry: swatch, name, and the key that picks it.
Rectangle {
    id: root
    property int material
    property string label
    property string key
    property bool selected
    signal picked()

    readonly property color accent: theme.accent
    implicitHeight: 28
    implicitWidth: row.implicitWidth + 16
    radius: Math.min(4, theme.radius)
    color: selected ? Qt.rgba(accent.r, accent.g, accent.b, 0.14) : hover.hovered ? "#1f1f24" : "#101013"
    border.width: selected ? 2 : 1
    border.color: selected ? accent : hover.hovered ? "#3c3c45" : "#26262c"

    RowLayout {
        id: row
        anchors.fill: parent
        anchors.leftMargin: 7
        anchors.rightMargin: 8
        spacing: 8

        MaterialSwatch {
            material: root.material
            Layout.preferredWidth: 20
            Layout.preferredHeight: 20
        }
        Label {
            text: root.label
            // Long names (Japanese, German) shrink a little before they elide.
            elide: Text.ElideRight
            fontSizeMode: Text.HorizontalFit
            minimumPixelSize: 11
            Layout.fillWidth: true
            Layout.fillHeight: true
            verticalAlignment: Text.AlignVCenter
            color: root.selected ? root.accent : "#e8e6df"
            font.pixelSize: 14
        }
        Label {
            text: root.key
            color: "#7d7d88"
            font.pixelSize: 12
        }
    }

    HoverHandler { id: hover; cursorShape: Qt.PointingHandCursor }
    TapHandler { onTapped: root.picked() }
}
