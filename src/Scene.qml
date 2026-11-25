import QtQuick
import QtQuick3D
import Hattrick
import "util.js" as U
import "scene.js" as S

// The 3D board: camera, lights, robots and effects, plus picking and the
// orbit controls. Moves come from the backend; the scene animates each one
// and reports back when the robots are done.
Item {
    id: scene
    objectName: "scene"

    property bool autoTurn: true
    // The harness stops the clock and steps it by hand.
    property bool clockRunning: true
    property real shake: 0
    property real time: 0

    // Selection and the squares it can go to.
    property int selected: -1
    property var targets: []

    signal promotionNeeded(int from, int to)
    signal gameOverReady()

    // Orbit camera, as three.js's OrbitControls: theta around the up axis
    // (0 looks from White's side), phi down from straight above.
    readonly property vector3d target: U.v(0, 0, 0.3)
    property real theta: 0
    property real phi: 0.77
    property real dist: 14
    property real thetaGoal: 0
    property real phiGoal: 0.77
    property real distGoal: 14
    property real aimTheta: NaN
    readonly property real minPhi: 0.15
    readonly property real maxPhi: 1.32

    function startDistance() {
        const aspect = width / Math.max(1, height)
        return aspect < 0.8 ? 17 : aspect < 1.2 ? 14 : 12.5
    }

    function resetCamera() {
        const d = startDistance()
        const off = U.v(0, d * 0.72, d * 0.7).minus(target)
        dist = distGoal = off.length()
        phi = phiGoal = Math.acos(off.y / off.length())
        theta = thetaGoal = 0
        aimTheta = NaN
    }

    function aimCamera(side) { aimTheta = side === "w" ? 0 : Math.PI }
    function flip() { aimTheta = theta + Math.PI }

    function rebuild() {
        selected = -1
        targets = []
        S.rebuild(backend.pieces())
    }

    function deselect() {
        selected = -1
        targets = []
    }

    function select(sq) {
        selected = sq
        targets = backend.targets(sq)
    }

    function clickSquare(sq) {
        if (!backend.humanTurn || S.busy())
            return
        if (selected >= 0) {
            for (const t of targets) {
                if (t.to !== sq) continue
                if (backend.needsPromotion(selected, sq)) promotionNeeded(selected, sq)
                else backend.play(selected, sq)
                return
            }
        }
        const p = backend.pieceAt(sq)
        if (p.color === backend.turn && sq !== selected) select(sq)
        else deselect()
    }

    // The square under a point of the view: a robot wins over the tile
    // behind it.
    function squareAt(x, y) {
        const hits = view.pickAll(x, y)
        let tile = -1
        for (const h of hits) {
            let o = h.objectHit
            while (o && !o.isRobot && o.tileSq === undefined) o = o.parent
            if (!o) continue
            if (o.isRobot && !o.dead) return o.sq
            if (o.tileSq !== undefined && tile < 0) tile = o.tileSq
        }
        return tile
    }

    function canPoint(sq) {
        if (!backend.humanTurn || S.busy() || sq < 0) return false
        const p = backend.pieceAt(sq)
        if (p.color === backend.turn) return true
        return selected >= 0 && targets.some(function (t) { return t.to === sq })
    }

    // One frame of everything: animations, effects, robots, lights, camera.
    function step(dt) {
        time += dt
        S.runTasks(dt)
        S.updateFx(dt)
        S.tickRobots(dt)
        flashLight.brightness *= Math.pow(0.0005, dt)

        if (!isNaN(aimTheta)) {
            const d = U.wrap(aimTheta - theta)
            if (Math.abs(d) < 0.004) aimTheta = NaN
            else theta += d * Math.min(1, dt * 3.2)
            thetaGoal = theta
        } else {
            theta += (thetaGoal - theta) * Math.min(1, dt * 12)
        }
        phi += (phiGoal - phi) * Math.min(1, dt * 12)
        dist += (distGoal - dist) * Math.min(1, dt * 12)

        let shakeOff = U.v(0, 0, 0)
        if (shake > 0.002) {
            shakeOff = U.v((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)
            shake *= Math.pow(0.004, dt)
        } else {
            shake = 0
        }
        const off = U.v(Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta)).times(dist)
        camera.position = target.plus(off).plus(shakeOff).times(100)
        camera.rotation = U.mul(U.yaw(theta), U.axis(1, 0, 0, -(Math.PI / 2 - phi)))
    }

    // What the scene holds right now, for the screenshot harness.
    function stats() {
        return { fx: S.fx.length, tasks: S.cos.length, robots: S.robots.length,
                 corpses: S.corpses.length, fxNodes: fxRoot.children.length,
                 fxVisible: fxRoot.children.filter(c => c.visible).length }
    }

    // The starting distance depends on the view's shape, so the camera is
    // placed once the scene has a size.
    property bool placed: false
    function placeOnce() {
        if (placed || width <= 0 || height <= 0) return
        placed = true
        resetCamera()
    }
    onWidthChanged: placeOnce()
    onHeightChanged: placeOnce()

    Connections {
        target: backend
        function onPositionReset() {
            scene.rebuild()
        }
        function onMoveStarted(m) {
            scene.deselect()
            S.spawn((function* () {
                yield* S.animateMove(m)
                backend.finishAnimation()
                if (scene.autoTurn && backend.mode === "2p" && !backend.over)
                    scene.aimCamera(backend.turn)
            })())
        }
        function onGameEnded(mate, kingSq) {
            S.spawn((function* () {
                if (mate) yield* S.mate(kingSq)
                scene.gameOverReady()
            })())
        }
    }

    Component.onCompleted: {
        placeOnce()
        rebuild()
        step(0)
    }

    FrameAnimation {
        running: scene.clockRunning
        onTriggered: scene.step(Math.min(0.05, frameTime))
    }

    View3D {
        id: view
        anchors.fill: parent
        camera: camera

        environment: SceneEnvironment {
            backgroundMode: SceneEnvironment.Color
            clearColor: "#15171d"
            antialiasingMode: SceneEnvironment.MSAA
            antialiasingQuality: SceneEnvironment.High
            fog: Fog {
                enabled: true
                color: "#15171d"
                depthEnabled: true
                depthNear: 2000
                depthFar: 4200
            }
        }

        PerspectiveCamera {
            id: camera
            fieldOfView: 42
            clipNear: 10
            clipFar: 10000
        }

        // The sun casts the soft shadows. Light colours go through U.lin for
        // the same reason as the materials' (see Kit.qml).
        DirectionalLight {
            rotation: U.fromTo(U.v(0, 0, -1), U.v(-5, -13, -7).normalized())
            color: U.lin("#fff1d6")
            brightness: 1.15
            castsShadow: true
            shadowMapQuality: Light.ShadowMapQualityVeryHigh
            softShadowQuality: Light.PCF16
            pcfFactor: 4
            shadowFactor: 70
            shadowBias: 8
            shadowMapFar: 4000
            csmNumSplits: 1
        }
        // three.js's hemisphere light: an even ambient term for the sides,
        // plus a little more sky from above.
        DirectionalLight {
            rotation: U.fromTo(U.v(0, 0, -1), U.v(0, -1, 0))
            color: U.lin("#d6deff")
            ambientColor: U.lin("#3c3c42")
            brightness: 0.3
        }
        // The cool rim light from behind Black's side.
        DirectionalLight {
            rotation: U.fromTo(U.v(0, 0, -1), U.v(6, -5, 8).normalized())
            color: U.lin("#7aa8ff")
            brightness: 0.35
        }
        // Muzzle flashes and explosions.
        PointLight {
            id: flashLight
            color: "#ffc46b"
            brightness: 0
            constantFade: 1
            linearFade: 0
            quadraticFade: 2
        }

        Kit { id: kit }

        Node {
            id: world
            scale: Qt.vector3d(100, 100, 100)

            Board { kit: kit }

            // Highlights: the last move, the selection, move dots, capture
            // rings, and the pulsing ring round a king in check.
            Tube {
                kind: "plane"; rt: 0.48
                visible: backend.lastFrom >= 0
                position: backend.lastFrom >= 0 ? U.sqPos(backend.lastFrom).plus(U.v(0, 0.003, 0)) : U.v(0, 0, 0)
                mat: Flat { color: "#ffe08a"; alpha: 0.22 }
                castsShadows: false; pickable: false
            }
            Tube {
                kind: "plane"; rt: 0.48
                visible: backend.lastTo >= 0
                position: backend.lastTo >= 0 ? U.sqPos(backend.lastTo).plus(U.v(0, 0.003, 0)) : U.v(0, 0, 0)
                mat: Flat { color: "#ffe08a"; alpha: 0.22 }
                castsShadows: false; pickable: false
            }
            Tube {
                kind: "plane"; rt: 0.48
                visible: scene.selected >= 0
                position: scene.selected >= 0 ? U.sqPos(scene.selected).plus(U.v(0, 0.004, 0)) : U.v(0, 0, 0)
                mat: Flat { color: "#ffb627"; alpha: 0.35 + Math.sin(scene.time * 5) * 0.12 }
                castsShadows: false; pickable: false
            }
            Tube {
                kind: "ring"; rt: 0.47; inner: 0.34; seg: 40
                visible: backend.checkSquare >= 0 && !backend.busy
                position: backend.checkSquare >= 0 ? U.sqPos(backend.checkSquare).plus(U.v(0, 0.01, 0)) : U.v(0, 0, 0)
                mat: Flat { color: "#ff4d3d"; alpha: 0.6 + Math.sin(scene.time * 7) * 0.3 }
                castsShadows: false; pickable: false
            }
            Repeater3D {
                model: scene.targets
                Tube {
                    required property var modelData
                    kind: modelData.capture ? "ring" : "disc"
                    rt: modelData.capture ? 0.47 : 0.13
                    inner: 0.37
                    seg: modelData.capture ? 40 : 24
                    position: U.sqPos(modelData.to).plus(U.v(0, 0.008, 0))
                    mat: modelData.capture ? captureMat : dotMat
                    castsShadows: false; pickable: false
                }
            }

            Node { id: robotsRoot }
            Node { id: fxRoot }
        }
    }

    Flat { id: dotMat; color: "#7dff9a"; alpha: 0.85 }
    Flat { id: captureMat; color: "#ff4d3d"; alpha: 0.9 }

    // An unlit, see-through colour for highlights and effects.
    component Flat: PrincipledMaterial {
        property color color: "white"
        property real alpha: 1
        lighting: PrincipledMaterial.NoLighting
        baseColor: U.lin(color)
        opacity: alpha
        alphaMode: PrincipledMaterial.Blend
        depthDrawMode: Material.NeverDepthDraw
    }

    Component {
        id: robotComponent
        Robot {}
    }

    // Sparks, tracers, flashes, smoke and fireballs; casings are lit brass.
    Component {
        id: fxComponent
        Model {
            id: fxm
            property color color: "white"
            property real alpha: 1
            property bool lit: false
            castsShadows: false
            receivesShadows: false
            pickable: false
            materials: [lit ? kit.bronze : flat]
            Flat { id: flat; color: fxm.color; alpha: fxm.alpha }
        }
    }

    Component {
        id: rocketComponent
        Node {
            Tube { rt: 0.035; rb: 0.035; h: 0.22; seg: 10; rot: U.v(Math.PI / 2, 0, 0); mat: kit.olive; pickable: false }
            Tube { rt: 0; rb: 0.06; h: 0.16; seg: 12; position: U.v(0, 0, 0.18); rot: U.v(Math.PI / 2, 0, 0); mat: kit.oliveL; pickable: false }
            Tube { rt: 0; rb: 0.04; h: 0.16; seg: 8; position: U.v(0, 0, -0.18); rot: U.v(-Math.PI / 2, 0, 0); castsShadows: false; pickable: false
                mat: Flat { color: "#fff0a0"; alpha: 0.9 } }
        }
    }

    // Drag orbits, the wheel zooms, and a click that didn't drag picks.
    MouseArea {
        id: mouse
        anchors.fill: parent
        hoverEnabled: true
        acceptedButtons: Qt.LeftButton | Qt.RightButton
        property point down
        property point last
        property bool dragging: false

        onPressed: event => {
            down = Qt.point(event.x, event.y)
            last = down
            dragging = false
        }
        onPositionChanged: event => {
            if (pressed) {
                if (Math.hypot(event.x - down.x, event.y - down.y) > 7) dragging = true
                if (dragging) {
                    const h = Math.max(1, scene.height)
                    scene.aimTheta = NaN
                    scene.thetaGoal -= 2 * Math.PI * (event.x - last.x) / h
                    scene.phiGoal = Math.max(scene.minPhi, Math.min(scene.maxPhi, scene.phiGoal - 2 * Math.PI * (event.y - last.y) / h))
                }
                last = Qt.point(event.x, event.y)
            } else {
                cursorShape = scene.canPoint(scene.squareAt(event.x, event.y)) ? Qt.PointingHandCursor : Qt.ArrowCursor
            }
        }
        onReleased: event => {
            if (!dragging && event.button === Qt.LeftButton) {
                const sq = scene.squareAt(event.x, event.y)
                if (sq >= 0) scene.clickSquare(sq)
            }
            dragging = false
        }
        onWheel: event => {
            scene.distGoal = Math.max(6, Math.min(24, scene.distGoal * Math.pow(0.95, event.angleDelta.y / 120)))
        }
    }
}
