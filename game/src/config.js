// VOIDSTORM tuning: the field, the ship, the waves. Everything gameplay-feel lives here so the
// other modules stay mechanical. Distances are field pixels, times are seconds.

/** The logical play field; the renderer scales it to fit the window, letterboxed. */
export const FIELD = { width: 1280, height: 800 };

/** One simulation step: the world advances in fixed steps of this size, never by frame time. */
export const STEP = 1 / 60;

export const LIVES = 3;

/** Seconds the WAVE banner holds the centre of the screen at a wave's start. */
export const BANNER_TIME = 1.7;

/** localStorage key for the best score. */
export const BEST_KEY = 'voidstorm-best';

export const PLAYER = {
  radius: 13,
  speed: 340,
  /** Shots per second while the fire control is held. */
  fireRate: 8.5,
  bulletSpeed: 800,
  bulletRadius: 4,
  /** Dash: a short burst at this speed, invulnerable throughout, then this long to recharge. */
  dashSpeed: 1180,
  dashTime: 0.16,
  dashCooldown: 1.05,
  /** Seconds of invulnerability (with a blink) after losing a life. */
  invulnTime: 1.5,
};

/** Combo: each kill adds one; the multiplier grows a step every COMBO_PER_TIER kills. */
export const COMBO = {
  window: 3.6,
  perTier: 5,
  maxMultiplier: 8,
};

/** Graze: an enemy or bolt passing within this distance of the ship's centre (without hitting). */
export const GRAZE_RANGE = 42;
export const GRAZE_POINTS = 15;

/** The neon palette: one hue family per actor so a glance reads the whole field. */
export const COLORS = {
  player: '#59f7ff',
  playerCore: '#eaffff',
  playerAccent: '#2f9dff',
  bullet: '#aefcff',
  bolt: '#ff9a3d',
  drifter: '#ff4fd8',
  weaver: '#3dffb0',
  stinger: '#ffb03d',
  bulwark: '#a06bff',
  text: '#eaf6ff',
  dim: '#8fb8d8',
  danger: '#ff5470',
  gold: '#ffd94d',
};
