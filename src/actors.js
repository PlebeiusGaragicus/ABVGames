// Everybody and everything that moves about and can be bumped into: villagers, customers, cows, chickens.
// The game pushes you apart from each of them, so nobody walks through anybody.
//   x, z, r      where it is and how fat it is
//   give         0 = stands like a rock, 1 = you can shove it right out of your way
//   on           false while it is hidden or asleep indoors
//   level        0 = downstairs, 1 = upstairs
//   push(dx, dz) move it that far (only called when give > 0)
//   bump(speed)  you ran into it, at that many metres a second
export const ACTORS = [];
export const addActor = a => { a.r ??= 0.32; a.give ??= 0; a.level ??= 0; a.on ??= true; ACTORS.push(a); return a; };
export const dropActor = a => { const i = ACTORS.indexOf(a); if (i >= 0) ACTORS.splice(i, 1); };
