import Phaser from "phaser";
import type { InteractCallback, MemoryObject, NearbyCallback, SitCallback, SleepCallback } from "./types";

type SceneCallbacks = {
  onInteract: InteractCallback;
  onNearby: NearbyCallback;
  onSleepChange?: SleepCallback;
  onSitChange?: SitCallback;
};

type WallPiece = {
  g: Phaser.GameObjects.Graphics;
  axis: "x" | "y";
  fixed: number;
  a: number;
  b: number;
};

type Point = { x: number; y: number };

type Furniture = {
  id: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  d: number;
  height: number;
  solid?: boolean;
};

const TILE_W = 46;
const TILE_H = 23;
const HALF_W = TILE_W / 2;
const HALF_H = TILE_H / 2;
const ORIGIN = { x: 540, y: 200 };
const MAP_SIZE = 18;

const INTERACTABLES: MemoryObject[] = [
  {
    id: "family-table",
    label: "Meja makan",
    category: "Keluarga",
    description: "Tempat menyimpan cerita tentang keluarga, obrolan, dan momen sederhana di rumah.",
    x: 3.75, y: 4.45, w: 1.0, d: 0.8,
  },
  {
    id: "bedroom-desk",
    label: "Meja kerja",
    category: "Pencapaian",
    description: "Simpan cerita tentang proyek, pekerjaan, ide, dan hal-hal yang berhasil kamu selesaikan.",
    x: 15.8, y: 4.85, w: 1.0, d: 0.7,
  },
  {
    id: "bookshelf",
    label: "Rak buku",
    category: "Pendidikan",
    description: "Tempat untuk mengingat pelajaran, perjalanan belajar, dan pengetahuan yang pernah kamu dapatkan.",
    x: 9.75, y: 4.75, w: 1.0, d: 0.7,
  },
  {
    id: "bed",
    label: "Tempat tidur",
    category: "Jurnal pribadi",
    description: "Ruang kecil untuk menulis refleksi, harapan, dan cerita sehari-hari.",
    x: 11.15, y: 2.35, w: 1.2, d: 0.9,
  },
  {
    id: "photo-wall",
    label: "Dinding foto",
    category: "Momen",
    description: "Kumpulan foto dan momen penting yang ingin kamu simpan.",
    x: 0.45, y: 13.0, w: 0.9, d: 0.9,
  },
  {
    id: "tv",
    label: "Televisi",
    category: "Hiburan",
    description: "Kenangan tentang film, musik, permainan, atau hiburan favorit.",
    x: 2.9, y: 8.35, w: 1.0, d: 0.7,
  },
  {
    id: "sofa",
    label: "Sofa",
    category: "Santai",
    description: "Duduk santai di ruang tamu sambil menonton televisi.",
    x: 2.9, y: 13.0, w: 1.0, d: 0.9,
  },
  {
    id: "bathroom-mirror",
    label: "Cermin kamar mandi",
    category: "Refleksi diri",
    description: "Catatan kecil tentang perubahan diri dan hal-hal yang ingin kamu perbaiki.",
    x: 12.7, y: 14.35, w: 0.9, d: 0.7,
  },
];

export class HouseScene extends Phaser.Scene {
  private callbacks: SceneCallbacks;
  private player!: Phaser.GameObjects.Sprite;
  private facing: "down" | "left" | "right" | "up" = "down";
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private playerPos = { x: 4.8, y: 16.7 };
  private preSleepPos = { x: 11.75, y: 3.9 };
  private preSitPos = { x: 5.2, y: 13.45 };
  private isSleeping = false;
  private isSitting = false;
  private sleepBlanket!: Phaser.GameObjects.Graphics;
  private sofaBackrest!: Phaser.GameObjects.Graphics;
  private sleepZzz!: Phaser.GameObjects.Text;
  private colliders: Furniture[] = [];
  private furnitureGraphics: { g: Phaser.GameObjects.Graphics; item: Furniture }[] = [];
  private wallPieces: WallPiece[] = [];
  private nearby: MemoryObject | null = null;
  private marker!: Phaser.GameObjects.Graphics;
  private movedAt = 0;

  constructor(callbacks: SceneCallbacks) {
    super({ key: "HouseScene" });
    this.callbacks = callbacks;
  }

  preload() {
    this.load.spritesheet("avatar-walk", "/assets/character/walk-sheet.png", {
      frameWidth: 256,
      frameHeight: 256,
    });
    this.load.image("avatar-sleep", "/assets/character/sleep-avatar.png");
    this.load.image("avatar-sit", "/assets/character/sit-avatar.png");
  }

