import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

// Every shortcut, and how to read the hats.
Rectangle {
    id: root
    signal closed()
    color: Qt.rgba(0, 0, 0, 0.72)

    readonly property var shortcuts: {
        translator.language
        return [
            { keys: qsTr("Click"), text: qsTr("Pick a robot, then a green dot to move or a red ring to attack") },
            { keys: qsTr("Drag"), text: qsTr("Orbit the camera") },
            { keys: qsTr("Wheel"), text: qsTr("Zoom") },
            { keys: "Esc", text: qsTr("Put the robot back down") },
            { keys: "Ctrl+Z", text: qsTr("Undo (two moves against the computer)") },
            { keys: "N", text: qsTr("New game") },
            { keys: "F", text: qsTr("Flip the view") },
            { keys: "H", text: qsTr("Hide or show the panel") },
            { keys: "S, M", text: qsTr("Sound on or off") },
            { keys: "1 – 4", text: qsTr("Pick queen, rook, bishop or knight when a pawn promotes") },
            { keys: "?", text: qsTr("Show or hide this help") },
            { keys: "Q", text: qsTr("Quit") }
        ]
    }

    MouseArea {
        anchors.fill: parent
        acceptedButtons: Qt.AllButtons
        onClicked: root.closed()
        onWheel: wheel => wheel.accepted = true
    }

    Rectangle {
        id: card
        anchors.centerIn: parent
        width: Math.min(parent.width - 48, 620)
        height: Math.min(parent.height - 48, content.implicitHeight + 48)
        color: "#151518"
        border.color: "#2c2c33"
        radius: theme.radius

        MouseArea { anchors.fill: parent; acceptedButtons: Qt.AllButtons }

        Flickable {
            id: flick
            anchors.fill: parent
            anchors.margins: 24
            contentHeight: content.implicitHeight
            clip: true
            boundsBehavior: Flickable.StopAtBounds
            ScrollBar.vertical: ScrollBar { policy: flick.contentHeight > flick.height ? ScrollBar.AsNeeded : ScrollBar.AlwaysOff }

            ColumnLayout {
                id: content
                width: flick.width
                spacing: 8

                Label {
                    text: qsTr("Shortcuts")
                    color: theme.accent
                    font.pixelSize: 13
                    font.weight: Font.DemiBold
                    font.letterSpacing: 1.5
                    font.capitalization: Font.AllUppercase
                    Layout.bottomMargin: 4
                }
                Repeater {
                    model: root.shortcuts
                    delegate: RowLayout {
                        required property var modelData
                        Layout.fillWidth: true
                        spacing: 14
                        Item {
                            Layout.preferredWidth: 110
                            Layout.alignment: Qt.AlignTop
                            implicitHeight: keyLabel.implicitHeight + 6
                            Rectangle {
                                width: Math.min(parent.width, keyLabel.implicitWidth + 12)
                                height: parent.height
                                radius: Math.min(4, theme.radius)
                                color: "#0e0e10"
                                border.color: "#34343c"
                                Label {
                                    id: keyLabel
                                    anchors.centerIn: parent
                                    width: Math.min(implicitWidth, 98)
                                    elide: Text.ElideRight
                                    text: modelData.keys
                                    color: "#e8e6df"
                                    font.pixelSize: 12
                                    font.family: "monospace"
                                }
                            }
                        }
                        Label {
                            Layout.fillWidth: true
                            wrapMode: Text.WordWrap
                            text: modelData.text
                            color: "#c9c7c0"
                            font.pixelSize: 14
                        }
                    }
                }
            }
        }
    }
}
