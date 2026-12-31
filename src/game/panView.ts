import { Container, Graphics, Text } from 'pixi.js';
import { pebbleOutline } from './pebble';
import { PAN_TUNING, PAN_VOLUME, type GoldPiece, type Pan, type PanControls, type PanSide, type PanStepEvents, type PanningSession } from '../sim';

/**
 * Draws the pan and everything in it. The pan's condition is communicated physically:
 * pale sand sheeting over the lip is healthy, a dark streak means black sand and gold are
 * going with it, muddy water means clay is still unbroken, glints hint at gold.
 */

const LIGHT_GRAINS = 240;
const DARK_GRAINS = 60;
const CLAY_BLOBS = 6;

const COLORS = {
  panRim: 0x4b4944,
  panBody: 0x2c2b29,
  panFloor: 0x363431,
  light: [0xc8b891, 0xb3a37e, 0xd6c9a4, 0x9e906f],
  /** Fine silt reads paler and smaller; coarse grit tanner and chunkier. */
  silt: [0xd3cab3, 0xc4bca5, 0xdcd4bf],
  grit: [0xad9a72, 0x9e8a63, 0xb8a47a, 0x8f7d5b],
  dark: [0x24211f, 0x302b28, 0x3b3530],
  /** Black sand being washed off a concentrate pan: magnetite with the odd red garnet. */
  concentrate: [0x1c1a19, 0x26221f, 0x2f2a26, 0x5a2e2a],
  /** The finest, heaviest residue left under the gold in a concentrate pan. */
  residue: [0x0f0e0d, 0x171514],
  clay: 0x8a5d3b,
  /** Creek stones: greys, a slate and two browns, none near enough to yellow to pass for gold. */
  rock: [0x827e74, 0x97938a, 0x6c6a66, 0x67727a, 0x86705e, 0x756a5c],
  rockEdge: 0x1b1a18,
  water: 0x4f8a8c,
  mud: 0x7a5a3a,
  gold: 0xe6b940,
  goldBright: 0xfff0a8,
  spray: 0xe8f2f0,
  rimLight: 0x8a8781,
  plasticBody: 0x1f3a26,
  plasticRim: 0x2d4f35,
  plasticWall: 0x24422c,
  plasticFloor: 0x2a4a32,
  riffle: 0x3d6a48,
  wall: 0x323130,
  sleeve: 0x7a3b2e,
  sleeveDark: 0x5a2a21,
  skin: 0xc4956e,
  skinShade: 0xa27552,
} as const;

/** Where the hands grip the rim (radians; 0 is the lip, y down is toward the player). */
const GRIPS = [Math.PI * 0.62, Math.PI * 0.93];

interface Grain {
  a: number;
  r: number;
  size: number;
  color: number;
  /** Dark grains sit under the light layer once stratification exceeds this. */
  layer: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

interface Glint {
  x: number;
  y: number;
  life: number;
}

/** The revealed tail's arc: from this angle (in half-turns) at the head, round this far to the tip. */
const TAIL_FROM = 0.65;
const TAIL_SPAN = 0.7;

interface RevealedPiece {
  piece: GoldPiece;
  x: number;
  y: number;
  rot: number;
}

export class PanView extends Container {
  private readonly body = new Container();
  private readonly contents = new Graphics();
  /** The player's hands on the rim and forearms reaching in from below: they tip and shake with the pan. */
  private readonly hands = new Graphics();
  private readonly spray = new Graphics();
  private readonly vialGraphics = new Graphics();
  /** Under the vial: its name, and the gold in it. */
  private readonly vialLabel = new Text({ text: '', style: { fill: 0xefe6cf, fontSize: 13, fontFamily: 'Georgia, serif', align: 'center' } });
  /** Under the concentrate jar: its name, and how full it is. */
  private readonly jarLabel = new Text({ text: '', style: { fill: 0xefe6cf, fontSize: 13, fontFamily: 'Georgia, serif', align: 'center' } });
  /** Under the classifier's bucket, when there is one here: how many pans are left in it. */
  private readonly bucketLabel = new Text({ text: '', style: { fill: 0xefe6cf, fontSize: 13, fontFamily: 'Georgia, serif', align: 'center' } });

  private radius = 100;
  private rx = 78;
  private ry = 48;
  private time = 0;
  private shakeOffset = 0;
  /** Phase of the shake: the pan rocks toward and away from the lip a few times a second. */
  private shakePhase = 0;

