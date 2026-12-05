import Phaser from 'phaser';
import { COLORS, TEXT } from '../theme';
import { drawDiamond, drawLock } from './icons';
import type { ItemDef } from '../battle/types';
import type { EquipInstance } from '../save';

export const TILE_SIZE = 88;

const RARITY_TINT: Record<string, number> = {
  common: 0xcfd2e6,
  rare: 0x4cc9f0,
  epic: 0xd98cff,
};

// Yuvaya göre basit eşya simgesi (merkez 0,0 olacak şekilde çizilir)
function drawItemIcon(g: Phaser.GameObjects.Graphics, slot: string, color: number) {
  const dark = 0x0b0c1e;

  if (slot === 'weapon') {
    // Kılıç: çapraz bıçak, siper, kabza ve topuz
    g.fillStyle(color, 1);
    g.fillPoints(
      [{ x: 20, y: -22 }, { x: 24, y: -16 }, { x: -2, y: 10 }, { x: -8, y: 4 }],
      true,
    );
    g.lineStyle(5, 0xf2b950, 1);
    g.lineBetween(-13, 2, 3, 18);
    g.lineStyle(5, 0x8b5a2b, 1);
    g.lineBetween(-7, 13, -14, 21);
    g.fillStyle(0xf2b950, 1);
    g.fillCircle(-16, 23, 3.5);
  } else if (slot === 'armor') {
    // Zırh: omuzlu göğüslük
    g.fillStyle(color, 1);
    g.fillPoints(
      [
        { x: -18, y: -16 },
        { x: -7, y: -22 },
        { x: 7, y: -22 },
        { x: 18, y: -16 },
        { x: 15, y: 2 },
        { x: 9, y: 18 },
        { x: -9, y: 18 },
        { x: -15, y: 2 },
      ],
      true,
    );
    g.fillStyle(dark, 0.85);
    g.fillTriangle(-7, -22, 7, -22, 0, -11);
    g.lineStyle(2, dark, 0.5);
    g.lineBetween(0, -11, 0, 18);
  } else {
    // Yüzük: halka ve taş
    g.lineStyle(6, color, 1);
    g.strokeCircle(0, 6, 14);
    drawDiamond(g, 0, -12, 8, 0x6fe3d1);
    g.fillStyle(0xffffff, 0.6);
    g.fillCircle(-3, -13, 2);
  }
}

export interface TileOptions {
  selected?: boolean;
  equipped?: boolean; // başka/aynı karakterde takılıysa "E" rozeti
  levelWarn?: boolean; // eşya seviyesi şartı karşılanmıyorsa seviye yazısı kırmızı olur
  size?: number;
}

// Bir eşya karesini çizer ve oluşturulan nesneleri döndürür (yok etmek için)
export function drawItemTile(
  scene: Phaser.Scene,
  x: number,
  y: number,
  item: ItemDef,
  inst: EquipInstance,
  opts: TileOptions = {},
): Phaser.GameObjects.GameObject[] {
  const size = opts.size ?? TILE_SIZE;
  const s = size / TILE_SIZE;
  const tint = RARITY_TINT[item.rarity ?? 'common'];
  const left = x - size / 2;
  const top = y - size / 2;
  const objects: Phaser.GameObjects.GameObject[] = [];

  const bg = scene.add.graphics();
  bg.fillStyle(0x0f1126, 0.95);
  bg.fillRoundedRect(left, top, size, size, 10);
  bg.fillStyle(tint, 0.1);
  bg.fillRoundedRect(left, top, size, size, 10);
  bg.lineStyle(opts.selected ? 4 : 2, opts.selected ? COLORS.accent : tint, opts.selected ? 1 : 0.75);
  bg.strokeRoundedRect(left, top, size, size, 10);
  objects.push(bg);

  const icon = scene.add.graphics({ x, y: y - 2 * s });
  icon.setScale(s);
  drawItemIcon(icon, item.slot ?? 'weapon', tint);
  objects.push(icon);

  if (item.itemLevel !== undefined) {
    objects.push(
      scene.add.text(left + 6 * s, top + 5 * s, `Sv${item.itemLevel}`, {
        fontSize: `${Math.round(13 * s)}px`,
        fontStyle: '700',
        color: opts.levelWarn ? TEXT.bad : TEXT.muted,
      }),
    );
  }

  if (inst.level > 0) {
    objects.push(
      scene.add
        .text(left + size - 6 * s, top + 4 * s, `+${inst.level}`, {
          fontSize: `${Math.round(16 * s)}px`,
          fontStyle: '700',
          color: TEXT.accent,
        })
        .setOrigin(1, 0),
    );
  }

  if (inst.locked) {
    const lock = scene.add.graphics();
    drawLock(lock, left + 14 * s, top + size - 22 * s, COLORS.accent);
    objects.push(lock);
  }

  if (opts.equipped) {
    const badge = scene.add.graphics();
    badge.fillStyle(0x2f9e6b, 1);
    badge.fillCircle(left + size - 14 * s, top + size - 14 * s, 9 * s);
    objects.push(badge);
    objects.push(
      scene.add
        .text(left + size - 14 * s, top + size - 14 * s, 'E', {
          fontSize: `${Math.round(12 * s)}px`,
          fontStyle: '700',
          color: '#ffffff',
        })
        .setOrigin(0.5),
    );
  }

  return objects;
}

// Boş ekipman slotu: yuvanın soluk silüeti
export function drawEmptySlot(
  scene: Phaser.Scene,
  x: number,
  y: number,
  slot: string,
  opts: { size?: number; selected?: boolean } = {},
): Phaser.GameObjects.GameObject[] {
  const size = opts.size ?? TILE_SIZE;
  const s = size / TILE_SIZE;
  const left = x - size / 2;
  const top = y - size / 2;

  const bg = scene.add.graphics();
  bg.fillStyle(0x0b0c1e, 0.7);
  bg.fillRoundedRect(left, top, size, size, 10);
  bg.lineStyle(opts.selected ? 4 : 2, opts.selected ? COLORS.accent : COLORS.border, opts.selected ? 1 : 0.7);
  bg.strokeRoundedRect(left, top, size, size, 10);

  const icon = scene.add.graphics({ x, y: y - 2 * s });
  icon.setScale(s);
  icon.setAlpha(0.28);
  drawItemIcon(icon, slot, 0x8b8fbf);

  return [bg, icon];
}