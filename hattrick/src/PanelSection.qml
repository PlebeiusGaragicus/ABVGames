import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

// A titled block of the side panel.
ColumnLayout {
    property alias title: heading.text
    default property alias content: body.data
    spacing: 8

    Label {
        id: heading
        color: "#8b8b96"
        font.pixelSize: 11
        font.letterSpacing: 1.5
        font.weight: Font.DemiBold
        font.capitalization: Font.AllUppercase
    }
    ColumnLayout {
        id: body
        Layout.fillWidth: true
        spacing: 8
    }
}
