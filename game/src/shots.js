// Topple Yard screenshot poses. ?shot=build|collapse|flight|result (with
// an optional ?seed=) freezes the game in a scene worth photographing,
// built from the same world the player builds in. Each pose steps the
// real physics forward, then the page paints it twice and sets
// window.__shotReady for the screenshot.
import { PRESET_BUILDERS, addBlock, addBall, presetCar, presetDominoes, presetRamp, presetTower, presetWrecker } from './world.js';
import { explode, stepPhysics } from './physics.js';

function runSteps(world, n) {
  for (let i = 0; i < n; i++) {
    stepPhysics(world.phys, world.wheels);
    for (const f of world.flashes) f.age++;
  }
}

export function stageShot(name, world) {
  if (name === 'build') {
    // A busy yard: tower, car and dominoes at once, settled. The balls
    // drop on open ground, clear of the tower, so they cannot knock it.
    presetTower(world);
    addBlock(world, 1000, 604, 62, 62);
    addBlock(world, 1000, 532, 62, 62);
    addBall(world, 150, 300, 18);
    addBall(world, 1150, 300, 16);
    runSteps(world, 150);
    world.message = 'Topple Yard — build it, run it, break it.';
    return 'playing';
  }

  if (name === 'collapse') {
    presetTower(world);
    // Blow the tower's base and catch it halfway down.
    explode(world.phys, 560, 600, 170, 14);
    world.flashes.push({ x: 560, y: 600, age: 6 });
    runSteps(world, 42);
    world.message = 'The tower comes down — every joint snaps under strain.';
    return 'playing';
  }

  if (name === 'flight') {
    presetRamp(world);
    // Drive the car until it leaves the ramp and hangs in the air.
    // The car is slow off the line (~1 px/step), so allow 1500 steps
    // to cover the flat and climb the ramp.
    let airborne = false;
    for (let i = 0; i < 1500; i++) {
      stepPhysics(world.phys, world.wheels);
      const car = world.wheels[0];
      // Past the ramp lip (x=1000): on the ramp the wheels are still
      // touching, so the shot has to wait until the car is over the gap.
      if (car && car.center.y < 560 && car.center.x > 1010) {
        airborne = true;
        break;
      }
    }
    void airborne;
    runSteps(world, 8);
    world.message = 'Ramp Jump — the car flies the gap!';
    return 'playing';
  }

  if (name === 'result') {
    // Dominoes mid-topple into the tower, bridge balls rolling: the
    // visible result of a player's construction.
    presetDominoes(world);
    const first = world.parts.find((p) => p.kind === 'domino');
    if (first) {
      // Tip the first domino over to the RIGHT, onto the next one, so
      // the chain runs: lean its top 24 px past the base and give it a
      // gentle shove. (Leaning it left drops it away from the row and
      // the chain never starts.) A hard velocity shove yanks the base
      // clean through the ground line; a small lean alone settles
      // without falling.
      const top = first.particles[1];
      top.x += 24;
      top.px = top.x - 2;
    }
    runSteps(world, 30);
    world.message = 'Dominoes fall — one nudge topples the whole row.';
    return 'playing';
  }

  presetTower(world);
  runSteps(world, 60);
  world.message = 'Topple Yard — build it, run it, break it.';
  return 'playing';
}

export { presetCar, presetDominoes, presetRamp, presetTower, presetWrecker, PRESET_BUILDERS };
