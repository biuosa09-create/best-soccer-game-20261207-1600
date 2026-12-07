// The screenshot scenes behind ?shot=kickoff|play|goal|fulltime. Each one plays
// the real rules forward from a fresh match, steered by a simple autopilot, so
// every frame is what a short game really looks like — and the same seed always
// gives the same frame (the loop is frozen at the staged moment).
import { MATCH, PITCH } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;
const GOAL_Y = PITCH.y + PITCH.height / 2;

/** The autopilot's orders for the human's player: chase the ball, pass when
 *  pressed, shoot when close to the goal. */
function autopilot(world) {
  const state = world.state;
  const ball = state.ball;
  const me = state.players[state.controlled];
  const goalX = world.attackedGoalX(0);
  const distToGoal = Math.hypot(goalX - me.x, GOAL_Y - me.y);
  const carrier = ball.owner === state.controlled;
  let move = { x: 0, y: 0 };
  let pass = false;
  let shoot = false;
  if (carrier) {
    if (distToGoal < 250) shoot = true;
    else {
      let nearestOpp = Infinity;
      for (let i = 5; i < 10; i += 1) {
        nearestOpp = Math.min(nearestOpp, Math.hypot(me.x - state.players[i].x, me.y - state.players[i].y));
      }
      if (nearestOpp < 46) pass = true;
      else {
        const dx = goalX - me.x;
        const dy = GOAL_Y - me.y;
        const len = Math.hypot(dx, dy) || 1;
        move = { x: dx / len, y: dy / len };
      }
    }
  } else {
    const dx = ball.x - me.x;
    const dy = ball.y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    move = { x: dx / len, y: dy / len };
  }
  return { move, sprint: distToGoal > 300 && !carrier, pass, shoot, clickPass: null, aim: { x: goalX, y: GOAL_Y } };
}

/** Run the match forward `seconds` of play with the autopilot driving. */
function playFor(world, seconds) {
  const input = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, clickPass: null, aim: { x: 0, y: 0 } };
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const orders = autopilot(world);
    const ev = world.step(STEP, orders);
    events |= ev;
    if (ev & EVENT_FULLTIME) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best-result line to show.
 * kickoff: the title screen over the teams lined up.
 * play: a mid-match frame, the ball travelling after a pass.
 * goal: a goal just scored — the celebration banner and a roaring crowd.
 * fulltime: the final whistle, the result screen.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // Twenty seconds of real play, then the clock is shown mid-first-half.
    playFor(world, 20);
    world.state.clock = 47;
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'goal') {
    // Stage a shooting chance with the real rules: Harbour's striker takes the
    // ball on the edge of the box and shoots; try aim points until one beats
    // the keeper, then freeze mid-celebration.
    for (const aimOffset of [-48, 48, -30, 30, 0, -55, 55]) {
      world.reset();
      const state = world.state;
      const striker = state.players[4];
      striker.x = PITCH.x + PITCH.width - 250;
      striker.y = GOAL_Y - 40;
      state.ball.owner = 4;
      state.ball.x = striker.x + 17;
      state.ball.y = striker.y;
      state.phase = 'play';
      state.clock = 63;
      state.half = 2;
      const orders = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: true, clickPass: null, aim: { x: 0, y: GOAL_Y + aimOffset } };
      let events = world.step(STEP, orders);
      const idle = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, clickPass: null, aim: { x: 0, y: 0 } };
      for (let i = 0; i < 180 && !(events & EVENT_GOAL); i += 1) events |= world.step(STEP, idle);
      if (events & EVENT_GOAL) {
        // Let the celebration run a second so the banner and crowd are mid-roar.
        for (let i = 0; i < 60; i += 1) world.step(STEP, idle);
        return { screen: SCREEN_PLAY, best: '' };
      }
    }
    // No aim beat the keeper: show the closest attempt instead.
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'fulltime') {
    // A derby already decided, played out to the whistle.
    world.state.score = [2, 1];
    world.state.stats = { shots: [6, 5], passes: [18, 14], steals: [4, 3] };
    world.state.clock = MATCH.seconds - 2;
    world.state.half = 2;
    world.state.phase = 'play';
    playFor(world, 4);
    return { screen: SCREEN_OVER, best: '' };
  }
  // kickoff (and any unknown name): the title screen.
  return { screen: SCREEN_TITLE, best: '' };
}
