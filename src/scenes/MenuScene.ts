import Phaser from 'phaser';
import { formatRemaining } from '../afk';
import { sfx } from '../audio';
import { bgKey } from '../gfx/backgrounds';
import { hasFinishedReading } from '../mastery';
import { hasNewStock } from '../shop';
import { loadSave } from '../save';
import { COLORS, FONT_TITLE, GAME_TAGLINE, GAME_TITLE, TEXT } from '../theme';

// Haritadaki tıklanabilir yer
interface Place {
  label: string;
  hint: () => string;
  x: number; // dokunma alanının merkezi
  y: number;
  w: number;
  h: number;
  lx: number; // etiket konumu
  ly: number;
  badge?: () => boolean; // yapılacak bir şey varsa yeşil nokta
  go: () => void;
}

interface Marker {
  badge: Phaser.GameObjects.Container | null;
  isReady: (() => boolean) | undefined;
  hint: () => string;
  tipOwner: { active: boolean };
}

const GOLD_HOT = 0xffe08a;

export class MenuScene extends Phaser.Scene {
  private tip!: Phaser.GameObjects.Text;
  private markers: Marker[] = [];
  private hovered: Marker | null = null;

  constructor() {
    super('Menu');
  }

  create() {
    this.markers = [];
    this.hovered = null;

    this.drawMap();
    this.drawAmbient();
    this.drawTitle();

    this.tip = this.add
      .text(0, 0, '', {
        fontSize: '14px',
        color: TEXT.main,
        backgroundColor: '#0b0c1e',
        padding: { x: 10, y: 5 },
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(40)
      .setVisible(false);

    const afkHint = () => {
      const session = loadSave().afk;
      if (!session) return 'Kahramanlarını gönder, sen yokken kazansınlar';
      const left = session.endsAt - Date.now();
      return left <= 0 ? 'Ödüller hazır! Toplamak için gir' : `Devam ediyor: ${formatRemaining(left)} kaldı`;
    };

    const places: Place[] = [
      {
        label: 'Zindanlar',
        hint: () => "Boss'a meydan oku, karakter parçaları kazan",
        x: 232, y: 190, w: 170, h: 140, lx: 232, ly: 262,
        go: () => this.scene.start('DungeonSelect'),
      },
      {
        label: 'Macera Yolu',
        hint: () => 'Haritalarda bölüm bölüm ilerle',
        x: 455, y: 208, w: 120, h: 110, lx: 455, ly: 276,
        go: () => this.scene.start('MapSelect'),
      },
      {
        label: 'Kahramanlar Salonu',
        hint: () => 'Kahramanlar, yıldız, seviye, ekipman ve yetenekler',
        x: 640, y: 300, w: 240, h: 210, lx: 640, ly: 434,
        badge: () => hasFinishedReading(loadSave()),
        go: () => this.scene.start('Heroes'),
      },
      {
        label: 'Demirci',
        hint: () => 'Ekipmanı geliştir, sat ya da kilitle',
        x: 352, y: 478, w: 140, h: 100, lx: 352, ly: 534,
        go: () => this.scene.start('Workshop', { from: 'menu' }),
      },
      {
        label: 'AFK Kampı',
        hint: afkHint,
        x: 938, y: 480, w: 180, h: 90, lx: 938, ly: 536,
        badge: () => {
          const session = loadSave().afk;
          return !!session && session.endsAt <= Date.now();
        },
        go: () => this.scene.start('Afk'),
      },
      {
        label: 'Dükkan',
        hint: () => '4 saatte bir yenilenen ürünler: ekipman, parça, meyve ve + basma',
        x: 650, y: 524, w: 160, h: 100, lx: 650, ly: 594,
        badge: () => hasNewStock(loadSave()),
        go: () => this.scene.start('Shop'),
      },
    ];
    places.forEach((p) => this.addPlace(p));

    this.addCornerButton(1232, 46, 25, (g) => this.drawGear(g), 'Ayarlar', true, () => this.scene.start('Settings'));
    this.addCornerButton(56, 664, 31, (g) => this.drawBag(g), 'Envanter', false, () => this.scene.start('Inventory'));

    // Rozetleri ve açıklamadaki canlı sayaçları saniyede bir güncelle
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.refresh() });
    this.refresh();
  }

  // ---------- Harita ve başlık ----------

  private drawMap() {
    if (this.textures.exists('menu-map')) {
      this.add.image(640, 360, 'menu-map').setDisplaySize(1280, 720).setDepth(0);
    } else {
      const key = this.textures.exists(bgKey('menu')) ? bgKey('menu') : bgKey('plains');
      this.add.image(640, 360, key).setDisplaySize(1280, 720).setDepth(0);
    }
  }

