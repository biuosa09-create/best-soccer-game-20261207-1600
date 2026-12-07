// Harbour City Strikers — every tuning number, colour and layout constant in one
// place. The game paints a fixed 1280x720 logical pitch; the renderer scales it
// to the window, so no rule below depends on the screen size.

/** Logical canvas size. */
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle, inside the crowd stands. */
export const PITCH = { x: 84, y: 104, width: 1112, height: 520 };
/** Goal mouth, centred on the pitch's vertical middle. */
export const GOAL = { halfHeight: 62, depth: 20, crossbarZ: 30 };
/** How high a shot may still count when it crosses the line. */

export const MATCH = {
  /** Full match length, in seconds of play. */
  seconds: 120,
  /** Half-time whistle at this many seconds. */
  halftimeAt: 60,
  /** Seconds the half-time break lasts on screen. */
  halftimePause: 3.5,
  /** Seconds the goal celebration lasts on screen. */
  goalPause: 3.0,
  /** Seconds the kickoff countdown lasts before play resumes. */
  kickoffPause: 1.2,
};

export const PLAYER = {
  radius: 13,
  /** Base running speed, px/s. */
  speed: 208,
  /** Sprint multiplier while Shift is held and stamina remains. */
  sprintMultiplier: 1.45,
  /** Dribbling is a touch slower than running free. */
  dribbleMultiplier: 0.92,
  /** Stamina drained per second of sprinting, and regained while not sprinting. */
  staminaDrain: 30,
  staminaRegen: 16,
  /** Below this stamina a player cannot sprint. */
  sprintFloor: 18,
};

export const BALL = {
  radius: 8,
  /** Rolling friction, px/s^2. */
  friction: 190,
  /** How fast a pass travels, px/s. */
  passSpeed: 540,
  /** How fast a shot travels, px/s. */
  shotSpeed: 740,
  /** Upward speed a shot starts with, so it rises off the turf. */
  shotRise: 250,
  /** Downward pull on a rising ball, px/s^2. */
  gravity: 620,
  /** A receiver traps a pass below this speed. */
  trapSpeed: 560,
  /** How close a player must be to take a loose ball. */
  pickupRadius: 15,
  /** How close a defender must stay to a carrier to win a tackle. */
  tackleRadius: 16,
  /** Seconds of pressure before a tackle wins the ball. */
  tackleTime: 0.4,
};

/** Five a side: a keeper, two defenders, a midfielder and a striker. */
export const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];

export const TEAMS = [
  {
    name: 'Harbour City',
    short: 'HAR',
    shirt: '#14b8a6',
    trim: '#f4f7f5',
    shorts: '#0f766e',
    number: '#ffffff',
  },
  {
    name: 'Ridge Rovers',
    short: 'RID',
    shirt: '#e5484d',
    trim: '#ffffff',
    shorts: '#7f1d1d',
    number: '#ffffff',
  },
];

/** Formation slots as fractions of the pitch, from a team's own goal (0) to the
 *  opponent's goal (1) horizontally and top (0) to bottom (1) vertically. The
 *  keeper stands on the goal line; the striker starts at the centre spot. */
export const FORMATION = [
  { x: 0.03, y: 0.5 }, // GK
  { x: 0.22, y: 0.24 }, // DF
  { x: 0.22, y: 0.76 }, // DF
  { x: 0.45, y: 0.5 }, // MF
  { x: 0.68, y: 0.5 }, // FW
];

export const PALETTE = {
  backdrop: '#0d1a12',
  stand: '#1c2b22',
  standEdge: '#2c4234',
  stripeA: '#3f9e4d',
  stripeB: '#379147',
  line: 'rgba(255,255,255,0.92)',
  goalNet: 'rgba(255,255,255,0.55)',
  panel: 'rgba(10, 20, 14, 0.88)',
  panelEdge: '#2c4234',
  text: '#f2f7f2',
  muted: '#a8bfae',
  gold: '#f2c94c',
  ball: '#f8faf8',
  shadow: 'rgba(0,0,0,0.35)',
  banner: '#f2c94c',
  danger: '#e5484d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'harbour-city-strikers.best';
