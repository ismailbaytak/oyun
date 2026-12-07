import Phaser from 'phaser';
import { textureKey } from './avatars';
import type { CharacterDef, Team } from '../battle/types';

const SPRITE_HEIGHT = 104;
const DEAD_TINT = 0x666666;

export class UnitSprite {
  readonly holder: Phaser.GameObjects.Container;
  private scene: Phaser.Scene;
  private sprite: Phaser.GameObjects.Sprite;
  private team: Team;
  private baseScale: number;
  private idle: Phaser.Tweens.Tween | null = null;
  private dead = false;

  constructor(scene: Phaser.Scene, def: CharacterDef, x: number, y: number, team: Team) {
    this.scene = scene;
    this.team = team;

    const isSheet = def.sprite?.frameWidth !== undefined;
    this.sprite = scene.add.sprite(0, 0, textureKey(def.id), isSheet ? 0 : undefined);
    this.baseScale =
      (SPRITE_HEIGHT / this.sprite.height) * (def.sprite?.scale ?? 1) * (def.size ?? 1);
    this.sprite.setScale(this.baseScale);

    // Oyuncular sağa, düşmanlar sola bakar; görselin kendi yönüne göre çevir
    const nativeFacing = def.sprite?.facing ?? 'right';
    this.sprite.setFlipX(nativeFacing !== (team === 'player' ? 'right' : 'left'));

    const animKey = `idle-${def.id}`;
    if (scene.anims.exists(animKey)) this.sprite.play(animKey);

    scene.add.ellipse(x, y + 52, 70, 12, 0x000000, 0.3); // zemin gölgesi
    this.holder = scene.add.container(x, y, [this.sprite]);
    this.startIdle();
  }

  private startIdle() {
    this.idle = this.scene.tweens.add({
      targets: this.sprite,
      scaleY: this.baseScale * 1.03,
      y: -3,
      duration: 650 + Math.random() * 300,
      delay: Math.random() * 500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private stopIdle() {
    this.idle?.stop();
    this.idle = null;
    this.sprite.setScale(this.baseScale);
    this.sprite.y = 0;
    this.sprite.anims.stop();
  }

  private restoreTint() {
    if (this.dead) this.sprite.setTint(DEAD_TINT);
    else this.sprite.clearTint();
  }

  // Hasar alma: beyaz-kırmızı yanıp sönme ve titreme
  hurt(crit: boolean) {
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.sprite.setTint(0xff6b6b));
    this.scene.time.delayedCall(240, () => this.restoreTint());
    this.scene.tweens.add({
      targets: this.holder,
      x: this.holder.x + (crit ? 10 : 6),
      duration: 45,
      yoyo: true,
      repeat: crit ? 4 : 2,
    });
  }

  // İyileşme, güçlendirme gibi etkiler: renkli parlama
  glow(color: number) {
    this.sprite.setTint(color);
    this.scene.time.delayedCall(260, () => this.restoreTint());
  }

  // Ölüm: yana yıkıl, solgunlaş
  die() {
    this.dead = true;
    this.stopIdle();
    this.scene.time.delayedCall(260, () => this.sprite.setTint(DEAD_TINT));
    this.scene.tweens.add({
      targets: this.holder,
      alpha: 0.25,
      angle: this.team === 'player' ? -14 : 14,
      y: this.holder.y + 12,
      duration: 450,
      delay: 200,
      ease: 'Quad.easeIn',
    });
  }

  // Sahne açılırken zaten ölü olan karakterler (önceki dalgadan gelenler)
  setDead() {
    this.dead = true;
    this.stopIdle();
    this.sprite.setTint(DEAD_TINT);
    this.holder.setAlpha(0.25);
    this.holder.setAngle(this.team === 'player' ? -14 : 14);
    this.holder.y += 12;
  }
}