  private drawTitle() {
    const g = this.add.graphics().setDepth(22);
    const x = 640;
    const y = 44;
    // Kuyruklu kurdele
    g.fillStyle(0x0b0c1e, 0.95);
    g.fillPoints(
      [
        { x: x - 236, y: y - 16 }, { x: x - 180, y: y - 16 }, { x: x - 180, y: y + 22 },
        { x: x - 236, y: y + 22 }, { x: x - 218, y: y + 3 },
      ],
      true,
    );
    g.fillPoints(
      [
        { x: x + 236, y: y - 16 }, { x: x + 180, y: y - 16 }, { x: x + 180, y: y + 22 },
        { x: x + 236, y: y + 22 }, { x: x + 218, y: y + 3 },
      ],
      true,
    );
    g.fillStyle(0x14162e, 0.96);
    g.fillRoundedRect(x - 196, y - 28, 392, 62, 12);
    g.lineStyle(2.5, COLORS.accent, 1);
    g.strokeRoundedRect(x - 196, y - 28, 392, 62, 12);
    g.lineStyle(1, COLORS.accent, 0.5);
    g.strokeRoundedRect(x - 191, y - 23, 382, 52, 9);

    const title = this.add
      .text(x, y - 6, GAME_TITLE, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '32px',
        color: '#ffffff',
        stroke: '#2a1a3a',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(23);
    title.setTint(0xfff6dc, 0xfff6dc, 0xf2b950, 0xf2b950);
    this.add
      .text(x, y + 19, GAME_TAGLINE, { fontSize: '13px', color: TEXT.muted })
      .setOrigin(0.5)
      .setDepth(23);
  }

  // ---------- Yerler ----------

  private addPlace(p: Place) {
    // Etiket levhası
    const text = this.add
      .text(0, 0, p.label, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '17px',
        color: TEXT.accent,
        stroke: '#0b0c1e',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    const w = Math.ceil(text.width) + 30;
    const h = 30;
    const bg = this.add.graphics();
    const paint = (hot: boolean) => {
      bg.clear();
      bg.fillStyle(hot ? 0x2a2e55 : 0x0b0c1e, 0.92);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
      bg.lineStyle(2, hot ? GOLD_HOT : COLORS.accent, 1);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    };
    paint(false);
    const plaque = this.add.container(p.lx, p.ly, [bg, text]).setDepth(20);

    // Rozet (yapılacak bir şey varsa)
    let badge: Phaser.GameObjects.Container | null = null;
    if (p.badge) {
      const ring = this.add.circle(0, 0, 7, 0x7ee8a2, 0.4);
      const dot = this.add.circle(0, 0, 5, 0x7ee8a2, 1).setStrokeStyle(1.5, 0xffffff, 1);
      badge = this.add.container(p.lx + w / 2 - 2, p.ly - h / 2 + 2, [ring, dot]).setDepth(21);
      this.tweens.add({ targets: ring, scale: 1.9, alpha: 0, duration: 1100, repeat: -1 });
    }

    // Üzerine gelince parlayan alan

    const marker: Marker = {
      badge,
      isReady: p.badge,
      hint: p.hint,
      tipOwner: { active: false },
    };
    this.markers.push(marker);

    const hit = this.add.rectangle(p.x, p.y, p.w, p.h, 0xffffff, 0.001).setDepth(18);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => {
      paint(true);

      this.tweens.add({ targets: plaque, scale: 1.08, duration: 120 });
      this.hovered = marker;
      this.showTip(p.lx, p.ly + 32, p.hint());
    });
    hit.on('pointerout', () => {
      paint(false);

      this.tweens.add({ targets: plaque, scale: 1, duration: 120 });
      if (this.hovered === marker) this.hovered = null;
      this.tip.setVisible(false);
    });
    hit.on('pointerdown', () => {
      sfx('click');
      p.go();
    });
  }

  private showTip(x: number, y: number, message: string) {
    this.tip.setText(message);
    this.tip.setPosition(Phaser.Math.Clamp(x, this.tip.width / 2 + 24, 1256 - this.tip.width / 2), y + 14);
    this.tip.setVisible(true);
  }

  // Rozetleri güncelle; üzerinde durulan yerin açıklaması canlı kalsın
  private refresh() {
    this.markers.forEach((m) => {
      if (m.badge && m.isReady) m.badge.setVisible(m.isReady());
    });
    if (this.hovered && this.tip.visible) {
      this.tip.setText(this.hovered.hint());
    }
  }

  // ---------- Köşe düğmeleri (çark ve çanta) ----------

  private addCornerButton(
    x: number,
    y: number,
    r: number,
    drawIcon: (g: Phaser.GameObjects.Graphics) => void,
    tipText: string,
    spin: boolean,
    go: () => void,
  ) {
    const base = this.add.graphics();
    base.fillStyle(0x0b0c1e, 0.9);
    base.fillCircle(0, 0, r);
    base.lineStyle(2.5, COLORS.accent, 1);
    base.strokeCircle(0, 0, r);
    base.lineStyle(1, COLORS.accent, 0.45);
    base.strokeCircle(0, 0, r - 4);

    const icon = this.add.graphics();
    drawIcon(icon);

    const button = this.add.container(x, y, [base, icon]).setDepth(25);
    const hit = this.add.circle(x, y, r + 2, 0xffffff, 0.001).setDepth(26);
    hit.setInteractive({ useHandCursor: true });

    hit.on('pointerover', () => {
      this.tweens.add({ targets: button, scale: 1.12, duration: 120 });
      if (spin) this.tweens.add({ targets: icon, angle: icon.angle + 90, duration: 380, ease: 'Sine.easeOut' });
      const above = y > 360;
      this.showTip(x, above ? y - r - 40 : y + r + 4, tipText);
    });
    hit.on('pointerout', () => {
      this.tweens.add({ targets: button, scale: 1, duration: 120 });
      this.tip.setVisible(false);
    });
    hit.on('pointerdown', () => {
      sfx('click');
      go();
    });
  }

  private drawGear(g: Phaser.GameObjects.Graphics) {
    const pts: Phaser.Types.Math.Vector2Like[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      for (const [da, rad] of [[-0.24, 11.5], [-0.14, 16], [0.14, 16], [0.24, 11.5]] as const) {
        pts.push({ x: Math.cos(a + da) * rad, y: Math.sin(a + da) * rad });
      }
    }
    g.fillStyle(COLORS.accent, 1);
    g.fillPoints(pts, true);
    g.fillStyle(0x0b0c1e, 1);
    g.fillCircle(0, 0, 5.5);
  }

  private drawBag(g: Phaser.GameObjects.Graphics) {
    g.lineStyle(3.4, 0x5a3b2a, 1);
    g.beginPath();
    g.arc(0, -8, 8, Math.PI, 0, false);
    g.strokePath();
    g.fillStyle(0xb5835a, 1);
    g.fillRoundedRect(-15, -9, 30, 26, 7);
    g.fillStyle(0x8a5e3c, 1);
    g.fillRoundedRect(-15, -9, 30, 11, { tl: 7, tr: 7, bl: 2, br: 2 });
    g.fillStyle(0xf2b950, 1);
    g.fillRoundedRect(-4, -2, 8, 10, 2);
    g.lineStyle(1.6, 0x3a2618, 1);
    g.strokeRoundedRect(-15, -9, 30, 26, 7);
  }

  // ---------- Canlı efektler ----------

  private drawAmbient() {
    this.makeTextures();

    // Süzülen bulutlar ve yere düşen gölgeleri
    const clouds = [
      { y: 118, s: 0.9, speed: 9 },
      { y: 214, s: 1.0, speed: 8 },
      { y: 336, s: 1.2, speed: 7 },
      { y: 520, s: 0.8, speed: 11 },
      { y: 648, s: 1.1, speed: 6 },
    ];
    clouds.forEach((c) => {
      const shadow = this.add.image(0, 0, 'menu-cloud').setTint(0x000000).setAlpha(0.1).setScale(c.s).setDepth(6);
      const cloud = this.add.image(0, 0, 'menu-cloud').setAlpha(0.3).setScale(c.s).setDepth(15);
      const run = (from: number) => {
        this.tweens.addCounter({
          from,
          to: 1480,
          duration: ((1480 - from) / c.speed) * 1000,
          onUpdate: (tw) => {
            const x = tw.getValue() ?? 0;
            cloud.setPosition(x, c.y);
            shadow.setPosition(x + 34, c.y + 60);
          },
          onComplete: () => run(-260),
        });
      };
      run(Phaser.Math.Between(-200, 1300));
    });

    // Kuşlar
    [{ y: 96, d: 26000 }, { y: 188, d: 34000 }, { y: 580, d: 30000 }].forEach((b, i) => {
      const bird = this.add.image(-30, b.y, 'menu-bird').setDepth(16).setAlpha(0.8);
      this.tweens.add({ targets: bird, x: 1320, duration: b.d, repeat: -1, delay: i * 4000 });
      this.tweens.add({ targets: bird, y: b.y + 14, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.tweens.add({ targets: bird, scaleY: 0.35, duration: 220, yoyo: true, repeat: -1 });
    });

    // Denizde parıltılar
    for (let i = 0; i < 18; i++) {
      const zone = Phaser.Math.Between(0, 3);
      const x = zone === 0 ? Phaser.Math.Between(300, 1000)
        : zone === 1 ? Phaser.Math.Between(300, 1000)
          : zone === 2 ? Phaser.Math.Between(30, 90)
            : Phaser.Math.Between(1210, 1250);
      const y = zone === 0 ? Phaser.Math.Between(22, 56)
        : zone === 1 ? Phaser.Math.Between(655, 698)
          : Phaser.Math.Between(110, 560);
      const spark = this.add.circle(x, y, 1.6, 0xffffff, 0).setDepth(7);
      this.tweens.add({
        targets: spark,
        alpha: 0.9,
        duration: Phaser.Math.Between(700, 1400),
        yoyo: true,
        repeat: -1,
        delay: Phaser.Math.Between(0, 3000),
      });
    }

    // Kamp ateşi
    const fx = 936;
    const fy = 508;
    const fireGlow = this.add.circle(fx, fy - 4, 22, 0xff9a3c, 0.22).setDepth(8);
    this.tweens.add({ targets: fireGlow, alpha: 0.4, scale: 1.2, duration: 260, yoyo: true, repeat: -1 });
    [[0, 0xff7a2a, 7, 13], [0, 0xffc04a, 4.6, 9], [0, 0xfff0a0, 2.6, 5]].forEach(([dx, color, rx, ry], i) => {
      const flame = this.add.ellipse(fx + (dx as number), fy - (ry as number) / 2, rx as number * 2, ry as number * 2, color as number, 0.95).setDepth(9);
      this.tweens.add({
        targets: flame,
        scaleY: 1.3 - i * 0.1,
        scaleX: 0.85,
        duration: 150 + i * 60,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut',
      });
    });
    this.smoke(fx, fy - 18, 0xb8b8c0, 650);

    // Demirhane: bacadan duman, fırının parıltısı
    this.smoke(374, 424, 0x9a9aa6, 750);
    const forge = this.add.circle(376, 484, 11, 0xff9a3c, 0.3).setDepth(8);
    this.tweens.add({ targets: forge, alpha: 0.55, scale: 1.25, duration: 600, yoyo: true, repeat: -1 });

    // Zindan: mağaradan yükselen mor ışıklar
    const cave = this.add.circle(232, 213, 24, 0xb060ff, 0.22).setDepth(8);
    this.tweens.add({ targets: cave, alpha: 0.4, scale: 1.25, duration: 1200, yoyo: true, repeat: -1 });
    this.time.addEvent({
      delay: 650,
      loop: true,
      callback: () => {
        const wisp = this.add.circle(232 + Phaser.Math.Between(-10, 10), 212, Phaser.Math.FloatBetween(1.4, 2.6), 0xd9a0ff, 0.9).setDepth(9);
        this.tweens.add({
          targets: wisp,
          y: wisp.y - Phaser.Math.Between(34, 60),
          x: wisp.x + Phaser.Math.Between(-14, 14),
          alpha: 0,
          duration: Phaser.Math.Between(1600, 2600),
          onComplete: () => wisp.destroy(),
        });
      },
    });
  }

  // Yükselen duman tutamları
  private smoke(x: number, y: number, color: number, every: number) {
    this.time.addEvent({
      delay: every,
      loop: true,
      callback: () => {
        const puff = this.add.circle(x + Phaser.Math.Between(-2, 2), y, 3, color, 0.5).setDepth(9);
        this.tweens.add({
          targets: puff,
          y: y - Phaser.Math.Between(30, 46),
          x: puff.x + Phaser.Math.Between(6, 16),
          scale: 2.6,
          alpha: 0,
          duration: 2300,
          onComplete: () => puff.destroy(),
        });
      },
    });
  }

  private makeTextures() {
    if (!this.textures.exists('menu-cloud')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      [[50, 62, 28], [88, 48, 38], [130, 56, 32], [165, 66, 24], [110, 70, 34], [70, 72, 26]].forEach(
        ([cx, cy, r]) => g.fillCircle(cx, cy, r),
      );
      g.generateTexture('menu-cloud', 200, 100);
      g.destroy();
    }
    if (!this.textures.exists('menu-bird')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.lineStyle(2, 0x1a1020, 1);
      g.beginPath();
      g.moveTo(1, 6);
      g.lineTo(8, 1);
      g.lineTo(15, 6);
      g.strokePath();
      g.generateTexture('menu-bird', 16, 8);
      g.destroy();
    }
  }
}