  private pan: Pan | null = null;
  private light: Grain[] = [];
  private dark: Grain[] = [];
  private clayBlobs: Grain[] = [];
  private rockGrains = new Map<number, Grain>();
  private initialBlackSand = 1;
  private initialClay = 1;
  private initialClayBlobs = 0;
  private particles: Particle[] = [];
  private glints: Glint[] = [];
  private revealed: RevealedPiece[] = [];
  private darkSpillCarry = 0;
  /** How far each shake throws the water: -1 away from the lip, +1 toward it. */
  private surge = 0;
  /** Water sheeting over the lip after a stroke toward it: rises with the stroke, drains away after. */
  private sheet = 0;
  /** Strokes of the shake so far, and which way the last one threw the water: for the slosh sound. */
  stroke = { n: 0, toLip: false };
  /** Seconds left of the riffled pan's turn when flipped, and the side it last showed. */
  private flipTime = 0;
  private lastSide: PanSide | null = null;
  /** Material the sim has washed out, held back until a stroke toward the lip carries it over. */
  private pendingSpill: { color: number; size: number }[] = [];
  /** Grain count for this pan's washable layer; a jar pour is a small pile. */
  private lightCount = LIGHT_GRAINS;
  /** Snuffer draws: a nozzle touching the tail, briefly. */
  private snuffs: { t: number; life: number }[] = [];

  constructor() {
    super();
    this.body.addChild(this.contents, this.hands);
    this.bucketLabel.anchor.set(0.5, 0);
    this.vialLabel.anchor.set(0.5, 0);
    this.jarLabel.anchor.set(0.5, 0);
    this.addChild(this.body, this.spray, this.vialGraphics, this.vialLabel, this.jarLabel, this.bucketLabel);
  }

  layout(width: number, height: number, centerX: number, centerY: number): void {
    // Fill short landscape phones without overwhelming a desktop window.
    this.radius = Math.min(width * 0.3, height * 0.4, 260);
    this.rx = this.radius * 0.78;
    this.ry = this.radius * 0.48;
    this.body.position.set(centerX, centerY);
    // Down the right side, below where messages drop from the corner tablet, so a message never
    // hides the vial and jar just when they matter.
    const top = height < 500 ? 104 : 150;
    this.vialGraphics.position.set(width - 90, top);
    this.vialLabel.position.set(width - 90 + 13, top + 116);
    this.bucketLabel.position.set(width - 90 - 98, top + 116);
    this.jarLabel.position.set(width - 90 - 38, top + 116);
  }

  setPan(pan: Pan): void {
    this.pan = pan;
    this.lastSide = pan.side;
    this.initialBlackSand = Math.max(pan.blackSand, 1e-6);
    this.initialClay = Math.max(pan.clay, 1e-6);
    this.revealed = [];
    const concentrate = pan.kind === 'concentrate';
    // A gravel pan starts about 70% washable sand; size a jar pour's pile to match its volume.
    const fullness = Math.min(1, pan.initialLightSand / 0.7);
    this.lightCount = Math.max(20, Math.round(LIGHT_GRAINS * fullness));
    const pileRadius = concentrate ? 0.35 + 0.55 * Math.sqrt(fullness) : 0.9;
    // The sand's grain shows: fine silt as small pale specks, coarse grit as chunky tan grains.
    const size = concentrate ? 1 : 0.55 + 0.9 * pan.grain;
    const palette = concentrate ? COLORS.concentrate : pan.grain < 0.35 ? COLORS.silt : pan.grain > 0.65 ? COLORS.grit : COLORS.light;
    this.light = Array.from({ length: this.lightCount }, () => grain(pileRadius, 1.4 * size, (concentrate ? 2.4 : 3.2) * size, pick(palette)));
    this.dark = Array.from({ length: DARK_GRAINS }, () =>
      grain(concentrate ? pileRadius * 0.8 : 0.75, 1.2, 2.4, pick(concentrate ? COLORS.residue : COLORS.dark)),
    );
    this.clayBlobs = pan.clay > 0.005 ? Array.from({ length: CLAY_BLOBS }, () => grain(0.7, 7, 12, COLORS.clay)) : [];
    this.initialClayBlobs = this.clayBlobs.length;
    this.rockGrains = new Map(pan.rocks.map((rock) => [rock.id, grain(0.7, 10, 18, pick(COLORS.rock))]));
  }

