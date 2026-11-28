import Phaser from 'phaser';
import { textureKey } from './avatars';
import type { CharacterDef } from '../battle/types';

// Seçim ekranları için karakterin küçük resmi (verilen yüksekliğe sığdırılır)
export function addPortrait(
  scene: Phaser.Scene,
  def: CharacterDef,
  x: number,
  y: number,
  height: number,
): Phaser.GameObjects.Image {
  const isSheet = def.sprite?.frameWidth !== undefined;
  const img = scene.add.image(x, y, textureKey(def.id), isSheet ? 0 : undefined);
  img.setScale(height / img.height);
  img.setFlipX((def.sprite?.facing ?? 'right') === 'left');
  return img;
}