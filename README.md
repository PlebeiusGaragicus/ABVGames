# Car Soccer

![Car Soccer](screenshot.png)

Soccer with cars in a blocky 3D stadium. It's always 2 against 2. Bash the
giant ball into the other team's goal. The team with the most goals after 3
minutes wins.

There are three ways to play:

- **Play**: just you (the blue car with the white arrow above it) and three
  robots. Press **Enter** on the title screen.
- **Versus** (online): 2 to 4 friends, each on their own screen, split
  between Blue and Orange. Press **2**.
- **Team up** (online): you and one friend are both Blue, against two robot
  cars. Press **3**.

Robots drive every car that has no person in it.

| Key | What it does |
| --- | --- |
| **W / S** or **Up / Down** | Drive forward and backward |
| **A / D** or **Left / Right** | Steer |
| **Space** | Jump. Press it again in the air for a double jump |
| **Shift** | Boost! Flames come out and you go super fast |
| **C** | Switch between the chase camera and the view from above |
| **Enter** or **R** | Play again when the match is over |
| **Esc** | Back to the title screen. In an online match, it shows the room |

### On an iPad or phone

Touch controls show up by themselves on a touch screen (and hide again if you
press a key):

- **Left thumb**: put it down anywhere on the left half and drag. Up is gas,
  down is reverse, and left or right steers.
- **🔥 BOOST**: hold it down. The ring around it is your boost meter.
- **⬆️ JUMP**: tap it, and tap again in the air for a double jump.
- **🎥**: switch the camera. **☰ Menu** (top left) does what Esc does.

Play phones sideways; held upright, a phone asks you to turn it. iPads work
both ways. Online play works the same with touch.

- Boost runs out. Watch the BOOST bar in the corner.
- Drive over a **yellow pad** to fill your boost all the way up.

## Playing online

![An online match](shots/online.png)

1. Pick **Versus** or **Team up**. The room screen opens.
2. Press **Quick match** to play with anyone who is waiting, or **Make a room
   for friends** and tell them the 4-letter code. They pick the same card and
   type the code.
3. The player with the crown is the host. The host presses **Start**.

In the match, a tag floats over every car with its driver's picture and name.
Yours says **YOU** and has the white arrow. The line under the score shows who
is on which team. Orange players shoot at the **blue** goal.

- **Esc** shows the room while the match keeps running. Press Esc again (or
  **Back to the game**) to carry on. **Leave room** takes you out of the match.
- If a friend loses their connection, a robot drives their car until they are
  back. If everyone else leaves, you finish the match against robots.
- When the match is over, **Play again** opens the room, and the host presses
  Start for a rematch.

Names are picked from a list in the room screen and there is no chat.

## Run it

Open Car Soccer from **ABVGames**, or run this in the game's folder:

```sh
bin/carland
```

To try the online part alone on one computer, open a second player in
another window:

```sh
ABV_PLAYER=2 bin/carland
```

To put the game in the Apps menu, flip the **Add icon to Apps** switch on its
page in ABVGames.

Car Soccer is a three.js web game with nothing to build. Solo play works
offline. Online play needs the ABV game server (`../abvserver/`). The launcher
starts the local one by itself.

## How the online part works

The game uses the ABV multiplayer helper (`vendor/abv-net.js` and
`vendor/abv-lobby.js`, copied from `../abvserver/client/`). The room screen is
the helper's own. The server only passes messages along. Its game id is
`carsoccer`, and the room's mode is `versus` or `teamup`.

- One player is the **host**. Only the host's computer runs the match
  (`src/sim.js`): the physics, the robots, the goals and the clock, 60 steps a
  second, whatever speed its screen draws at. It keeps running while the
  host's window is hidden.
- The host decides who drives which car from the order players sit in the
  room. Versus alternates Blue, Orange, Blue, Orange. Team up fills Blue
  first.
- Everyone else is a **guest**. A guest sends the host only its keys
  (`{ t: 'i', a: throttle, d: steer, b: boost, j: jumps so far }`), when they
  change and a few times a second besides, never more than 30 times a second.
- Up to 30 times a second the host sends everyone a **snapshot**
  (`{ t: 's', … }`, about 450 bytes): every car's position, speed, direction
  and boost, the ball, the boost pads, the score, the clock, the phase
  (countdown, play, goal, over), who has which car, and one-shot events (goal,
  ball hit, crash, jump, boost pad) for sounds and confetti. When nothing
  moves any more, on the end screen, it sends one a second.
- A guest draws the match **a tenth of a second late**, gliding between the
  two snapshots on either side of that moment. That keeps everything smooth
  when a snapshot is late, and a car is drawn touching the ball exactly when
  the host says it did. A guest's own car is drawn this way too, so it answers
  the keys about 0.15 seconds late. Only its boost flame, its lean and its
  jump beep answer at once.
- A snapshot holds the whole match. If the host leaves, the server picks a
  new host, and that player's game carries on from the last snapshot it got,
  with the same score and clock. A host that knows nothing (its window was
  just opened again) is told the latest snapshot by a guest.
- The host lets a robot drive the car of anyone the room lists as away or
  gone, and gives the car back when they return.

| File | What is in it |
| --- | --- |
| `src/sim.js` | The rules and physics of a match, the robots, and packing a match into a snapshot |
| `src/soccer.js` | The stadium, cars, camera, banners and sounds, and the solo game |
| `src/online.js` | An online match: the host loop, snapshots, and how a guest draws them |
| `src/main.js` | The menu, the drawing loop, and the glue to the room screen |
| `src/common.js` | Keys, sounds and blocky building bits |

For automated checks, `window.__soccer` gives the match as this player sees
it (`state`), `net`, `lobby`, `setInput({ throttle, steer, boost, jump })`
to drive the car, `setClock(seconds)` and `test.matchSeconds` to shorten a
match, and `stats` to count messages.

This game used to be called Carland, so its folder and files still say
`carland`. The hide-and-seek part moved out into its own game, School Hide &
Seek (`../hideseek/`).
