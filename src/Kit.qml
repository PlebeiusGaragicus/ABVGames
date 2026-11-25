import QtQuick
import QtQuick3D

// Every material in the scene, made once and shared, with the original's
// colours. The metals are less metallic than in three.js: without an
// environment map, Qt Quick 3D renders very metallic surfaces almost black,
// where three.js r128 still showed the crown as gold.
Node {
    // three.js r128 had no colour management: it took hex colours as linear
    // values and encoded the result for the screen, so everything came out
    // lighter than the hex suggests. Qt Quick 3D decodes sRGB colours first;
    // encoding them once here gives the original's look.
    function lin(hex) {
        const c = Qt.color(hex)
        const e = v => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
        return Qt.rgba(e(c.r), e(c.g), e(c.b), 1)
    }

    component Paint: PrincipledMaterial {
        roughness: 0.55
        metalness: 0.15
    }

    // Board and field.
    property Material tileLight: Paint { baseColor: lin("#d9ccae"); roughness: 0.8 }
    property Material tileDark: Paint { baseColor: lin("#56653f"); roughness: 0.8 }
    property Material frame: Paint { baseColor: lin("#272b34"); metalness: 0.5; roughness: 0.45 }
    property Material hazard: Paint { baseColor: lin("#ffb627"); metalness: 0.3; roughness: 0.5 }
    property Material ground: Paint { baseColor: lin("#1c1f27"); roughness: 1; metalness: 0 }
    property Material gridLine: PrincipledMaterial { baseColor: lin("#2a2e39"); lighting: PrincipledMaterial.NoLighting }
    property Material crateWood: Paint { baseColor: lin("#7a5a34"); roughness: 0.9 }
    property Material crateOlive: Paint { baseColor: lin("#4d5a33"); roughness: 0.8 }

    // The two teams: ivory with cyan visors, gunmetal with red visors.
    property var white: ({
        body: wBody, trim: wTrim, dark: wDark, accent: wAccent, visor: wVisor
    })
    property var black: ({
        body: bBody, trim: bTrim, dark: bDark, accent: bAccent, visor: bVisor
    })
    property Material wBody: Paint { baseColor: lin("#e9e6dc"); metalness: 0.3; roughness: 0.42 }
    property Material wTrim: Paint { baseColor: lin("#9ba2ae"); metalness: 0.45; roughness: 0.35 }
    property Material wDark: Paint { baseColor: lin("#575d69"); metalness: 0.5; roughness: 0.5 }
    property Material wAccent: Paint { baseColor: lin("#2f7dd6") }
    property Material wVisor: Paint { baseColor: lin("#38d7ff"); emissiveFactor: Qt.vector3d(0.29, 1.1, 1.3) }
    property Material bBody: Paint { baseColor: lin("#30333b"); metalness: 0.5; roughness: 0.4 }
    property Material bTrim: Paint { baseColor: lin("#5d6370"); metalness: 0.45; roughness: 0.35 }
    property Material bDark: Paint { baseColor: lin("#1b1d22"); metalness: 0.5; roughness: 0.5 }
    property Material bAccent: Paint { baseColor: lin("#c23a2b") }
    property Material bVisor: Paint { baseColor: lin("#ff3b30"); emissiveFactor: Qt.vector3d(1.3, 0.3, 0.25) }

    // Hats and weapons.
    property Material gun: Paint { baseColor: lin("#26282d"); metalness: 0.4; roughness: 0.4 }
    property Material wood: Paint { baseColor: lin("#8b5a2b"); roughness: 0.7 }
    property Material olive: Paint { baseColor: lin("#556b2f") }
    property Material oliveL: Paint { baseColor: lin("#6b7a3a") }
    property Material steel: Paint { baseColor: lin("#d5dde8"); metalness: 0.5; roughness: 0.25 }
    property Material gold: Paint { baseColor: lin("#ffc83d"); metalness: 0.45; roughness: 0.3 }
    property Material ruby: Paint { baseColor: lin("#e0183c"); emissiveFactor: Qt.vector3d(0.38, 0, 0.06) }
    property Material red: Paint { baseColor: lin("#e8423a") }
    property Material yellow: Paint { baseColor: lin("#ffd34d") }
    property Material blue: Paint { baseColor: lin("#2f7dd6") }
    property Material orange: Paint { baseColor: lin("#ff7a1a") }
    property Material whitePaint: Paint { baseColor: lin("#f6f4ee") }
    property Material purple: Paint { baseColor: lin("#6a4bc4") }
    property Material purpleD: Paint { baseColor: lin("#5a3db0") }
    property Material star: Paint { baseColor: lin("#ffd34d"); emissiveFactor: Qt.vector3d(0.54, 0.42, 0) }
    property Material brown: Paint { baseColor: lin("#a0692f") }
    property Material brownD: Paint { baseColor: lin("#3b2614") }
    property Material horn: Paint { baseColor: lin("#efe6cf") }
    property Material iron: Paint { baseColor: lin("#8d96a1"); metalness: 0.45; roughness: 0.35 }
    property Material bronze: Paint { baseColor: lin("#b07a3a"); metalness: 0.4; roughness: 0.4 }
    property Material cape: Paint { baseColor: lin("#b3122e"); roughness: 0.8; cullMode: Material.NoCulling }
}
