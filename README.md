# Cobbler 1500

![Cobbler 1500](screenshot.png)

A village life sim set in the year 1500, in the little Dutch village of
Lindendijk. Pick a villager and do their job for the day. Everybody you don't
pick is played by a bot: they stand in their shop, sell you things and chat.

Fill all **5 stars** to become a Master of your trade. If your stars run out,
your shop closes and that villager starts again.

## The villagers

| Who | Job | What you do |
| --- | --- | --- |
| 👞 **Joost** | Cobbler | Cut, stitch and hammer shoes and boots. Fetch water, chop wood and collect eggs first. |
| 👗 **Marieke** | Dressmaker | Cut, dye, sew and press aprons, dresses and fine gowns. |
| ⚒️ **Bram** | Blacksmith | Light the forge, pump the bellows, hammer hot iron and cool it in water. |
| 🐴 **Fenna** | Stable keeper | Lead each horse round the yard to feed, water, brush and shoe it. |
| 🍲 **Wouter** | Innkeeper | Run the Swan inn. Guests sit down, and you cook, pour cider and make up beds upstairs. |

The village is saved **every morning**. You can go back to the menu (Esc) and
be somebody else in the same village. The bots earn a few coins each work day.

## How to play

| Key | What it does |
| --- | --- |
| **W A S D** | Walk |
| **Shift** | Run (it makes you tired faster) |
| **E** | Use things, talk to people |
| **Space** | Work with your tools in the little games |
| **Left / Right** or drag the mouse | Turn the view |
| Mouse wheel | Zoom |
| **M** | Music on or off |
| **Esc** | Pause, or go back to the menu |

The **yellow diamond** always shows where to go next.

### A day at work

1. **Morning chores.** They are listed at the top left. Everybody eats
   breakfast and sweeps up. The cobbler also fetches water and wood, the smith
   lights the forge, and the stable keeper fills the water trough.
2. **Open up** at your door sign. Customers come from 8 in the morning.
3. **Take orders** at your counter. Each order card on the right tells you
   the next step.
4. **Do the work** at your tools. Every step is a little game of skill, and
   clumsy work wastes your supplies.
5. **Hand it over** when the customer comes back. Good work earns tips and
   stars. Late work loses stars.
6. **Close up** in the evening, eat supper, and go to bed.

### Shopping

- **Marieke's dress shop** sells leather, thread, dye and cloth.
- **Bram's smithy** sells nails, buckles and horseshoes.
- **Fenna's stable** sells milk, eggs and hay.
- **The Swan inn** sells a bowl of hot stew, and a bed for the night upstairs.
- **Joost the cobbler** sells walking shoes, so you can run without getting tired.
- **Market stalls** (Saturday and Sunday) sell produce and gifts: fruit and
  greens, honey and wax, flowers, toys, cheese, eggs and milk. The baker is
  there every day. A peddler comes by on work days, but he charges double.
- Your own trade goods (cloth, iron, charcoal, hay, cider) come from the
  **supply chest** in your shop.

Give a neighbour a **gift** (flowers, ribbons or a toy) to make friends. Good
friends give you a lower price.

On **Saturday and Sunday** nobody opens their shop. It is market day.

## Install

Open it from **ABVGames**, or run `bin/cobbler` in this folder.

Cobbler 1500 is a three.js web game. It works offline, with no server and
nothing to build.

## For builders

- `src/jobs.js` holds every job as plain facts: where things stand, what is
  made, and which little game each step uses. Add a new job there first.
- `src/shops.js` builds the dress shop, smithy, stable and inn.
  `src/world.js` builds the cobbler's house, and `src/town.js` the rest of
  the village.
- `src/game.js` runs the day for whoever you play. `src/minigames.js` has the
  little games.
- Open `index.html#selftest` to play a day in every job automatically and
  print what happened.
