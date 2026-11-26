import Phaser from 'phaser';
import { getItems } from '../data';
import { loadSave, resetSave } from '../save';
import { createButton } from '../ui/button';
import type { ItemDef } from '../battle/types';

const RARITY_COLORS: Record<string, string> = {
  common: '#cccccc',
  rare: '#4cc9f0',
  epic: '#d98cff',
};
const SLOT_LABELS: Record<string, string> = {
  weapon: 'Silah',
  armor: 'Zırh',
  accessory: 'Aksesuar',
};
const BONUS_LABELS: Record<string, string> = {
  maxHp: 'Can',
  atk: 'Saldırı',
  def: 'Savunma',
  spd: 'Hız',
};
const MAX_ROWS = 15;

function typeLabel(item: ItemDef): string {
  return item.type === 'equipment' ? (SLOT_LABELS[item.slot ?? ''] ?? 'Ekipman') : 'Malzeme';
}

function detailText(item: ItemDef): string {
  if (!item.bonus) return item.description;
  const parts = Object.entries(item.bonus).map(([k, v]) => `${BONUS_LABELS[k] ?? k} +${v}`);
  return `${parts.join(', ')}  |  ${item.description}`;
}

export class InventoryScene extends Phaser.Scene {
  constructor() {
    super('Inventory');
  }

  create() {
    this.add.text(640, 40, 'Envanter', { fontSize: '30px', color: '#ffffff' }).setOrigin(0.5);

    const save = loadSave();
    const owned = getItems().filter((it) => (save.inventory[it.id] ?? 0) > 0);

    if (owned.length === 0) {
      this.add
        .text(640, 300, 'Envanter boş. Bir haritayı tamamlayarak eşya kazan.', {
          fontSize: '22px',
          color: '#aaaaaa',
        })
        .setOrigin(0.5);
    }

    owned.slice(0, MAX_ROWS).forEach((item, i) => {
      const y = 110 + i * 34;
      const color = RARITY_COLORS[item.rarity ?? 'common'];
      this.add.text(100, y, item.name, { fontSize: '20px', color });
      this.add.text(380, y + 3, typeLabel(item), { fontSize: '16px', color: '#aaaaaa' });
      this.add.text(500, y, `x${save.inventory[item.id]}`, { fontSize: '20px', color: '#ffffff' });
      this.add.text(580, y + 3, detailText(item), { fontSize: '16px', color: '#bbbbbb' });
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