import QtQuick
import QtQuick3D
import "util.js" as U

// One chess robot, built from primitives with the original's measurements
// (metres, three.js Euler angles in radians). The hat and weapon say which
// piece it is: King crown, cape and golden shotgun; Queen viking helmet and
// RPG; Rook traffic cone and tripod machine gun; Bishop wizard hat and AK-47;
// Knight cowboy hat and sword; Pawn propeller beanie and pistol.
Node {
    id: rob

    required property var kit
    property string type: "p"
    property string side: "w"
    property int sq: -1

    // Set by the scene's animations.
    property real yaw: 0
    property real pop: 1
    property bool walking: false
    property real walkPhase: 0
    property real hopTilt: 0
    property real jolt: 0
    property real kick: 0
    property real slashX: NaN
    property bool dead: false
    property int partsLeft: 0

    readonly property bool isRobot: true
    readonly property var team: side === "w" ? kit.white : kit.black
    readonly property string gunKind: ({ k: "shotgun", q: "rpg", r: "mg", b: "ak", n: "sword", p: "pistol" })[type]
    readonly property Node muzzle: weapon.item ? weapon.item.muzzle : sword.item ? sword.item.muzzle : null
    readonly property Node back: weapon.item && weapon.item.back ? weapon.item.back : null
    readonly property Node chestNode: chest

    // The arm poses each weapon is held with, [right, left].
    readonly property var pose: ({
        pistol: [U.v(-1.45, 0, -0.1), U.v(-0.15, 0, 0.1)],
        ak: [U.v(-1.15, 0, -0.35), U.v(-1.4, 0, 0.55)],
        shotgun: [U.v(-1.15, 0, -0.35), U.v(-1.4, 0, 0.55)],
        rpg: [U.v(-1.7, 0, -0.05), U.v(-1.55, 0, 0.6)],
        sword: [U.v(-0.9, 0, -0.1), U.v(-0.2, 0, 0.12)],
        mg: [U.v(-0.95, 0, -0.3), U.v(-0.95, 0, 0.3)]
    })[gunKind]
    readonly property real armRX: pose[0].x

    property real time: 0
    property real phase: Math.random() * 6
    property real bob: 0
    property real legSwing0: 0
    property real legSwing1: 0
    property real headYaw: 0
    property real propAngle: 0
    property real kickOffset: 0
    property real joltZ: 0

    rotation: U.yaw(yaw)
    scale: Qt.vector3d(pop, pop, pop)

    // Idle bobbing, walking legs, a turning head, the propeller, gun recoil
    // and hit jolts, as in the original's main loop.
    function tick(dt) {
        time += dt
        bob = walking ? Math.abs(Math.sin(walkPhase)) * 0.035 : Math.sin(time * 2 + phase) * 0.008
        const sw = walking ? Math.sin(walkPhase) * 0.6 : 0, a = Math.min(1, dt * 18)
        legSwing0 += (sw - legSwing0) * a
        legSwing1 += (-sw - legSwing1) * a
        headYaw = Math.sin(time * 0.6 + phase) * 0.28
        if (type === "p")
            propAngle += dt * (walking ? 28 : 7)
        kickOffset += (kick - kickOffset) * Math.min(1, dt * 30)
        kick *= Math.pow(0.001, dt)
        if (jolt > 0) {
            joltZ = (Math.random() - 0.5) * 0.25 * jolt
            jolt = Math.max(0, jolt - dt * 6)
            if (!jolt) joltZ = 0
        }
    }

    Node {
        id: body
        y: rob.bob
        rotation: U.eul(rob.hopTilt, 0, rob.joltZ)
        scale: {
            const s = ({ p: 0.82, n: 0.95, b: 0.95, r: 0.95, q: 1, k: 1.06 })[rob.type]
            return Qt.vector3d(s, s, s)
        }

        Node { id: chest; y: 0.62 }

        // Legs.
        Node {
            position: U.v(-0.1, 0.38, 0)
            rotation: U.eul(rob.legSwing0, 0, 0)
            Box { w: 0.11; h: 0.3; d: 0.12; y: -0.15; mat: rob.team.trim }
            Box { w: 0.14; h: 0.06; d: 0.2; position: U.v(0, -0.35, 0.03); mat: rob.team.dark }
        }
        Node {
            position: U.v(0.1, 0.38, 0)
            rotation: U.eul(rob.legSwing1, 0, 0)
            Box { w: 0.11; h: 0.3; d: 0.12; y: -0.15; mat: rob.team.trim }
            Box { w: 0.14; h: 0.06; d: 0.2; position: U.v(0, -0.35, 0.03); mat: rob.team.dark }
        }

        // Torso.
        Box { w: 0.3; h: 0.1; d: 0.2; y: 0.41; mat: rob.team.dark }
        Box { w: 0.38; h: 0.34; d: 0.25; y: 0.62; mat: rob.team.body }
        Box { w: 0.2; h: 0.07; d: 0.02; position: U.v(0, 0.69, 0.128); mat: rob.team.accent }
        Box { w: 0.06; h: 0.06; d: 0.02; position: U.v(-0.1, 0.55, 0.128); mat: rob.team.visor }
        Box { w: 0.42; h: 0.08; d: 0.27; y: 0.79; mat: rob.team.trim }

        // Arms: left, then right (which holds the sword).
        Node {
            position: U.v(-0.245, 0.75, 0)
            rotation: U.eul(rob.pose[1].x, rob.pose[1].y, rob.pose[1].z)
            Box { w: 0.09; h: 0.28; d: 0.09; y: -0.14; mat: rob.team.trim }
            Ball { r: 0.055; y: -0.3; mat: rob.team.dark }
        }
        Node {
            position: U.v(0.245, 0.75, 0)
            rotation: U.eul(isNaN(rob.slashX) ? rob.pose[0].x : rob.slashX, rob.pose[0].y, rob.pose[0].z)
            Box { w: 0.09; h: 0.28; d: 0.09; y: -0.14; mat: rob.team.trim }
            Ball { r: 0.055; y: -0.3; mat: rob.team.dark }
            Loader3D {
                id: sword
                active: rob.gunKind === "sword"
                sourceComponent: swordComponent
            }
        }

        // Head, with the hat on top.
        Node {
            y: 0.83
            rotation: U.yaw(rob.headYaw)
            Tube { rt: 0.05; rb: 0.06; h: 0.06; y: 0.01; mat: rob.team.dark }
            Box { w: 0.28; h: 0.22; d: 0.25; y: 0.14; mat: rob.team.body }
            Box { w: 0.23; h: 0.065; d: 0.02; position: U.v(0, 0.16, 0.128); mat: rob.team.visor }
            Box { w: 0.04; h: 0.08; d: 0.08; position: U.v(-0.155, 0.14, 0); mat: rob.team.trim }
            Box { w: 0.04; h: 0.08; d: 0.08; position: U.v(0.155, 0.14, 0); mat: rob.team.trim }
            Loader3D {
                y: 0.25
                sourceComponent: ({ p: beanie, r: trafficCone, n: cowboyHat, b: wizardHat, q: vikingHelmet, k: crown })[rob.type]
            }
        }

        Loader3D {
            active: rob.type === "k"
            sourceComponent: Box { w: 0.36; h: 0.5; d: 0.012; position: U.v(0, 0.53, -0.14); rot: U.v(0.12, 0, 0); mat: rob.kit.cape }
        }

        Loader3D {
            id: weapon
            sourceComponent: ({ pistol: pistol, ak: ak, shotgun: shotgun, rpg: rpg, mg: machineGun })[rob.gunKind] ?? null
        }
    }

    // ----- hats -----

    Component {
        id: beanie
        Node {
            Tube { kind: "dome"; rt: 0.15; seg: 18; y: -0.02; mat: rob.kit.red }
            Tube { rt: 0.153; rb: 0.153; h: 0.035; seg: 18; y: -0.005; mat: rob.kit.yellow }
            Tube { rt: 0.012; rb: 0.012; h: 0.08; y: 0.16; mat: rob.kit.gun }
            Node {
                y: 0.2
                rotation: U.yaw(rob.propAngle)
                Box { w: 0.36; h: 0.012; d: 0.055; rot: U.v(0, 0, 0.12); mat: rob.kit.blue }
                Ball { r: 0.025; mat: rob.kit.yellow }
            }
        }
    }

    Component {
        id: trafficCone
        Node {
            Box { w: 0.3; h: 0.03; d: 0.3; y: 0.015; mat: rob.kit.orange }
            Tube { rt: 0; rb: 0.13; h: 0.42; seg: 16; y: 0.24; mat: rob.kit.orange }
            Tube { rt: 0.08; rb: 0.094; h: 0.06; seg: 16; y: 0.17; mat: rob.kit.whitePaint }
            Tube { rt: 0.042; rb: 0.056; h: 0.05; seg: 16; y: 0.29; mat: rob.kit.whitePaint }
        }
    }

    Component {
        id: cowboyHat
        Node {
            rotation: U.eul(-0.08, 0, 0.12)
            Tube { rt: 0.3; rb: 0.3; h: 0.022; seg: 24; mat: rob.kit.brown }
            Tube { rt: 0.12; rb: 0.15; h: 0.15; seg: 18; y: 0.085; mat: rob.kit.brown }
            Tube { rt: 0.152; rb: 0.152; h: 0.035; seg: 18; y: 0.03; mat: rob.kit.brownD }
            Box { w: 0.2; h: 0.03; d: 0.06; y: 0.16; mat: rob.kit.brown }
        }
    }

    Component {
        id: wizardHat
        Node {
            rotation: U.eul(0, 0, -0.12)
            Tube { rt: 0.23; rb: 0.23; h: 0.016; seg: 24; mat: rob.kit.purpleD }
            Tube { rt: 0; rb: 0.14; h: 0.52; seg: 16; y: 0.27; mat: rob.kit.purple }
            Repeater3D {
                model: [U.v(0.09, 0.12, 0.06), U.v(-0.05, 0.25, 0.08), U.v(0.03, 0.38, -0.03), U.v(-0.08, 0.15, -0.07)]
                Tube { required property var modelData; kind: "octahedron"; rt: 0.03; position: modelData; mat: rob.kit.star }
            }
        }
    }

    Component {
        id: vikingHelmet
        Node {
            Tube { kind: "dome"; rt: 0.16; seg: 18; y: -0.03; mat: rob.kit.iron }
            Tube { rt: 0.163; rb: 0.163; h: 0.045; seg: 18; y: -0.01; mat: rob.kit.bronze }
            Box { w: 0.03; h: 0.12; d: 0.02; position: U.v(0, -0.05, 0.16); mat: rob.kit.bronze }
            Repeater3D {
                model: [-1, 1]
                Node {
                    required property int modelData
                    position: U.v(modelData * 0.15, 0.06, 0)
                    rotation: U.eul(0, 0, -modelData * 0.9)
                    Tube { rt: 0; rb: 0.045; h: 0.26; seg: 12; y: 0.13; mat: rob.kit.horn }
                }
            }
        }
    }

    Component {
        id: crown
        Node {
            Tube { rt: 0.15; rb: 0.14; h: 0.09; seg: 20; open: true; y: 0.04; mat: rob.kit.gold }
            Repeater3D {
                model: 6
                Node {
                    required property int index
                    readonly property real a: index / 6 * Math.PI * 2
                    Tube { rt: 0; rb: 0.032; h: 0.09; seg: 8; position: U.v(Math.sin(parent.a) * 0.14, 0.13, Math.cos(parent.a) * 0.14); mat: rob.kit.gold }
                    Ball { r: 0.018; position: U.v(Math.sin(parent.a) * 0.147, 0.04, Math.cos(parent.a) * 0.147); mat: index % 2 ? rob.kit.ruby : rob.kit.gold }
                }
            }
            Ball { r: 0.035; position: U.v(0, 0.04, 0.15); mat: rob.kit.ruby }
        }
    }

    // ----- weapons -----

    Component {
        id: pistol
        Node {
            readonly property Node muzzle: m
            position: U.v(0.22, 0.71, 0.35 - rob.kickOffset)
            Box { w: 0.045; h: 0.055; d: 0.17; mat: rob.kit.gun }
            Box { w: 0.04; h: 0.1; d: 0.05; position: U.v(0, -0.06, -0.05); rot: U.v(0.25, 0, 0); mat: rob.kit.gun }
            Node { id: m; position: U.v(0, 0.01, 0.1) }
        }
    }

    Component {
        id: ak
        Node {
            readonly property Node muzzle: m
            position: U.v(0.07, 0.62, 0.27 - rob.kickOffset)
            Box { w: 0.06; h: 0.08; d: 0.3; mat: rob.kit.gun }
            Tube { rt: 0.012; rb: 0.012; h: 0.24; seg: 8; position: U.v(0, 0.015, 0.26); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.gun }
            Box { w: 0.065; h: 0.06; d: 0.15; position: U.v(0, -0.005, 0.18); mat: rob.kit.wood }
            Box { w: 0.045; h: 0.08; d: 0.22; position: U.v(0, -0.03, -0.24); rot: U.v(0.12, 0, 0); mat: rob.kit.wood }
            Box { w: 0.045; h: 0.16; d: 0.06; position: U.v(0, -0.1, 0.06); rot: U.v(0.4, 0, 0); mat: rob.kit.gun }
            Box { w: 0.012; h: 0.04; d: 0.012; position: U.v(0, 0.05, 0.36); mat: rob.kit.gun }
            Node { id: m; position: U.v(0, 0.015, 0.39) }
        }
    }

    Component {
        id: shotgun
        Node {
            readonly property Node muzzle: m
            position: U.v(0.07, 0.62, 0.27 - rob.kickOffset)
            Tube { rt: 0.017; rb: 0.017; h: 0.4; seg: 10; position: U.v(-0.018, 0.01, 0.2); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.gold }
            Tube { rt: 0.017; rb: 0.017; h: 0.4; seg: 10; position: U.v(0.018, 0.01, 0.2); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.gold }
            Box { w: 0.07; h: 0.07; d: 0.13; position: U.v(0, 0, -0.03); mat: rob.kit.gold }
            Box { w: 0.055; h: 0.08; d: 0.24; position: U.v(0, -0.035, -0.2); rot: U.v(0.15, 0, 0); mat: rob.kit.wood }
            Box { w: 0.07; h: 0.035; d: 0.14; position: U.v(0, -0.03, 0.14); mat: rob.kit.wood }
            Node { id: m; position: U.v(0, 0.01, 0.41) }
        }
    }

    Component {
        id: rpg
        Node {
            readonly property Node muzzle: m
            readonly property Node back: b
            position: U.v(0.2, 0.87, 0.05 - rob.kickOffset)
            Tube { rt: 0.045; rb: 0.045; h: 0.72; seg: 14; rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.olive }
            Tube { rt: 0.06; rb: 0.045; h: 0.08; seg: 14; position: U.v(0, 0, 0.38); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.oliveL }
            Tube { rt: 0; rb: 0.06; h: 0.18; seg: 14; position: U.v(0, 0, 0.51); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.oliveL }
            Tube { rt: 0.055; rb: 0.045; h: 0.06; seg: 14; position: U.v(0, 0, -0.38); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.gun }
            Box { w: 0.03; h: 0.09; d: 0.04; position: U.v(0, -0.07, 0.12); mat: rob.kit.gun }
            Box { w: 0.02; h: 0.05; d: 0.06; position: U.v(-0.05, 0.05, 0.06); mat: rob.kit.gun }
            Node { id: m; position: U.v(0, 0, 0.6) }
            Node { id: b; position: U.v(0, 0, -0.42) }
        }
    }

    Component {
        id: swordComponent
        Node {
            readonly property Node muzzle: m
            y: -0.3
            Box { w: 0.035; h: 0.012; d: 0.52; position: U.v(0, 0, 0.32); mat: rob.kit.steel }
            Tube { rt: 0; rb: 0.018; h: 0.06; seg: 4; position: U.v(0, 0, 0.61); rot: U.v(Math.PI / 2, Math.PI / 4, 0); mat: rob.kit.steel }
            Box { w: 0.17; h: 0.03; d: 0.03; position: U.v(0, 0, 0.05); mat: rob.kit.gold }
            Tube { rt: 0.018; rb: 0.018; h: 0.11; seg: 8; position: U.v(0, 0, -0.02); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.brownD }
            Ball { r: 0.026; position: U.v(0, 0, -0.085); mat: rob.kit.gold }
            Node { id: m; position: U.v(0, 0, 0.5) }
        }
    }

    Component {
        id: machineGun
        Node {
            readonly property Node muzzle: gunNode.muzzle
            // The tripod stands on the board, so it doesn't recoil.
            Repeater3D {
                model: [U.v(0, 0, 0.82), U.v(0.25, 0, 0.2), U.v(-0.25, 0, 0.2)]
                Tube {
                    required property var modelData
                    readonly property vector3d pivot: U.v(0, 0.5, 0.4)
                    readonly property vector3d dir: modelData.minus(pivot)
                    rt: 0.013; rb: 0.013; h: dir.length(); seg: 8
                    position: pivot.plus(dir.times(0.5))
                    rotation: U.fromTo(U.v(0, 1, 0), dir.normalized())
                    mat: rob.kit.gun
                }
            }
            Node {
                id: gunNode
                readonly property Node muzzle: m
                position: U.v(0, 0.56, 0.4 - rob.kickOffset)
                Box { w: 0.09; h: 0.11; d: 0.3; mat: rob.kit.gun }
                Tube { rt: 0.032; rb: 0.032; h: 0.3; seg: 12; position: U.v(0, 0.01, 0.3); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.gun }
                Tube { rt: 0.015; rb: 0.015; h: 0.22; seg: 8; position: U.v(0, 0.01, 0.55); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.gun }
                Tube { rt: 0.024; rb: 0.024; h: 0.04; seg: 8; position: U.v(0, 0.01, 0.66); rot: U.v(Math.PI / 2, 0, 0); mat: rob.kit.gun }
                Box { w: 0.11; h: 0.09; d: 0.13; position: U.v(0.11, -0.02, 0.02); mat: rob.kit.olive }
                Box { w: 0.1; h: 0.025; d: 0.025; position: U.v(0, 0, -0.17); mat: rob.kit.gun }
                Repeater3D {
                    model: 4
                    Box { required property int index; w: 0.012; h: 0.03; d: 0.012; position: U.v(0.06 - index * 0.01, -0.06 - index * 0.025, 0.04); mat: rob.kit.bronze }
                }
                Node { id: m; position: U.v(0, 0.01, 0.69) }
            }
        }
    }
}