  /**
   * Where a screen point falls along the revealed tail, 0 head .. 1 tip, or null if it's off the
   * tail. Generous, so a finger finds it.
   */
  tailAt(screenX: number, screenY: number): number | null {
    if (this.pan?.phase !== 'revealed') return null;
    const local = this.body.toLocal({ x: screenX, y: screenY });
    const nx = local.x / this.rx;
    const ny = local.y / this.ry;
    const r = Math.hypot(nx, ny);
    if (r < 0.35 || r > 1.1) return null;
    let a = Math.atan2(ny, nx);
    if (a < 0) a += Math.PI * 2;
    const t = (a / Math.PI - TAIL_FROM) / TAIL_SPAN;
    if (t < -0.1 || t > 1.1) return null;
    return Math.min(1, Math.max(0, t));
  }

  /** The snuffer drew at `t` along the tail: sand goes up the nozzle there. */
  snuffed(t: number): void {
    this.snuffs.push({ t, life: 0.45 });
    const near = (g: Grain): boolean => Math.abs((g.a / Math.PI - TAIL_FROM) / TAIL_SPAN - t) < 0.08;
    for (const list of [this.light, this.dark]) {
      let take = 3;
      for (let i = list.length - 1; i >= 0 && take > 0; i--) {
        if (near(list[i]!)) {
          list.splice(i, 1);
          take -= 1;
        }
      }
    }
  }

  /** Rock under a screen point, if any, so it can be raked out. */
  rockAt(screenX: number, screenY: number): number | null {
    const local = this.body.toLocal({ x: screenX, y: screenY });
    for (const [id, g] of this.rockGrains) {
      const p = this.grainPos(g, 0);
      if (Math.hypot(local.x - p.x, local.y - p.y) < g.size * this.scaleFactor + 6) return id;
    }
    return null;
  }

  /**
   * `bucket` is the classifier's bucket when one is in use here (volume and capacity), so the
   * player can see what's left to pan without walking back to it.
   */
  update(
    dt: number,
    session: PanningSession,
    controls: PanControls,
    events: PanStepEvents | null,
    bucket: { volume: number; capacity: number } | null = null,
  ): void {
    const pan = session.pan;
    if (!pan) return;
    if (pan !== this.pan) this.setPan(pan);
    this.time += dt;

    // Tip the whole pan toward the lip (right side), and jitter it while shaking.
    // Shaking rocks the pan toward and away from the lip; tipped, each rock throws water over it.
    const shaking = controls.shake > 0 && pan.phase === 'working';
    if (shaking) this.shakePhase += dt * Math.PI * 2 * 3;
    this.shakeOffset = shaking ? Math.sin(this.shakePhase) * 7 : this.shakeOffset * 0.8;
    this.body.rotation = controls.tilt * 0.22;
    this.body.pivot.x = -this.shakeOffset;
    // Flipping a riffled pan: it turns round in the hands, narrowing and widening again.
    if (pan.side !== this.lastSide) {
      this.flipTime = 0.35;
      this.lastSide = pan.side;
    }
    this.flipTime = Math.max(0, this.flipTime - dt);
    this.body.scale.x = 1 - 0.75 * Math.sin((this.flipTime / 0.35) * Math.PI);

    const before = this.surge;
    this.surge = shaking ? Math.max(-1, Math.min(1, Math.sin(this.shakePhase) * (0.4 + controls.tilt))) : this.surge * 0.8;
    // Each stroke throws the water against the wall: toward the lip, then back.
    if (shaking && before <= 0.2 && this.surge > 0.2) this.stroke = { n: this.stroke.n + 1, toLip: true };
    else if (shaking && before >= -0.2 && this.surge < -0.2) this.stroke = { n: this.stroke.n + 1, toLip: false };
    const pour = pan.phase === 'working' ? Math.max(0, this.surge) * Math.min(1, controls.tilt * 1.6) : 0;
    this.sheet = Math.max(pour, this.sheet - dt * 2.5);
    if (pan.phase === 'working') this.animateWorking(dt, pan, controls, events);
    else if (pan.phase === 'revealed' && this.revealed.length === 0) this.fanOut(pan);
    this.releaseSpill(pan.phase !== 'working');

    this.updateParticles(dt);
    this.snuffs = this.snuffs.filter((sn) => (sn.life -= dt) > 0);
    this.draw(pan, controls);
    this.drawVial(session, bucket);
  }

