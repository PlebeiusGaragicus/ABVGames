import QtCore
import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

ApplicationWindow {
    id: win
    width: 1280
    height: 800
    minimumWidth: 860
    minimumHeight: 560
    visible: true
    title: "Hat Trick Chess"
    color: "#15171d"

    Material.theme: Material.Dark
    Material.accent: theme.accent
    Material.roundedScale: theme.radius

    property bool helpVisible: false
    property bool panelVisible: true
    property bool autoTurn: true
    property bool soundOn: true
    // "", "over", "promo", "quit" or "new".
    property string dialog: ""
    property int promoFrom: -1
    property int promoTo: -1

    readonly property color panelColor: Qt.rgba(0.086, 0.098, 0.125, 0.92)
    readonly property color lineColor: "#343a48"
    readonly property color inkColor: "#f3efe4"
    readonly property color dimColor: "#9ba2b1"

    Settings {
        property alias panelVisible: win.panelVisible
        property alias autoTurn: win.autoTurn
        property alias soundOn: win.soundOn
        property alias depth: depthSetting.value
    }
    QtObject { id: depthSetting; property int value: 2 }
    Component.onCompleted: backend.depth = depthSetting.value
    Binding { target: sound; property: "enabled"; value: win.soundOn }

    // ----- words -----

    function sideName(c) {
        translator.language
        return c === "w" ? qsTr("White") : qsTr("Black")
    }
    function pieceName(t) {
        translator.language
        switch (t) {
        case "k": return qsTr("King")
        case "q": return qsTr("Queen")
        case "r": return qsTr("Rook")
        case "b": return qsTr("Bishop")
        case "n": return qsTr("Knight")
        case "p": return qsTr("Pawn")
        }
        return ""
    }
    // The piece as a common noun inside a sentence ("the knight").
    function pieceNoun(t) {
        translator.language
        switch (t) {
        case "k": return qsTr("king")
        case "q": return qsTr("queen")
        case "r": return qsTr("rook")
        case "b": return qsTr("bishop")
        case "n": return qsTr("knight")
        case "p": return qsTr("pawn")
        }
        return ""
    }
    function hatName(t) {
        translator.language
        switch (t) {
        case "k": return qsTr("Crown")
        case "q": return qsTr("Viking helmet")
        case "r": return qsTr("Traffic cone")
        case "b": return qsTr("Wizard hat")
        case "n": return qsTr("Cowboy hat")
        case "p": return qsTr("Propeller beanie")
        }
        return ""
    }
    function weaponName(t) {
        translator.language
        switch (t) {
        case "k": return qsTr("Golden shotgun")
        case "q": return qsTr("RPG")
        case "r": return qsTr("Tripod machine gun")
        case "b": return qsTr("AK-47")
        case "n": return qsTr("Sword")
        case "p": return qsTr("Pistol")
        }
        return ""
    }
    // ♟ and friends have emoji forms; U+FE0E asks for the plain text glyph.
    function pieceGlyphs(text) {
        return text ? Array.from(text).map(c => c + "\uFE0E").join("") : "—"
    }
    function squareName(sq) { return "abcdefgh"[sq & 7] + ((sq >> 3) + 1) }

    function overTitle() {
        translator.language
        switch (backend.overKind) {
        case "checkmate": return qsTr("Checkmate")
        case "stalemate": return qsTr("Stalemate")
        }
        return qsTr("Draw")
    }
    function overText() {
        translator.language
        switch (backend.overKind) {
        case "checkmate":
            return backend.winner === "w" ? qsTr("White wins. The black king is scrap metal.")
                                          : qsTr("Black wins. The white king is scrap metal.")
        case "stalemate":
            return backend.turn === "w" ? qsTr("White has no legal move but is not in check. The game is a draw.")
                                        : qsTr("Black has no legal move but is not in check. The game is a draw.")
        case "fifty": return qsTr("Fifty moves passed with no capture or pawn move.")
        case "repetition": return qsTr("The same position came up three times.")
        case "material": return qsTr("Neither side has enough firepower left to checkmate.")
        }
        return ""
    }
    function turnText() {
        translator.language
        if (backend.over) return overTitle()
        if (backend.thinking)
            return backend.turn === "w" ? qsTr("White is aiming…") : qsTr("Black is aiming…")
        return backend.turn === "w" ? qsTr("White to move") : qsTr("Black to move")
    }

    // ----- actions -----

    function newGame() {
        dialog = ""
        backend.newGame()
        scene.aimCamera("w")
    }
    function askNewGame() {
        if (backend.inProgress) dialog = "new"
        else newGame()
    }
    function askQuit() {
        if (dialog === "quit" || !backend.inProgress) Qt.quit()
        else dialog = "quit"
    }
    function undo() {
        if (!backend.canUndo) return
        if (dialog === "over") dialog = ""
        backend.undo()
        if (autoTurn && backend.mode === "2p") scene.aimCamera(backend.turn)
    }
    function setMode(m) {
        backend.mode = m
        if (m === "ai") scene.aimCamera("w")
        else if (autoTurn) scene.aimCamera(backend.turn)
    }
    function promote(t) {
        if (dialog !== "promo") return
        dialog = ""
        backend.play(promoFrom, promoTo, t)
    }
    function cancelAction() {
        if (helpVisible) helpVisible = false
        else if (dialog === "over") dialog = ""
        else if (dialog !== "") dialog = ""
        else scene.deselect()
    }

    property string toastText: ""
    function toast(text) {
        toastText = text
        toastTimer.restart()
    }
    Timer { id: toastTimer; interval: 2800 }

    Connections {
        target: backend
        function onMoveStarted(m) {
            if (m.victimType !== "")
                win.toast(qsTr("%1 %2 (%3) scraps the %4 on %5.")
                          .arg(win.sideName(m.moverColor)).arg(win.pieceNoun(m.moverType))
                          .arg(win.weaponName(m.moverType)).arg(win.pieceNoun(m.victimType))
                          .arg(win.squareName(m.capSq)))
            else if (m.castle !== "")
                win.toast(m.moverColor === "w" ? qsTr("White castles.") : qsTr("Black castles."))
        }
        function onPositionReset() {
            if (win.dialog === "over" || win.dialog === "promo") win.dialog = ""
        }
    }

    // ----- keys -----

    Shortcut { sequence: "?"; context: Qt.ApplicationShortcut; onActivated: win.helpVisible = !win.helpVisible }
    Shortcut { sequence: "Esc"; context: Qt.ApplicationShortcut; onActivated: win.cancelAction() }
    Shortcut { sequence: "Q"; context: Qt.ApplicationShortcut; onActivated: win.askQuit() }
    Shortcut { sequence: "H"; context: Qt.ApplicationShortcut; onActivated: win.panelVisible = !win.panelVisible }
    Shortcut { sequence: "N"; context: Qt.ApplicationShortcut; onActivated: win.dialog === "new" ? win.newGame() : win.askNewGame() }
    Shortcut { sequences: [StandardKey.Undo]; context: Qt.ApplicationShortcut; onActivated: win.undo() }
    Shortcut { sequence: "F"; context: Qt.ApplicationShortcut; onActivated: scene.flip() }
    Shortcut { sequences: ["S", "M"]; context: Qt.ApplicationShortcut; onActivated: win.soundOn = !win.soundOn }
    Shortcut {
        sequences: ["Return", "Enter"]
        context: Qt.ApplicationShortcut
        enabled: win.dialog === "quit" || win.dialog === "new" || win.dialog === "over"
        onActivated: win.dialog === "quit" ? Qt.quit() : win.newGame()
    }
    Repeater {
        model: ["q", "r", "b", "n"]
        Item {
            required property string modelData
            required property int index
            Shortcut {
                sequence: String(index + 1)
                context: Qt.ApplicationShortcut
                enabled: win.dialog === "promo"
                onActivated: win.promote(modelData)
            }
        }
    }

    // Right-to-left languages mirror the window; the Translator sets the
    // application's layout direction.
    Item {
        anchors.fill: parent
        LayoutMirroring.enabled: Qt.application.layoutDirection === Qt.RightToLeft
        LayoutMirroring.childrenInherit: true

        Scene {
            id: scene
            anchors.fill: parent
            autoTurn: win.autoTurn
            // The board is never mirrored.
            LayoutMirroring.enabled: false
            onPromotionNeeded: (from, to) => {
                win.promoFrom = from
                win.promoTo = to
                win.dialog = "promo"
            }
            onGameOverReady: win.dialog = "over"
        }

        // The top bar: title, whose turn it is, and the panel toggle.
        RowLayout {
            id: topBar
            anchors.top: parent.top
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.margins: 16
            spacing: 14

            Label {
                text: "Hat Trick Chess"
                color: theme.accent
                font.pixelSize: 28
                font.weight: Font.Black
                font.letterSpacing: 0.5
                style: Text.Raised
                styleColor: "#000000"
            }

            Rectangle {
                implicitHeight: 34
                implicitWidth: chipRow.implicitWidth + 22
                radius: Math.min(17, theme.radius * 4)
                color: win.panelColor
                border.color: win.lineColor
                border.width: 2

                RowLayout {
                    id: chipRow
                    anchors.centerIn: parent
                    spacing: 8
                    Rectangle {
                        implicitWidth: 14
                        implicitHeight: 14
                        radius: 7
                        color: backend.turn === "w" ? win.inkColor : "#23262d"
                        border.width: 2
                        border.color: backend.turn === "w" ? win.dimColor : "#ff4d3d"
                    }
                    Label {
                        text: win.turnText()
                        color: win.inkColor
                        font.pixelSize: 15
                        font.weight: Font.DemiBold
                    }
                    Rectangle {
                        visible: !backend.over && backend.inCheck
                        implicitWidth: checkLabel.implicitWidth + 14
                        implicitHeight: checkLabel.implicitHeight + 6
                        radius: Math.min(4, theme.radius)
                        color: "#ff4d3d"
                        Label {
                            id: checkLabel
                            anchors.centerIn: parent
                            text: qsTr("CHECK")
                            color: win.inkColor
                            font.pixelSize: 11
                            font.weight: Font.Black
                            font.letterSpacing: 1
                        }
                    }
                }
            }

            Item { Layout.fillWidth: true }

            PanelButton {
                text: win.panelVisible ? qsTr("Hide panel") : qsTr("Show panel")
                onClicked: win.panelVisible = !win.panelVisible
            }
            PanelButton {
                text: "?"
                implicitWidth: 34
                onClicked: win.helpVisible = !win.helpVisible
            }
        }

        // The side panel.
        Rectangle {
            id: panel
            visible: win.panelVisible
            anchors.top: topBar.bottom
            anchors.right: parent.right
            anchors.bottom: parent.bottom
            anchors.topMargin: 14
            anchors.rightMargin: 16
            anchors.bottomMargin: 14
            width: 300
            color: win.panelColor
            border.color: win.lineColor
            border.width: 2
            radius: theme.radius

            // The board under the panel doesn't take its clicks or wheel.
            MouseArea {
                anchors.fill: parent
                acceptedButtons: Qt.AllButtons
                onWheel: wheel => wheel.accepted = false
            }

            Flickable {
                id: panelFlick
                anchors.fill: parent
                anchors.margins: 14
                contentHeight: panelColumn.implicitHeight
                clip: true
                boundsBehavior: Flickable.StopAtBounds
                ScrollBar.vertical: ScrollBar { policy: panelFlick.contentHeight > panelFlick.height ? ScrollBar.AsNeeded : ScrollBar.AlwaysOff }

                ColumnLayout {
                    id: panelColumn
                    width: panelFlick.width
                    spacing: 16

                    PanelSection {
                        title: qsTr("Match")
                        Layout.fillWidth: true

                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 6
                            PanelButton {
                                Layout.fillWidth: true
                                Layout.preferredWidth: 1
                                text: qsTr("Two players")
                                lit: backend.mode === "2p"
                                onClicked: win.setMode("2p")
                            }
                            PanelButton {
                                Layout.fillWidth: true
                                Layout.preferredWidth: 1
                                text: qsTr("Vs computer")
                                lit: backend.mode === "ai"
                                onClicked: win.setMode("ai")
                            }
                        }
                        RowLayout {
                            visible: backend.mode === "ai"
                            Layout.fillWidth: true
                            spacing: 6
                            Label {
                                text: qsTr("Computer")
                                color: win.dimColor
                                font.pixelSize: 14
                            }
                            Repeater {
                                model: [{ depth: 1, name: "easy" }, { depth: 2, name: "normal" }, { depth: 4, name: "hard" }]
                                PanelButton {
                                    required property var modelData
                                    Layout.fillWidth: true
                                    Layout.preferredWidth: 1
                                    implicitHeight: 30
                                    text: {
                                        translator.language
                                        return modelData.name === "easy" ? qsTr("Easy") : modelData.name === "normal" ? qsTr("Normal") : qsTr("Hard")
                                    }
                                    lit: backend.depth === modelData.depth
                                    onClicked: {
                                        backend.depth = modelData.depth
                                        depthSetting.value = modelData.depth
                                    }
                                }
                            }
                        }
                        CheckBox {
                            Layout.fillWidth: true
                            Layout.topMargin: -6
                            Layout.bottomMargin: -14
                            text: qsTr("Turn the board for each player")
                            checked: win.autoTurn
                            focusPolicy: Qt.NoFocus
                            onToggled: {
                                win.autoTurn = checked
                                if (checked && backend.mode === "2p") scene.aimCamera(backend.turn)
                            }
                        }
                        CheckBox {
                            Layout.fillWidth: true
                            Layout.bottomMargin: -6
                            text: qsTr("Sound")
                            checked: win.soundOn
                            focusPolicy: Qt.NoFocus
                            onToggled: win.soundOn = checked
                        }
                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 6
                            PanelButton {
                                Layout.fillWidth: true
                                text: qsTr("New game")
                                onClicked: win.askNewGame()
                            }
                            PanelButton {
                                Layout.fillWidth: true
                                text: qsTr("Undo")
                                enabled: backend.canUndo
                                onClicked: win.undo()
                            }
                            PanelButton {
                                Layout.fillWidth: true
                                text: qsTr("Flip view")
                                onClicked: scene.flip()
                            }
                        }
                        Label {
                            visible: sound.error !== ""
                            Layout.fillWidth: true
                            wrapMode: Text.WordWrap
                            text: sound.error
                            color: "#ff4d3d"
                            font.pixelSize: 13
                        }
                    }

                    PanelSection {
                        title: qsTr("Read the hats")
                        Layout.fillWidth: true

                        Repeater {
                            model: ["k", "q", "r", "b", "n", "p"]
                            RowLayout {
                                required property string modelData
                                Layout.fillWidth: true
                                spacing: 10
                                Image {
                                    source: "qrc:/hats/" + modelData + ".svg"
                                    sourceSize: Qt.size(30, 30)
                                    Layout.preferredWidth: 30
                                    Layout.preferredHeight: 30
                                }
                                ColumnLayout {
                                    Layout.fillWidth: true
                                    spacing: 0
                                    Label {
                                        text: win.pieceName(modelData)
                                        color: win.inkColor
                                        font.pixelSize: 14
                                        font.weight: Font.DemiBold
                                    }
                                    Label {
                                        Layout.fillWidth: true
                                        text: win.hatName(modelData) + " · " + win.weaponName(modelData)
                                        color: win.dimColor
                                        font.pixelSize: 13
                                        elide: Text.ElideRight
                                    }
                                }
                            }
                        }
                    }

                    PanelSection {
                        title: qsTr("Moves")
                        Layout.fillWidth: true

                        Label {
                            visible: backend.moves.length === 0
                            text: qsTr("No moves yet. White starts.")
                            color: win.dimColor
                            font.pixelSize: 14
                        }
                        ListView {
                            id: moveList
                            visible: backend.moves.length > 0
                            Layout.fillWidth: true
                            Layout.preferredHeight: Math.min(contentHeight, 190)
                            clip: true
                            boundsBehavior: Flickable.StopAtBounds
                            model: Math.ceil(backend.moves.length / 2)
                            onCountChanged: Qt.callLater(positionViewAtEnd)
                            ScrollBar.vertical: ScrollBar { policy: moveList.contentHeight > moveList.height ? ScrollBar.AsNeeded : ScrollBar.AlwaysOff }
                            delegate: RowLayout {
                                required property int index
                                width: moveList.width
                                spacing: 6
                                Label {
                                    Layout.preferredWidth: 36
                                    text: (index + 1).toLocaleString(Qt.locale(), 'f', 0) + "."
                                    color: win.dimColor
                                    font.pixelSize: 14
                                    font.features: { "tnum": 1 }
                                }
                                Label {
                                    Layout.fillWidth: true
                                    Layout.preferredWidth: 1
                                    text: backend.moves[index * 2] ?? ""
                                    color: win.inkColor
                                    font.pixelSize: 14
                                }
                                Label {
                                    Layout.fillWidth: true
                                    Layout.preferredWidth: 1
                                    text: backend.moves[index * 2 + 1] ?? ""
                                    color: win.inkColor
                                    font.pixelSize: 14
                                }
                            }
                        }
                    }

                    PanelSection {
                        title: qsTr("Scrapped")
                        Layout.fillWidth: true

                        Label {
                            text: qsTr("Taken by White")
                            color: win.dimColor
                            font.pixelSize: 13
                        }
                        Label {
                            Layout.topMargin: -6
                            Layout.fillWidth: true
                            wrapMode: Text.WrapAnywhere
                            text: win.pieceGlyphs(backend.takenByWhite)
                            color: win.inkColor
                            font.pixelSize: 20
                        }
                        Label {
                            text: qsTr("Taken by Black")
                            color: win.dimColor
                            font.pixelSize: 13
                        }
                        Label {
                            Layout.topMargin: -6
                            Layout.fillWidth: true
                            wrapMode: Text.WrapAnywhere
                            text: win.pieceGlyphs(backend.takenByBlack)
                            color: win.inkColor
                            font.pixelSize: 20
                        }
                    }

                    Label {
                        Layout.fillWidth: true
                        wrapMode: Text.WordWrap
                        text: qsTr("Click a robot, then a green dot to move or a red ring to attack. Drag to orbit, scroll to zoom. Press ? for every shortcut.")
                        color: win.dimColor
                        font.pixelSize: 13
                    }
                }
            }
        }

        // Capture and castling news.
        Rectangle {
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.horizontalCenterOffset: win.panelVisible ? -(panel.width + 16) / 2 : 0
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 22
            width: Math.min(toastLabel.implicitWidth + 28, 520)
            height: toastLabel.implicitHeight + 16
            radius: Math.min(8, theme.radius)
            color: win.panelColor
            border.color: theme.accent
            border.width: 2
            opacity: toastTimer.running ? 1 : 0
            visible: opacity > 0
            Behavior on opacity { NumberAnimation { duration: 250 } }
            Label {
                id: toastLabel
                anchors.centerIn: parent
                width: Math.min(implicitWidth, 492)
                wrapMode: Text.WordWrap
                horizontalAlignment: Text.AlignHCenter
                text: win.toastText
                color: win.inkColor
                font.pixelSize: 15
                font.weight: Font.DemiBold
            }
        }

        GameDialog {
            anchors.fill: parent
            visible: win.dialog === "over"
            title: win.overTitle()
            text: win.overText()
            RowLayout {
                Layout.fillWidth: true
                spacing: 8
                PanelButton { Layout.fillWidth: true; text: qsTr("New game"); lit: true; onClicked: win.newGame() }
                PanelButton { Layout.fillWidth: true; text: qsTr("Look at the board"); onClicked: win.dialog = "" }
            }
        }

        GameDialog {
            anchors.fill: parent
            visible: win.dialog === "promo"
            title: qsTr("Promote your pawn")
            text: qsTr("Pick the hat and weapon it trades up to.")
            GridLayout {
                Layout.fillWidth: true
                columns: 2
                columnSpacing: 8
                rowSpacing: 8
                Repeater {
                    model: ["q", "r", "b", "n"]
                    Rectangle {
                        id: choice
                        required property string modelData
                        required property int index
                        Layout.fillWidth: true
                        Layout.preferredWidth: 1
                        implicitHeight: 54
                        radius: Math.min(4, theme.radius)
                        color: choiceHover.hovered ? "#26262c" : "#20242e"
                        border.color: choiceHover.hovered ? win.dimColor : win.lineColor
                        border.width: 2
                        RowLayout {
                            anchors.fill: parent
                            anchors.margins: 10
                            spacing: 8
                            Image {
                                source: "qrc:/hats/" + choice.modelData + ".svg"
                                sourceSize: Qt.size(26, 26)
                            }
                            ColumnLayout {
                                Layout.fillWidth: true
                                spacing: 0
                                Label { text: win.pieceName(choice.modelData); color: win.inkColor; font.weight: Font.DemiBold; font.pixelSize: 14 }
                                Label { Layout.fillWidth: true; elide: Text.ElideRight; text: win.weaponName(choice.modelData); color: win.dimColor; font.pixelSize: 12 }
                            }
                            Label { text: String(choice.index + 1); color: win.dimColor; font.family: "monospace"; font.pixelSize: 12 }
                        }
                        HoverHandler { id: choiceHover; cursorShape: Qt.PointingHandCursor }
                        TapHandler { onTapped: win.promote(choice.modelData) }
                    }
                }
            }
        }

        GameDialog {
            anchors.fill: parent
            visible: win.dialog === "quit" || win.dialog === "new"
            title: win.dialog === "quit" ? qsTr("Quit Hat Trick Chess?") : qsTr("Start a new game?")
            text: qsTr("The game in progress will be lost.")
            RowLayout {
                Layout.fillWidth: true
                spacing: 8
                PanelButton {
                    Layout.fillWidth: true
                    lit: true
                    text: win.dialog === "quit" ? qsTr("Quit") : qsTr("New game")
                    onClicked: win.dialog === "quit" ? Qt.quit() : win.newGame()
                }
                PanelButton { Layout.fillWidth: true; text: qsTr("Keep playing"); onClicked: win.dialog = "" }
            }
        }

        HelpOverlay {
            anchors.fill: parent
            visible: win.helpVisible
            onClosed: win.helpVisible = false
        }
    }
}
