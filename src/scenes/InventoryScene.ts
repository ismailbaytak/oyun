import Phaser from 'phaser';
import { getItems } from '../data';
import { RARITY_COLORS, SLOT_LABELS, bonusAtLevel, formatBonus } from '../equipment';
import { loadSave, resetSave } from '../save';
import { createButton } from '../ui/button';
import type { ItemDef } from '../battle/types';

const MAX_ROWS = 15;

interface Row {
  item: ItemDef;
  label: string;
  count: number;
  detail: string;
}

export class InventoryScene extends Phaser.Scene {
  constructor() {
    super('Inventory');
  }

  create() {
    this.add.text(640, 40, 'Envanter', { fontSize: '30px', color: '#ffffff' }).setOrigin(0.5);

    const save = loadSave();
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
        .text(640, 300, 'Envanter boş. Bir haritayı tamamlayarak eşya kazan.', {
          fontSize: '22px',
          color: '#aaaaaa',
        })
        .setOrigin(0.5);
    }

    rows.slice(0, MAX_ROWS).forEach((row, i) => {
      const y = 110 + i * 34;
      const type =
        row.item.type === 'equipment' ? (SLOT_LABELS[row.item.slot ?? ''] ?? 'Ekipman') : 'Malzeme';

      this.add.text(100, y, row.label, {
        fontSize: '20px',
        color: RARITY_COLORS[row.item.rarity ?? 'common'],
      });
      this.add.text(380, y + 3, type, { fontSize: '16px', color: '#aaaaaa' });
      this.add.text(500, y, `x${row.count}`, { fontSize: '20px', color: '#ffffff' });
      this.add.text(580, y + 3, row.detail, { fontSize: '16px', color: '#bbbbbb' });
    });

    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);

    // Test için: iki tıklamalı kayıt sıfırlama
    let armed = false;
    const resetBtn: Phaser.GameObjects.Text = createButton(
      this,
      1060,
      676,
      'Kaydı Sıfırla',
      () => {
        if (!armed) {
          armed = true;
          resetBtn.setText('Emin misin? Tekrar tıkla');
          return;
        }
        resetSave();
        this.scene.restart();
      },
      20,
    );
  }
}