  private animateWorking(dt: number, pan: Pan, controls: PanControls, events: PanStepEvents | null): void {
    // Shaking jostles the loose sand; the surge itself is drawn as a shift toward the lip.
    const jostle = controls.shake * 0.02;
    if (jostle > 0) {
      for (const g of this.light) {
        g.r = Math.min(0.92, Math.max(0.05, g.r + (Math.random() - 0.5) * jostle));
        g.a += (Math.random() - 0.5) * jostle * 2;
      }
    }

    // Grains leave in the order they sit nearest the lip, and fly out over it.
    const lightTarget = Math.round((pan.lightSand / pan.initialLightSand) * this.lightCount);
    while (this.light.length > lightTarget) this.spill(this.removeNearestLip(this.light, controls.tilt));
    const darkTarget = Math.round((pan.blackSand / this.initialBlackSand) * DARK_GRAINS);
    while (this.dark.length > darkTarget) this.spill(this.removeNearestLip(this.dark, controls.tilt));
    // Even a little black-sand loss must be visible: carry fractional grains forward as a dark streak.
    if (events && events.darkSpilled > 0) {
      this.darkSpillCarry += (events.darkSpilled / this.initialBlackSand) * DARK_GRAINS * 4;
      while (this.darkSpillCarry >= 1) {
        this.darkSpillCarry -= 1;
        this.pendingSpill.push({ color: pick(COLORS.dark), size: 2 });
      }
    }
    // Scale against the blobs the pan started with, not the ones left: otherwise every frame
    // halves what's shown, and rounding up keeps one blob forever.
    const clayTarget = Math.ceil((pan.clay / this.initialClay) * this.initialClayBlobs);
    while (this.clayBlobs.length > clayTarget && pan.clay < this.initialClay) {
      // Clay that breaks up just clouds the water (drawn as murk), so the blob simply goes.
      this.removeNearestLip(this.clayBlobs, controls.tilt);
    }
    for (const id of [...this.rockGrains.keys()]) if (!pan.rocks.some((r) => r.id === id)) this.rockGrains.delete(id);

    if (events?.state === 'aggressive') {
      // Whitewater only breaks over the lip on a stroke toward it.
      const wash = controls.shake * controls.tilt;
      if (this.surge > 0.2) for (let i = 0; i < Math.ceil(wash * 4); i++) this.spillAtLip(COLORS.spray, 1.5, true);
    }
    // Gold going over the lip flashes as it goes: the clearest sign of washing too hard.
    for (let i = 0; i < (events?.goldLost ?? 0); i++) this.pendingSpill.push({ color: COLORS.goldBright, size: 2 });
    if (events && events.glints > 0 && this.dark.length > 0) {
      const g = pick(this.dark);
      const p = this.grainPos(g, controls.tilt * 0.08);
      this.glints.push({ x: p.x, y: p.y, life: 0.35 });
    }
    this.glints = this.glints.filter((glint) => (glint.life -= dt) > 0);
  }

  /** On reveal, the concentrate fans out into a crescent tail and the visible gold sits in it. */
  private fanOut(pan: Pan): void {
    // A comet: thick at the head, thinning toward the tip. A jar pan's black sand is all tail.
    const tail = pan.kind === 'concentrate' ? [...this.dark, ...this.light] : this.dark;
    for (const g of tail) {
      const t = Math.random() ** 1.4;
      g.a = Math.PI * (TAIL_FROM + TAIL_SPAN * t);
      g.r = 0.7 + (Math.random() - 0.5) * 0.3 * (1 - t * 0.7);
    }
    this.revealed = pan.visible.map((piece) => {
      const a = Math.PI * (0.7 + Math.random() * 0.45);
      const r = 0.6 + Math.random() * 0.22;
      return { piece, x: Math.cos(a) * r * this.rx, y: Math.sin(a) * r * this.ry, rot: Math.random() * Math.PI };
    });
    if (this.revealed.length === 0) this.revealed.push({ piece: { id: -1, size: 'fine', mg: 0 }, x: 0, y: 0, rot: 0 });
  }

