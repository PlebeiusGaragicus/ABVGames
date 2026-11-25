import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts
import Grainfall

ApplicationWindow {
    id: win
    width: 1180
    height: 760
    minimumWidth: 820
    minimumHeight: 560
    visible: true
    title: "Grainfall"
    color: "#0e0e10"

    Material.theme: Material.Dark
    Material.accent: theme.accent
    Material.roundedScale: theme.radius

    property bool helpVisible: false
    property bool panelVisible: true

    readonly property color panelColor: "#151518"
    readonly property color lineColor: "#26262c"
    readonly property color inkColor: "#e8e6df"
    readonly property color dimColor: "#8b8b96"

    // Material ids, matching World's enum.
    readonly property int stone: 1
    readonly property int sand: 2
    readonly property int water: 3
    readonly property int lava: 4
    readonly property int fire: 5
    readonly property int wood: 8
    readonly property int food: 9
    readonly property int bomb: 10
    readonly property int sword: 11
    readonly property int person: 12
    readonly property int lightning: 15
    readonly property int slime: 18
    readonly property int acid: 19
    readonly property int glue: 20
    readonly property int caramel: 21
    readonly property int alcohol: 22
    readonly property int gravel: 23
    readonly property int concrete: 24
    readonly property int chargedWater: 98
    readonly property int eraser: 99

    // The palette, in the original's order and with its keys.
    readonly property var materials: [
        { group: "earth", material: sand, key: "1" },
        { group: "earth", material: gravel, key: "G" },
        { group: "earth", material: stone, key: "2" },
        { group: "earth", material: wood, key: "3" },
        { group: "earth", material: concrete, key: "C" },
        { group: "elements", material: water, key: "4" },
        { group: "elements", material: lava, key: "5" },
        { group: "elements", material: fire, key: "6" },
        { group: "elements", material: lightning, key: "7" },
        { group: "goo", material: slime, key: "S" },
        { group: "goo", material: glue, key: "U" },
        { group: "goo", material: caramel, key: "K" },
        { group: "goo", material: acid, key: "A" },
        { group: "goo", material: alcohol, key: "L" },
        { group: "life", material: person, key: "8" },
        { group: "life", material: food, key: "9" },
        { group: "weapons", material: sword, key: "0" },
        { group: "weapons", material: bomb, key: "B" },
        { group: "tools", material: eraser, key: "E" }
    ]
    readonly property var groups: ["earth", "elements", "goo", "life", "weapons", "tools"]

    function groupName(group) {
        translator.language
        switch (group) {
        case "earth": return qsTr("Earth")
        case "elements": return qsTr("Elements")
        case "goo": return qsTr("Goo")
        case "life": return qsTr("Life")
        case "weapons": return qsTr("Weapons")
        case "tools": return qsTr("Tools")
        }
        return ""
    }

    // What the palette calls a tool.
    function toolName(material) {
        translator.language
        switch (material) {
        case concrete: return qsTr("Concrete")
        case eraser: return qsTr("Eraser")
        }
        return cellName(material)
    }

    // What the HUD calls the cell under the cursor.
    function cellName(material) {
        translator.language
        switch (material) {
        case 0: return qsTr("Empty")
        case 1: return qsTr("Stone")
        case 2: return qsTr("Sand")
        case 3: return qsTr("Water")
        case 4: return qsTr("Lava")
        case 5: return qsTr("Fire")
        case 6: return qsTr("Smoke")
        case 7: return qsTr("Steam")
        case 8: return qsTr("Wood")
        case 9: return qsTr("Food")
        case 10: return qsTr("Bomb")
        case 11: return qsTr("Sword")
        case 12: return qsTr("Person")
        case 13: return qsTr("Ash")
        case 14: return qsTr("Glass")
        case 15: return qsTr("Lightning")
        case 16: return qsTr("Spark")
        case 17: return qsTr("Bones")
        case 18: return qsTr("Slime")
        case 19: return qsTr("Acid")
        case 20: return qsTr("Glue")
        case 21: return qsTr("Caramel")
        case 22: return qsTr("Alcohol")
        case 23: return qsTr("Gravel")
        case 24: return qsTr("Wet concrete")
        case 25: return qsTr("Concrete")
        case 26: return qsTr("Dried glue")
        case 98: return qsTr("Charged water")
        }
        return "—"
    }

    function count(value) {
        translator.language
        return value.toLocaleString(Qt.locale(), 'f', 0)
    }

    // The brush ring follows the theme accent too.
    Binding { target: backend; property: "ringColor"; value: theme.accent }

    Shortcut { sequence: "?"; context: Qt.ApplicationShortcut; onActivated: win.helpVisible = !win.helpVisible }
    Shortcut { sequence: "Esc"; context: Qt.ApplicationShortcut; enabled: win.helpVisible; onActivated: win.helpVisible = false }
    Shortcut { sequence: "Q"; context: Qt.ApplicationShortcut; onActivated: Qt.quit() }
    Shortcut { sequence: "Space"; context: Qt.ApplicationShortcut; onActivated: backend.togglePause() }
    Shortcut { sequence: "."; context: Qt.ApplicationShortcut; enabled: backend.paused; onActivated: backend.stepOnce() }
    Shortcut { sequences: ["[", "-"]; context: Qt.ApplicationShortcut; onActivated: backend.brush = backend.brush - 1 }
    Shortcut { sequences: ["]", "=", "+"]; context: Qt.ApplicationShortcut; onActivated: backend.brush = backend.brush + 1 }
    Shortcut { sequence: "Delete"; context: Qt.ApplicationShortcut; onActivated: backend.clear() }
    Shortcut { sequence: "N"; context: Qt.ApplicationShortcut; onActivated: backend.newScene() }
    Shortcut { sequence: "H"; context: Qt.ApplicationShortcut; onActivated: win.panelVisible = !win.panelVisible }
    Shortcut { sequences: [StandardKey.Undo]; context: Qt.ApplicationShortcut; onActivated: backend.undo() }
    Shortcut { sequences: [StandardKey.Redo, "Ctrl+Shift+Z"]; context: Qt.ApplicationShortcut; onActivated: backend.redo() }

    Instantiator {
        model: win.materials
        delegate: Shortcut {
            required property var modelData
            sequence: modelData.key
            context: Qt.ApplicationShortcut
            onActivated: backend.tool = modelData.material
        }
    }

    // Right-to-left languages mirror the window; the Translator sets the
    // application's layout direction.
    Item {
        anchors.fill: parent
        LayoutMirroring.enabled: Qt.application.layoutDirection === Qt.RightToLeft
        LayoutMirroring.childrenInherit: true

        RowLayout {
            anchors.fill: parent
            anchors.margins: 16
            spacing: 16

            ColumnLayout {
                Layout.fillWidth: true
                Layout.fillHeight: true
                spacing: 0

                Rectangle {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    color: "#060608"
                    topLeftRadius: theme.radius
                    topRightRadius: theme.radius
                    clip: true

                    SandView {
                        id: sandView
                        anchors.fill: parent
                        source: backend
                        // The grid itself is never mirrored.
                        LayoutMirroring.enabled: false
                    }

                    Rectangle {
                        visible: backend.paused
                        anchors.top: parent.top
                        anchors.right: parent.right
                        anchors.margins: 12
                        radius: Math.min(4, theme.radius)
                        color: theme.accent
                        implicitWidth: pausedLabel.implicitWidth + 16
                        implicitHeight: pausedLabel.implicitHeight + 8
                        Label {
                            id: pausedLabel
                            anchors.centerIn: parent
                            text: qsTr("Paused")
                            color: theme.accentForeground
                            font.weight: Font.DemiBold
                        }
                    }
                }

                // The HUD: what's under the cursor and how the people are doing.
                Rectangle {
                    Layout.fillWidth: true
                    implicitHeight: 36
                    color: win.panelColor
                    bottomLeftRadius: theme.radius
                    bottomRightRadius: theme.radius

                    RowLayout {
                        anchors.fill: parent
                        anchors.leftMargin: 12
                        anchors.rightMargin: 12
                        spacing: 18

                        HudValue { label: qsTr("Cursor"); value: win.cellName(backend.cursorMaterial) }
                        Item { Layout.fillWidth: true }
                        HudValue { label: qsTr("People"); value: win.count(backend.people) }
                        HudValue { label: qsTr("Armed"); value: win.count(backend.armed) }
                        HudValue { label: qsTr("Grains"); value: win.count(backend.grains) }
                        ToolButton {
                            text: "?"
                            focusPolicy: Qt.NoFocus
                            implicitWidth: 32
                            implicitHeight: 32
                            topInset: 0
                            bottomInset: 0
                            onClicked: win.helpVisible = !win.helpVisible
                            ToolTip.visible: hovered
                            ToolTip.text: qsTr("Shortcuts and reactions")
                        }
                    }
                }
            }

            // The side panel: materials, brush, and the simulation controls.
            Rectangle {
                visible: win.panelVisible
                Layout.preferredWidth: 280
                Layout.fillHeight: true
                color: win.panelColor
                radius: theme.radius

                Flickable {
                    id: panelFlick
                    anchors.fill: parent
                    anchors.margins: 12
                    contentHeight: panel.implicitHeight
                    clip: true
                    boundsBehavior: Flickable.StopAtBounds
                    ScrollBar.vertical: ScrollBar { policy: panelFlick.contentHeight > panelFlick.height ? ScrollBar.AsNeeded : ScrollBar.AlwaysOff }

                    ColumnLayout {
                        id: panel
                        width: panelFlick.width
                        spacing: 14

                        PanelSection {
                            title: qsTr("Materials")
                            Layout.fillWidth: true

                            Repeater {
                                model: win.groups
                                delegate: ColumnLayout {
                                    id: groupColumn
                                    required property string modelData
                                    Layout.fillWidth: true
                                    spacing: 4

                                    Label {
                                        text: win.groupName(groupColumn.modelData)
                                        color: win.dimColor
                                        font.pixelSize: 12
                                    }
                                    GridLayout {
                                        Layout.fillWidth: true
                                        columns: 2
                                        columnSpacing: 6
                                        rowSpacing: 4
                                        Repeater {
                                            model: win.materials.filter(m => m.group === groupColumn.modelData)
                                            delegate: MaterialButton {
                                                required property var modelData
                                                Layout.fillWidth: true
                                                Layout.preferredWidth: 1
                                                material: modelData.material
                                                label: win.toolName(modelData.material)
                                                key: modelData.key
                                                selected: backend.tool === modelData.material
                                                onPicked: backend.tool = modelData.material
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // The brush sits on one line with its heading to leave room
                        // for the palette.
                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 4
                            Label {
                                text: qsTr("Brush")
                                color: win.dimColor
                                font.pixelSize: 11
                                font.letterSpacing: 1.5
                                font.weight: Font.DemiBold
                                font.capitalization: Font.AllUppercase
                                Layout.fillWidth: true
                            }
                            Label {
                                text: "[ ]"
                                color: win.dimColor
                                font.pixelSize: 12
                                Layout.rightMargin: 4
                            }
                            ToolButton {
                                text: "−"
                                focusPolicy: Qt.NoFocus
                                enabled: backend.brush > 1
                                implicitWidth: 36
                                implicitHeight: 36
                                onClicked: backend.brush = backend.brush - 1
                                ToolTip.visible: hovered
                                ToolTip.text: qsTr("Smaller brush")
                            }
                            Label {
                                text: win.count(backend.brush)
                                color: theme.accent
                                font.pixelSize: 18
                                font.weight: Font.DemiBold
                                horizontalAlignment: Text.AlignHCenter
                                Layout.preferredWidth: 26
                            }
                            ToolButton {
                                text: "+"
                                focusPolicy: Qt.NoFocus
                                enabled: backend.brush < 12
                                implicitWidth: 36
                                implicitHeight: 36
                                onClicked: backend.brush = backend.brush + 1
                                ToolTip.visible: hovered
                                ToolTip.text: qsTr("Bigger brush")
                            }
                        }

                        PanelSection {
                            title: qsTr("Simulation")
                            Layout.fillWidth: true

                            GridLayout {
                                columns: 2
                                columnSpacing: 6
                                rowSpacing: 6
                                Layout.fillWidth: true
                                PanelButton {
                                    Layout.fillWidth: true
                                    Layout.preferredWidth: 1
                                    text: backend.paused ? qsTr("Play") : qsTr("Pause")
                                    // Lit in the accent while paused, so the way back is obvious.
                                    lit: backend.paused
                                    onClicked: backend.togglePause()
                                }
                                PanelButton {
                                    Layout.fillWidth: true
                                    Layout.preferredWidth: 1
                                    text: qsTr("Step")
                                    enabled: backend.paused
                                    onClicked: backend.stepOnce()
                                }
                                PanelButton {
                                    Layout.fillWidth: true
                                    Layout.preferredWidth: 1
                                    text: qsTr("Clear")
                                    onClicked: backend.clear()
                                }
                                PanelButton {
                                    Layout.fillWidth: true
                                    Layout.preferredWidth: 1
                                    text: qsTr("New scene")
                                    onClicked: backend.newScene()
                                }
                            }
                        }

                    }
                }
            }
        }

        HelpOverlay {
            anchors.fill: parent
            visible: win.helpVisible
            onClosed: win.helpVisible = false
        }
    }

    component HudValue: RowLayout {
        property string label
        property string value
        spacing: 6
        Label { text: parent.label; color: win.dimColor; font.pixelSize: 13; font.capitalization: Font.AllUppercase; font.letterSpacing: 1 }
        Label { text: parent.value; color: win.inkColor; font.pixelSize: 14; font.weight: Font.DemiBold; font.features: { "tnum": 1 } }
    }
}
