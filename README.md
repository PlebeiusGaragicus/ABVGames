# Hat Trick Chess

![The black queen's rocket blows up the white queen on f3](screenshot.png)

Chess with robots in hats, for Omarchy. Every piece is a little robot whose
hat and weapon say what it is, and every capture is a firefight: the
attacker turns, aims and fires, the victim falls to pieces that bounce
across the board, and the attacker walks onto the square.

| Piece | Hat | Weapon |
| --- | --- | --- |
| King | Crown and red cape | Golden double-barrel shotgun |
| Queen | Viking helmet | RPG |
| Rook | Traffic cone | Tripod machine gun |
| Bishop | Wizard hat with stars | AK-47 |
| Knight | Cowboy hat | Sword (it hops, then slashes) |
| Pawn | Propeller beanie | Pistol |

The rules are complete: castling, en passant, promotion with a picker,
check, checkmate (the losing king explodes), stalemate, the fifty-move rule,
threefold repetition and insufficient material, with the moves listed in
standard algebraic notation. Play two players on one board, with the board
turning to face whoever is to move, or against the computer on Easy,
Normal or Hard.

It follows the Omarchy theme accent and window rounding live, and speaks the
language picked under Setup > Language (English, Danish, German, Spanish,
French and Japanese so far).

## Install

```sh
bin/install
```

This builds the app and installs it as the `hattrick` package, so it shows
up in the app launcher (`Super + Space`).

## Play

Click one of your robots, then a green dot to move or a red ring to attack.
Drag to orbit the camera and use the wheel to zoom.

| Key | Action |
| --- | --- |
| `Ctrl+Z` | Undo (two moves against the computer) |
| `N` | New game (asks first when a game is in progress) |
| `F` | Flip the view |
| `H` | Hide or show the side panel |
| `S` or `M` | Sound on or off |
| `Esc` | Put the selected robot back down, or close a dialog |
| `1` – `4` | Pick queen, rook, bishop or knight when a pawn promotes |
| `?` | Show every shortcut |
| `Q` | Quit (asks first when a game is in progress) |

## Build and test

```sh
bin/build   # build/hattrick
bin/test    # Qt Test, offscreen
```

The rules engine (`src/chess.{h,cpp}`) has no GUI dependency. The tests
check it with perft from the start position and from Kiwipete, the
notation for Scholar's mate, every draw rule, the computer taking a hanging
queen, and the backend's undo and mode switching.

The board is Qt Quick 3D, built from primitives, and the sound effects are
synthesised at startup and played with Qt Multimedia. It needs
`qt6-quick3d` and `qt6-multimedia`, which the package depends on.

This is a port of a three.js game of the same name. The scene keeps its
measurements, timings and colours. three.js r128 treated hex colours as
linear values, so the port converts them to keep the same washed-out,
sunny look.

## License

MIT, see [LICENSE](LICENSE).