  create() {
    this.cameras.main.setBackgroundColor("#211d29");
    this.drawBackdrop();
    this.drawFloor();
    this.drawWalls();
    this.drawRoomDetails();
    this.createFurniture();
    this.createWalkAnimations();

    const p = this.iso(this.playerPos.x, this.playerPos.y);
    this.player = this.add.sprite(p.x, p.y, "avatar-walk", 0);
    this.player.setDisplaySize(104, 104);
    this.player.setOrigin(0.5, 0.97);
    this.player.setDepth(p.y + 4);

    this.marker = this.add.graphics();
    this.marker.setDepth(2000);

    // Cozy blanket & sofa backrest overlays for sleep/sit depth layering.
    this.sleepBlanket = this.add.graphics();
    this.box(this.sleepBlanket, 9.94, 1.55, 3.62, 1.85, 14, 0x52617f, 0x3d4c68, 0x334159, 21);
    this.sleepBlanket.setDepth(this.iso(11.75, 3.55).y + 10);
    this.sleepBlanket.setVisible(false);

    this.sofaBackrest = this.add.graphics();
    this.box(this.sofaBackrest, 1.95, 13.75, 2.9, 0.35, 20, 0xcab09b, 0x927966, 0x7b6659, 22);
    this.sofaBackrest.setDepth(this.iso(3.4, 14.15).y + 10);
    this.sofaBackrest.setVisible(false);

    const zPos = this.iso(10.8, 0.95);
    this.sleepZzz = this.add.text(zPos.x, zPos.y - 46, "Zzz...", {
      fontFamily: "monospace",
      fontSize: "16px",
      fontStyle: "bold",
      color: "#f4e6c8",
      stroke: "#262133",
      strokeThickness: 4,
    });
    this.sleepZzz.setOrigin(0.5, 0.5);
    this.sleepZzz.setDepth(2005);
    this.sleepZzz.setVisible(false);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys({
        W: Phaser.Input.Keyboard.KeyCodes.W,
        A: Phaser.Input.Keyboard.KeyCodes.A,
        S: Phaser.Input.Keyboard.KeyCodes.S,
        D: Phaser.Input.Keyboard.KeyCodes.D,
        UP: Phaser.Input.Keyboard.KeyCodes.UP,
        LEFT: Phaser.Input.Keyboard.KeyCodes.LEFT,
        DOWN: Phaser.Input.Keyboard.KeyCodes.DOWN,
        RIGHT: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        E: Phaser.Input.Keyboard.KeyCodes.E,
      }) as Record<string, Phaser.Input.Keyboard.Key>;

      keyboard.on("keydown-E", () => this.interact());
      keyboard.on("keydown-ENTER", () => this.interact());
    }
  }

  private createWalkAnimations() {
    const dirs: { key: "down" | "left" | "right" | "up"; start: number }[] = [
      { key: "down", start: 0 },
      { key: "left", start: 4 },
      { key: "right", start: 8 },
      { key: "up", start: 12 },
    ];
    for (const dir of dirs) {
      const animKey = `walk-${dir.key}`;
      if (!this.anims.exists(animKey)) {
        this.anims.create({
          key: animKey,
          frames: this.anims.generateFrameNumbers("avatar-walk", {
            start: dir.start,
            end: dir.start + 3,
          }),
          frameRate: 10,
          repeat: -1,
        });
      }
    }
  }

  private iso(x: number, y: number): Point {
    return {
      x: ORIGIN.x + (x - y) * HALF_W,
      y: ORIGIN.y + (x + y) * HALF_H,
    };
  }

  private polygon(
    g: Phaser.GameObjects.Graphics,
    points: Point[],
    fill: number,
    stroke = 0x5a4b4a,
    lineWidth = 1,
    alpha = 1,
  ) {
    const vectors = points.map((p) => new Phaser.Math.Vector2(p.x, p.y));
    g.fillStyle(fill, alpha);
    g.fillPoints(vectors, true);
    if (lineWidth > 0) {
      g.lineStyle(lineWidth, stroke, alpha);
      g.strokePoints(vectors, true);
    }
  }

  private drawBackdrop() {
    const g = this.add.graphics();
    g.fillStyle(0x211d29, 1);
    g.fillRect(0, 0, 1080, 740);

    // Soft floor glow behind the house.
    g.fillStyle(0x3a2d38, 0.22);
    g.fillEllipse(540, 480, 850, 500);
    g.fillStyle(0x14131d, 0.35);
    g.fillEllipse(540, 650, 760, 120);
    g.setDepth(-10);
  }

  private drawFloor() {
    const g = this.add.graphics();
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const p1 = this.iso(x, y);
        const p2 = this.iso(x + 1, y);
        const p3 = this.iso(x + 1, y + 1);
        const p4 = this.iso(x, y + 1);

        let base = 0xc99561;
        if (y < 8 && x < 9) base = 0xb9c5b0;               // closed kitchen
        else if (y >= 10 && x >= 12) base = 0x9eafba;      // bathroom
        else if (y >= 8 && y < 10 && x >= 12) base = 0xb98c62; // bathroom/bedroom hall

        const variation = ((x * 7 + y * 11) % 5) - 2;
        const color = this.shiftColor(base, variation * 4);
        this.polygon(g, [p1, p2, p3, p4], color, 0x8f765f, 0.65);

        // Small plank seams in wooden areas.
        if (!(y < 8 && x < 9) && !(y >= 10 && x >= 12) && (x + y) % 2 === 0) {
          const mid = this.iso(x + 0.5, y + 0.5);
          g.lineStyle(1, 0x9c704d, 0.24);
          g.lineBetween(mid.x - 8, mid.y - 2, mid.x + 7, mid.y + 2);
        }
      }
    }

    // Rugs are kept inside each room and away from doors / walking lanes.
    this.drawFloorRug(g, 2.35, 3.25, 3.8, 3.2, 0xc8d0bd); // kitchen dining
    this.drawFloorRug(g, 1.1, 10.1, 4.6, 4.45, 0xd8c8b0); // living room seating zone
    this.drawFloorRug(g, 9.75, 0.9, 5.1, 3.35, 0xb9b8c7); // bedroom
    this.drawFloorRug(g, 13.5, 13.7, 2.2, 1.9, 0x7893a3); // bathroom
    g.setDepth(0);
  }

  private drawFloorRug(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, d: number, color: number) {
    const pts = [this.iso(x, y), this.iso(x + w, y), this.iso(x + w, y + d), this.iso(x, y + d)];
    this.polygon(g, pts, color, 0x9c8c7c, 1, 0.68);
    const inset = [this.iso(x + 0.18, y + 0.18), this.iso(x + w - 0.18, y + 0.18),
      this.iso(x + w - 0.18, y + d - 0.18), this.iso(x + 0.18, y + d - 0.18)];
    g.lineStyle(1, 0xf2e7d6, 0.45);
    g.strokePoints(inset.map((p) => new Phaser.Math.Vector2(p.x, p.y)), true);
  }

  private shiftColor(hex: number, amount: number): number {
    const r = Phaser.Math.Clamp(((hex >> 16) & 255) + amount, 0, 255);
    const g = Phaser.Math.Clamp(((hex >> 8) & 255) + amount, 0, 255);
    const b = Phaser.Math.Clamp((hex & 255) + amount, 0, 255);
    return (r << 16) | (g << 8) | b;
  }

  private drawWalls() {
    const g = this.add.graphics();

    // Outer back walls stay at depth 15 behind all interior objects.
    this.drawWallAxis(g, "y", 0, 0, 18, [], 94, 0xc9a9a0, 0x856b70);
    this.drawWallAxis(g, "x", 0, 0, 18, [], 94, 0xb9918c, 0x795f68);
    this.drawWindow(g, 3.1, 0, 1.8, 0x5c7890);
    this.drawWindow(g, 14.35, 0, 1.15, 0x5c7890);
    g.setDepth(15);

    // Interior partition walls (uniform 46px height) are depth-sorted per tile so they occlude furniture behind them.
    this.drawWallAxis(null, "y", 8, 0, 18, [[6.15, 8.25], [11.15, 13.25]], 46, 0xd8b9aa, 0x8d7473);
    this.drawWallAxis(null, "y", 10, 12, 18, [[13.95, 16.05]], 46, 0xd8b9aa, 0x8d7473);
    this.drawWallAxis(null, "x", 9, 0, 8, [], 46, 0xc3a094, 0x7d6566);
    this.drawWallAxis(null, "x", 12, 10, 18, [], 46, 0xc3a094, 0x7d6566);

    // Door frames at the openings, depth-sorted with the walls.
    this.drawDoorFrame("y", 8, 7.2);
    this.drawDoorFrame("y", 8, 12.2);
    this.drawDoorFrame("y", 10, 15.0);
  }

  private drawWallAxis(
    sharedG: Phaser.GameObjects.Graphics | null,
    axis: "x" | "y",
    fixed: number,
    from: number,
    to: number,
    gaps: [number, number][],
    height: number,
    face: number,
    top: number,
  ) {
    const segments: [number, number][] = [];
    let cursor = from;
    const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
    for (const [a, b] of sorted) {
      if (a > cursor) segments.push([cursor, a]);
      cursor = Math.max(cursor, b);
    }
    if (cursor < to) segments.push([cursor, to]);

    const pieces: { a: number; b: number; isStart: boolean; isEnd: boolean }[] = [];
    for (const [a, b] of segments) {
      if (sharedG) {
        pieces.push({ a, b, isStart: true, isEnd: true });
      } else {
        for (let s = a; s < b; s = Math.min(b, Math.floor(s + 1))) {
          const next = Math.min(b, Math.floor(s + 1));
          pieces.push({ a: s, b: next, isStart: s === a, isEnd: next === b });
        }
      }
    }

    for (const { a, b, isStart, isEnd } of pieces) {
      const g = sharedG ?? this.add.graphics();
      const p1 = axis === "y" ? this.iso(a, fixed) : this.iso(fixed, a);
      const p2 = axis === "y" ? this.iso(b, fixed) : this.iso(fixed, b);
      const t1 = { x: p1.x, y: p1.y - height };
      const t2 = { x: p2.x, y: p2.y - height };
      this.polygon(g, [p1, p2, t2, t1], face, 0x6f5960, 0);
      g.lineStyle(2, 0x6f5960, 1);
      g.lineBetween(p1.x, p1.y, p2.x, p2.y);
      if (isStart) g.lineBetween(p1.x, p1.y, t1.x, t1.y);
      if (isEnd) g.lineBetween(p2.x, p2.y, t2.x, t2.y);
      g.lineStyle(8, top, 1);
      g.lineBetween(t1.x, t1.y, t2.x, t2.y);
      g.lineStyle(2, 0x6f5960, 1);
      g.lineBetween(t1.x, t1.y, t2.x, t2.y);

      if (!sharedG) {
        const mid = (a + b) * 0.5;
        const depthPt = axis === "y" ? this.iso(mid, fixed - 0.25) : this.iso(fixed - 0.25, mid);
        g.setDepth(depthPt.y);
        this.wallPieces.push({ g, axis, fixed, a, b });
      }
    }
  }

  private drawDoorFrame(axis: "x" | "y", fixed: number, mid: number) {
    const a = axis === "y" ? this.iso(mid - 0.95, fixed) : this.iso(fixed, mid - 0.95);
    const b = axis === "y" ? this.iso(mid + 0.95, fixed) : this.iso(fixed, mid + 0.95);
    const depth = (axis === "y" ? this.iso(mid, fixed - 0.2) : this.iso(fixed - 0.2, mid)).y + 1;
    const g = this.add.graphics();
    for (const p of [a, b]) {
      g.fillStyle(0x8c5d3e, 1);
      g.fillRect(p.x - 4, p.y - 45, 8, 45);
      g.lineStyle(2, 0x523c35, 1);
      g.strokeRect(p.x - 4, p.y - 45, 8, 45);
    }
    g.setDepth(depth);
    this.wallPieces.push({ g, axis, fixed, a: mid - 1.0, b: mid + 1.0 });
  }

  private drawWindow(g: Phaser.GameObjects.Graphics, x: number, y: number, width: number, glass: number) {
    const hw = width * 0.5;
    const zBot = 36;
    const zTop = 76;
    const o1 = this.iso(x - hw, y);
    const o2 = this.iso(x + hw, y);
    // Outer frame flush against the y = 0 isometric wall.
    this.polygon(
      g,
      [
        { x: o1.x, y: o1.y - zBot },
        { x: o2.x, y: o2.y - zBot },
        { x: o2.x, y: o2.y - zTop },
        { x: o1.x, y: o1.y - zTop },
      ],
      0x654b4a,
      0x4a3534,
      1.5,
    );

    // Glass pane inset.
    const i1 = this.iso(x - hw + 0.08, y);
    const i2 = this.iso(x + hw - 0.08, y);
    const gBot = zBot + 4;
    const gTop = zTop - 4;
    this.polygon(
      g,
      [
        { x: i1.x, y: i1.y - gBot },
        { x: i2.x, y: i2.y - gBot },
        { x: i2.x, y: i2.y - gTop },
        { x: i1.x, y: i1.y - gTop },
      ],
      glass,
      0xe0c5a9,
      2,
    );

    // Isometric cross mullions (vertical center + horizontal bar parallel to wall).
    const mid = this.iso(x, y);
    g.lineStyle(2, 0xe0c5a9, 1);
    g.lineBetween(mid.x, mid.y - gBot, mid.x, mid.y - gTop);
    const midZ = (gBot + gTop) * 0.5;
    g.lineBetween(i1.x, i1.y - midZ, i2.x, i2.y - midZ);
  }

  private drawRoomDetails() {
    const g = this.add.graphics();

    // Small framed pictures on the back walls (isometric, flush with y = 0).
    const backFrames = [
      { x: 5.6, y: 0, color: 0xd4a66e },
      { x: 11.6, y: 0, color: 0x91a5b1 },
      { x: 16.2, y: 0, color: 0xb7a2c3 },
    ];
    for (const frame of backFrames) {
      this.drawWallFrame(g, "y", frame.x, frame.y, 0.72, 50, 24, frame.color, 0x6a4a3a);
    }

    // Memory gallery on the left outer wall (x = 0) next to the living-room sofa.
    const gallery = [
      { y: 12.1, color: 0xd6a66c },
      { y: 13.45, color: 0x7e9c9b },
      { y: 14.8, color: 0x9b8bb1 },
    ];
    for (const frame of gallery) {
      this.drawWallFrame(g, "x", frame.y, 0, 0.75, 42, 22, frame.color, 0x65483a);
    }
    g.setDepth(30);
  }

  private drawWallFrame(
    g: Phaser.GameObjects.Graphics,
    axis: "x" | "y",
    center: number,
    fixed: number,
    width: number,
    zBottom: number,
    height: number,
    artColor: number,
    frameColor: number,
  ) {
    const hw = width * 0.5;
    const p1 = axis === "y" ? this.iso(center - hw, fixed) : this.iso(fixed, center - hw);
    const p2 = axis === "y" ? this.iso(center + hw, fixed) : this.iso(fixed, center + hw);
    this.polygon(
      g,
      [
        { x: p1.x, y: p1.y - zBottom },
        { x: p2.x, y: p2.y - zBottom },
        { x: p2.x, y: p2.y - zBottom - height },
        { x: p1.x, y: p1.y - zBottom - height },
      ],
      frameColor,
      0x453127,
      1,
    );

    const i1 = axis === "y" ? this.iso(center - hw + 0.08, fixed) : this.iso(fixed, center - hw + 0.08);
    const i2 = axis === "y" ? this.iso(center + hw - 0.08, fixed) : this.iso(fixed, center + hw - 0.08);
    this.polygon(
      g,
      [
        { x: i1.x, y: i1.y - zBottom - 3 },
        { x: i2.x, y: i2.y - zBottom - 3 },
        { x: i2.x, y: i2.y - zBottom - height + 3 },
        { x: i1.x, y: i1.y - zBottom - height + 3 },
      ],
      artColor,
      0x523c31,
      0.8,
    );
  }

  private createFurniture() {
    const items: Furniture[] = [
      // KITCHEN — appliances flush along the back wall; pantry on left wall; dining set centered.
      { id: "fridge", kind: "fridge", x: 0.35, y: 0.35, w: 1.3, d: 1.15, height: 72 },
      { id: "kitchen-counter", kind: "counter", x: 1.75, y: 0.35, w: 6.4, d: 1.0, height: 34 },
      { id: "kitchen-pantry", kind: "pantry", x: 0.35, y: 2.1, w: 0.85, d: 1.75, height: 38 },
      { id: "kitchen-table", kind: "dining", x: 2.9, y: 4.1, w: 2.7, d: 1.5, height: 29 },
      { id: "kitchen-chair-a", kind: "chair", x: 3.25, y: 3.42, w: 0.66, d: 0.62, height: 34 },
      { id: "kitchen-chair-b", kind: "chair", x: 4.59, y: 3.42, w: 0.66, d: 0.62, height: 34 },
      { id: "kitchen-chair-c", kind: "chair-north", x: 3.25, y: 5.66, w: 0.66, d: 0.62, height: 34 },
      { id: "kitchen-chair-d", kind: "chair-north", x: 4.59, y: 5.66, w: 0.66, d: 0.62, height: 34 },
      { id: "kitchen-plant", kind: "plant", x: 0.55, y: 6.55, w: 0.75, d: 0.75, height: 0 },

      // BEDROOM — bed, nightstand + lamp & wardrobe flush against back wall; bookshelf, plant, desk & lamp.
      { id: "bed", kind: "bed", x: 9.8, y: 0.35, w: 3.9, d: 3.2, height: 24 },
      { id: "bedside-table", kind: "side-table", x: 13.9, y: 0.45, w: 0.88, d: 0.85, height: 40 },
      { id: "wardrobe", kind: "wardrobe", x: 15.0, y: 0.35, w: 2.55, d: 1.2, height: 72 },
      { id: "bedroom-lamp", kind: "floor-lamp", x: 16.65, y: 2.3, w: 0.65, d: 0.65, height: 54 },
      { id: "bookshelf", kind: "bookshelf", x: 9.2, y: 4.0, w: 0.85, d: 2.2, height: 56 },
      { id: "bedroom-plant", kind: "plant", x: 9.25, y: 6.35, w: 0.75, d: 0.75, height: 0 },
      { id: "desk", kind: "desk", x: 16.2, y: 4.1, w: 1.0, d: 2.25, height: 30 },
      { id: "desk-chair", kind: "chair-east", x: 15.35, y: 4.9, w: 0.65, d: 0.65, height: 22 },

      // LIVING ROOM — TV, side cabinet, coffee table, sofa, armchair & side lamp; console & plants framing hall.
      { id: "living-media-shelf", kind: "pantry", x: 0.45, y: 8.35, w: 1.35, d: 0.8, height: 36 },
      { id: "tv-console", kind: "tv", x: 2.2, y: 8.25, w: 2.4, d: 0.85, height: 42 },
      { id: "coffee-table", kind: "coffee", x: 2.4, y: 10.6, w: 2.0, d: 0.95, height: 27 },
      { id: "living-armchair", kind: "armchair", x: 5.5, y: 10.45, w: 1.05, d: 1.15, height: 40 },
      { id: "sofa", kind: "sofa", x: 1.9, y: 12.8, w: 3.0, d: 1.35, height: 45 },
      { id: "sofa-side-table", kind: "side-table", x: 5.1, y: 13.0, w: 0.85, d: 0.85, height: 40 },
      { id: "living-console", kind: "photo-shelf", x: 10.8, y: 11.5, w: 0.85, d: 2.0, height: 34 },
      { id: "living-plant", kind: "plant", x: 0.55, y: 16.3, w: 0.8, d: 0.8, height: 0 },
      { id: "living-plant-right", kind: "plant", x: 10.95, y: 16.2, w: 0.8, d: 0.8, height: 0 },

      // BATHROOM — shower back-left, toilet back-right, vanity + mirror left wall, linen cabinet right wall.
      { id: "shower", kind: "shower", x: 12.15, y: 10.15, w: 1.7, d: 2.2, height: 40 },
      { id: "toilet", kind: "toilet", x: 16.5, y: 10.15, w: 1.15, d: 1.45, height: 26 },
      { id: "bath-sink", kind: "sink", x: 12.15, y: 13.7, w: 1.0, d: 1.9, height: 42 },
      { id: "bath-cabinet", kind: "pantry", x: 16.75, y: 13.3, w: 0.85, d: 1.85, height: 38 },
      { id: "bath-plant", kind: "plant", x: 16.75, y: 16.4, w: 0.7, d: 0.7, height: 0 },
    ];

    this.colliders = items;
    for (const item of items) this.drawFurniture(item);
  }

  private drawFurniture(item: Furniture) {
    const g = this.add.graphics();
    const { x, y, w, d } = item;

    switch (item.kind) {
      case "fridge": {
        // Modern 2-door refrigerator facing +y: kickplate, main body, door split, handles, and dispenser.
        this.box(g, x + 0.03, y + 0.03, w - 0.06, d - 0.06, 4, 0x5c6670, 0x454e57, 0x363e45);
        this.box(g, x, y, w, d, 68, 0xe5e9ed, 0xb5bfc6, 0x97a4ad, 4);

        const fl = this.iso(x + 0.06, y + d);
        const fr = this.iso(x + w - 0.06, y + d);
        // Horizontal seam between upper freezer door (z=48..72) and lower fridge door (z=4..48).
        g.lineStyle(2, 0x62707a, 1);
        g.lineBetween(fl.x, fl.y - 48, fr.x, fr.y - 48);

        // Subtle dark-glass water/ice dispenser panel on the lower door.
        const d1 = this.iso(x + w * 0.2, y + d);
        const d2 = this.iso(x + w * 0.48, y + d);
        this.polygon(
          g,
          [
            { x: d1.x, y: d1.y - 29 },
            { x: d2.x, y: d2.y - 29 },
            { x: d2.x, y: d2.y - 42 },
            { x: d1.x, y: d1.y - 42 },
          ],
          0x37424d,
          0x586673,
          1,
        );
        const led = this.iso(x + w * 0.34, y + d);
        g.fillStyle(0x7cc4e3, 1);
        g.fillRect(led.x - 3, led.y - 40, 6, 2);

        // Vertical chrome handles on the right side of the front (+y) doors.
        const hPos = this.iso(x + w * 0.8, y + d);
        g.lineStyle(3, 0x5d6a73, 1);
        g.lineBetween(hPos.x, hPos.y - 52, hPos.x, hPos.y - 65);
        g.lineBetween(hPos.x, hPos.y - 20, hPos.x, hPos.y - 43);
        g.lineStyle(1.5, 0xf2f6f8, 1);
        g.lineBetween(hPos.x - 1, hPos.y - 52, hPos.x - 1, hPos.y - 65);
        g.lineBetween(hPos.x - 1, hPos.y - 20, hPos.x - 1, hPos.y - 43);
        break;
      }

      case "counter":
        this.box(g, x, y, w, d, 34, 0x9a704e, 0x795338, 0x664833);
        this.box(g, x - 0.02, y - 0.02, w + 0.04, d + 0.04, 8, 0xd4b38b, 0x9b7656, 0x876447, 34);
        // Sink and stove details on countertop.
        this.drawIsoBasin(g, x + 1.1, y + 0.33, 0x748c96);
        this.drawIsoBurners(g, x + 3.9, y + 0.33);
        break;

      case "dining":
        this.box(g, x + 0.15, y + 0.12, 0.15, 0.15, 24, 0x805b3e, 0x63452f, 0x553b2a);
        this.box(g, x + w - 0.3, y + 0.12, 0.15, 0.15, 24, 0x805b3e, 0x63452f, 0x553b2a);
        this.box(g, x + 0.15, y + d - 0.3, 0.15, 0.15, 24, 0x805b3e, 0x63452f, 0x553b2a);
        this.box(g, x + w - 0.3, y + d - 0.3, 0.15, 0.15, 24, 0x805b3e, 0x63452f, 0x553b2a);
        this.box(g, x, y, w, d, 30, 0xb98353, 0x815637, 0x704a32);
        // Ceramic vase with white jasmine flowers in the center of the dining table.
        this.box(g, x + w * 0.5 - 0.14, y + d * 0.5 - 0.14, 0.28, 0.28, 7, 0xe4ecee, 0xb3c4c9, 0x96aab0, 30);
        this.drawJasmineTop(g, x + w * 0.5, y + d * 0.5, 37);
        break;

      case "bed":
        // Wooden frame + headboard against back wall (y = 0.35).
        this.box(g, x, y, w, d, 20, 0x77563e, 0x523e34, 0x46352e);
        this.box(g, x, y, w, 0.2, 24, 0x856045, 0x5e463a, 0x4e3b32, 20);
        // Mattress + folded duvet at the foot (+y) + two neat pillows at the head (-y).
        this.box(g, x + 0.14, y + 0.22, w - 0.28, d - 0.36, 10, 0xe8e2d5, 0xc4bdb1, 0xb0a99d, 20);
        this.box(g, x + 0.14, y + d * 0.42, w - 0.28, d * 0.54 - 0.14, 12, 0x52617f, 0x3d4c68, 0x334159, 20);
        this.box(g, x + 0.35, y + 0.32, 1.35, 0.62, 5, 0xf5f0e6, 0xd4cabd, 0xc2b7aa, 30);
        this.box(g, x + 2.15, y + 0.32, 1.35, 0.62, 5, 0xf5f0e6, 0xd4cabd, 0xc2b7aa, 30);
        break;

      case "wardrobe": {
        // Tall wardrobe flush against back wall, doors facing +y into the room.
        this.box(g, x, y, w, d, 72, 0x9a6b4b, 0x704b37, 0x5d3f31);
        const midB = this.iso(x + w * 0.5, y + d);
        const midT = { x: midB.x, y: midB.y - 68 };
        g.lineStyle(2, 0x453026, 1);
        g.lineBetween(midB.x, midB.y - 4, midT.x, midT.y);
        const h1 = this.iso(x + w * 0.42, y + d);
        const h2 = this.iso(x + w * 0.58, y + d);
        g.fillStyle(0xdbc08c, 1);
        g.fillCircle(h1.x, h1.y - 36, 2.5);
        g.fillCircle(h2.x, h2.y - 36, 2.5);
        break;
      }

      case "desk": {
        // Desk facing -x (toward kitchen/chair). Draw back-to-front (-x first, +x last).
        this.box(g, x, y, w, d, 30, 0xa77951, 0x775338, 0x64452f);
        // 1. Notebook, keyboard (+ keycaps), and mouse on the -x side (drawn before monitor).
        this.box(g, x + 0.24, y + 0.24, 0.34, 0.42, 3, 0xd9cbb8, 0xa89a87, 0x8f8271, 30);
        this.box(g, x + 0.24, y + 0.82, 0.24, 0.72, 2, 0x2e323d, 0x20232b, 0x181a20, 30);
        this.box(g, x + 0.27, y + 0.86, 0.18, 0.64, 1, 0x565e70, 0x3f4654, 0x333945, 32);
        this.box(g, x + 0.25, y + 1.64, 0.24, 0.3, 1, 0x3b4252, 0x2a2f3b, 0x222630, 30);
        this.box(g, x + 0.31, y + 1.72, 0.12, 0.14, 2, 0xd8dee3, 0xa6aeb5, 0x8c959c, 31);
        // 2. Monitor stand, neck, and slim display on the +x edge (drawn last so it sits in front).
        this.box(g, x + w - 0.38, y + 0.96, 0.24, 0.44, 2, 0x3b3d45, 0x262830, 0x1d1f26, 30);
        this.box(g, x + w - 0.3, y + 1.12, 0.1, 0.12, 5, 0x3b3d45, 0x262830, 0x1d1f26, 32);
        this.box(g, x + w - 0.32, y + 0.68, 0.12, 1.0, 20, 0x2c303b, 0x22252e, 0x191b22, 36);
        this.box(g, x + w - 0.21, y + 0.96, 0.02, 0.44, 4, 0x4b5263, 0x3a404f, 0x2e3340, 44);
        break;
      }

      case "side-table": {
        // Bedside nightstand with drawer and a warm bedside lamp on top.
        this.box(g, x + 0.06, y + 0.06, w - 0.12, d - 0.12, 22, 0xa3744e, 0x755036, 0x61412c);
        const dl = this.iso(x + 0.14, y + d - 0.06);
        const dr = this.iso(x + w - 0.14, y + d - 0.06);
        g.lineStyle(1.5, 0x4f3524, 1);
        g.lineBetween(dl.x, dl.y - 12, dr.x, dr.y - 12);
        const knob = this.iso(x + w * 0.5, y + d - 0.06);
        g.fillStyle(0xdbc08c, 1);
        g.fillCircle(knob.x, knob.y - 15, 2);

        // Bedside lamp (base + stem + warm lampshade + soft glow).
        const lx = x + w * 0.5;
        const ly = y + d * 0.5;
        const glow = this.iso(lx, ly);
        g.fillStyle(0xffdf8e, 0.22);
        g.fillCircle(glow.x, glow.y - 36, 18);
        this.box(g, lx - 0.14, ly - 0.14, 0.28, 0.28, 2, 0x6b513e, 0x4f3b2d, 0x3f2e23, 22);
        this.box(g, lx - 0.04, ly - 0.04, 0.08, 0.08, 7, 0xd6be8a, 0xb09968, 0x947f54, 24);
        this.box(g, lx - 0.22, ly - 0.22, 0.44, 0.44, 10, 0xf8e5b4, 0xe3c786, 0xcba966, 31);
        break;
      }

      case "chair": {
        const sx = x + 0.06;
        const sy = y + 0.06;
        const sw = w - 0.12;
        const sd = d - 0.12;
        // 4 legs + seat cushion + backrest on -y edge.
        this.box(g, sx, sy, 0.1, 0.1, 12, 0x734e35, 0x573b28, 0x473021);
        this.box(g, sx + sw - 0.1, sy, 0.1, 0.1, 12, 0x734e35, 0x573b28, 0x473021);
        this.box(g, sx, sy + sd - 0.1, 0.1, 0.1, 12, 0x734e35, 0x573b28, 0x473021);
        this.box(g, sx + sw - 0.1, sy + sd - 0.1, 0.1, 0.1, 12, 0x734e35, 0x573b28, 0x473021);
        this.box(g, sx, sy, sw, sd, 4, 0xc4a282, 0x8f6b4d, 0x78583e, 12);
        this.box(g, sx, sy, sw, 0.12, 18, 0x9b704d, 0x704d36, 0x5c3f2d, 16);
        break;
      }

      case "chair-north": {
        // Chair facing -y (backrest on the +y edge), used south of desks/tables.
        const sx = x + 0.06;
        const sy = y + 0.06;
        const sw = w - 0.12;
        const sd = d - 0.12;
        this.box(g, sx, sy, 0.1, 0.1, 12, 0x734e35, 0x573b28, 0x473021);
        this.box(g, sx + sw - 0.1, sy, 0.1, 0.1, 12, 0x734e35, 0x573b28, 0x473021);
        this.box(g, sx, sy + sd - 0.1, 0.1, 0.1, 12, 0x734e35, 0x573b28, 0x473021);
        this.box(g, sx + sw - 0.1, sy + sd - 0.1, 0.1, 0.1, 12, 0x734e35, 0x573b28, 0x473021);
        this.box(g, sx, sy, sw, sd, 4, 0xc4a282, 0x8f6b4d, 0x78583e, 12);
        this.box(g, sx, sy + sd - 0.12, sw, 0.12, 18, 0x9b704d, 0x704d36, 0x5c3f2d, 16);
        break;
      }

      case "chair-east":
        // Chair facing +x (backrest on the -x edge), used west of the computer desk.
        this.box(g, x + 0.1, y + 0.08, w - 0.16, d - 0.16, 14, 0x8b6244, 0x63452f, 0x523a2c);
        this.box(g, x + 0.06, y + 0.08, 0.18, d - 0.16, 22, 0x9b704d, 0x704d36, 0x5c3f2d, 14);
        break;

      case "bookshelf": {
        // Tall bookshelf against x = 9 wall, facing +x toward the computer desk.
        this.box(g, x, y, w, d, 56, 0x91613f, 0x68452f, 0x543a2a);
        const colors = [0x587a79, 0x9c6254, 0xc29a5e, 0x586785, 0x7c8d67, 0xb07558, 0x6c8299];
        for (const shelfZ of [14, 34]) {
          const r1 = this.iso(x + w, y + 0.12);
          const r2 = this.iso(x + w, y + d - 0.12);
          this.polygon(
            g,
            [
              { x: r1.x, y: r1.y - shelfZ },
              { x: r2.x, y: r2.y - shelfZ },
              { x: r2.x, y: r2.y - shelfZ - 14 },
              { x: r1.x, y: r1.y - shelfZ - 14 },
            ],
            0x3d2a20,
            0x4f3629,
            1,
          );
          for (let i = 0; i < 7; i++) {
            const by1 = y + 0.18 + i * 0.26;
            const by2 = by1 + 0.2;
            const p1 = this.iso(x + w, by1);
            const p2 = this.iso(x + w, by2);
            const bh = 10 + (i % 3);
            this.polygon(
              g,
              [
                { x: p1.x, y: p1.y - shelfZ - 1 },
                { x: p2.x, y: p2.y - shelfZ - 1 },
                { x: p2.x, y: p2.y - shelfZ - 1 - bh },
                { x: p1.x, y: p1.y - shelfZ - 1 - bh },
              ],
              colors[(i + shelfZ) % colors.length],
              0x33241c,
              0.8,
            );
          }
        }
        break;
      }

      case "sofa":
        this.box(g, x, y, w, d - 0.15, 22, 0xbda18b, 0x927966, 0x7b6659);
        this.box(g, x + 0.18, y + 0.12, 1.18, 0.72, 8, 0xe0cbb8, 0xa98d79, 0x927866, 22);
        this.box(g, x + 1.62, y + 0.12, 1.18, 0.72, 8, 0xe0cbb8, 0xa98d79, 0x927866, 22);
        this.box(g, x + 0.05, y + d - 0.4, w - 0.1, 0.35, 20, 0xcab09b, 0x927966, 0x7b6659, 22);
        break;

      case "coffee":
        this.box(g, x + 0.12, y + 0.12, 0.14, 0.14, 23, 0x79543a, 0x5c402e, 0x493427);
        this.box(g, x + w - 0.26, y + 0.12, 0.14, 0.14, 23, 0x79543a, 0x5c402e, 0x493427);
        this.box(g, x + 0.12, y + d - 0.26, 0.14, 0.14, 23, 0x79543a, 0x5c402e, 0x493427);
        this.box(g, x + w - 0.26, y + d - 0.26, 0.14, 0.14, 23, 0x79543a, 0x5c402e, 0x493427);
        this.box(g, x, y, w, d, 28, 0xb47c4d, 0x815536, 0x69462f);
        // Thin book and small mug resting neatly on the tabletop.
        this.box(g, x + 0.42, y + 0.28, 0.56, 0.38, 3, 0x6b8291, 0x4e6370, 0x41535e, 28);
        this.box(g, x + 1.24, y + 0.36, 0.18, 0.18, 5, 0xe8ddca, 0xbdb09d, 0x9e9283, 28);
        break;

      case "tv": {
        this.box(g, x, y, w, d, 26, 0x80583b, 0x5c402f, 0x483326);
        this.box(g, x + w * 0.5 - 0.32, y + d * 0.32, 0.64, 0.26, 4, 0x3b3d45, 0x262830, 0x1d1f26, 26);
        this.box(g, x + w * 0.5 - 0.08, y + d * 0.38, 0.16, 0.14, 5, 0x3b3d45, 0x262830, 0x1d1f26, 30);
        const tvX = x + 0.32;
        const tvY = y + d * 0.34;
        const tvW = w - 0.64;
        const tvD = 0.16;
        const tvBase = 35;
        const tvH = 28;
        this.box(g, tvX, tvY, tvW, tvD, tvH, 0x2c2e38, 0x1e2028, 0x182431, tvBase);
        const s1 = this.iso(tvX + 0.08, tvY + tvD);
        const s2 = this.iso(tvX + tvW - 0.08, tvY + tvD);
        this.polygon(
          g,
          [
            { x: s1.x, y: s1.y - tvBase - 3 },
            { x: s2.x, y: s2.y - tvBase - 3 },
            { x: s2.x, y: s2.y - tvBase - tvH + 3 },
            { x: s1.x, y: s1.y - tvBase - tvH + 3 },
          ],
          0x274054,
          0x4f7185,
          1,
        );
        break;
      }

      case "plant":
        // Terracotta pot with rim and dark soil, topped with layered leaves.
        this.box(g, x + 0.2, y + 0.22, 0.42, 0.42, 13, 0x9c694b, 0x784f39, 0x5e3d2c);
        this.box(g, x + 0.16, y + 0.18, 0.5, 0.5, 4, 0xb57d5a, 0x8a5c42, 0x6e4833, 13);
        this.box(g, x + 0.22, y + 0.24, 0.38, 0.38, 1, 0x4a382d, 0x3b2c23, 0x30241c, 17);
        this.drawPlantTop(g, x + 0.41, y + 0.43, 18, 1);
        break;

      case "photo-shelf":
        this.box(g, x, y, w, d, 30, 0x9a6948, 0x704a33, 0x5c3e2d);
        this.box(g, x - 0.02, y - 0.02, w + 0.04, d + 0.04, 4, 0xb8845d, 0x855c3e, 0x6e4a32, 30);
        this.drawMiniFrame(g, x + w * 0.3, y + d * 0.45, 0xd2a66e);
        if (w > 1.0) this.drawMiniFrame(g, x + w * 0.72, y + d * 0.45, 0x7e9a9b);
        break;

      case "pantry": {
        // Sideboard / storage cabinet with countertop & neatly stacked items on top.
        this.box(g, x, y, w, d, 30, 0x936848, 0x6b4933, 0x573b29);
        this.box(g, x - 0.02, y - 0.02, w + 0.04, d + 0.04, 4, 0xc9a882, 0x947353, 0x7d6044, 30);
        this.box(g, x + 0.18, y + 0.35, w - 0.36, 0.45, 6, 0xe8e2d6, 0xb8b2a6, 0x9c968b, 34);
        this.box(g, x + 0.22, y + d - 0.72, w - 0.44, 0.42, 4, 0x73919c, 0x526b75, 0x435861, 34);
        break;
      }

      case "floor-lamp": {
        // Tall standing floor lamp with warm cream shade & subtle ambient glow.
        const lx = x + w * 0.5;
        const ly = y + d * 0.5;
        const glow = this.iso(lx, ly);
        g.fillStyle(0xffe08c, 0.2);
        g.fillCircle(glow.x, glow.y - 46, 22);
        this.box(g, lx - 0.16, ly - 0.16, 0.32, 0.32, 2, 0x5c4636, 0x453428, 0x36281f);
        this.box(g, lx - 0.04, ly - 0.04, 0.08, 0.08, 38, 0xcab27e, 0xa38d5e, 0x87744c, 2);
        this.box(g, lx - 0.24, ly - 0.24, 0.48, 0.48, 12, 0xf8e7ba, 0xe3c888, 0xcba966, 40);
        break;
      }

      case "armchair": {
        // Plush living-room armchair facing -x toward the coffee table & TV.
        this.box(g, x, y, w, d, 20, 0xbda18b, 0x927966, 0x7b6659);
        this.box(g, x + 0.12, y + 0.16, w - 0.36, d - 0.32, 7, 0xe0cbb8, 0xa98d79, 0x927866, 20);
        this.box(g, x + w - 0.28, y + 0.05, 0.26, d - 0.1, 18, 0xcab09b, 0x927966, 0x7b6659, 20);
        break;
      }

      case "shower": {
        // Non-slip tiled shower tray with drain (all heights <= 40px to stay inside 42px walls).
        this.box(g, x, y, w, d, 5, 0x9ab3bf, 0x6e8793, 0x59737f);
        this.drawIsoOval(g, x + w * 0.5 - 0.16, y + d * 0.5 - 0.12, 0.32, 0.24, 0x5a6e78, 0x3f5059, 6);
        // Chrome shower pipe & showerhead on the back wall.
        this.box(g, x + 0.44, y + 0.08, 0.08, 0.08, 30, 0xd8e0e3, 0x9aa8ae, 0x7d8c94, 5);
        this.box(g, x + 0.36, y + 0.14, 0.24, 0.24, 3, 0xe8eff2, 0xa8b6bc, 0x8a99a0, 34);
        // Corner glass enclosure (right panel + partial front panel).
        this.drawGlassPanel(g, x + w, y + 0.05, x + w, y + d, 38);
        this.drawGlassPanel(g, x + w * 0.45, y + d, x + w, y + d, 38);
        break;
      }

      case "toilet": {
        // Draw back-to-front using pure isometric boxes/polygons so nothing misaligns.
        // 1. Cistern tank + flush button flush against back wall.
        this.box(g, x + 0.1, y + 0.04, w - 0.2, 0.36, 24, 0xf2f4f0, 0xc4cdcf, 0xa8b4b8);
        this.box(g, x + w * 0.5 - 0.08, y + 0.16, 0.16, 0.1, 2, 0xaab5b9, 0x879499, 0x738085, 24);
        // 2. Pedestal base.
        this.box(g, x + 0.22, y + 0.4, w - 0.44, 0.78, 11, 0xe4e7e3, 0xb8c1c4, 0x9ca8ac);
        // 3. Isometric toilet seat rim + inner bowl.
        this.box(g, x + 0.16, y + 0.38, w - 0.32, 0.84, 3, 0xf7f8f5, 0xcad3d6, 0xb0bcc0, 11);
        const b1 = this.iso(x + 0.28, y + 0.5);
        const b2 = this.iso(x + w - 0.28, y + 0.5);
        const b3 = this.iso(x + w - 0.28, y + 1.08);
        const b4 = this.iso(x + 0.28, y + 1.08);
        this.polygon(
          g,
          [
            { x: b1.x, y: b1.y - 14.5 },
            { x: b2.x, y: b2.y - 14.5 },
            { x: b3.x, y: b3.y - 14.5 },
            { x: b4.x, y: b4.y - 14.5 },
          ],
          0x9cb4bd,
          0x78929c,
          1,
        );
        break;
      }

      case "sink": {
        // Vanity cabinet flush against the left bathroom wall (x = 12), facing +x.
        this.box(g, x, y, w, d, 23, 0x6f7a84, 0x4f5a63, 0x3f4952);
        this.box(g, x - 0.02, y - 0.02, w + 0.06, d + 0.04, 4, 0xe3e8e6, 0xb0bcba, 0x98a6a4, 23);
        // Basin + faucet on top of countertop (z = 27).
        this.drawIsoOval(g, x + 0.22, y + d * 0.5 - 0.34, 0.54, 0.68, 0x8fa9b3, 0x5c737c, 28);
        this.box(g, x + 0.08, y + d * 0.5 - 0.06, 0.18, 0.12, 6, 0xd8e0e3, 0x9aa8ae, 0x7d8c94, 27);
        // Mirror cabinet mounted inside the 42px left wall height (z = 29..41).
        this.box(g, x - 0.14, y + 0.14, 0.16, d - 0.28, 13, 0x6d5646, 0x9ec0cc, 0x4f3e33, 29);
        const m1 = this.iso(x + 0.02, y + 0.22);
        const m2 = this.iso(x + 0.02, y + d - 0.22);
        this.polygon(
          g,
          [
            { x: m1.x, y: m1.y - 31 },
            { x: m2.x, y: m2.y - 31 },
            { x: m2.x, y: m2.y - 40 },
            { x: m1.x, y: m1.y - 40 },
          ],
          0xb4d4de,
          0x6a8691,
          1,
        );
        break;
      }

      case "shelf":
        this.box(g, x, y, w, d, 35, 0x986b4a, 0x704c36, 0x5d402f);
        this.drawMiniFrame(g, x + 0.25, y + 0.2, 0xd9ad74);
        this.drawMiniFrame(g, x + 1.0, y + 0.2, 0x7b9b9b);
        break;
    }

    if (item.kind === "wardrobe") {
      g.setDepth(this.iso(x, y + item.d * 0.5).y);
    } else if (item.id === "living-console") {
      g.setDepth(this.iso(x, y + item.d * 0.2).y);
    } else {
      g.setDepth(this.iso(x + item.w * 0.5, y + item.d * 0.82).y + 4);
    }
    this.furnitureGraphics.push({ g, item });
  }

  private box(
    g: Phaser.GameObjects.Graphics,
    x: number, y: number, w: number, d: number, h: number,
    top: number, faceA: number, faceB: number, baseZ = 0,
  ) {
    const floor1 = this.iso(x, y);
    const floor2 = this.iso(x + w, y);
    const floor3 = this.iso(x + w, y + d);
    const floor4 = this.iso(x, y + d);
    const b1 = { x: floor1.x, y: floor1.y - baseZ };
    const b2 = { x: floor2.x, y: floor2.y - baseZ };
    const b3 = { x: floor3.x, y: floor3.y - baseZ };
    const b4 = { x: floor4.x, y: floor4.y - baseZ };
    const t1 = { x: b1.x, y: b1.y - h };
    const t2 = { x: b2.x, y: b2.y - h };
    const t3 = { x: b3.x, y: b3.y - h };
    const t4 = { x: b4.x, y: b4.y - h };
    this.polygon(g, [b2, b3, t3, t2], faceA, 0x4b3d39, 1);
    this.polygon(g, [b3, b4, t4, t3], faceB, 0x4b3d39, 1);
    this.polygon(g, [t1, t2, t3, t4], top, 0x57463f, 1);
    g.lineStyle(1, 0xf2d9b7, 0.35);
    g.lineBetween(t1.x, t1.y, t2.x, t2.y);
  }

  private lineOnTop(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number, color: number, width: number) {
    const a = this.iso(x1, y1);
    const b = this.iso(x2, y2);
    g.lineStyle(width, color, 1);
    g.lineBetween(a.x, a.y - 5, b.x, b.y - 5);
  }

  private addHandle(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number) {
    const p = this.iso(x, y);
    g.fillStyle(color, 1);
    g.fillCircle(p.x, p.y - 37, 2.5);
  }

  private drawIsoBasin(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number) {
    this.drawIsoOval(g, x, y, 0.85, 0.45, color, 0x596c73, 43);
    this.drawIsoOval(g, x, y, 0.52, 0.25, 0x9cb2b8, 0x718991, 43);
  }

  private drawIsoBurners(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    for (const [dx, dy] of [[0, 0], [0.42, 0.1], [0.12, 0.32], [0.55, 0.42]]) {
      const p = this.iso(x + dx, y + dy);
      g.lineStyle(2, 0x4c4d4b, 1);
      g.strokeEllipse(p.x, p.y - 43, 10, 5);
    }
  }

  private drawIsoOval(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, d: number, fill: number, stroke: number, z = 6) {
    const p = this.iso(x + w / 2, y + d / 2);
    g.fillStyle(fill, 1);
    g.fillEllipse(p.x, p.y - z, w * TILE_W * 0.5, d * TILE_H * 0.9);
    g.lineStyle(1, stroke, 1);
    g.strokeEllipse(p.x, p.y - z, w * TILE_W * 0.5, d * TILE_H * 0.9);
  }

  private drawScreen(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number, height = 38) {
    const p = this.iso(x, y);
    g.fillStyle(0x292a32, 1);
    g.fillRoundedRect(p.x - 23, p.y - height - 12, 46, height, 3);
    g.fillStyle(color, 1);
    g.fillRoundedRect(p.x - 19, p.y - height - 8, 38, height - 8, 2);
    g.fillStyle(0x8ea4aa, 0.35);
    g.fillRect(p.x - 15, p.y - height - 5, 12, 4);
    g.fillStyle(0x4b4c52, 1);
    g.fillRect(p.x - 2, p.y - 12, 4, 9);
    g.fillRect(p.x - 9, p.y - 4, 18, 3);
  }

  private drawPlantTop(g: Phaser.GameObjects.Graphics, x: number, y: number, baseZ = 18, scale = 1) {
    const p = this.iso(x, y);
    const rootY = p.y - baseZ;

    // Stems rising from the soil.
    g.lineStyle(Math.max(1.5, 2 * scale), 0x46693f, 1);
    const stems: [number, number][] = [
      [-11 * scale, -14 * scale],
      [11 * scale, -15 * scale],
      [-5 * scale, -24 * scale],
      [5 * scale, -26 * scale],
      [0, -31 * scale],
    ];
    for (const [dx, dy] of stems) {
      g.lineBetween(p.x, rootY, p.x + dx, rootY + dy);
    }

    // Layered pointed leaves with dark green outlines and light highlights.
    const leaves: { dx: number; dy: number; rx: number; ry: number; color: number }[] = [
      { dx: -11 * scale, dy: -16 * scale, rx: 9 * scale, ry: 5.5 * scale, color: 0x3f6b4b },
      { dx: 11 * scale, dy: -17 * scale, rx: 9 * scale, ry: 5.5 * scale, color: 0x4b7a53 },
      { dx: -6 * scale, dy: -24 * scale, rx: 8.5 * scale, ry: 6 * scale, color: 0x5d8d5e },
      { dx: 6 * scale, dy: -25 * scale, rx: 8.5 * scale, ry: 6 * scale, color: 0x6f9e68 },
      { dx: 0, dy: -19 * scale, rx: 10 * scale, ry: 6.5 * scale, color: 0x557d58 },
      { dx: 0, dy: -31 * scale, rx: 7 * scale, ry: 8.5 * scale, color: 0x86ab6e },
    ];
    for (const leaf of leaves) {
      const cx = p.x + leaf.dx;
      const cy = rootY + leaf.dy;
      this.polygon(
        g,
        [
          { x: cx, y: cy - leaf.ry },
          { x: cx + leaf.rx, y: cy },
          { x: cx, y: cy + leaf.ry * 0.78 },
          { x: cx - leaf.rx, y: cy },
        ],
        leaf.color,
        0x2d4b32,
        1.2,
      );
    }
  }

  private drawJasmineTop(g: Phaser.GameObjects.Graphics, x: number, y: number, baseZ = 37) {
    const p = this.iso(x, y);
    const rootY = p.y - baseZ;

    // Slender stems and dark green jasmine leaves.
    g.lineStyle(1.5, 0x46693f, 1);
    for (const [dx, dy] of [[-7, -10], [7, -10], [-4, -16], [4, -17], [0, -20]]) {
      g.lineBetween(p.x, rootY, p.x + dx, rootY + dy);
    }
    for (const [dx, dy, col] of [
      [-6, -8, 0x3f6b4b],
      [6, -8, 0x4b7a53],
      [0, -12, 0x557d58],
    ] as [number, number, number][]) {
      const cx = p.x + dx;
      const cy = rootY + dy;
      this.polygon(
        g,
        [
          { x: cx, y: cy - 4 },
          { x: cx + 6, y: cy },
          { x: cx, y: cy + 3 },
          { x: cx - 6, y: cy },
        ],
        col,
        0x2d4b32,
        1,
      );
    }

    // White 5-petal-style jasmine blooms with warm yellow centers.
    const blooms: [number, number][] = [
      [-7, -11],
      [7, -11],
      [-3, -17],
      [4, -18],
      [0, -22],
    ];
    for (const [dx, dy] of blooms) {
      const fx = p.x + dx;
      const fy = rootY + dy;
      g.fillStyle(0xfbfaf4, 1);
      g.lineStyle(0.8, 0xc7d1c3, 1);
      for (const [px, py] of [[0, -3], [3, -1], [2, 2.5], [-2, 2.5], [-3, -1]]) {
        g.fillCircle(fx + px, fy + py, 2.2);
        g.strokeCircle(fx + px, fy + py, 2.2);
      }
      g.fillStyle(0xf0cb5e, 1);
      g.fillCircle(fx, fy, 1.6);
    }
  }

  private drawMiniFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number) {
    const p = this.iso(x, y);
    g.fillStyle(0x5b4135, 1);
    g.fillRect(p.x - 8, p.y - 40, 17, 22);
    g.fillStyle(color, 1);
    g.fillRect(p.x - 5, p.y - 37, 11, 15);
  }

  private drawGlassPanel(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number, height: number) {
    const a = this.iso(x1, y1);
    const b = this.iso(x2, y2);
    g.fillStyle(0x9fc4d0, 0.28);
    g.fillPoints([
      new Phaser.Math.Vector2(a.x, a.y),
      new Phaser.Math.Vector2(b.x, b.y),
      new Phaser.Math.Vector2(b.x, b.y - height),
      new Phaser.Math.Vector2(a.x, a.y - height),
    ], true);
    g.lineStyle(2, 0x8baab7, 0.8);
    g.strokePoints([
      new Phaser.Math.Vector2(a.x, a.y),
      new Phaser.Math.Vector2(b.x, b.y),
      new Phaser.Math.Vector2(b.x, b.y - height),
      new Phaser.Math.Vector2(a.x, a.y - height),
    ], true);
  }

  private wallBlocked(x: number, y: number): boolean {
    // Invisible outer collision boundary. The front cutaway has a door opening,
    // but the first MVP keeps the player inside the house footprint.
    if (x < 0.42 || y < 0.42 || x > 17.58 || y > 17.58) return true;

    const nearYWall = (wallY: number, gaps: [number, number][], from = 0, to = 18) => {
      if (Math.abs(y - wallY) > 0.20 || x < from || x > to) return false;
      return !gaps.some(([a, b]) => x > a && x < b);
    };
    const nearXWall = (wallX: number, from: number, to: number, gaps: [number, number][] = []) => {
      if (Math.abs(x - wallX) > 0.20 || y < from || y > to) return false;
      return !gaps.some(([a, b]) => y > a && y < b);
    };

    if (nearYWall(8, [[6.15, 8.25], [11.15, 13.25]])) return true;
    if (nearYWall(10, [[13.95, 16.05]], 12, 18)) return true;
    if (nearXWall(9, 0, 8)) return true;
    if (nearXWall(12, 10, 18, [])) return true;
    return false;
  }

  private isBlocked(x: number, y: number): boolean {
    if (this.wallBlocked(x, y)) return true;
    for (const item of this.colliders) {
      const pad = 0.25;
      if (
        x > item.x - pad && x < item.x + item.w + pad &&
        y > item.y - pad && y < item.y + item.d + pad
      ) return true;
    }
    return false;
  }

  private interact() {
    if (this.isSleeping || this.nearby?.id === "bed") {
      this.toggleSleep();
      return;
    }
    if (this.isSitting || this.nearby?.id === "sofa") {
      this.toggleSit();
      return;
    }
    if (this.nearby) this.callbacks.onInteract(this.nearby);
  }

  private toggleSit() {
    this.isSitting = !this.isSitting;
    this.callbacks.onSitChange?.(this.isSitting);

    if (this.isSitting) {
      this.preSitPos = { ...this.playerPos };
      this.player.anims.stop();
      this.facing = "up";
      this.player.setTexture("avatar-sit");
      this.player.setDisplaySize(96, 96);
      this.player.setOrigin(0.5, 0.97);
      this.player.setAngle(0);
      const seatPos = this.iso(3.4, 13.42);
      this.player.setPosition(seatPos.x, seatPos.y - 22);
      this.player.setDepth(this.iso(3.4, 14.15).y + 6);
      this.sofaBackrest.setVisible(true);
      this.marker.clear();
    } else {
      this.player.setTexture("avatar-walk", 12);
      this.player.setDisplaySize(104, 104);
      this.playerPos = { ...this.preSitPos };
      const p = this.iso(this.playerPos.x, this.playerPos.y);
      this.player.setPosition(p.x, p.y);
      this.player.setDepth(p.y + 4);
      this.sofaBackrest.setVisible(false);
    }
  }

  private toggleSleep() {
    this.isSleeping = !this.isSleeping;
    this.callbacks.onSleepChange?.(this.isSleeping);

    if (this.isSleeping) {
      this.preSleepPos = { ...this.playerPos };
      this.player.anims.stop();
      this.player.setTexture("avatar-sleep");
      this.player.setDisplaySize(86, 86);
      this.player.setOrigin(0.5, 0.22);
      const pillowPos = this.iso(10.82, 0.96);
      this.player.setPosition(pillowPos.x, pillowPos.y - 34);
      this.player.setAngle(63);
      this.player.setDepth(this.iso(11.75, 3.55).y + 6);
      this.sleepBlanket.setVisible(true);
      this.sleepZzz.setVisible(true);
      this.marker.clear();
    } else {
      this.player.setAngle(0);
      this.player.setTexture("avatar-walk", 0);
      this.player.setDisplaySize(104, 104);
      this.player.setOrigin(0.5, 0.97);
      this.playerPos = { ...this.preSleepPos };
      const p = this.iso(this.playerPos.x, this.playerPos.y);
      this.player.setPosition(p.x, p.y);
      this.player.setDepth(p.y + 4);
      this.sleepBlanket.setVisible(false);
      this.sleepZzz.setVisible(false);
    }
  }

  update(time: number, delta: number) {
    if (!this.player || !this.keys) return;

    if (this.isSleeping) {
      const zBase = this.iso(10.8, 0.95);
      this.sleepZzz.setPosition(zBase.x + Math.sin(time / 450) * 5, zBase.y - 48 - ((time / 45) % 14));
      this.sleepZzz.setAlpha(0.55 + Math.sin(time / 300) * 0.45);
      return;
    }
    if (this.isSitting) return;

    let dx = 0;
    let dy = 0;
    if (this.keys.W.isDown || this.keys.UP.isDown) { dx -= 1; dy -= 1; }
    if (this.keys.S.isDown || this.keys.DOWN.isDown) { dx += 1; dy += 1; }
    if (this.keys.A.isDown || this.keys.LEFT.isDown) { dx -= 1; dy += 1; }
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) { dx += 1; dy -= 1; }

    const moving = dx !== 0 || dy !== 0;
    if (moving) {
      const length = Math.hypot(dx, dy) || 1;
      dx /= length;
      dy /= length;
      const speed = 3.15 * (Math.min(delta, 50) / 1000);
      const nx = this.playerPos.x + dx * speed;
      const ny = this.playerPos.y + dy * speed;

      if (!this.isBlocked(nx, ny)) {
        this.playerPos.x = nx;
        this.playerPos.y = ny;
      } else {
        if (!this.isBlocked(nx, this.playerPos.y)) this.playerPos.x = nx;
        if (!this.isBlocked(this.playerPos.x, ny)) this.playerPos.y = ny;
      }

      // Choose the best matching walk animation for the screen direction.
      const screenDx = dx - dy;
      const screenDy = dx + dy;
      if (Math.abs(screenDx) > Math.abs(screenDy) * 1.15) {
        this.facing = screenDx < 0 ? "left" : "right";
      } else if (Math.abs(screenDy) > 0.1) {
        this.facing = screenDy < 0 ? "up" : "down";
      }
      this.player.anims.play(`walk-${this.facing}`, true);
      this.movedAt = time;
    } else {
      const idleFrame = { down: 0, left: 4, right: 8, up: 12 }[this.facing];
      this.player.anims.stop();
      this.player.setFrame(idleFrame);
    }

    const screen = this.iso(this.playerPos.x, this.playerPos.y);
    this.player.setPosition(screen.x, screen.y);
    this.player.setDepth(screen.y + 4);

    this.updateFurnitureDepths();
    this.updateWallFade();
    this.updateNearby();
  }

  private updateFurnitureDepths() {
    const px = this.playerPos.x;
    const py = this.playerPos.y;
    for (const { g, item } of this.furnitureGraphics) {
      if (item.id === "living-console" || item.kind === "wardrobe") continue;
      if (this.hasWallBetween(px, py, item.x + item.w * 0.5, item.y + item.d * 0.5)) continue;
      const cx = Phaser.Math.Clamp(px, item.x, item.x + item.w);
      const cy = Phaser.Math.Clamp(py, item.y, item.y + item.d);
      g.setDepth(this.iso(cx, cy).y + 2);
    }
  }

  private updateWallFade() {
    const px = this.playerPos.x;
    const py = this.playerPos.y;
    for (const piece of this.wallPieces) {
      const behind =
        piece.axis === "y"
          ? py < piece.fixed && py > piece.fixed - 2.3 && px > piece.a - 0.85 && px < piece.b + 0.85
          : px < piece.fixed && px > piece.fixed - 2.3 && py > piece.a - 0.85 && py < piece.b + 0.85;
      const target = behind ? 0.34 : 1;
      piece.g.alpha += (target - piece.g.alpha) * 0.18;
    }
  }

  private hasWallBetween(x1: number, y1: number, x2: number, y2: number): boolean {
    const crossesY = (wallY: number, from: number, to: number, gaps: [number, number][]) => {
      if ((y1 - wallY) * (y2 - wallY) >= 0) return false;
      const t = (wallY - y1) / (y2 - y1);
      const ix = x1 + t * (x2 - x1);
      return ix >= from && ix <= to && !gaps.some(([a, b]) => ix > a && ix < b);
    };
    const crossesX = (wallX: number, from: number, to: number) => {
      if ((x1 - wallX) * (x2 - wallX) >= 0) return false;
      const t = (wallX - x1) / (x2 - x1);
      const iy = y1 + t * (y2 - y1);
      return iy >= from && iy <= to;
    };

    return (
      crossesY(8, 0, 18, [[6.15, 8.25], [11.15, 13.25]]) ||
      crossesY(10, 12, 18, [[13.95, 16.05]]) ||
      crossesX(9, 0, 8) ||
      crossesX(12, 10, 18)
    );
  }

  private updateNearby() {
    let nearest: MemoryObject | null = null;
    let best = 999;
    for (const item of INTERACTABLES) {
      const cx = item.x + item.w / 2;
      const cy = item.y + item.d / 2;
      if (this.hasWallBetween(this.playerPos.x, this.playerPos.y, cx, cy)) continue;
      const distance = Math.hypot(this.playerPos.x - cx, this.playerPos.y - cy);
      const maxDist = item.id === "bed" || item.id === "sofa" ? 1.85 : 1.65;
      if (distance < maxDist && distance < best) {
        nearest = item;
        best = distance;
      }
    }

    this.marker.clear();
    if (nearest) {
      const p = this.iso(nearest.x + nearest.w / 2, nearest.y + nearest.d / 2);
      this.marker.lineStyle(2, 0xf3c77c, 0.95);
      this.marker.strokeEllipse(p.x, p.y + 2, 38, 17);
      this.marker.fillStyle(0xf3c77c, 0.16);
      this.marker.fillEllipse(p.x, p.y + 2, 38, 17);
    }

    if ((nearest?.id ?? null) !== (this.nearby?.id ?? null)) {
      this.nearby = nearest;
      this.callbacks.onNearby(nearest);
    }
  }
}