  private draw(pan: Pan, controls: PanControls): void {
    const g = this.contents.clear();
    const s = this.scaleFactor;
    const R = this.radius;

    // The pan: rolled rim catching the light on its far side, the sloped wall, then the floor.
    // The riffled pan is green plastic, not steel.
    const plastic = pan.riffled;
    g.ellipse(0, 0, R, R * 0.62).fill(plastic ? COLORS.plasticBody : COLORS.panBody).stroke({ width: R * 0.06, color: plastic ? COLORS.plasticRim : COLORS.panRim });
    g.poly(ellipseArc(0, 0, R, R * 0.62, Math.PI * 1.05, Math.PI * 1.75), false).stroke({ width: R * 0.025, color: COLORS.rimLight, alpha: 0.7 });
    g.ellipse(0, R * 0.03, (R + this.rx) / 2, (R * 0.62 + this.ry) / 2).fill(plastic ? COLORS.plasticWall : COLORS.wall);
    if (plastic) this.drawRiffles(g, pan);
    g.ellipse(0, 0, this.rx, this.ry).fill(plastic ? COLORS.plasticFloor : COLORS.panFloor);

    // Tilt pools material toward the lip; each shake surges the loose light sand most,
    // settled heavies less, and rocks and clay hardly at all.
    const working = pan.phase === 'working';
    const lightShift = working ? controls.tilt * 0.28 + this.surge * 0.25 : 0;
    const darkShift = working ? controls.tilt * 0.08 + this.surge * 0.1 * (1 - pan.stratification * 0.6) : 0;
    const heavyShift = working ? this.surge * 0.04 : 0;
    const settled = pan.stratification;

    if (pan.phase !== 'emptied') {
      for (const d of this.dark) if (d.layer <= settled || pan.phase === 'revealed') this.dot(g, d, darkShift, s);
      for (const l of this.light) this.dot(g, l, lightShift, s);
      if (pan.phase === 'working') for (const d of this.dark) if (d.layer > settled) this.dot(g, d, darkShift, s);
      for (const c of this.clayBlobs) this.dot(g, c, heavyShift, s);
      for (const r of this.rockGrains.values()) {
        this.drawPebble(g, r, this.grainPos(r, heavyShift), s);
      }
    }

    for (const rp of pan.phase === 'revealed' ? this.revealed : []) {
      if (rp.piece.id < 0) continue;
      const size = (rp.piece.size === 'fine' ? 1.3 : rp.piece.size === 'flake' ? 3 : 6) * s;
      const shimmer = 0.75 + 0.25 * Math.sin(this.time * 5 + rp.piece.id);
      if (rp.piece.size === 'fine') g.circle(rp.x, rp.y, size).fill({ color: COLORS.gold, alpha: shimmer });
      else g.poly(nuggetShape(rp.x, rp.y, size, rp.rot)).fill({ color: COLORS.gold, alpha: shimmer }).stroke({ width: 1, color: COLORS.goldBright, alpha: shimmer * 0.6 });
    }

    // Water film: pools toward the lip as the pan tips; clay and fines turn it brown.
    // Clay stirred up in the pan, or a muddy wash tub it's dipped in.
    const murk = Math.min(1, Math.max(pan.turbidity * 1.5, pan.waterMurk * 0.8));
    const waterColor = lerpColor(COLORS.water, COLORS.mud, murk);
    g.ellipse(controls.tilt * this.rx * 0.3 + this.surge * this.rx * 0.15, 0, this.rx * (1 - controls.tilt * 0.3), this.ry * 0.95)
      .fill({ color: waterColor, alpha: 0.18 + murk * 0.55 });

    // On a wash stroke the water sheets over the lip, thicker the harder the stroke and the tip.
    const sheet = this.sheet;
    if (sheet > 0.05) {
      // A thin film over the rim, and strands falling off it into the creek.
      const out = R * (0.02 + 0.05 * sheet);
      const film = lerpColor(waterColor, COLORS.spray, 0.35);
      const inner = ellipseArc(0, 0, R * 0.97, R * 0.6, -0.42, 0.42);
      const outer = ellipseArc(out, 0, R + out, R * 0.62 + out * 0.3, 0.38, -0.38);
      g.poly([...inner, ...outer]).fill({ color: film, alpha: 0.2 + 0.35 * sheet });
      for (let i = 0; i < 7; i++) {
        const a = -0.34 + (i / 6) * 0.68;
        const x = out + Math.cos(a) * (R + out);
        const y = Math.sin(a) * (R * 0.62 + out * 0.3);
        const fall = R * (0.06 + 0.12 * sheet) * (0.7 + 0.3 * Math.sin(this.time * 9 + i * 2.1));
        g.moveTo(x, y).quadraticCurveTo(x + fall * 0.5, y, x + fall * 0.6, y + fall).stroke({ width: (1.2 + sheet) * s, color: COLORS.spray, alpha: 0.35 * sheet });
      }
    }

    this.drawHands();

    // The snuffer's nozzle, touched to the tail where it drew.
    for (const sn of this.snuffs) {
      const a = Math.PI * (TAIL_FROM + TAIL_SPAN * sn.t);
      const x = Math.cos(a) * 0.7 * this.rx;
      const y = Math.sin(a) * 0.7 * this.ry;
      const k = sn.life / 0.45;
      g.moveTo(x, y).lineTo(x - 10 * s, y - 34 * s).stroke({ width: 3 * s, color: 0xd8d4c8, alpha: k });
      g.circle(x, y, 6 * s * (1.4 - k)).stroke({ width: 1.5, color: 0xd8d4c8, alpha: k * 0.7 });
    }

    for (const glint of this.glints) {
      const a = glint.life / 0.35;
      const k = 7 * s * a;
      g.moveTo(glint.x - k, glint.y).lineTo(glint.x + k, glint.y).moveTo(glint.x, glint.y - k).lineTo(glint.x, glint.y + k)
        .stroke({ width: 1.5, color: COLORS.goldBright, alpha: a });
    }

    const spray = this.spray.clear();
    for (const p of this.particles) spray.circle(p.x, p.y, p.size).fill({ color: p.color, alpha: Math.min(1, p.life / p.maxLife + 0.2) });
  }

