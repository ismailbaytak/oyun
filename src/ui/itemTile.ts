import Phaser from 'phaser';
import { COLORS, TEXT } from '../theme';
import { drawDiamond, drawLock } from './icons';
import type { ItemDef } from '../battle/types';
import { getCharacter, toColorNumber } from '../data';
import type { EquipInstance } from '../save';

export const TILE_SIZE = 88;

const RARITY_TINT: Record<string, number> = {
  common: 0xcfd2e6,
  rare: 0x4cc9f0,
  epic: 0xd98cff,
};

// Yuvaya ve çeşide göre basit eşya simgesi (merkez 0,0 olacak şekilde çizilir)
function drawItemIcon(
  g: Phaser.GameObjects.Graphics,
  slot: string,
  color: number,
  variant?: string,
) {
  const dark = 0x0b0c1e;

  if (slot === 'weapon' && variant === 'mage') {
    // Asa: eğik sap, uçta parlayan küre
    g.lineStyle(6, 0x8b5a2b, 1);
    g.lineBetween(-16, 22, 10, -12);
    g.lineStyle(4, 0xf2b950, 1);
    g.strokeCircle(14, -17, 10);
    g.fillStyle(color, 1);
    g.fillCircle(14, -17, 7);
    g.fillStyle(0xffffff, 0.6);
    g.fillCircle(11, -20, 2.5);
  } else if (slot === 'weapon' && variant === 'archer') {
    // Ok: gövde, uç ve kuyruk tüyleri
    g.lineStyle(4, 0xb08d57, 1);
    g.lineBetween(-18, 18, 13, -13);
    g.fillStyle(color, 1);
    g.fillTriangle(22, -22, 17.2, -8.8, 8.8, -17.2);
    g.lineStyle(3, color, 1);
    g.lineBetween(-12, 12, -19, 9);
    g.lineBetween(-12, 12, -9, 19);
    g.lineBetween(-16, 16, -23, 13);
    g.lineBetween(-16, 16, -13, 23);
  } else if (slot === 'weapon') {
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
  count?: number; // yığın adedi (1'den büyükse sağ altta gösterilir)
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
  drawItemIcon(icon, item.slot ?? 'weapon', tint, item.variant);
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

  if (!opts.equipped && opts.count !== undefined && opts.count > 1) {
    objects.push(
      scene.add
        .text(left + size - 6 * s, top + size - 5 * s, `x${opts.count}`, {
          fontSize: `${Math.round(15 * s)}px`,
          fontStyle: '700',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3,
        })
        .setOrigin(1, 1),
    );
  }

  return objects;
}

// Boş ekipman slotu: yuvanın (silahta sınıfın) soluk silüeti
export function drawEmptySlot(
  scene: Phaser.Scene,
  x: number,
  y: number,
  slot: string,
  opts: { size?: number; selected?: boolean; variant?: string } = {},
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
  drawItemIcon(icon, slot, 0x8b8fbf, opts.variant);

  return [bg, icon];
}

const MATERIAL_COLORS: Record<string, number> = {
  'iron-ore': 0x9aa5b1,
  'goblin-fang': 0xf1ede0,
  'orc-hide': 0x9b6b43,
  'glow-crystal': 0x6fe3d1,
  'upgrade-weapon': 0xcfd8e3,
  'upgrade-armor': 0x9db4c9,
  'upgrade-accessory': 0xf2b950,
  'smith-part': 0xe07a3f,
};

// Meyve, parça ve malzeme simgeleri (merkez 0,0 olacak şekilde çizilir)
function drawStackIcon(
  g: Phaser.GameObjects.Graphics,
  item: ItemDef,
  tint: number,
  characterColor?: number,
) {
  if (item.type === 'fruit') {
    // Meyve: boyutuna göre renk, yaprak ve sap
    const exp = item.exp ?? 0;
    const body = exp >= 2500 ? 0xf2b950 : exp >= 500 ? 0xe5566d : exp >= 100 ? 0xf28c38 : 0x9bd36b;
    g.fillStyle(body, 1);
    g.fillCircle(0, 4, 17);
    g.fillStyle(0xffffff, 0.35);
    g.fillCircle(-6, -2, 5);
    g.fillStyle(0x4f8f3a, 1);
    g.fillTriangle(0, -12, 13, -22, 5, -8);
    g.lineStyle(3, 0x6b4a2a, 1);
    g.lineBetween(0, -12, -1, -19);
    return;
  }

  if (item.type === 'shard') {
    // Karakter parçası: karakterin renginde kesilmiş kristal
    const color = characterColor ?? tint;
    const points = [
      { x: 0, y: -22 },
      { x: 14, y: -4 },
      { x: 8, y: 20 },
      { x: -8, y: 20 },
      { x: -14, y: -4 },
    ];
    g.fillStyle(color, 1);
    g.fillPoints(points, true);
    g.fillStyle(0xffffff, 0.3);
    g.fillTriangle(0, -22, 14, -4, 0, 2);
    g.lineStyle(2, 0xffffff, 0.5);
    g.strokePoints(points, true);
    return;
  }

    if (item.type === 'book') {
    // Yetenek kitabı: karakterin renginde kapak, altın köşeler ve rün elması
    const color = characterColor ?? tint;
    g.fillStyle(0x0b0c1e, 1);
    g.fillRoundedRect(-18, -23, 36, 46, 5);
    g.fillStyle(color, 1);
    g.fillRoundedRect(-16, -21, 32, 42, 4);
    g.fillStyle(0x000000, 0.28);
    g.fillRect(-16, -21, 6, 42);
    g.fillStyle(0xffffff, 0.22);
    g.fillRect(-10, -21, 3, 42);
    g.fillStyle(0xf2b950, 1);
    g.fillRect(-16, -21, 32, 3);
    g.fillRect(-16, 18, 32, 3);
    g.fillStyle(0xf4efe6, 1);
    g.fillRect(14, -17, 2, 34);
    drawDiamond(g, 3, 0, 9, 0xf2b950);
    return;
  }

  const color = MATERIAL_COLORS[item.id] ?? tint;
  switch (item.id) {
    case 'iron-ore':
      g.fillStyle(color, 1);
      g.fillPoints(
        [
          { x: -18, y: 6 },
          { x: -12, y: -12 },
          { x: 2, y: -18 },
          { x: 16, y: -8 },
          { x: 18, y: 10 },
          { x: 4, y: 18 },
          { x: -10, y: 16 },
        ],
        true,
      );
      g.fillStyle(0xffffff, 0.25);
      g.fillTriangle(-12, -12, 2, -18, -2, -4);
      g.fillStyle(0x0b0c1e, 0.35);
      g.fillCircle(8, 6, 3);
      g.fillCircle(-6, 8, 2.5);
      break;
    case 'goblin-fang':
      g.fillStyle(color, 1);
      g.fillTriangle(-10, -18, 10, -18, 2, 20);
      g.fillStyle(0xffffff, 0.5);
      g.fillTriangle(-6, -16, 0, -16, 0, 10);
      g.lineStyle(2, 0xb8b09a, 1);
      g.strokeTriangle(-10, -18, 10, -18, 2, 20);
      break;
    case 'orc-hide':
      g.fillStyle(color, 1);
      g.fillRoundedRect(-18, -14, 36, 28, 6);
      g.lineStyle(2, 0x5a3a22, 1);
      for (let i = 0; i < 4; i++) {
        g.lineBetween(-12 + i * 8, -9, -12 + i * 8, -4);
        g.lineBetween(-12 + i * 8, 4, -12 + i * 8, 9);
      }
      break;
    case 'glow-crystal':
      g.fillStyle(color, 0.18);
      g.fillCircle(0, 0, 22);
      g.fillStyle(0x3aa89a, 1);
      g.fillTriangle(-14, 18, -8, -6, -2, 18);
      g.fillStyle(color, 1);
      g.fillTriangle(-6, 18, 2, -22, 10, 18);
      g.fillStyle(0xffffff, 0.4);
      g.fillTriangle(1, -18, 5, 6, 0, 8);
      break;
    case 'upgrade-weapon':
      // Kırık kılıç parçası
      g.fillStyle(color, 1);
      g.fillPoints(
        [{ x: -6, y: -20 }, { x: 9, y: -13 }, { x: 5, y: 18 }, { x: -11, y: 10 }],
        true,
      );
      g.lineStyle(2, 0xffffff, 0.6);
      g.lineBetween(-2, -14, 1, 12);
      g.fillStyle(0xf2b950, 1);
      g.fillCircle(8, 12, 3);
      break;
    case 'upgrade-armor':
      // Zırh plakası parçası
      g.fillStyle(color, 1);
      g.fillPoints(
        [
          { x: -16, y: -12 },
          { x: 0, y: -18 },
          { x: 16, y: -10 },
          { x: 12, y: 14 },
          { x: -4, y: 18 },
          { x: -14, y: 6 },
        ],
        true,
      );
      g.fillStyle(0x0b0c1e, 0.5);
      g.fillCircle(-8, -6, 2.5);
      g.fillCircle(8, -4, 2.5);
      g.fillCircle(2, 10, 2.5);
      break;
    case 'upgrade-accessory':
      // Kırık yüzük parçası
      g.lineStyle(7, color, 1);
      g.beginPath();
      g.arc(0, 2, 14, 0.5, 4.3, false);
      g.strokePath();
      drawDiamond(g, 10, -10, 7, 0x6fe3d1);
      break;
    case 'smith-part':
      // Demirci çekici
      g.fillStyle(0x8a6a4a, 1);
      g.fillRect(-2, -4, 5, 24);
      g.fillStyle(color, 1);
      g.fillRect(-15, -18, 30, 14);
      g.fillStyle(0xffffff, 0.35);
      g.fillRect(-13, -16, 26, 3);
      g.fillStyle(0xf2b950, 1);
      g.fillCircle(11, 14, 3);
      break;
    default:
      drawDiamond(g, 0, 0, 18, tint);
  }
}

// Meyve, parça ve malzeme karesi (adet sağ altta her zaman gösterilir)
export function drawStackTile(
  scene: Phaser.Scene,
  x: number,
  y: number,
  item: ItemDef,
  count: number,
  opts: { selected?: boolean; size?: number } = {},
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

  const characterColor = item.characterId
    ? toColorNumber(getCharacter(item.characterId)?.color ?? '#9bf6ff')
    : undefined;
  const icon = scene.add.graphics({ x, y: y - 2 * s });
  icon.setScale(s);
  drawStackIcon(icon, item, tint, characterColor);
  objects.push(icon);

  objects.push(
    scene.add
      .text(left + size - 6 * s, top + size - 5 * s, `x${count}`, {
        fontSize: `${Math.round(15 * s)}px`,
        fontStyle: '700',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(1, 1),
  );

  return objects;
}