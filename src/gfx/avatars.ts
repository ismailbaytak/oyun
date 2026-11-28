import Phaser from 'phaser';
import { toColorNumber } from '../data';
import type { CharacterDef, Look } from '../battle/types';

export const textureKey = (characterId: string) => `char-${characterId}`;

// characters.json'da `look` yazılmamış karakterler için varsayılan görünümler
const DEFAULT_LOOKS: Record<string, Look> = {
  knight: { head: 'helm', hold: 'sword' },
  archer: { head: 'hood', hold: 'bow' },
  mage: { head: 'hat', hold: 'staff' },
  healer: { head: 'hood', hold: 'staff' },
  rogue: { head: 'hood', hold: 'dagger' },
  guardian: { head: 'helm', hold: 'shield' },
  hexer: { head: 'hat', hold: 'staff', skin: '#c7b8ea' },
  cleric: { head: 'none', hold: 'staff' },
  goblin: { head: 'ears', hold: 'dagger', skin: '#7fb069' },
  orc: { head: 'horns', hold: 'club', skin: '#5f8f3f' },
  wolf: { head: 'ears', hold: 'none', skin: '#9aa0a6' },
  skeleton: { head: 'none', hold: 'sword', skin: '#e9e6dc' },
  golem: { head: 'none', hold: 'none', skin: '#8d7b68' },
};

const W = 100;
const H = 130;

function shade(color: number, factor: number): number {
  const r = Math.floor(((color >> 16) & 0xff) * factor);
  const g = Math.floor(((color >> 8) & 0xff) * factor);
  const b = Math.floor((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

// Görsel dosyası olmayan karakter için kodla bir figür çizer ve doku olarak kaydeder
export function generateAvatar(scene: Phaser.Scene, def: CharacterDef, key: string) {
  const look: Look = def.look ?? DEFAULT_LOOKS[def.id] ?? {};
  const body = toColorNumber(def.color);
  const dark = shade(body, 0.6);
  const skin = toColorNumber(look.skin ?? '#f1c27d');
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  // Bacaklar
  g.fillStyle(dark, 1);
  g.fillRoundedRect(34, 96, 13, 26, 4);
  g.fillRoundedRect(53, 96, 13, 26, 4);

  // Kollar
  g.fillStyle(body, 1);
  g.fillRoundedRect(20, 58, 12, 34, 6);
  g.fillRoundedRect(68, 58, 12, 34, 6);

  // Gövde
  g.fillStyle(body, 1);
  g.fillRoundedRect(28, 52, 44, 48, 10);
  g.lineStyle(3, dark, 1);
  g.strokeRoundedRect(28, 52, 44, 48, 10);
  g.fillStyle(dark, 1);
  g.fillRect(28, 82, 44, 6); // kemer

  // Eller
  g.fillStyle(skin, 1);
  g.fillCircle(26, 94, 6);
  g.fillCircle(74, 94, 6);

  // Kapüşon kafanın arkasında durur
  if (look.head === 'hood') {
    g.fillStyle(dark, 1);
    g.fillCircle(50, 36, 25);
  }

  // Kafa, gözler, ağız
  g.fillStyle(skin, 1);
  g.fillCircle(50, 36, 20);
  g.lineStyle(2, shade(skin, 0.7), 1);
  g.strokeCircle(50, 36, 20);
  g.fillStyle(0x1b1b2f, 1);
  g.fillCircle(43, 36, 3);
  g.fillCircle(57, 36, 3);
  g.lineStyle(2, 0x1b1b2f, 1);
  g.beginPath();
  g.arc(50, 42, 6, 0.2, Math.PI - 0.2, false);
  g.strokePath();

  // Baş aksesuarı
  switch (look.head) {
    case 'helm':
      g.fillStyle(0x9aa5b1, 1);
      g.fillRoundedRect(29, 14, 42, 20, 8);
      g.fillStyle(0x6c7683, 1);
      g.fillRect(47, 14, 6, 24);
      break;
    case 'hat':
      g.fillStyle(dark, 1);
      g.fillTriangle(50, 2, 30, 26, 70, 26);
      g.fillRoundedRect(24, 24, 52, 7, 3);
      break;
    case 'horns':
      g.fillStyle(0xe9e6dc, 1);
      g.fillTriangle(32, 22, 28, 6, 40, 18);
      g.fillTriangle(68, 22, 72, 6, 60, 18);
      break;
    case 'ears':
      g.fillStyle(skin, 1);
      g.fillTriangle(31, 34, 14, 26, 32, 24);
      g.fillTriangle(69, 34, 86, 26, 68, 24);
      break;
    default:
      break;
  }

  // Elindeki eşya
  switch (look.hold) {
    case 'sword':
      g.fillStyle(0xdfe6ee, 1);
      g.fillRect(72, 56, 5, 38);
      g.fillTriangle(72, 56, 77, 56, 74.5, 48);
      g.fillStyle(0xb08d57, 1);
      g.fillRect(67, 92, 15, 4);
      break;
    case 'dagger':
      g.fillStyle(0xdfe6ee, 1);
      g.fillRect(73, 74, 4, 20);
      g.fillStyle(0xb08d57, 1);
      g.fillRect(69, 93, 12, 3);
      break;
    case 'staff':
      g.fillStyle(0x8b5a2b, 1);
      g.fillRect(73, 44, 4, 60);
      g.fillStyle(0x9bf6ff, 1);
      g.fillCircle(75, 42, 7);
      break;
    case 'bow':
      g.lineStyle(3, 0x8b5a2b, 1);
      g.beginPath();
      g.arc(62, 78, 26, -1.1, 1.1, false);
      g.strokePath();
      g.lineStyle(1, 0xffffff, 0.8);
      g.lineBetween(
        62 + 26 * Math.cos(-1.1),
        78 + 26 * Math.sin(-1.1),
        62 + 26 * Math.cos(1.1),
        78 + 26 * Math.sin(1.1),
      );
      break;
    case 'shield':
      g.fillStyle(0x7c8796, 1);
      g.fillRoundedRect(6, 62, 22, 30, 8);
      g.lineStyle(3, 0x4a5260, 1);
      g.strokeRoundedRect(6, 62, 22, 30, 8);
      g.fillStyle(0xffd166, 1);
      g.fillCircle(17, 77, 4);
      break;
    case 'club':
      g.fillStyle(0x8b5a2b, 1);
      g.fillRoundedRect(71, 52, 9, 44, 4);
      g.fillRoundedRect(68, 44, 15, 20, 6);
      break;
    default:
      break;
  }

  g.generateTexture(key, W, H);
  g.destroy();
}