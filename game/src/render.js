// Everything the eye sees, painted on one canvas: the stands and their crowd,
// the marked pitch, the two kits, a ball that reads at speed, the scoreboard
// and the screens around the match. It only reads state — it never changes it.

import { BALL, FONT, GOAL, PALETTE, PITCH, TEAMS, VIEW } from './config.js';
import { createRandom, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const GOAL_Y = PITCH.y + PITCH.height / 2;
const CENTRE = { x: PITCH.x + PITCH.width / 2, y: GOAL_Y };

const CROWD_COLOURS = ['#f2c94c', '#e5484d', '#4fc3f7', '#f8faf8', '#f59e0b', '#a78bfa', '#34d399'];

function clockText(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  // The crowd is laid out once from a fixed seed, so every visit shows the
  // same faces in the stands.
  const crowdRng = createRandom(99);
  const crowd = [];
  const strips = [
    { x0: 8, y0: 60, x1: 1272, y1: 98 },
    { x0: 8, y0: 626, x1: 1272, y1: 712 },
    { x0: 8, y0: 104, x1: 78, y1: 620 },
    { x0: 1202, y0: 104, x1: 1272, y1: 620 },
  ];
  for (const strip of strips) {
    const count = Math.floor(((strip.x1 - strip.x0) * (strip.y1 - strip.y0)) / 260);
    for (let i = 0; i < count; i += 1) {
      crowd.push({
        x: range(crowdRng, strip.x0 + 4, strip.x1 - 4),
        y: range(crowdRng, strip.y0 + 4, strip.y1 - 4),
        r: range(crowdRng, 2.6, 4.4),
        colour: CROWD_COLOURS[Math.floor(crowdRng() * CROWD_COLOURS.length)],
        phase: crowdRng() * Math.PI * 2,
      });
    }
  }

  // The ball's recent path, for a motion streak when it flies.
  const trail = [];

  function drawStands(state) {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 56, VIEW.width, 48);
    ctx.fillRect(0, 624, VIEW.width, 96);
    ctx.fillRect(0, 104, 80, 520);
    ctx.fillRect(1200, 104, 80, 520);
    ctx.strokeStyle = PALETTE.standEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 58, VIEW.width - 8, 44);
    ctx.strokeRect(4, 628, VIEW.width - 8, 88);
    const excitement = state.crowd;
    for (const person of crowd) {
      const bounce = Math.sin(state.time * 9 + person.phase) * excitement * 5;
      ctx.fillStyle = person.colour;
      ctx.beginPath();
      ctx.arc(person.x, person.y + bounce - excitement * 2, person.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mow stripes.
    const stripes = 11;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CENTRE.x, PITCH.y);
    ctx.lineTo(CENTRE.x, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Boxes, spots and arcs at both ends.
    for (const side of [-1, 1]) {
      const lineX = side < 0 ? PITCH.x : PITCH.x + PITCH.width;
      const boxX = side < 0 ? PITCH.x : PITCH.x + PITCH.width - 132;
      ctx.strokeRect(boxX, CENTRE.y - 152, 132, 304);
      const sixX = side < 0 ? PITCH.x : PITCH.x + PITCH.width - 56;
      ctx.strokeRect(sixX, CENTRE.y - 92, 56, 184);
      const spotX = lineX + side * 92;
      ctx.beginPath();
      ctx.arc(spotX, CENTRE.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(spotX, CENTRE.y, 78, side < 0 ? -0.9 : Math.PI - 0.9, side < 0 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [PITCH.x, PITCH.y, 0, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI, (Math.PI * 3) / 2],
      [PITCH.x, PITCH.y + PITCH.height, (Math.PI * 3) / 2, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 12, a0, a1);
      ctx.stroke();
    }
    // Goals: posts and netting beyond each line.
    for (const side of [-1, 1]) {
      const lineX = side < 0 ? PITCH.x : PITCH.x + PITCH.width;
      const netX = side < 0 ? lineX - GOAL.depth : lineX;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(netX, GOAL_Y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      ctx.strokeStyle = PALETTE.goalNet;
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        const y = GOAL_Y - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(netX, y);
        ctx.lineTo(netX + GOAL.depth, y);
        ctx.stroke();
      }
      for (let i = 1; i < 3; i += 1) {
        const x = netX + (i * GOAL.depth) / 3;
        ctx.beginPath();
        ctx.moveTo(x, GOAL_Y - GOAL.halfHeight);
        ctx.lineTo(x, GOAL_Y + GOAL.halfHeight);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(lineX, GOAL_Y - GOAL.halfHeight);
      ctx.lineTo(lineX, GOAL_Y + GOAL.halfHeight);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lineX, GOAL_Y - GOAL.halfHeight, 4, 0, Math.PI * 2);
      ctx.arc(lineX, GOAL_Y + GOAL.halfHeight, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(player, state) {
    const isControlled = state.players.indexOf(player) === state.controlled;
    const team = TEAMS[player.team];
    const shirt = player.role === 'GK' ? '#f2c94c' : team.shirt;
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled marker.
    if (isControlled && state.phase === 'play') {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - 30);
      ctx.lineTo(player.x - 7, player.y - 40);
      ctx.lineTo(player.x + 7, player.y - 40);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Shirt stripe and facing tick.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x - 8, player.y + 2);
    ctx.lineTo(player.x + 8, player.y + 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + player.fx * 13, player.y + player.fy * 13);
    ctx.stroke();
    // Number.
    ctx.fillStyle = player.role === 'GK' ? '#1a1a1a' : team.number;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.num), player.x, player.y - 1);
    // Stamina bar under the controlled player.
    if (isControlled && state.phase === 'play') {
      const w = 34;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(player.x - w / 2, player.y + 22, w, 5);
      ctx.fillStyle = player.stamina > 30 ? PALETTE.gold : PALETTE.danger;
      ctx.fillRect(player.x - w / 2, player.y + 22, (w * player.stamina) / 100, 5);
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (trail.length > 10) trail.shift();
    if (speed > 480) {
      for (let i = 0; i < trail.length; i += 1) {
        const t = trail[i];
        ctx.fillStyle = `rgba(255,255,255,${0.05 + (i / trail.length) * 0.22})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y - t.z * 0.55, 3 + (i / trail.length) * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (trail.length > 2) {
      trail.shift();
    }
    // Ground shadow, then the ball itself, lifted by its height. A fast ball
    // carries a gold halo so it still reads at speed.
    const lift = ball.z * 0.55;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (ballSpeed > 300) {
      ctx.strokeStyle = 'rgba(242, 201, 76, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y - lift, BALL.radius + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - lift;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x - 2, by - 2, 2.2, 0, Math.PI * 2);
    ctx.arc(ball.x + 3.5, by + 2, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x + 1, by - 4.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 330, 6, 620, 44, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    // Home chip.
    ctx.fillStyle = TEAMS[0].shirt;
    roundRect(ctx, 344, 14, 150, 28, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(TEAMS[0].short, 419, 29);
    // Away chip.
    ctx.fillStyle = TEAMS[1].shirt;
    roundRect(ctx, 636, 14, 150, 28, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(TEAMS[1].short, 711, 29);
    // Score, big, with the clock beneath it.
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(`${state.score[0]} – ${state.score[1]}`, 565, 23);
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(clockText(state.clock), 565, 41);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(state.half === 1 ? '1ST HALF' : '2ND HALF', 800, 29);
  }

  function banner(title, sub) {
    ctx.fillStyle = 'rgba(8, 16, 11, 0.72)';
    roundRect(ctx, 390, 268, 500, 150, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.banner;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 64px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 640, 318);
    if (sub) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText(sub, 640, 378);
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8, 16, 11, 0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('THE HARBOUR DERBY', 640, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText('HARBOUR CITY', 640, 220);
    ctx.fillText('STRIKERS', 640, 292);
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Harbour City  vs  Ridge Rovers', 640, 348);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('A two-minute match. Pass, sprint, shoot — first to the final whistle wins.', 640, 388);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `18px ${FONT}`;
    ctx.fillText('Move  WASD / Arrows      Pass  Space or click a spot', 640, 436);
    ctx.fillText('Shoot  X (aim with the mouse)      Sprint  Shift (watch stamina)', 640, 464);
    ctx.fillText('Pause  P      Restart  R', 640, 492);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 24px ${FONT}`;
    const pulse = 0.7 + Math.sin(state.time * 4) * 0.3;
    ctx.globalAlpha = pulse;
    ctx.fillText('Press SPACE or click to kick off', 640, 548);
    ctx.globalAlpha = 1;
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText(best, 640, 592);
    }
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(8, 16, 11, 0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 60px ${FONT}`;
    ctx.fillText('FULL TIME', 640, 130);
    const [home, away] = state.score;
    const result =
      home > away ? 'Harbour City take the derby!' : away > home ? 'Ridge Rovers steal it at the death.' : 'Honours even in the harbour derby.';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${TEAMS[0].short}  ${home} – ${away}  ${TEAMS[1].short}`, 640, 205);
    ctx.font = `22px ${FONT}`;
    ctx.fillText(result, 640, 248);
    // Stats table.
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SHOTS', 640, 308);
    ctx.fillText('PASSES', 640, 348);
    ctx.fillText('TACKLES', 640, 388);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'right';
    ctx.fillText(String(state.stats.shots[0]), 560, 308);
    ctx.fillText(String(state.stats.passes[0]), 560, 348);
    ctx.fillText(String(state.stats.steals[0]), 560, 388);
    ctx.textAlign = 'left';
    ctx.fillText(String(state.stats.shots[1]), 720, 308);
    ctx.fillText(String(state.stats.passes[1]), 720, 348);
    ctx.fillText(String(state.stats.steals[1]), 720, 388);
    ctx.textAlign = 'center';
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillText('HAR', 500, 308);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillText('RID', 780, 308);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 24px ${FONT}`;
    const pulse = 0.7 + Math.sin(state.time * 4) * 0.3;
    ctx.globalAlpha = pulse;
    ctx.fillText('Press R for a rematch', 640, 458);
    ctx.globalAlpha = 1;
    if (best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText(best, 640, 502);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 16, 11, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 48px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', 640, 330);
    ctx.font = `20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P to resume', 640, 380);
  }

  function drawHint() {
    ctx.fillStyle = 'rgba(8, 16, 11, 0.72)';
    roundRect(ctx, 450, 698, 380, 18, 9);
    ctx.fill();
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD move · Space pass · X shoot · Shift sprint · P pause', 640, 707);
  }

  function draw(state, screen, best) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawStands(state);
    drawPitch();
    // Players behind the ball read better when sorted by y.
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of sorted) drawPlayer(player, state);
    drawBall(state);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      if (state.phase === 'goal') {
        banner('GOAL!', `${TEAMS[state.lastScorer].name} score — ${state.score[0]} – ${state.score[1]}`);
      } else if (state.phase === 'halftime') {
        banner('HALF TIME', `${TEAMS[0].short} ${state.score[0]} – ${state.score[1]} ${TEAMS[1].short}`);
      } else if (state.phase === 'kickoff') {
        ctx.fillStyle = PALETTE.text;
        ctx.font = `bold 26px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(state.half === 1 ? 'KICK-OFF' : 'SECOND HALF — KICK-OFF', 640, 150);
      }
      drawHint();
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    if (screen === SCREEN_OVER) drawOver(state, best);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw };
}
