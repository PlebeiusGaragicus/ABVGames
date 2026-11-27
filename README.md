# Crazy Eights

![Crazy Eights](screenshot.png)

The classic card game, at a cozy 3D card table. Play **2 to 4 friends online**,
each on their own device, or play against the robots.

## How to play

- **Goal:** be the first to get rid of all your cards.
- 2 players get 7 cards each. 3 or 4 players get 5 cards each. One card is
  flipped over to start the pile.
- On your turn, play one card that matches the top card's **suit** or its
  **number**. Cards you can play glow and pop up.
- **Eights are wild.** Play an 8 any time, then pick the suit the next player
  has to match.
- Nothing fits, or you don't want to play? Take one card from the draw pile.
  If it fits you may play it, or press **Pass** to keep it. If it doesn't fit,
  your turn is over.
- When the draw pile runs out, the played cards are shuffled and used again.
- The winner of a round gets points for the cards the others are still
  holding: an 8 is 50, J Q K are 10, an ace is 1, other cards are their number.
  Scores add up round after round.
- If nobody can play and there is nothing left to draw, the player holding the
  fewest points wins the round.

| Do this | What it does |
| --- | --- |
| **Click or tap a glowing card** | Play it |
| **Click or tap the draw pile**, the **Draw** button (or **D**) | Draw a card |
| **Pass** button (or **Space**) | Keep the card you drew and end your turn |
| **☰ Menu** button (or **Esc**) | Back to the menu (online: back to the room) |
| **Next round** button (or **Enter**) | Next round, when a round is over |

**On an iPad or a phone** everything is a tap. Press a card and it pops up;
slide your finger along your cards to pick another one, and let go to play
it. A big hand on a phone held upright goes into two rows, so every card is
easy to hit. Sound starts after your first tap.

## Run it

Open Crazy Eights from **ABVGames**, or run `bin/crazyeights` in this folder.
To put it in the Apps menu, flip the **Add icon to Apps** switch on its page in
ABVGames.

To try online play on one computer, open a second player in another window:

```sh
bin/crazyeights                # player 1
ABV_PLAYER=2 bin/crazyeights   # player 2 (3 and 4 work too)
```

Player 1 picks **Play online**, then **Make a room for friends**. The others
pick **Play online** and type the 4-letter room code. Then player 1 presses
**Start**.

Crazy Eights is a three.js web game with no build step. The rules live in
`src/rules.js` and have their own tests:

```sh
node test/rules.test.js
```

## How the online part works

The game talks to the ABV Games server (`../abvserver/`) with the helper
files in `vendor/abv-*.js`. The server only passes messages around. It does
not know the rules.

- One player in the room is the **host**. The host deals, checks every move
  with `src/rules.js`, and after each move sends the **whole game** to
  everybody (`{ a: 'state', state }`). Each state has a number that goes up
  by one, so an old one is never shown over a newer one.
- Everyone else only tells the host what they want to do
  (`{ a: 'play', card, suit }`, `{ a: 'draw' }`, `{ a: 'pass' }`) and then
  draws the state that comes back. Each screen turns the table so that you
  sit at the bottom.
- The state holds every player's hand, and all of it goes to every player.
  Each screen just shows its own hand face up and the others face down. That
  keeps the code small, and it means any player can carry on as host. It also
  means someone could peek with the browser tools. This is a friendly kids'
  game, not a cheat-proof one.
- **If the host leaves,** the server makes another player the host. That
  player carries on from the last state it saw and sends it to everyone again.
- **If a player's connection drops,** their seat waits. When it is their turn
  the host waits about 12 seconds, then plays for them. If they come back, the
  host sends them the state and they carry on.
- **If a player is gone for good,** a robot takes over their seat (it gets a
  robot head) so the others can finish the round.
- **Esc** in the middle of a round takes you back to the room and a robot
  plays your cards. **Back to the game** sits you down again.
- After a round the host can deal the **Next round** (scores are kept), and
  anyone can go **Back to room**.

For testing, the page has a small hook: `window.__cards` (`state`, `me`,
`play(card, suit)`, `draw()`, `pass()`, `auto()`).
