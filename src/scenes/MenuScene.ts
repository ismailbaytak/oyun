import Phaser from 'phaser';
import { loadSave } from '../save';
import { createButton } from '../ui/button';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    this.add
      .text(640, 220, 'OYUN ADI', { fontSize: '72px', color: '#ffffff' })
      .setOrigin(0.5);
    this.add
      .text(640, 300, 'Tur bazlı 3v3 savaş', { fontSize: '24px', color: '#aaaaaa' })
      .setOrigin(0.5);

    createButton(
      this,
      640,
      420,
      'Başla',
      () => this.scene.start('Select', { team: loadSave().lastTeam }),
      32,
    );
    createButton(this, 640, 510, 'Karakterler', () => this.scene.start('Character'), 26);
    createButton(this, 640, 590, 'Envanter', () => this.scene.start('Inventory'), 26);
  }
}