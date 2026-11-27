import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

// A card over a dimmed board, for game over, promotion and confirmations.
Rectangle {
    id: root
    property alias title: heading.text
    property alias text: body.text
    default property alias content: extra.data
    color: Qt.rgba(0.03, 0.035, 0.05, 0.55)

    // Clicks on the dimmed board don't reach it.
    MouseArea {
        anchors.fill: parent
        acceptedButtons: Qt.AllButtons
        hoverEnabled: true
        onWheel: wheel => wheel.accepted = true
    }

    Rectangle {
        anchors.centerIn: parent
        width: Math.min(parent.width - 32, 440)
        implicitHeight: column.implicitHeight + 40
        height: implicitHeight
        color: "#1b1f28"
        border.color: theme.accent
        border.width: 2
        radius: theme.radius

        ColumnLayout {
            id: column
            anchors.fill: parent
            anchors.margins: 20
            spacing: 14

            Label {
                id: heading
                Layout.fillWidth: true
                wrapMode: Text.WordWrap
                color: theme.accent
                font.pixelSize: 24
                font.weight: Font.Black
            }
            Label {
                id: body
                Layout.fillWidth: true
                visible: text !== ""
                wrapMode: Text.WordWrap
                color: "#9ba2b1"
                font.pixelSize: 15
            }
            ColumnLayout {
                id: extra
                Layout.fillWidth: true
                spacing: 8
            }
        }
    }
}
