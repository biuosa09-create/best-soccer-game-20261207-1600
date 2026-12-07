// Boot and the one loop: input is read every frame, the match advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and full time.
//
// ?seed=N fixes the match. ?shot=kickoff|play|goal|fulltime (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?clock=N starts the match clock there,
// for playtesting the end of a match quickly.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_HALFTIME, EVENT_KICKOFF, EVENT_PASS, EVENT_SAVE, EVENT_SHOT, EVENT_STEAL } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const clockParam = Number.parseFloat(params.get('clock') ?? '');
const startClock = Number.isFinite(clockParam) ? Math.max(0, Math.min(119, clockParam)) : 0;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function bestLine() {
  try {
    const saved = window.localStorage.getItem(BEST_KEY);
    return saved ? `Best result here: ${saved}` : '';
  } catch {
    return '';
  }
}

function saveBest() {
  try {
    const state = world.state;
    const line = `Harbour City ${state.score[0]} – ${state.score[1]} Ridge Rovers`;
    window.localStorage.setItem(BEST_KEY, line);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

/** Exposed for playtesting: the live match, the screen, and the seed. */
window.__game = { world, seed, screen: SCREEN_TITLE };

function runShot(name) {
  const scene = stageShot(name, world);
  window.__game.screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, () => audio.unlock());
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  window.__game.screen = screen;
  Object.defineProperty(window.__game, 'screen', {
    get() {
      return screen;
    },
  });  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    if (startClock > 0) {
      world.state.clock = startClock;
      world.state.half = startClock >= 60 ? 2 : 1;
      world.state.phase = 'play';
    }
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(1);
    announce('Playing. Harbour City against Ridge Rovers, two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    saveBest();
    const state = world.state;
    const result =
      state.score[0] > state.score[1]
        ? `Full time. Harbour City win ${state.score[0]} – ${state.score[1]}.`
        : state.score[1] > state.score[0]
          ? `Full time. Ridge Rovers win ${state.score[1]} – ${state.score[0]}.`
          : `Full time. A ${state.score[0]} – ${state.score[1]} draw.`;
    announce(result);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.cheer();
      const state = world.state;
      announce(`Goal! ${state.score[0]} – ${state.score[1]}.`);
    }
    if (events & EVENT_SHOT) audio.shoot();
    else if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_STEAL) audio.tackle();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_KICKOFF) audio.whistle(1);
    if (events & EVENT_HALFTIME) {
      audio.whistle(2);
      announce('Half time.');
    }
    if (events & EVENT_FULLTIME) {
      audio.fullTimeWhistle();
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    // Space starts the match from the title and full-time screens, as the
    // title screen promises; on the pitch it is a pass instead.
    const confirm = actions & (ACTION_CONFIRM | ACTION_PASS);
    if (confirm && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      // One frame's orders, pulses spent on the first fixed step only.
      let orders = {
        move: input.move(),
        sprint: input.sprint(),
        pass: Boolean(actions & ACTION_PASS),
        shoot: Boolean(actions & ACTION_SHOOT),
        clickPass: input.takeClick(),
        aim: input.aim(),
      };
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const events = world.step(STEP, orders);
        handleEvents(events);
        orders = { ...orders, pass: false, shoot: false, clickPass: null };
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_TITLE) {
      // The title screen idles over the lined-up teams.
      world.state.time += STEP;
      accumulator = 0;
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, bestLine());
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Harbour City Strikers. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
