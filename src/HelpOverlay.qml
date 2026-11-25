import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

// Every shortcut, and what each material does with the others.
Rectangle {
    id: root
    signal closed()
    color: Qt.rgba(0, 0, 0, 0.72)

    readonly property var shortcuts: {
        translator.language
        return [
            { keys: "Space", text: qsTr("Pause or play") },
            { keys: ".", text: qsTr("Step once while paused") },
            { keys: qsTr("Left drag"), text: qsTr("Pour the material") },
            { keys: qsTr("Right drag, Shift"), text: qsTr("Erase") },
            { keys: qsTr("Wheel, [ ]"), text: qsTr("Brush size") },
            { keys: "1 – 9, 0", text: qsTr("Sand, stone, wood, water, lava, fire, lightning, person, food, sword") },
            { keys: "G C S U K A L B E", text: qsTr("Gravel, concrete, slime, glue, caramel, acid, alcohol, bomb, eraser") },
            { keys: "Ctrl+Z", text: qsTr("Undo the last pour") },
            { keys: "Ctrl+Shift+Z", text: qsTr("Redo") },
            { keys: "Delete", text: qsTr("Clear the world") },
            { keys: "N", text: qsTr("New scene") },
            { keys: "H", text: qsTr("Hide or show the panel") },
            { keys: "?", text: qsTr("Show or hide this help") },
            { keys: "Q", text: qsTr("Quit") }
        ]
    }

    readonly property var reactions: {
        translator.language
        return [
            { a: qsTr("Lava + Water"), r: qsTr("Stone and steam") },
            { a: qsTr("Lava + Sand"), r: qsTr("Glass, slowly") },
            { a: qsTr("Lightning + Sand"), r: qsTr("Glass") },
            { a: qsTr("Lightning + Water"), r: qsTr("Charged water that kills swimmers") },
            { a: qsTr("Fire + Wood"), r: qsTr("Burns long, leaves ash") },
            { a: qsTr("Fire + Water"), r: qsTr("Steam") },
            { a: qsTr("Steam"), r: qsTr("Rises, cools, rains back down") },
            { a: qsTr("Bomb + heat or spark"), r: qsTr("Blast, chains to nearby bombs") },
            { a: qsTr("Person + Food"), r: qsTr("Eats it; three meals makes a new person") },
            { a: qsTr("Person + Sword"), r: qsTr("Armed; digs through sand, stone and wood") },
            { a: qsTr("Person under water"), r: qsTr("Drowns, leaves bones") },
            { a: qsTr("Ash, Food"), r: qsTr("Float on water. Sand and swords sink") },
            { a: qsTr("Gravel"), r: qsTr("Heavier than sand, piles steeper") },
            { a: qsTr("Concrete"), r: qsTr("Pours like sludge, stiffens, sets solid") },
            { a: qsTr("Slime"), r: qsTr("Thick and clingy, clumps and hangs in strings") },
            { a: qsTr("Glue"), r: qsTr("Sticks to walls, traps grains and people, dries hard") },
            { a: qsTr("Caramel"), r: qsTr("Barely flows cold, runs when heated. Edible") },
            { a: qsTr("Acid"), r: qsTr("Eats almost anything and is used up. Glass holds it") },
            { a: qsTr("Alcohol"), r: qsTr("Floats on water, flashes into fire, evaporates") },
            { a: qsTr("Person + Alcohol"), r: qsTr("Staggers") }
        ]
    }

    // A click outside the card closes it.
    MouseArea {
        anchors.fill: parent
        acceptedButtons: Qt.AllButtons
        onClicked: root.closed()
        onWheel: wheel => wheel.accepted = true
    }

    Rectangle {
        id: card
        anchors.centerIn: parent
        width: Math.min(parent.width - 48, 1040)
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

            GridLayout {
                id: content
                width: flick.width
                columns: width > 760 ? 2 : 1
                columnSpacing: 40
                rowSpacing: 24

                ColumnLayout {
                    Layout.alignment: Qt.AlignTop
                    Layout.fillWidth: true
                    Layout.preferredWidth: 1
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
                            Rectangle {
                                Layout.preferredWidth: 170
                                Layout.alignment: Qt.AlignTop
                                implicitHeight: keyLabel.implicitHeight + 6
                                color: "transparent"
                                Rectangle {
                                    width: Math.min(parent.width, keyLabel.implicitWidth + 12)
                                    height: parent.height
                                    radius: Math.min(4, theme.radius)
                                    color: "#0e0e10"
                                    border.color: "#34343c"
                                    Label {
                                        id: keyLabel
                                        anchors.centerIn: parent
                                        width: Math.min(implicitWidth, 158)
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

                ColumnLayout {
                    Layout.alignment: Qt.AlignTop
                    Layout.fillWidth: true
                    Layout.preferredWidth: 1
                    spacing: 8

                    Label {
                        text: qsTr("Reactions")
                        color: theme.accent
                        font.pixelSize: 13
                        font.weight: Font.DemiBold
                        font.letterSpacing: 1.5
                        font.capitalization: Font.AllUppercase
                        Layout.bottomMargin: 4
                    }
                    Repeater {
                        model: root.reactions
                        delegate: RowLayout {
                            required property var modelData
                            Layout.fillWidth: true
                            spacing: 10
                            Label {
                                Layout.preferredWidth: 170
                                Layout.alignment: Qt.AlignTop
                                wrapMode: Text.WordWrap
                                text: modelData.a
                                color: "#e8e6df"
                                font.pixelSize: 14
                            }
                            Label {
                                Layout.fillWidth: true
                                Layout.alignment: Qt.AlignTop
                                wrapMode: Text.WordWrap
                                text: "→ " + modelData.r
                                color: "#8b8b96"
                                font.pixelSize: 14
                            }
                        }
                    }
                }
            }
        }
    }
}
