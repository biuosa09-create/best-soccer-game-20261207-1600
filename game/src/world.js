// The match itself: players, the ball, goals, the clock, stamina and the AI.
// Everything here runs on a fixed 1/60 s step from a seeded generator, so the
// same seed and the same inputs always play the same match. No drawing lives
// here; render.js paints whatever this module holds.

import { BALL, FORMATION, GOAL, MATCH, PITCH, PLAYER, ROLES, STEP, TEAMS } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_HALFTIME = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_KICKOFF = 8;
export const EVENT_PASS = 16;
export const EVENT_SHOT = 32;
export const EVENT_STEAL = 64;
export const EVENT_SAVE = 128;

const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
const GOAL_Y = PITCH.y + PITCH.height / 2;
const AI_THINK = 0.12;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Team 0 attacks right in the first half, left in the second; team 1 the reverse. */
function attackDir(team, half) {
  return (team === 0) === (half === 1) ? 1 : -1;
}

/** The x of the goal a team is attacking. */
function attackedGoalX(team, half) {
  return attackDir(team, half) > 0 ? PITCH.x + PITCH.width : PITCH.x;
}

/** The x of a team's own goal line. */
function ownGoalX(team, half) {
  return attackDir(team, half) > 0 ? PITCH.x : PITCH.x + PITCH.width;
}

