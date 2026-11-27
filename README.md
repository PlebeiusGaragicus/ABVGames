# Pocket Chess

![Pocket Chess](screenshot.png)

Chess on a table in a sunny garden. Catch the other king to win!

There are three ways to play, right on the title screen:

- **Play online**: you against a friend, each on your own screen. One of you
  makes a room and tells the other the 4-letter room code.
- **Play the robot**: practice against a friendly robot. It is not very hard
  to beat.
- **Two players, one screen**: take turns on the same computer or tablet.

## How to play

**Tap or click a piece, then tap or click where it should go.** Dots show
where the piece can move. A red ring means you can capture there.

| What you see | What it means |
| --- | --- |
| Yellow squares | The last move |
| A red square under a king | That king is in check |
| The glowing player card | Whose turn it is |
| The little pieces on a card | What that player has captured |
| The trophy number | Games won |

- All the real chess rules are in: castling, en passant, and a pawn that
  reaches the far side turns into a queen (or a rook, bishop or knight, you
  pick).
- A game can end in a draw: stalemate, not enough pieces left, 50 moves with
  no capture, or the same position three times.
- **Esc** goes back to the menu. In an online game it goes back to the room,
  where **Leave room** takes you out.
- **🏳️ Give up** ends the game and the other player wins. Press it twice, so
  a slip of the finger does not lose the game.
- **Play again** starts the next game. You swap colors every time.
- The 🔄 button turns the board around and 🔊 turns the sound off.

**On an iPad or a phone** it all works by tapping: the ☰ Menu button does
what Esc does, and the ✕ on the pawn picker closes it. It fits the screen
held either way up. Sound starts after your first tap.

## Run it

Open Pocket Chess from **ABVGames**, or run this in the game's folder:

```sh
bin/pocketchess
```

To try the online part alone on one computer, open a second player in
another window:

```sh
ABV_PLAYER=2 bin/pocketchess
```

To put the game in the Apps menu, flip the **Add icon to Apps** switch on its
page in ABVGames.

Pocket Chess is a three.js web game with nothing to build. Online play needs
the ABV game server (`../abvserver/`). The launcher starts the local one by
itself.

## How the online part works

The game uses the ABV multiplayer helper (`vendor/abv-net.js` and
`vendor/abv-lobby.js`, copied from `../abvserver/client/`). The lobby screen
is the helper's own.

- One player is the **host**. When the host presses Start, the host's game
  makes a fresh board, picks who is white (random the first time, swapped on
  every rematch) and sends the whole game **state** to the other player.
- The state is plain JSON with everything in it: the board, whose turn it is,
  castling rights, the en passant square, move counters, the last move, the
  result, who plays white and black, the win tally and a sequence number.
- The other player never changes the board alone. A move is sent to the host
  as a wish (`{ a: 'move', from, to, promo }`). The host checks it with the
  rules, plays it, and sends the new state to everyone. Each screen just
  draws the newest state it has, and ignores older ones.
- If the host disappears, the server makes the other player the host, and
  that player carries on from the last state. When someone comes back, both
  sides swap states and the newest one wins.
- If your friend's connection drops you see "reconnecting…". If they are gone
  for good you win the game.

## The files

| File | What is in it |
| --- | --- |
| `src/chess.js` | The rules. Pure logic, no drawing |
| `src/bot.js` | The robot |
| `src/view.js` | The 3D garden, board, pieces and effects |
| `src/main.js` | The menu, the three ways to play, the cards and the online part |
| `test/chess.test.js` | Rule tests. Run them with `node --test test/` |

For testing in the browser console, `__chess.state` is the current game and
`__chess.move('e2', 'e4')` plays a move.
