import Phaser from 'phaser';

export const GAME_TITLE = 'DUKTOR YOK MU DUKTOR';
export const GAME_TAGLINE = 'Tur bazlı 3v3 savaş';

export const FONT_TITLE = '"Cinzel", Georgia, serif';
export const FONT_BODY = '"Nunito", "Segoe UI", system-ui, sans-serif';

// Sayısal renkler (şekiller için)
export const COLORS = {
  panel: 0x14162b,
  card: 0x1f2347,
  cardDim: 0x14162b,
  cardSelected: 0x34397a,
  border: 0x4b4f86,
  accent: 0xf2b950,
  accent2: 0x6fe3d1,
  danger: 0xff6b81,
};

// Metin renkleri
export const TEXT = {
  main: '#f4efe6',
  muted: '#a7a9c9',
  accent: '#f2c46b',
  good: '#7ee8a2',
  bad: '#ff8fa0',
  info: '#8fe9ff',
};

// Tüm Text nesnelerine varsayılan yazı tipi ve hafif gölge ekler;
// böylece her sahnedeki mevcut metinler tek yerden temalanır.
export function installTextDefaults() {
  const proto = Phaser.GameObjects.GameObjectFactory.prototype;
  const original = proto.text;
  proto.text = function (
    this: Phaser.GameObjects.GameObjectFactory,
    x: number,
    y: number,
    text: string | string[],
    style?: Phaser.Types.GameObjects.Text.TextStyle,
  ) {
    return original.call(this, x, y, text, {
      fontFamily: FONT_BODY,
      shadow: { offsetX: 0, offsetY: 2, color: 'rgba(0,0,0,0.55)', blur: 3, fill: true },
      ...style,
    });
  };
}