export function createWorld(rng) {
  const state = {
    players: [],
    ball: { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, target: -1, lastTouch: 0, shot: false },
    score: [0, 0],
    clock: 0,
    half: 1,
    phase: 'kickoff',
    phaseT: MATCH.kickoffPause,
    kickoffTeam: 0,
    controlled: 4,
    crowd: 0.2,
    lastScorer: -1,
    stats: { shots: [0, 0], passes: [0, 0], steals: [0, 0] },
    time: 0,
  };

  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < 5; i += 1) {
      state.players.push({
        team,
        role: ROLES[i],
        num: team === 0 ? i + 1 : i + 6,
        x: CENTRE.x,
        y: CENTRE.y,
        vx: 0,
        vy: 0,
        fx: attackDir(team, 1),
        fy: 0,
        stamina: 100,
        thinkT: (team * 5 + i) * 0.02,
        tx: CENTRE.x,
        ty: CENTRE.y,
        speedFactor: 1,
        pressT: 0,
        stagger: 0,
        shootCooldown: 0,
      });
    }
  }

  /** Where a player stands at kickoff, from its formation slot. */
  function formationSpot(player, kickoffTeam) {
    const roleIndex = (player.num - 1) % 5;
    const s = FORMATION[roleIndex];
    const dir = attackDir(player.team, state.half);
    const x = PITCH.x + (dir > 0 ? s.x : 1 - s.x) * PITCH.width;
    const y = PITCH.y + s.y * PITCH.height;
    if (player.team === kickoffTeam && roleIndex === 4) return { x: CENTRE.x - dir * 26, y: CENTRE.y };
    if (player.team !== kickoffTeam && roleIndex === 4) return { x: CENTRE.x + dir * 40, y: CENTRE.y - 30 };
    return { x, y };
  }

  function resetPositions(kickoffTeam) {
    for (const player of state.players) {
      const spot = formationSpot(player, kickoffTeam);
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.fx = attackDir(player.team, state.half);
      player.fy = 0;
      player.tx = spot.x;
      player.ty = spot.y;
      player.pressT = 0;
      player.stagger = 0;
    }
    const kicker = state.players[kickoffTeam * 5 + 4];
    state.ball.x = CENTRE.x;
    state.ball.y = CENTRE.y;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = kickoffTeam * 5 + 4;
    state.ball.shot = false;
    state.ball.target = -1;
    state.ball.lastTouch = kickoffTeam;
    kicker.fx = attackDir(kickoffTeam, state.half);
    state.kickoffTeam = kickoffTeam;
  }

  function reset() {
    state.score = [0, 0];
    state.clock = 0;
    state.half = 1;
    state.phase = 'kickoff';
    state.phaseT = MATCH.kickoffPause;
    state.crowd = 0.2;
    state.lastScorer = -1;
    state.stats = { shots: [0, 0], passes: [0, 0], steals: [0, 0] };
    state.time = 0;
    for (const player of state.players) player.stamina = 100;
    resetPositions(0);
  }

  /** The home player nearest the ball — the one the human controls. */
  function updateControlled() {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < 5; i += 1) {
      const p = state.players[i];
      const d = distance(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    state.controlled = best;
  }

  function carrier() {
    return state.ball.owner >= 0 ? state.players[state.ball.owner] : null;
  }

  /** Score a teammate as a pass target: forward, open and reachable. */
  function passScore(from, mate, dir) {
    const dx = mate.x - from.x;
    const dy = mate.y - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > 560) return -Infinity;
    const forward = (dx * dir) / dist;
    let nearestOpp = Infinity;
    for (let i = 5; i < 10; i += 1) {
      nearestOpp = Math.min(nearestOpp, distance(mate.x, mate.y, state.players[i].x, state.players[i].y));
    }
    const openness = clamp(nearestOpp / 90, 0, 1);
    return forward * 1.4 + openness * 1.1 - dist / 700;
  }

  function bestPassTarget(fromPlayer, dir) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < 5; i += 1) {
      if (i === fromPlayer) continue;
      const score = passScore(state.players[fromPlayer], state.players[i], dir);
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  function doPass(fromIndex, aimPoint) {
    const from = state.players[fromIndex];
    const team = from.team;
    const dir = attackDir(team, state.half);
    let target = -1;
    let tx;
    let ty;
    if (aimPoint) {
      // Pass toward the clicked spot: the nearest teammate to it takes it.
      let bestD = 260;
      for (let i = team * 5; i < team * 5 + 5; i += 1) {
        if (i === fromIndex) continue;
        const d = distance(state.players[i].x, state.players[i].y, aimPoint.x, aimPoint.y);
        if (d < bestD) {
          bestD = d;
          target = i;
        }
      }
      tx = aimPoint.x;
      ty = aimPoint.y;
    } else {
      target = bestPassTarget(fromIndex, dir);
      if (target < 0) return EVENT_NONE;
      const mate = state.players[target];
      tx = mate.x + mate.vx * 0.3;
      ty = mate.y + mate.vy * 0.3;
    }
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / dist) * BALL.passSpeed;
    state.ball.vy = (dy / dist) * BALL.passSpeed;
    state.ball.vz = 0;
    state.ball.z = 0;
    state.ball.owner = -1;
    state.ball.target = target;
    state.ball.lastTouch = team;
    state.ball.shot = false;
    state.stats.passes[team] += 1;
    return EVENT_PASS;
  }

  function doShoot(fromIndex, aimY) {
    const from = state.players[fromIndex];
    const team = from.team;
    const goalX = attackedGoalX(team, state.half);
    const targetY = clamp(aimY, GOAL_Y - GOAL.halfHeight + 10, GOAL_Y + GOAL.halfHeight - 10);
    const dx = goalX - state.ball.x;
    const dy = targetY - state.ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / dist) * BALL.shotSpeed;
    state.ball.vy = (dy / dist) * BALL.shotSpeed;
    state.ball.vz = BALL.shotRise;
    state.ball.owner = -1;
    state.ball.target = -1;
    state.ball.lastTouch = team;
    state.ball.shot = true;
    state.stats.shots[team] += 1;
    state.crowd = Math.max(state.crowd, 0.55);
    return EVENT_SHOT;
  }

  function startKickoff(kickoffTeam) {
    resetPositions(kickoffTeam);
    state.phase = 'kickoff';
    state.phaseT = MATCH.kickoffPause;
    updateControlled();
    return EVENT_KICKOFF;
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.lastScorer = scoringTeam;
    state.phase = 'goal';
    state.phaseT = MATCH.goalPause;
    state.crowd = 1;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    return EVENT_GOAL;
  }

  function goalKick(defendingTeam) {
    const keeper = state.players[defendingTeam * 5];
    state.ball.x = keeper.x + attackDir(defendingTeam, state.half) * 20;
    state.ball.y = keeper.y;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = defendingTeam * 5;
    state.ball.shot = false;
    state.ball.target = -1;
    state.ball.lastTouch = defendingTeam;
  }

  /** Move one player toward its target point this step. */
  function movePlayer(player, dt, sprinting) {
    const dx = player.tx - player.x;
    const dy = player.ty - player.y;
    const dist = Math.hypot(dx, dy);
    let speed = PLAYER.speed * player.speedFactor;
    if (player.stagger > 0) speed *= 0.45;
    if (sprinting && player.stamina > PLAYER.sprintFloor) {
      speed *= PLAYER.sprintMultiplier;
      player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    } else {
      player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
    }
    let wantX = 0;
    let wantY = 0;
    if (dist > 6) {
      wantX = (dx / dist) * speed;
      wantY = (dy / dist) * speed;
      player.fx = dx / dist;
      player.fy = dy / dist;
    }
    const rate = Math.min(1, 12 * dt);
    player.vx += (wantX - player.vx) * rate;
    player.vy += (wantY - player.vy) * rate;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = clamp(player.x, PITCH.x - 14, PITCH.x + PITCH.width + 14);
    player.y = clamp(player.y, PITCH.y - 14, PITCH.y + PITCH.height + 14);
    if (player.stagger > 0) player.stagger -= dt;
  }

  /** The AI's orders for one player, rethought every AI_THINK seconds. */
  function think(player, index) {
    const ball = state.ball;
    const team = player.team;
    const dir = attackDir(team, state.half);
    const myGoalX = ownGoalX(team, state.half);
    const oppGoalX = attackedGoalX(team, state.half);
    const hasBall = ball.owner >= 0 && state.players[ball.owner].team === team;
    const iAmCarrier = ball.owner === index;
    const ballLoose = ball.owner < 0;

    if (player.role === 'GK') {
      // Stand on the line between the ball and the centre of the goal, so a
      // shot down the middle is covered and only a placed corner beats him;
      // dive at a shot heading for the net.
      const gx = myGoalX - dir * 16;
      let gy = GOAL_Y;
      const denom = myGoalX - ball.x;
      if (Math.abs(denom) > 30) {
        const s = clamp((gx - ball.x) / denom, 0, 1);
        gy = ball.y + s * (GOAL_Y - ball.y);
      }
      gy = clamp(gy, GOAL_Y - GOAL.halfHeight - 10, GOAL_Y + GOAL.halfHeight + 10);
      player.speedFactor = 1;
      if (ballLoose && ball.vx !== 0) {
        const towardMe = (myGoalX - ball.x) * ball.vx > 0;
        const timeToLine = towardMe ? Math.abs((myGoalX - ball.x) / ball.vx) : Infinity;
        if (timeToLine < 0.7 && Math.abs(ball.y - GOAL_Y) < GOAL.halfHeight + 40 && ball.z < 60) {
          gy = clamp(ball.y + ball.vy * timeToLine, GOAL_Y - GOAL.halfHeight, GOAL_Y + GOAL.halfHeight);
          player.speedFactor = 1.9;
        }
      }
      player.tx = gx;
      player.ty = gy;
      return;
    }

    if (iAmCarrier) {
      const goalDist = distance(player.x, player.y, oppGoalX, GOAL_Y);
      let nearestOpp = Infinity;
      for (let i = (1 - team) * 5; i < (1 - team) * 5 + 5; i += 1) {
        nearestOpp = Math.min(nearestOpp, distance(player.x, player.y, state.players[i].x, state.players[i].y));
      }
      // Shoot only from range and not twice in a row: a placed shot, not a
      // volley every time the ball comes near the box.
      if (goalDist < 210 && player.shootCooldown <= 0 && rng() < 0.45) {
        player.shootQueued = true;
        player.shootCooldown = 2.5;
        player.tx = player.x;
        player.ty = player.y;
        return;
      }
      if (nearestOpp < 60 && rng() < 0.9) {
        player.passQueued = true;
        player.tx = player.x;
        player.ty = player.y;
        return;
      }
      // Dribble at the goal, drifting toward the open side of the pitch.
      const tx = oppGoalX - dir * 60;
      const ty = GOAL_Y + clamp(player.y - GOAL_Y, -160, 160) * 0.4;
      player.tx = tx;
      player.ty = ty;
      player.speedFactor = PLAYER.dribbleMultiplier;
      return;
    }

    if (hasBall) {
      // Support: hold a shape shifted toward the ball, striker pushing on.
      const roleIndex = (player.num - 1) % 5;
      const slot = FORMATION[roleIndex];
      const shift = 0.22;
      const fx = clamp(slot.x + (ball.x - CENTRE.x) / PITCH.width * shift + (roleIndex === 4 ? 0.12 : 0), 0.05, 0.95);
      const fy = clamp(slot.y + (ball.y - CENTRE.y) / PITCH.height * 0.25, 0.08, 0.92);
      player.tx = PITCH.x + (dir > 0 ? fx : 1 - fx) * PITCH.width;
      player.ty = PITCH.y + fy * PITCH.height;
      player.speedFactor = 0.95;
      return;
    }

    if (ballLoose) {
      // Two nearest chase the loose ball; the rest hold a goal-side shape.
      let rank = 0;
      for (let i = team * 5; i < team * 5 + 5; i += 1) {
        if (state.players[i].role === 'GK') continue;
        if (distance(state.players[i].x, state.players[i].y, ball.x, ball.y) < distance(player.x, player.y, ball.x, ball.y)) rank += 1;
      }
      if (rank < 2) {
        player.tx = ball.x + ball.vx * 0.15;
        player.ty = ball.y + ball.vy * 0.15;
        player.speedFactor = 1.15;
      } else {
        const roleIndex = (player.num - 1) % 5;
        const slot = FORMATION[roleIndex];
        player.tx = PITCH.x + (dir > 0 ? slot.x * 0.7 : 1 - slot.x * 0.7) * PITCH.width;
        player.ty = PITCH.y + slot.y * PITCH.height;
        player.speedFactor = 0.9;
      }
      return;
    }

    // Opponent has the ball: the two nearest press, the rest stay goal-side.
    let rank = 0;
    for (let i = team * 5; i < team * 5 + 5; i += 1) {
      if (state.players[i].role === 'GK') continue;
      if (distance(state.players[i].x, state.players[i].y, ball.x, ball.y) < distance(player.x, player.y, ball.x, ball.y)) rank += 1;
    }
    if (rank < 2) {
      player.tx = ball.x + ball.vx * 0.2;
      player.ty = ball.y + ball.vy * 0.2;
      player.speedFactor = 1.18;
    } else {
      const midX = (ball.x + myGoalX) / 2;
      const midY = (ball.y + GOAL_Y) / 2;
      const roleIndex = (player.num - 1) % 5;
      const spread = (roleIndex - 2) * 70;
      player.tx = clamp(midX + (roleIndex === 4 ? dir * 60 : 0), PITCH.x + 20, PITCH.x + PITCH.width - 20);
      player.ty = clamp(midY + spread, PITCH.y + 30, PITCH.y + PITCH.height - 30);
      player.speedFactor = 0.95;
    }
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner >= 0) {
      const c = state.players[ball.owner];
      ball.x = c.x + c.fx * 17;
      ball.y = c.y + c.fy * 17;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return EVENT_NONE;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0) {
      ball.vz -= BALL.gravity * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = Math.abs(ball.vz) > 70 ? -ball.vz * 0.45 : 0;
      }
    }
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const loss = BALL.friction * dt;
      const next = Math.max(0, speed - loss);
      ball.vx *= next / speed;
      ball.vy *= next / speed;
    }

    // Goal or goal kick at either line.
    if (ball.x < PITCH.x || ball.x > PITCH.x + PITCH.width) {
      const crossedLeft = ball.x < PITCH.x;
      const inMouth = Math.abs(ball.y - GOAL_Y) < GOAL.halfHeight;
      const lowEnough = ball.z < GOAL.crossbarZ;
      // Which team owns the goal on the crossed line this half.
      const goalTeam = crossedLeft
        ? (attackDir(0, state.half) < 0 ? 0 : 1)
        : (attackDir(0, state.half) > 0 ? 0 : 1);
      // Only a shot can score: a pass that rolls over the line is a goal kick,
      // so shaping a shot matters more than pinging passes at the box.
      if (inMouth && lowEnough && ball.shot) {
        ball.x = clamp(ball.x, PITCH.x - 6, PITCH.x + PITCH.width + 6);
        return onGoal(goalTeam);
      }
      // Over the bar or wide: a goal kick for the defending side.
      goalKick(1 - goalTeam);
      return EVENT_NONE;
    }
    if (ball.y < PITCH.y || ball.y > PITCH.y + PITCH.height) {
      ball.y = clamp(ball.y, PITCH.y, PITCH.y + PITCH.height);
      ball.vy = -ball.vy * 0.55;
    }

    // Traps, interceptions and loose-ball pickups.
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < 10; i += 1) {
      const p = state.players[i];
      const d = distance(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0 && ball.z < 14) {
      const p = state.players[best];
      const sameTeam = p.team === ball.lastTouch;
      if (ball.target === best && bestD < 20 && ballSpeed < BALL.trapSpeed) {
        ball.owner = best;
        ball.target = -1;
        ball.shot = false;
        updateControlled();
        return EVENT_NONE;
      }
      if (!sameTeam && bestD < 14 && ballSpeed < 420) {
        ball.owner = best;
        ball.target = -1;
        ball.shot = false;
        state.stats.steals[p.team] += 1;
        updateControlled();
        return EVENT_STEAL;
      }
      if (ballSpeed < 150 && bestD < BALL.pickupRadius) {
        ball.owner = best;
        ball.target = -1;
        ball.shot = false;
        updateControlled();
        return EVENT_NONE;
      }
      // A fast ball through a player: a keeper saves it, an outfield player
      // blocks it. Without this a shot could never be stopped — the keeper
      // standing on its line would watch it fly past.
      if (ballSpeed >= 420 && bestD < (p.role === 'GK' ? 22 : 18)) {
        if (p.role === 'GK') {
          if (rng() < 0.75) {
            ball.owner = best;
            ball.target = -1;
            ball.shot = false;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.z = 0;
            ball.lastTouch = p.team;
            updateControlled();
            return EVENT_SAVE;
          }
          // Parried away from the goal, loose for either side.
          ball.vx = -ball.vx * 0.35;
          ball.vy = ball.vy * 0.3 + (rng() - 0.5) * 320;
          ball.vz = 140;
          ball.target = -1;
          state.crowd = Math.max(state.crowd, 0.5);
          return EVENT_SAVE;
        }
        if (!sameTeam) {
          ball.vx *= 0.25;
          ball.vy *= 0.25;
          ball.target = -1;
          return EVENT_NONE;
        }
      }
    }
    return EVENT_NONE;
  }

  function stepTackles(dt) {
    const c = carrier();
    if (!c) return EVENT_NONE;
    const oppBase = (1 - c.team) * 5;
    let event = EVENT_NONE;
    for (let i = oppBase; i < oppBase + 5; i += 1) {
      const defender = state.players[i];
      if (defender.role === 'GK') continue;
      const d = distance(defender.x, defender.y, c.x, c.y);
      if (d < BALL.tackleRadius) {
        defender.pressT += dt;
        if (defender.pressT >= BALL.tackleTime) {
          defender.pressT = 0;
          c.stagger = 0.35;
          state.ball.owner = i;
          state.ball.shot = false;
          state.ball.target = -1;
          state.ball.lastTouch = defender.team;
          state.stats.steals[defender.team] += 1;
          state.crowd = Math.max(state.crowd, 0.4);
          updateControlled();
          event = EVENT_STEAL;
        }
      } else {
        defender.pressT = Math.max(0, defender.pressT - dt * 2);
      }
    }
    return event;
  }

  /**
   * Advance the match one fixed step. `input` is { move, sprint, pass, shoot,
   * clickPass, aim } — pass/shoot/clickPass are one-frame pulses. Returns an
   * event bitmask for sounds and announcements.
   */
  function step(dt, input) {
    state.time += dt;
    state.crowd = Math.max(0.15, state.crowd - 0.22 * dt);

    if (state.phase === 'goal' || state.phase === 'halftime') {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        if (state.phase === 'goal') return startKickoff(1 - state.lastScorer);
        state.half = 2;
        return startKickoff(1);
      }
      return EVENT_NONE;
    }
    if (state.phase === 'fulltime') return EVENT_NONE;
    if (state.phase === 'kickoff') {
      state.phaseT -= dt;
      if (state.phaseT <= 0) state.phase = 'play';
      // Players hold their kickoff spots; the ball sits with the kicker.
      stepBall(dt);
      return EVENT_NONE;
    }

    // phase === 'play'
    state.clock += dt;
    let events = EVENT_NONE;

    const controlled = state.players[state.controlled];
    const c = carrier();

    // The human's orders: move, sprint, pass, shoot.
    if (controlled) {
      const sprinting = input.sprint && controlled.stamina > PLAYER.sprintFloor;
      if (input.move.x !== 0 || input.move.y !== 0) {
        controlled.tx = controlled.x + input.move.x * 60;
        controlled.ty = controlled.y + input.move.y * 60;
        controlled.fx = input.move.x;
        controlled.fy = input.move.y;
        controlled.speedFactor = c === controlled ? PLAYER.dribbleMultiplier : 1;
      } else {
        controlled.tx = controlled.x;
        controlled.ty = controlled.y;
      }
      controlled.sprinting = sprinting;
      if (c === controlled) {
        if (input.pass) events |= doPass(state.controlled, null);
        else if (input.clickPass) events |= doPass(state.controlled, input.clickPass);
        else if (input.shoot) {
          const aimY = GOAL_Y + clamp((input.aim.y - GOAL_Y) * 0.35, -52, 52);
          events |= doShoot(state.controlled, aimY);
        }
      } else if (input.clickPass) {
        // No ball: a click is just a nudge to run there.
        controlled.tx = input.clickPass.x;
        controlled.ty = input.clickPass.y;
      }
    }

    // AI orders, rethought on a staggered timer.
    for (let i = 0; i < 10; i += 1) {
      if (i === state.controlled) continue;
      const p = state.players[i];
      p.thinkT -= dt;
      if (p.thinkT <= 0) {
        p.thinkT = AI_THINK + rng() * 0.04;
        think(p, i);
      }
      if (p.passQueued) {
        p.passQueued = false;
        events |= doPass(i, null);
      } else if (p.shootQueued) {
        p.shootQueued = false;
        // Aim at a corner, sometimes missing it: not every shot is on target.
        const aimY = GOAL_Y + (rng() - 0.5) * 130;
        events |= doShoot(i, aimY);
      }
      if (p.shootCooldown > 0) p.shootCooldown -= dt;
    }

    // Move everyone (the controlled player's sprint flag was set above).
    for (let i = 0; i < 10; i += 1) {
      const p = state.players[i];
      const sprinting = i === state.controlled ? !!p.sprinting : p.speedFactor > 1.1 && distance(p.x, p.y, p.tx, p.ty) > 120;
      movePlayer(p, dt, sprinting);
    }

    events |= stepTackles(dt);
    events |= stepBall(dt);
    if (events & EVENT_GOAL) return events;

    // Keep the controlled player on the home man nearest the ball.
    state.controlTimer = (state.controlTimer || 0) + dt;
    if (state.controlTimer > 0.4) {
      state.controlTimer = 0;
      updateControlled();
    }

    if (state.half === 1 && state.clock >= MATCH.halftimeAt) {
      state.phase = 'halftime';
      state.phaseT = MATCH.halftimePause;
      return events | EVENT_HALFTIME;
    }
    if (state.clock >= MATCH.seconds) {
      state.phase = 'fulltime';
      state.phaseT = 0;
      return events | EVENT_FULLTIME;
    }
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    attackDir: (team) => attackDir(team, state.half),
    attackedGoalX: (team) => attackedGoalX(team, state.half),
    ownGoalX: (team) => ownGoalX(team, state.half),
    goalY: () => GOAL_Y,
  };
}