  /** A wet creek stone: its shadow on the floor, a darker underside, and light caught on top. */
  private drawPebble(g: Graphics, rock: Grain, p: { x: number; y: number }, s: number): void {
    const size = rock.size * s;
    const outline = pebbleOutline(rock.layer, size);
    const at = (dx: number, dy: number, k: number): number[] => outline.map((v, i) => (i % 2 === 0 ? p.x + dx + v * k : p.y + dy + v * k));
    g.ellipse(p.x + size * 0.18, p.y + size * 0.38, size * 1.05, size * 0.62).fill({ color: COLORS.rockEdge, alpha: 0.5 });
    g.poly(at(0, 0, 1)).fill(lerpColor(rock.color, COLORS.rockEdge, 0.42)).stroke({ width: 1.2, color: COLORS.rockEdge });
    // The lit top sits up and to the left, leaving the darker underside showing below it.
    g.poly(at(-size * 0.07, -size * 0.14, 0.76)).fill(rock.color);
    g.poly(at(-size * 0.18, -size * 0.25, 0.36)).fill({ color: lerpColor(rock.color, 0xffffff, 0.35), alpha: 0.8 });
  }

  /**
   * The riffles moulded into one side of the wall: toward the lip (right) riffles-first, the far
   * side once flipped. Toward the lip, black sand caught in the grooves shows as dark bands.
   */
  private drawRiffles(g: Graphics, pan: Pan): void {
    const R = this.radius;
    const toLip = pan.side === 'riffles';
    const centre = toLip ? 0 : Math.PI;
    // Heavies settle into the grooves as the pan is worked.
    const caught = toLip && pan.phase !== 'emptied' ? Math.min(1, pan.blackSand / this.initialBlackSand) * Math.min(1, pan.stratification * 1.3) : 0;
    for (let i = 0; i < 4; i++) {
      const k = 0.2 + i * 0.2;
      const rx = this.rx + (R - this.rx) * k;
      const ry = this.ry + (R * 0.62 - this.ry) * k;
      const arc = ellipseArc(0, R * 0.02, rx, ry, centre - 0.75, centre + 0.75);
      g.poly(arc, false).stroke({ width: R * 0.025, color: COLORS.riffle });
      if (caught > 0.02) g.poly(ellipseArc(0, R * 0.02 + 2, rx, ry, centre - 0.6, centre + 0.6), false).stroke({ width: R * 0.018, color: COLORS.dark[0], alpha: 0.35 + 0.5 * caught });
    }
  }

