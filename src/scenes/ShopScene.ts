import Phaser from 'phaser';
import { sfx } from '../audio';
import { CLASS_LABELS } from '../classes';
import { getItem } from '../data';
import {
  RARITY_COLORS,
  SLOT_LABELS,
  bonusAtLevel,
  formatBonus,
} from '../equipment';
import { loadSave } from '../save';
import type { EquipInstance, ShopOffer } from '../save';
import { REFRESH_HOURS, buyOffer, getShop, markShopSeen } from '../shop';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addGoldBadge } from '../ui/gold';
import { drawItemTile, drawStackTile } from '../ui/itemTile';
import { addPanel, addTitle } from '../ui/panel';
import type { ItemDef } from '../battle/types';

const COLS = 3;
const CARD_W = 236;
const CARD_H = 216;
const GAP = 14;
const GRID_X0 = 50 + CARD_W / 2;
const GRID_Y0 = 100 + CARD_H / 2;
const PANEL_X = 1030;

const fmt = (n: number) => n.toLocaleString('tr-TR');

function fmtTime(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function typeLine(item: ItemDef): string {
  switch (item.type) {
    case 'equipment':
      return `Ekipman | ${item.slot ? SLOT_LABELS[item.slot] : '-'} | Sv ${item.itemLevel ?? '-'}`;
    case 'fruit':
      return 'Tecrübe meyvesi';
    case 'shard':
      return 'Karakter parçası';
    case 'material':
      return 'Geliştirme malzemesi';
    default:
      return '';
  }
}

export class ShopScene extends Phaser.Scene {
  private selected = 0;
  private message = '';
  private endsAt = 0;
  private dynamic: Phaser.GameObjects.GameObject[] = [];
  private timerText: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('Shop');
  }

  create() {
    this.selected = 0;
    this.message = '';
    this.dynamic = [];
    this.timerText = null;

    addTitle(this, 'Dükkan', 36);
    addPanel(this, PANEL_X, 330, 430, 460);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);

    markShopSeen();
    this.render();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tick() });
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  // Her saniye: süre dolduysa stoğu yenile, değilse sayacı güncelle
  private tick() {
    if (Date.now() >= this.endsAt) {
      this.message = 'Dükkan yenilendi, yeni ürünler geldi!';
      this.selected = 0;
      markShopSeen();
      this.render();
      return;
    }
    this.timerText?.setText(`Yenilenmesine: ${fmtTime(this.endsAt - Date.now())}`);
  }

  private render() {
    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];

    const { shop, endsAt } = getShop();
    this.endsAt = endsAt;
    const save = loadSave();
    this.selected = Math.min(this.selected, shop.offers.length - 1);

    shop.offers.forEach((offer, i) => this.drawCard(offer, i, save.gold));
    this.drawDetail(shop.offers[this.selected], this.selected, save);

    addGoldBadge(this, 1090, 36, save.gold).forEach((o) => this.track(o));
    this.track(
      this.add
        .text(
          428,
          600,
          `Ürünler her ${REFRESH_HOURS} saatte bir yenilenir. Tükenen ürünler bir sonraki yenilenmeye kadar geri gelmez.`,
          { fontSize: '14px', color: TEXT.muted, align: 'center', wordWrap: { width: 700 } },
        )
        .setOrigin(0.5),
    );
    this.track(
      this.add.text(640, 648, this.message, { fontSize: '18px', color: TEXT.info }).setOrigin(0.5),
    );
  }

  // Küçük altın para simgesi
  private coin(x: number, y: number, r = 8) {
    const g = this.track(this.add.graphics());
    g.fillStyle(0xf2b950, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(1.5, 0xb9852a, 1);
    g.strokeCircle(x, y, r);
    g.lineStyle(1.5, 0xb9852a, 0.9);
    g.strokeCircle(x, y, r * 0.55);
  }

  private tile(item: ItemDef, count: number, x: number, y: number, size: number) {
    if (item.type === 'equipment') {
      const inst: EquipInstance = { uid: 'shop', itemId: item.id, level: 0 };
      drawItemTile(this, x, y, item, inst, { size }).forEach((o) => this.track(o));
    } else {
      drawStackTile(this, x, y, item, count, { size }).forEach((o) => this.track(o));
    }
  }

  private drawCard(offer: ShopOffer, i: number, gold: number) {
    const item = getItem(offer.itemId);
    if (!item) return;

    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const cx = GRID_X0 + col * (CARD_W + GAP);
    const cy = GRID_Y0 + row * (CARD_H + GAP);
    const selected = i === this.selected;

    const g = this.track(this.add.graphics());
    g.fillStyle(COLORS.card, 1);
    g.fillRoundedRect(cx - CARD_W / 2, cy - CARD_H / 2, CARD_W, CARD_H, 12);
    g.lineStyle(selected ? 3 : 2, selected ? COLORS.accent : COLORS.border, 1);
    g.strokeRoundedRect(cx - CARD_W / 2, cy - CARD_H / 2, CARD_W, CARD_H, 12);

    this.tile(item, offer.count, cx, cy - 50, 84);

    this.track(
      this.add
        .text(cx, cy + 14, item.name, {
          fontSize: '15px',
          fontStyle: '700',
          color: RARITY_COLORS[item.rarity ?? 'common'],
          align: 'center',
          wordWrap: { width: CARD_W - 24 },
          maxLines: 2,
        })
        .setOrigin(0.5, 0),
    );

    // Fiyat
    const priceText = this.track(
      this.add
        .text(cx + 8, cy + 82, fmt(offer.price), {
          fontSize: '20px',
          fontStyle: '700',
          color: gold >= offer.price ? TEXT.good : TEXT.bad,
        })
        .setOrigin(0.5),
    );
    this.coin(cx + 8 - priceText.width / 2 - 14, cy + 82);

    if (offer.sold) {
      const veil = this.track(this.add.graphics());
      veil.fillStyle(0x05060f, 0.62);
      veil.fillRoundedRect(cx - CARD_W / 2, cy - CARD_H / 2, CARD_W, CARD_H, 12);
      this.track(
        this.add
          .text(cx, cy, 'TÜKENDİ', {
            fontFamily: FONT_TITLE,
            fontStyle: '700',
            fontSize: '30px',
            color: TEXT.bad,
            stroke: '#1a1020',
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setAngle(-12),
      );
    }

    const hit = this.track(this.add.rectangle(cx, cy, CARD_W, CARD_H, 0xffffff, 0.001));
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerdown', () => {
      sfx('click');
      this.selected = i;
      this.message = '';
      this.render();
    });
  }

  private drawDetail(
    offer: ShopOffer | undefined,
    index: number,
    save: ReturnType<typeof loadSave>,
  ) {
    this.timerText = this.track(
      this.add
        .text(PANEL_X, 124, `Yenilenmesine: ${fmtTime(this.endsAt - Date.now())}`, {
          fontSize: '15px',
          color: TEXT.accent,
        })
        .setOrigin(0.5),
    );

    const item = offer ? getItem(offer.itemId) : undefined;
    if (!offer || !item) return;

    this.tile(item, offer.count, PANEL_X, 206, 110);
    this.track(
      this.add
        .text(PANEL_X, 284, item.name, {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '21px',
          color: RARITY_COLORS[item.rarity ?? 'common'],
          align: 'center',
          wordWrap: { width: 380 },
        })
        .setOrigin(0.5, 0),
    );
    this.track(
      this.add.text(PANEL_X, 336, typeLine(item), { fontSize: '14px', color: TEXT.muted }).setOrigin(0.5, 0),
    );

    // Açıklama: ekipmanda bonuslar, diğerlerinde eşya açıklaması
    const detail =
      item.type === 'equipment'
        ? [
            `+0: ${formatBonus(bonusAtLevel(item, 0))}`,
            item.classId ? `Sınıf: ${CLASS_LABELS[item.classId]}` : 'Tüm sınıflar',
          ].join('\n')
        : item.description;
    this.track(
      this.add
        .text(PANEL_X, 364, detail, {
          fontSize: '15px',
          color: '#e6e6f0',
          align: 'center',
          lineSpacing: 6,
          wordWrap: { width: 380 },
        })
        .setOrigin(0.5, 0),
    );

    const owned =
      item.type === 'equipment'
        ? save.equipment.filter((e) => e.itemId === item.id).length
        : (save.inventory[item.id] ?? 0);
    this.track(
      this.add
        .text(PANEL_X, 434, `Elinde: ${fmt(owned)}`, { fontSize: '15px', color: TEXT.muted })
        .setOrigin(0.5, 0),
    );

    const affordable = save.gold >= offer.price;
    const priceLabel = this.track(
      this.add
        .text(PANEL_X + 8, 470, `${fmt(offer.price)} altın`, {
          fontSize: '21px',
          fontStyle: '700',
          color: affordable ? TEXT.good : TEXT.bad,
        })
        .setOrigin(0.5),
    );
    this.coin(PANEL_X + 8 - priceLabel.width / 2 - 14, 470, 9);

    this.track(
      createButton(
        this,
        PANEL_X,
        520,
        offer.sold ? 'Tükendi' : 'Satın Al',
        () => {
          const result = buyOffer(index);
          this.message = result.message;
          sfx(result.ok ? 'upgrade' : 'error');
          this.render();
        },
        22,
        240,
      ).setAlpha(!offer.sold && affordable ? 1 : 0.4),
    );
  }
}