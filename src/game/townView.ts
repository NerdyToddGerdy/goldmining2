import { Container, Graphics, Text } from 'pixi.js';
import type { PanningSession } from '../sim';

/**
 * The assay office in town: a counter and a balance scale. The vial's gold sits in the scale's
 * pan and tips the beam by its weight; the sale itself happens through the HUD.
 */
export class TownView extends Container {
  private readonly g = new Graphics();
  private readonly sign = new Text({ text: 'ASSAY OFFICE · GOLD BOUGHT', style: { fill: 0xe8d9a8, fontSize: 22, fontFamily: 'Georgia, serif', letterSpacing: 2 } });
  private width_ = 800;
  private height_ = 600;
  private tip = 0;
  private time = 0;

  constructor() {
    super();
    this.sign.anchor.set(0.5, 0);
    this.addChild(this.g, this.sign);
  }

  layout(width: number, height: number): void {
    this.width_ = width;
    this.height_ = height;
    // Below the hint line; a short screen has no room for both, and the panel names the place.
    this.sign.visible = height >= 500;
    this.sign.position.set(width / 2, Math.max(54, height * 0.08));
  }

  /** A four-pane window onto the hills. */
  private drawWindow(g: Graphics, x: number, y: number, w: number, h: number): void {
    g.rect(x - 9, y - 9, w + 18, h + 18).fill(0x2c1e12);
    g.rect(x, y, w, h).fill(0xe0b878);
    g.rect(x, y, w, h * 0.45).fill(0xcfc39a);
    g.poly([x, y + h * 0.7, x + w * 0.22, y + h * 0.42, x + w * 0.4, y + h * 0.6, x + w * 0.68, y + h * 0.3, x + w, y + h * 0.62, x + w, y + h, x, y + h]).fill(0x8a7a50);
    g.poly([x, y + h * 0.82, x + w * 0.35, y + h * 0.7, x + w * 0.7, y + h * 0.84, x + w, y + h * 0.74, x + w, y + h, x, y + h]).fill(0x5f6338);
    g.rect(x + w / 2 - 3, y, 6, h).fill(0x6b4a2c);
    g.rect(x, y + h / 2 - 3, w, 6).fill(0x6b4a2c);
    g.rect(x, y, w, h).stroke({ width: 6, color: 0x6b4a2c });
    g.rect(x - 14, y + h + 4, w + 28, 9).fill(0x7a5534);
  }

  /** A shelf of sample jars under the window, standing on the counter. */
  private drawShelves(g: Graphics, x: number, y: number, w: number): void {
    const jars = Math.max(3, Math.floor(w / 36));
    const step = w / jars;
    const size = Math.min(1, this.height_ / 640);
    const fills = [0xc8a64a, 0x2c2b29, 0x9c8f78, 0x8a4f34, 0x5f6b52];
    for (let i = 0; i < jars; i++) {
      const h = (i % 3 === 1 ? 34 : 28) * size;
      const jx = x + i * step + (step - 22) / 2;
      g.roundRect(jx, y - h, 22, h, 4).fill({ color: 0xcfd9c8, alpha: 0.3 });
      g.roundRect(jx + 2, y - h * 0.58, 18, h * 0.58 - 2, 3).fill(fills[i % fills.length]!);
      g.rect(jx + 2, y - h - 4, 18, 5).fill(0x8a6f33);
      g.rect(jx + 4, y - h + 3, 2, h - 8).fill({ color: 0xffffff, alpha: 0.35 });
    }
    g.rect(x - 14, y, w + 28, 8).fill(0x7a5534);
    for (const bx of [x + 4, x + w - 12]) g.poly([bx, y + 8, bx + 8, y + 8, bx + 8, y + 24]).fill(0x3a2a1c);
  }