  /** Two hands gripping the near rim, forearms in rolled flannel sleeves reaching in from below. */
  private drawHands(): void {
    const h = this.hands.clear();
    const R = this.radius;
    for (const a of GRIPS) {
      const gx = Math.cos(a) * R;
      const gy = Math.sin(a) * R * 0.62;
      // The forearm runs out and down from the grip, toward the player.
      const dx = Math.cos(a) * 0.55;
      const dy = 1;
      // Long enough to run off the bottom of the screen: the arms come from the player, not the water.
      const len = R * 2.4;
      const ex = gx + dx * len;
      const ey = gy + dy * len;
      h.moveTo(gx + dx * R * 0.2, gy + dy * R * 0.2).lineTo(gx + dx * R * 0.5, gy + dy * R * 0.5).stroke({ width: R * 0.17, color: COLORS.skin });
      h.moveTo(gx + dx * R * 0.45, gy + dy * R * 0.45).lineTo(ex, ey).stroke({ width: R * 0.22, color: COLORS.sleeve });
      h.moveTo(gx + dx * R * 0.45, gy + dy * R * 0.45).lineTo(gx + dx * R * 0.5, gy + dy * R * 0.5).stroke({ width: R * 0.23, color: COLORS.sleeveDark });
      // The hand: its back outside the rim along the forearm, fingers wrapped over into the pan.
      const along = Math.atan2(dy, dx);
      h.poly(blob(gx + dx * R * 0.1, gy + R * 0.1, R * 0.12, R * 0.085, along)).fill(COLORS.skin).stroke({ width: 1, color: COLORS.skinShade });
      const tangent = a + Math.PI / 2;
      const fx = Math.cos(a) * R * 0.93;
      const fy = Math.sin(a) * R * 0.62 * 0.93;
      h.poly(blob(fx, fy, R * 0.1, R * 0.04, Math.atan2(Math.sin(tangent) * 0.62, Math.cos(tangent)))).fill(COLORS.skin).stroke({ width: 1, color: COLORS.skinShade });
      for (let f = -1; f <= 1; f++) {
        const t = f * 0.055;
        const px = Math.cos(a + t) * R * 0.93;
        const py = Math.sin(a + t) * R * 0.62 * 0.93;
        h.moveTo(px + Math.cos(a) * R * 0.03, py + Math.sin(a) * R * 0.02).lineTo(px - Math.cos(a) * R * 0.03, py - Math.sin(a) * R * 0.02);
      }
      h.stroke({ width: 1, color: COLORS.skinShade });
    }
  }

