import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material

// A plain panel button in the palette's style; `lit` fills it with the accent.
Rectangle {
    id: root
    property alias text: label.text
    property bool lit: false
    signal clicked()

    readonly property color accent: theme.accent
    implicitHeight: 34
    implicitWidth: label.implicitWidth + 24
    radius: Math.min(4, theme.radius)
    opacity: enabled ? 1 : 0.4
    color: lit ? accent : hover.hovered && enabled ? "#26262c" : "#1b1b20"
    border.width: 1
    border.color: lit ? accent : hover.hovered && enabled ? "#3c3c45" : "#2a2a31"

    Label {
        id: label
        anchors.centerIn: parent
        width: Math.min(implicitWidth, root.width - 12)
        elide: Text.ElideRight
        color: root.lit ? theme.accentForeground : "#e8e6df"
        font.pixelSize: 14
        font.weight: Font.DemiBold
    }

    HoverHandler { id: hover; cursorShape: root.enabled ? Qt.PointingHandCursor : Qt.ArrowCursor }
    TapHandler { enabled: root.enabled; onTapped: root.clicked() }
}
