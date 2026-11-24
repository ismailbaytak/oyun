import Phaser from 'phaser';
import { Battle } from '../battle/Battle';
import type { Unit } from '../battle/types';
interface UnitView {
  unit: Unit;
  box: Phaser.GameObjects.Rectangle;
  hpBar: Phaser.GameObjects.Rectangle;
}

const HP_BAR_WIDTH = 110;

export class BattleScene extends Phaser.Scene {
  private battle!: Battle;
  private views = new Map<string, UnitView>();
  private info!: Phaser.GameObjects.Text;
  private busy = false;

  constructor() {
    super('Battle');
  }

  create() {
    this.views.clear();
    this.busy = false;

    const units: Unit[] = [
      { id: 'p1', name: 'Kahraman', team: 'player', maxHp: 100, hp: 100, atk: 22, def: 6, spd: 12 },
      { id: 'e1', name: 'Goblin', team: 'enemy', maxHp: 80, hp: 80, atk: 18, def: 4, spd: 9 },
    ];

    this.battle = new Battle(units);
    this.info = this.add
      .text(640, 60, '', { fontSize: '28px', color: '#ffffff' })
      .setOrigin(0.5);

    this.spawnViews();
    this.startTurn();
  }

  private spawnViews() {
    (['player', 'enemy'] as const).forEach((team) => {
      const members = this.battle.units.filter((u) => u.team === team);
      const x = team === 'player' ? 300 : 980;
      const color = team === 'player' ? 0x4cc9f0 : 0xf72585;

      members.forEach((unit, i) => {
        const y = 360 + (i - (members.length - 1) / 2) * 170;
        const box = this.add.rectangle(x, y, 110, 110, color);
        this.add.rectangle(x, y + 80, HP_BAR_WIDTH, 12, 0x333333);
        const hpBar = this.add
          .rectangle(x - HP_BAR_WIDTH / 2, y + 80, HP_BAR_WIDTH, 12, 0x57cc99)
          .setOrigin(0, 0.5);
        this.add
          .text(x, y - 85, unit.name, { fontSize: '20px', color: '#ffffff' })
          .setOrigin(0.5);

        // Düşmanlara tıklayarak hedef seçilir
        if (team === 'enemy') {
          box.setInteractive({ useHandCursor: true });
          box.on('pointerdown', () => {
            if (this.busy || unit.hp <= 0) return;
            if (this.battle.currentUnit().team !== 'player') return;
            this.doAttack(unit.id);
          });
        }

        this.views.set(unit.id, { unit, box, hpBar });
      });
    });
  }

  private startTurn() {
    const winner = this.battle.winner;
    if (winner) {
      this.showResult(winner === 'player');
      return;
    }

    const current = this.battle.currentUnit();
    this.highlight(current.id);

    if (current.team === 'player') {
      this.info.setText(`${current.name} sırası - hedef seçmek için düşmana tıkla`);
    } else {
      this.info.setText(`${current.name} saldırıyor...`);
      this.busy = true;
      this.time.delayedCall(800, () => {
        const targets = this.battle.units.filter((u) => u.team === 'player' && u.hp > 0);
        const target = Phaser.Utils.Array.GetRandom(targets);
        this.doAttack(target.id);
      });
    }
  }

  private doAttack(targetId: string) {
    this.busy = true;
    const attacker = this.battle.currentUnit();
    const av = this.views.get(attacker.id)!;
    const tv = this.views.get(targetId)!;
    const dir = attacker.team === 'player' ? 1 : -1;

    this.tweens.add({
      targets: av.box,
      x: tv.box.x - dir * 130,
      duration: 250,
      yoyo: true,
      hold: 100,
      ease: 'Quad.easeOut',
      onYoyo: () => this.applyHit(targetId),
      onComplete: () => {
        this.busy = false;
        this.startTurn();
      },
    });
  }

  private applyHit(targetId: string) {
    const event = this.battle.attack(targetId);
    const tv = this.views.get(targetId)!;

    tv.hpBar.width = HP_BAR_WIDTH * (tv.unit.hp / tv.unit.maxHp);

    const dmgText = this.add
      .text(tv.box.x, tv.box.y - 40, `-${event.damage}`, {
        fontSize: '32px',
        color: '#ffd166',
      })
      .setOrigin(0.5);
    this.tweens.add({
      targets: dmgText,
      y: dmgText.y - 60,
      alpha: 0,
      duration: 700,
      onComplete: () => dmgText.destroy(),
    });

    this.tweens.add({
      targets: tv.box,
      alpha: 0.3,
      duration: 60,
      yoyo: true,
      repeat: 2,
      onComplete: () => tv.box.setAlpha(event.targetDied ? 0.15 : 1),
    });

    if (event.targetDied) tv.box.disableInteractive();
  }

  private highlight(currentId: string) {
    this.views.forEach((v, id) => {
      if (id === currentId) v.box.setStrokeStyle(4, 0xffffff);
      else v.box.setStrokeStyle();
    });
  }

  private showResult(playerWon: boolean) {
    this.views.forEach((v) => v.box.setStrokeStyle());
    this.info.setText(playerWon ? 'ZAFER!' : 'YENİLGİ...');
    this.add
      .text(640, 640, 'Tekrar oynamak için tıkla', { fontSize: '24px', color: '#aaaaaa' })
      .setOrigin(0.5);
    this.input.once('pointerdown', () => this.scene.restart());
  }
}