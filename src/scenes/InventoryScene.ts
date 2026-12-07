import Phaser from 'phaser';
import { getItems } from '../data';
import { RARITY_COLORS, SLOT_LABELS, bonusAtLevel, formatBonus } from '../equipment';
import { loadSave } from '../save';
import { TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addGoldBadge } from '../ui/gold';
import { addPanel, addTitle } from '../ui/panel';
import type { ItemDef } from '../battle/types';

const PER_PAGE = 13;

interface Row {
  item: ItemDef;
  label: string;
  count: number;
  detail: string;
}

export class InventoryScene extends Phaser.Scene {
  private page = 0;

  constructor() {
    super('Inventory');
  }

  init(data?: { page?: number }) {
    this.page = data?.page ?? 0;
  }

  create() {
    addTitle(this, 'Envanter');
    addPanel(this, 640, 390, 1180, 520);

    const save = loadSave();
    addGoldBadge(this, 1090, 44, save.gold);

    const rows: Row[] = [];
    for (const item of getItems()) {
      if (item.type === 'equipment') {
        const levels = new Map<number, number>();
        save.equipment
          .filter((e) => e.itemId === item.id)
          .forEach((e) => levels.set(e.level, (levels.get(e.level) ?? 0) + 1));

        [...levels.entries()]
          .sort((a, b) => b[0] - a[0])
          .forEach(([level, count]) =>
            rows.push({
              item,
              label: `${item.name} +${level}`,
              count,
              detail: `${formatBonus(bonusAtLevel(item, level))}  |  ${item.description}`,
            }),
          );
      } else {
        const count = save.inventory[item.id] ?? 0;
        if (count > 0) rows.push({ item, label: item.name, count, detail: item.description });
      }
    }

    if (rows.length === 0) {
      this.add
        .text(640, 390, 'Envanter boş. Bir haritayı tamamlayarak eşya kazan.', {
          fontSize: '22px',
          color: TEXT.muted,
        })
        .setOrigin(0.5);
    } else {
      const head = { fontSize: '14px', color: TEXT.muted, fontStyle: '700' };
      this.add.text(100, 148, 'EŞYA', head);
      this.add.text(380, 148, 'TÜR', head);
      this.add.text(500, 148, 'ADET', head);
      this.add.text(580, 148, 'DETAY', head);
    }

    const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
    this.page = Math.min(this.page, pages - 1);

    rows.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE).forEach((row, i) => {
      const y = 178 + i * 34;
      const type =
        row.item.type === 'equipment'
          ? (SLOT_LABELS[row.item.slot ?? ''] ?? 'Ekipman')
          : row.item.type === 'fruit'
            ? 'Meyve'
            : row.item.type === 'shard'
              ? 'Parça'
              : 'Malzeme';

      this.add.text(100, y, row.label, {
        fontSize: '20px',
        fontStyle: '700',
        color: RARITY_COLORS[row.item.rarity ?? 'common'],
      });
      this.add.text(380, y + 3, type, { fontSize: '16px', color: TEXT.muted });
      this.add.text(500, y, `x${row.count}`, { fontSize: '20px', color: TEXT.main });
      this.add.text(580, y + 3, row.detail, { fontSize: '16px', color: '#c9cbe6' });
    });

    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);
    

    if (pages > 1) {
      createButton(
        this,
        560,
        676,
        '<',
        () => this.scene.restart({ page: Math.max(0, this.page - 1) }),
        20,
        50,
      );
      this.add
        .text(640, 676, `Sayfa ${this.page + 1}/${pages}`, { fontSize: '17px', color: TEXT.muted })
        .setOrigin(0.5);
      createButton(
        this,
        720,
        676,
        '>',
        () => this.scene.restart({ page: Math.min(pages - 1, this.page + 1) }),
        20,
        50,
      );
    }
  }
}