import Phaser from 'phaser';
import { sfx } from '../audio';
import { getCharacter } from '../data';
import { cooldownRemaining, formatCooldown, getDungeons } from '../dungeons';
import { bgKey } from '../gfx/backgrounds';
import { loadSave } from '../save';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addPanel, addTitle } from '../ui/panel';
import type { DungeonDef } from '../battle/types';

const CARD_W = 1040;
const CARD_H = 150;

export class DungeonSelectScene extends Phaser.Scene {
  private updaters: (() => void)[] = [];
  private message!: Phaser.GameObjects.Text;

  constructor() {
    super('DungeonSelect');
  }

  create() {
    this.updaters = [];
    addTitle(this, 'Zindanlar');

    getDungeons().forEach((dungeon, i) => this.buildCard(dungeon, 175 + i * 170));

    this.message = this.add
      .text(640, 640, '', { fontSize: '18px', color: TEXT.bad })
      .setOrigin(0.5);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('ModeSelect'), 20);

    // Soğuma sayaçları her saniye güncellenir
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => this.updaters.forEach((update) => update()),
    });
  }

  private buildCard(dungeon: DungeonDef, y: number) {
    addPanel(this, 640, y, CARD_W, CARD_H);
    const left = 640 - CARD_W / 2;
    const save = loadSave();

    // Zindanın arka planı küçük resim olarak
    const key = this.textures.exists(bgKey(dungeon.background ?? 'cave'))
      ? bgKey(dungeon.background ?? 'cave')
      : bgKey('cave');
    const thumbX = left + 20 + 96;
    this.add.image(thumbX, y, key).setDisplaySize(192, 108);
    this.add.rectangle(thumbX, y, 192, 108).setStrokeStyle(2, COLORS.border);

    const textX = left + 240;
    const lastWave = dungeon.waves[dungeon.waves.length - 1];
    const bossName = getCharacter(lastWave[0])?.name ?? 'Boss';
    const enemyNames = [...new Set(dungeon.waves.slice(0, -1).flat())]
      .map((id) => getCharacter(id)?.name ?? id)
      .join(', ');

    const rewards: string[] = [];
    if (dungeon.rewards.gold) rewards.push('Altın');
    if (dungeon.rewards.item) rewards.push('Ekipman');
    for (const shard of dungeon.rewards.shards ?? []) {
      rewards.push(`${getCharacter(shard.characterId)?.name ?? shard.characterId} parçası`);
    }
    if (dungeon.rewards.shardPool) {
      rewards.push(
        dungeon.rewards.shardPool.characters === 'all'
          ? 'Tüm kahramanların parçaları'
          : 'Karakter parçaları',
      );
    }

    this.add.text(textX, y - 64, dungeon.name, {
      fontFamily: FONT_TITLE,
      fontStyle: '700',
      fontSize: '24px',
      color: TEXT.accent,
    });
    this.add.text(textX, y - 34, dungeon.description, {
      fontSize: '15px',
      color: TEXT.muted,
      wordWrap: { width: 560 },
    });
    this.add.text(
      textX,
      y - 10,
      `Giriş şartı: takımdaki herkes Sv ${dungeon.minLevel}+   |   Soğuma: ${dungeon.cooldownMinutes} dk`,
      { fontSize: '15px', color: TEXT.main },
    );
    this.add.text(
      textX,
      y + 14,
      `${dungeon.waves.length} dalga: ${enemyNames}  →  Boss: ${bossName}`,
      { fontSize: '15px', color: TEXT.main, wordWrap: { width: 560 } },
    );
    this.add.text(textX, y + 40, `Ödüller: ${rewards.join(', ')}`, {
      fontSize: '15px',
      color: TEXT.accent,
      wordWrap: { width: 560 },
    });

    // Sağ taraf: durum, tamamlama sayısı ve giriş düğmesi
    const status = this.add
      .text(left + CARD_W - 24, y - 64, '', { fontSize: '18px', fontStyle: '700', color: TEXT.good })
      .setOrigin(1, 0);
    this.add
      .text(left + CARD_W - 24, y - 36, `Tamamlama: ${save.dungeons[dungeon.id]?.clears ?? 0}`, {
        fontSize: '15px',
        color: TEXT.muted,
      })
      .setOrigin(1, 0);

    const enter = createButton(
      this,
      left + CARD_W - 110,
      y + 34,
      'Gir',
      () => {
        const remaining = cooldownRemaining(loadSave(), dungeon.id);
        if (remaining > 0) {
          sfx('error');
          this.message.setText(`Zindan soğuyor: ${formatCooldown(remaining)}`);
          return;
        }
        this.scene.start('Select', { target: { kind: 'dungeon', dungeonId: dungeon.id } });
      },
      22,
      140,
    );

    const update = () => {
      const remaining = cooldownRemaining(loadSave(), dungeon.id);
      status
        .setText(remaining > 0 ? `Soğuma: ${formatCooldown(remaining)}` : 'Hazır')
        .setColor(remaining > 0 ? TEXT.bad : TEXT.good);
      enter.setAlpha(remaining > 0 ? 0.45 : 1);
    };
    update();
    this.updaters.push(update);
  }
}