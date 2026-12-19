import '@fontsource/cinzel/700.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import Phaser from 'phaser';
import { playMusic } from './audio';
import { addBackground } from './gfx/backgrounds';
import { installTextDefaults } from './theme';
import { PreloadScene } from './scenes/PreloadScene';
import { MenuScene } from './scenes/MenuScene';
import { ModeSelectScene } from './scenes/ModeSelectScene';
import { SelectScene } from './scenes/SelectScene';
import { MapSelectScene } from './scenes/MapSelectScene';
import { StageSelectScene } from './scenes/StageSelectScene';
import { DungeonSelectScene } from './scenes/DungeonSelectScene';
import { BattleScene } from './scenes/BattleScene';
import { PauseScene } from './scenes/PauseScene';
import { InventoryScene } from './scenes/InventoryScene';
import { CharacterScene } from './scenes/CharacterScene';
import { WorkshopScene } from './scenes/WorkshopScene';
import { LevelScene } from './scenes/LevelScene';
import { HeroesScene } from './scenes/HeroesScene';
import { StarScene } from './scenes/StarScene';
import { SettingsScene } from './scenes/SettingsScene';
import { AfkScene } from './scenes/AfkScene';
import { AfkSetupScene } from './scenes/AfkSetupScene';
import { SkillScene } from './scenes/SkillScene';
import { ShopScene } from './scenes/ShopScene';
installTextDefaults();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  parent: 'game',
  backgroundColor: '#0b0c1e',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    PreloadScene,
    MenuScene,
    ModeSelectScene,
    MapSelectScene,
    StageSelectScene,
    DungeonSelectScene,
    SelectScene,
    BattleScene,
    PauseScene,
    InventoryScene,
    CharacterScene,
    WorkshopScene,
    LevelScene,
    HeroesScene,
    AfkScene,
    AfkSetupScene,
    StarScene,
    SettingsScene,
    SkillScene,
    ShopScene,
  ],
});

// Her sahne oluşturulduğunda: arka plan (savaş hariç), müzik ve solma efekti
game.events.once(Phaser.Core.Events.READY, () => {
  game.scene.getScenes(false).forEach((scene) => {
    const key = scene.scene.key;
    scene.events.on(Phaser.Scenes.Events.CREATE, () => {
      if (key === 'Preload' || key === 'Pause') return;
      if (key !== 'Battle') addBackground(scene, 'menu');
      playMusic(key === 'Battle' ? 'battle' : 'menu');
      scene.cameras.main.fadeIn(250, 10, 10, 30);
    });
  });
});