  /** The counter: a worn top with a bright edge, and a panelled front. */
  private drawCounter(g: Graphics, W: number, H: number, y: number): void {
    const lip = 34;
    g.rect(0, y, W, H - y).fill(0x4f351f);
    g.rect(0, y, W, lip).fill(0x80593a);
    g.rect(0, y, W, 3).fill(0xa97b4e);
    for (let i = 0; i < W / 130; i++) {
      const gx = (i * 130 + 37) % W;
      g.moveTo(gx, y + 12 + (i % 3) * 6).lineTo(gx + 70, y + 12 + (i % 3) * 6);
    }
    g.stroke({ width: 1.5, color: 0x5c3f27, alpha: 0.6 });
    g.rect(0, y + lip, W, 7).fill({ color: 0x000000, alpha: 0.28 });
    const count = Math.max(3, Math.round(W / 210));
    const pw = W / count;
    for (let i = 0; i < count; i++) {
      const px = i * pw + 16;
      const py = y + lip + 24;
      const ph = Math.max(0, H - py - 22);
      if (ph < 20) break;
      g.rect(px, py, pw - 32, ph).fill(0x5c3f27).stroke({ width: 3, color: 0x3a2716 });
      g.moveTo(px + 5, py + ph - 5).lineTo(px + pw - 37, py + ph - 5).stroke({ width: 2, color: 0x7a5534, alpha: 0.7 });
    }
  }

  update(dt: number, session: PanningSession): void {
    this.time += dt;
    const W = this.width_;
    const H = this.height_;
    const counterY = H * 0.62;
    const g = this.g.clear();

    // Plank wall, window light, and the counter.
    g.rect(0, 0, W, H).fill(0x4a3624);
    for (let x = 0; x < W; x += 46) g.moveTo(x, 0).lineTo(x, counterY).stroke({ width: 2, color: 0x3a2a1c });
    // Lamplight behind the scale, so the eye goes to the weighing.
    for (let i = 5; i > 0; i--) g.ellipse(W / 2, counterY - H * 0.2, W * 0.07 * i, H * 0.075 * i).fill({ color: 0xe8b65a, alpha: 0.035 });
    this.drawWindow(g, W * 0.07, counterY - H * 0.4, Math.min(W * 0.17, 210), H * 0.25);
    this.drawShelves(g, W * 0.07, counterY - H * 0.06, Math.min(W * 0.17, 210));
    this.drawCounter(g, W, H, counterY);

    // Balance scale: beam tips toward the gold, easing as weight changes.
    const mg = session.vialMg;
    const target = Math.min(0.28, Math.sqrt(mg) * 0.02);
    this.tip += (target - this.tip) * Math.min(1, dt * 3);
    const cx = W / 2;
    const postTop = counterY - H * 0.34;
    const arm = Math.min(W * 0.16, 170);
    g.rect(cx - 5, postTop, 10, counterY - postTop).fill(0xa8893f);
    g.rect(cx - 5, postTop, 3, counterY - postTop).fill(0xd9bd6c);
    g.roundRect(cx - 52, counterY - 8, 104, 12, 3).fill(0x8a6f33);
    g.roundRect(cx - 34, counterY - 18, 68, 11, 3).fill(0xa8893f);
    const dx = Math.cos(this.tip) * arm;
    const dy = Math.sin(this.tip) * arm;
    const left = { x: cx - dx, y: postTop + dy };
    const right = { x: cx + dx, y: postTop - dy };
    g.moveTo(left.x, left.y).lineTo(right.x, right.y).stroke({ width: 5, color: 0xc8a64a });
    g.circle(cx, postTop, 7).fill(0xc8a64a);
    for (const end of [left, right]) {
      const panY = end.y + 70;
      g.moveTo(end.x, end.y).lineTo(end.x - 34, panY).moveTo(end.x, end.y).lineTo(end.x + 34, panY).stroke({ width: 1.5, color: 0x9a8a60 });
      g.ellipse(end.x, panY, 40, 8).fill(0xb8943f);
    }

    // The gold on the left pan: a small heap that grows with weight and catches the light.
    if (mg > 0) {
      const heap = Math.min(22, 4 + Math.sqrt(mg) * 1.2);
      const panY = left.y + 70;
      g.ellipse(left.x, panY - heap * 0.35, heap, heap * 0.45).fill(0xe6b940);
      const shimmer = 0.5 + 0.5 * Math.sin(this.time * 4);
      g.circle(left.x - heap * 0.3, panY - heap * 0.5, 2).fill({ color: 0xfff0a8, alpha: shimmer });
    }
    // Brass weights on the right pan balance it out.
    const weights = Math.min(5, Math.ceil(Math.sqrt(mg) / 3));
    for (let i = 0; i < weights; i++) g.rect(right.x - 24 + i * 10, right.y + 58 - (i % 2) * 4, 8, 10).fill(0x8a6f33);
  }
}
