import Phaser from 'phaser';
import { playMusic } from './audio';
import { PreloadScene } from './scenes/PreloadScene';
import { MenuScene } from './scenes/MenuScene';
import { SelectScene } from './scenes/SelectScene';
import { MapSelectScene } from './scenes/MapSelectScene';
import { BattleScene } from './scenes/BattleScene';
import { InventoryScene } from './scenes/InventoryScene';
import { CharacterScene } from './scenes/CharacterScene';
import { SettingsScene } from './scenes/SettingsScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  parent: 'game',
  backgroundColor: '#1d1f2b',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    PreloadScene,
    MenuScene,
    SelectScene,
    MapSelectScene,
    BattleScene,
    InventoryScene,
    CharacterScene,
    SettingsScene,
  ],
});

// Müzik: savaş sahnesinde savaş müziği, diğer tüm sahnelerde menü müziği
game.events.once(Phaser.Core.Events.READY, () => {
  game.scene.getScenes(false).forEach((scene) => {
    scene.events.on(Phaser.Scenes.Events.CREATE, () => {
      playMusic(scene.scene.key === 'Battle' ? 'battle' : 'menu');
    });
  });
});