  private drawVial(session: PanningSession, bucket: { volume: number; capacity: number } | null): void {
    const v = this.vialGraphics.clear();
    const mg = session.vialMg;
    const fill = Math.min(1, mg / 60);
    v.roundRect(0, 0, 26, 110, 10).fill({ color: 0xdfe8e6, alpha: 0.12 }).stroke({ width: 2, color: 0xdfe8e6, alpha: 0.5 });
    if (fill > 0) v.roundRect(3, 107 - 104 * fill, 20, 104 * fill, 8).fill(COLORS.gold);
    v.rect(4, -6, 18, 8).fill(0x6b4f35);

    const jarFill = Math.min(1, session.jar.blackSand / session.jarCapacity);
    v.roundRect(-58, 50, 40, 60, 6).fill({ color: 0xdfe8e6, alpha: 0.1 }).stroke({ width: 2, color: 0xdfe8e6, alpha: 0.4 });
    if (jarFill > 0) v.roundRect(-55, 107 - 54 * jarFill, 34, 54 * jarFill, 4).fill(COLORS.dark[1]);

    this.vialLabel.text = `Vial\n${mg.toFixed(1)} mg`;
    this.jarLabel.text = `Jar\n${Math.round(jarFill * 100)}%`;

    // The snuffer bottle, while it's in use: sand drawn up, specks in it, cloudy when overdrawn.
    const pan = session.pan;
    if (pan && session.owns('snuffer') && (pan.phase === 'revealed' || pan.bottle.sand > 0)) {
      const bx = -170;
      const sandFill = Math.min(1, pan.bottle.sand / (PAN_TUNING.bottleClear * 1.6));
      const cloudy = pan.bottleCloudy;
      v.roundRect(bx, 64, 30, 46, 9).fill({ color: cloudy ? 0x6b5a3a : 0xdfe8e6, alpha: cloudy ? 0.45 : 0.12 }).stroke({ width: 2, color: 0xdfe8e6, alpha: 0.45 });
      v.moveTo(bx + 15, 64).lineTo(bx + 15, 44).stroke({ width: 3, color: 0xdfe8e6, alpha: 0.45 });
      if (sandFill > 0) v.roundRect(bx + 3, 107 - 40 * sandFill, 24, 40 * sandFill, 6).fill(COLORS.dark[1]);
      // Specks show through a clear bottle; a cloudy one hides them.
      if (!cloudy) {
        pan.bottle.gold.slice(0, 14).forEach((_, i) => v.circle(bx + 7 + ((i * 7) % 17), 104 - Math.floor(i / 3) * 5, 1.6).fill(COLORS.goldBright));
      }
    }

    // The classifier's bucket of screened dirt: what's left to pan from it. Shown only with
    // something in it, so an empty one doesn't sit beside a jar pan.
    this.bucketLabel.visible = bucket !== null && bucket.volume >= 0.005;
    if (!bucket || bucket.volume < 0.005) return;
    const bFill = Math.min(1, bucket.volume / bucket.capacity);
    v.poly([-126, 58, -70, 58, -76, 110, -120, 110]).fill({ color: 0x7a7f86, alpha: 0.35 }).stroke({ width: 2, color: 0xdfe8e6, alpha: 0.4 });
    if (bFill > 0.002) {
      const top = 108 - 48 * bFill;
      const inset = 6 * (1 - bFill);
      v.poly([-123 + inset, top, -73 - inset, top, -78, 107, -118, 107]).fill(0x8b7a5a);
    }
    const pans = Math.ceil(bucket.volume / PAN_VOLUME - 0.05);
    this.bucketLabel.text = `${pans} pan${pans === 1 ? '' : 's'} left`;
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.vy += 400 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  private spill(g: Grain | undefined): void {
    if (g) this.pendingSpill.push({ color: g.color, size: g.size * this.scaleFactor * 0.8 });
  }

  /**
   * Pour held-back material over the lip in waves, on strokes toward it. Anything left when the
   * pan stops working, or a big backlog, goes at once so nothing is silently dropped.
   */
  private releaseSpill(flush: boolean): void {
    const queue = this.pendingSpill;
    if (queue.length === 0) return;
    const count = flush || queue.length > 40 ? queue.length : this.surge > 0.2 ? Math.ceil(queue.length / 3) : 0;
    for (const item of queue.splice(0, count)) this.spillAtLip(item.color, item.size);
  }

  private spillAtLip(color: number, size: number, isSpray = false): void {
    const lipY = (Math.random() - 0.5) * this.ry * 0.9;
    const lip = this.toLocal(this.body.toGlobal({ x: this.radius * 0.98, y: lipY }));
    const life = isSpray ? 0.35 : 0.7;
    this.particles.push({
      x: lip.x,
      y: lip.y,
      vx: 60 + Math.random() * (isSpray ? 160 : 70),
      vy: isSpray ? -80 - Math.random() * 120 : -10 + Math.random() * 30,
      life,
      maxLife: life,
      size,
      color,
    });
  }

  private removeNearestLip(grains: Grain[], tilt: number): Grain | undefined {
    let best = -1;
    let bestX = -Infinity;
    for (let i = 0; i < grains.length; i++) {
      const g = grains[i];
      if (!g) continue;
      const x = this.grainPos(g, tilt * 0.28).x + Math.random() * this.rx * 0.5;
      if (x > bestX) {
        bestX = x;
        best = i;
      }
    }
    return best >= 0 ? grains.splice(best, 1)[0] : undefined;
  }

  private grainPos(g: Grain, shift: number): { x: number; y: number } {
    return { x: Math.cos(g.a) * g.r * this.rx + shift * this.rx, y: Math.sin(g.a) * g.r * this.ry };
  }

  private dot(g: Graphics, grainToDraw: Grain, shift: number, s: number): void {
    const p = this.grainPos(grainToDraw, shift);
    g.circle(p.x, p.y, grainToDraw.size * s).fill(grainToDraw.color);
  }

  /** Grain sizes are authored for a ~300px pan and scale with it. */
  private get scaleFactor(): number {
    return this.radius / 150;
  }
}

function grain(maxR: number, minSize: number, maxSize: number, color: number): Grain {
  return {
    a: Math.random() * Math.PI * 2,
    r: Math.sqrt(Math.random()) * maxR,
    size: minSize + Math.random() * (maxSize - minSize),
    color,
    layer: Math.random(),
  };
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T;
}

function nuggetShape(x: number, y: number, size: number, rot: number): number[] {
  const points: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = rot + (i / 7) * Math.PI * 2;
    const r = size * (0.7 + 0.3 * Math.sin(i * 2.7 + rot * 3));
    points.push(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.75);
  }
  return points;
}

/** A rotated ellipse, as polygon points. */
function blob(cx: number, cy: number, rx: number, ry: number, rot: number): number[] {
  const points: number[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    points.push(cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot));
  }
  return points;
}

/** Points along an ellipse from angle `from` to `to` (radians), for rim highlights and the lip sheet. */
function ellipseArc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): number[] {
  const points: number[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    points.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
  }
  return points;
}

function lerpColor(a: number, b: number, t: number): number {
  const ch = (shift: number): number => {
    const ca = (a >> shift) & 0xff;
    const cb = (b >> shift) & 0xff;
    return Math.round(ca + (cb - ca) * t) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}
