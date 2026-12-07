import Phaser from 'phaser';
import { battleStartData, pickerScene } from '../battle/target';
import { FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addPanel } from '../ui/panel';
import type { BattleTarget } from '../battle/types';

interface PauseData {
  team: string[];
  title: string; // "Goblin Zindanı - Dalga 2/3"
  target: BattleTarget; // yeniden başlatma ve geri dönüş için
}

// Savaşın üstünde açılan duraklatma menüsü. Savaş sahnesi bu sırada dondurulmuştur.
export class PauseScene extends Phaser.Scene {
  private info: PauseData = {
    team: [],
    title: '',
    target: { kind: 'map', mapId: '', stage: 1 },
  };

  constructor() {
    super('Pause');
  }

  init(data: PauseData) {
    this.info = data;
  }

  create() {
    this.scene.bringToTop();

    // Arkadaki savaşı karartır
    this.add.rectangle(640, 360, 1280, 720, 0x05060f, 0.72).setInteractive();

    addPanel(this, 640, 360, 480, 440, 0.96);
    this.add
      .text(640, 192, 'DURAKLATILDI', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '34px',
        color: TEXT.accent,
        stroke: '#1a1020',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.add
      .text(640, 236, this.info.title, {
        fontSize: '16px',
        color: TEXT.muted,
        align: 'center',
        wordWrap: { width: 420 },
      })
      .setOrigin(0.5);

    const picker = pickerScene(this.info.target);

    createButton(this, 640, 305, 'Devam Et', () => this.resumeBattle(), 28, 260);
    createButton(
      this,
      640,
      375,
      'Yeniden Başlat',
      () => this.leave('Battle', battleStartData(this.info.team, this.info.target)),
      22,
      260,
    );
    createButton(this, 640, 435, picker.label, () => this.leave(picker.key, picker.data), 22, 260);
    createButton(this, 640, 495, 'Ana Menü', () => this.leave('Menu'), 22, 260);

    this.add
      .text(640, 545, 'Çıkarsan bu savaştaki ilerleme (dalga, can) kaybolur.', {
        fontSize: '14px',
        color: TEXT.muted,
      })
      .setOrigin(0.5);

    // ESC ile de devam edilir
    const onEsc = () => this.resumeBattle();
    this.input.keyboard?.on('keydown-ESC', onEsc);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ESC', onEsc);
    });
  }

  private resumeBattle() {
    this.scene.resume('Battle');
    this.scene.stop();
  }

  // Savaşı tamamen kapatıp başka bir sahneye (ya da savaşa baştan) geçer
  private leave(target: string, data?: object) {
    this.scene.stop('Battle');
    this.scene.start(target, data);
  }
}