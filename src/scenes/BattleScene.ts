import Phaser from 'phaser';
import { Battle } from '../battle/Battle';
//import { chooseAiAction } from '../battle/ai';
import { STATUS_LABELS } from '../battle/status';
import { sfx, statusSfx } from '../audio';
import { UnitSprite } from '../gfx/UnitSprite';
import { createButton } from '../ui/button';
import { addBackground } from '../gfx/backgrounds';
import { FONT_TITLE } from '../theme';
import { chooseAiAction, chooseAutoAction } from '../battle/ai';
import { AutoButton } from '../ui/AutoButton';
import { FIRST_CLEAR_BONUS } from '../leveling';
import { getLevelState } from '../progression';
import { autoSellDrops, getLoadoutBonus } from '../equipment';
import { createUnit, getCharacter, getItem, getMap, getMaps, getStageCount, getStageWaves, rollDrops, rollExpFruits, rollGold, rollItemDrops } from '../data';
import { addGold, addItems, getStageProgress, loadSave, recordClear, recordStageClear } from '../save';
import { PauseButton } from '../ui/PauseButton';
import type { ActionResult, SkillDef, TurnStart, Unit } from '../battle/types';

interface UnitView {
  unit: Unit;
  x: number;
  y: number;
  box: Phaser.GameObjects.Rectangle; // tıklama alanı ve seçim çerçevesi
  visual: UnitSprite;
  hpBar: Phaser.GameObjects.Rectangle;
  hpText: Phaser.GameObjects.Text;
  statusText: Phaser.GameObjects.Text;
}

const BOX = 96;
const PLAYER_X = 300;
const ENEMY_X = 980;
const FRAME_COLOR = 0x2c3050;
const WAVE_HEAL = 0.25; // dalgalar arası canlı karakterlerin yenilediği can oranı

export class BattleScene extends Phaser.Scene {
  private battle!: Battle;
  private views = new Map<string, UnitView>();
  private info!: Phaser.GameObjects.Text;
  private orderText!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private menu: Phaser.GameObjects.Text[] = [];
  private busy = false;
  private pendingSkill: SkillDef | null = null;
  private currentActorId: string | null = null;
  private targetIds: string[] = [];
  private teamIds: string[] = [];
  private mapId = '';
  private waveIndex = 0;
  private stage = 1;
  private carryHp: Record<string, number> = {};
  private auto = false;
  private autoBtn!: AutoButton;

  constructor() {
    super('Battle');
  }

  init(data?: {
    team?: string[];
    mapId?: string;
    stage?: number;
    wave?: number;
    hp?: Record<string, number>;
  }) {
    this.teamIds = data?.team ?? ['knight', 'mage', 'healer'];
    this.mapId = data?.mapId ?? getMaps()[0].id;
    this.stage = data?.stage ?? 1;
    this.waveIndex = data?.wave ?? 0;
    this.carryHp = data?.hp ?? {};
  }

  create() {
    this.views.clear();
    this.menu = [];
    this.busy = false;
    this.pendingSkill = null;
    this.currentActorId = null;
    this.targetIds = [];

    const map = getMap(this.mapId) ?? getMaps()[0];
    addBackground(this, map.background ?? 'plains');
    this.add.rectangle(640, 0, 1280, 112, 0x000000, 0.4).setOrigin(0.5, 0);
    this.add.rectangle(640, 720, 1280, 110, 0x000000, 0.45).setOrigin(0.5, 1);

    const waves = getStageWaves(map, this.stage);
    if (waves.length === 0) throw new Error(`Bölüm tanımlı değil: ${map.id} / ${this.stage}`);
    const save = loadSave();

    const playerUnits = this.teamIds.map((id, i) => {
      const level = getLevelState(save, id).level;
      const unit = createUnit(id, `p${i + 1}`, 'player', getLoadoutBonus(id), level);
      const carried = this.carryHp[unit.id];
      if (carried !== undefined) unit.hp = carried;
      return unit;
    });
    // Düşman seviyesi bölüm numarasına eşittir
    const enemyUnits = waves[this.waveIndex].map((id, i) =>
      createUnit(id, `e${i + 1}`, 'enemy', {}, this.stage),
    );
    this.battle = new Battle([...playerUnits, ...enemyUnits]);

    this.add.text(
      20,
      14,
      `${map.name} - Bölüm ${this.stage} - Dalga ${this.waveIndex + 1}/${waves.length}`,
      { fontSize: '16px', color: '#aaaaaa' },
    );
    this.info = this.add
      .text(640, 40, '', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '26px',
        color: '#fff6dc',
        stroke: '#1a1020',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.orderText = this.add
      .text(640, 85, '', {
        fontSize: '16px',
        color: '#ffffff',
        align: 'center',
      })
      .setOrigin(0.5);

    this.hint = this.add
      .text(640, 625, '', {
        fontSize: '16px',
        color: '#ffd166',
        align: 'center',
      })
      .setOrigin(0.5);

    // Oto savaş düğmesi (durum dalgalar arasında korunur)
    this.auto = this.registry.get('autoBattle') === true;
    this.autoBtn = new AutoButton(this, 1216, 64, this.auto, (on) => this.setAuto(on));
    this.add.existing(this.autoBtn);
    this.autoBtn.on('pointerover', () =>
      this.hint.setText('Oto savaş: açıkken takımın kendiliğinden oynar (kısayol: A)'),
    );
    this.autoBtn.on('pointerout', () => this.hint.setText(''));

    const onAutoKey = () => this.setAuto(!this.auto);
    this.input.keyboard?.on('keydown-A', onAutoKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-A', onAutoKey);
    });
    // Duraklat düğmesi ve ESC kısayolu
    const pauseBtn = new PauseButton(this, 1128, 64, () => this.pauseBattle());
    this.add.existing(pauseBtn);
    pauseBtn.on('pointerover', () => this.hint.setText('Duraklat (ESC)'));
    pauseBtn.on('pointerout', () => this.hint.setText(''));

    const onEscKey = () => this.pauseBattle();
    this.input.keyboard?.on('keydown-ESC', onEscKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ESC', onEscKey);
    });

    this.spawnViews();
    this.startTurn();
  }

  private spawnViews() {
    (['player', 'enemy'] as const).forEach((team) => {
      const members = this.battle.units.filter((u) => u.team === team);
      const x = team === 'player' ? PLAYER_X : ENEMY_X;

      members.forEach((unit, i) => {
        const y = 360 + (i - (members.length - 1) / 2) * 170;
        const def = getCharacter(unit.characterId);
        if (!def) throw new Error(`Karakter bulunamadı: ${unit.characterId}`);

        const box = this.add
          .rectangle(x, y, BOX, BOX, 0x000000, 0.25)
          .setStrokeStyle(2, FRAME_COLOR);
        box.setInteractive({ useHandCursor: true });
        box.on('pointerdown', () => this.onUnitClicked(unit));

        const visual = new UnitSprite(this, def, x, y, team);

        // Durum etkileri karakterin yanında, savaş alanının ortasına doğru değil dışına yazılır
        const statusText = this.add
          .text(team === 'player' ? x - 62 : x + 62, y, '', {
            fontSize: '14px',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: 3,
            align: team === 'player' ? 'right' : 'left',
          })
          .setOrigin(team === 'player' ? 1 : 0, 0.5);

        this.add
          .text(x, y - 62, `Sv.${unit.level} ${unit.name}`, { fontSize: '16px', color: '#ffffff' })
          .setOrigin(0.5);
        this.add.rectangle(x, y + 62, BOX, 10, 0x333333);
        const hpBar = this.add
          .rectangle(x - BOX / 2, y + 62, BOX, 10, 0x57cc99)
          .setOrigin(0, 0.5);
        const hpText = this.add
          .text(x, y + 80, `${unit.hp}/${unit.maxHp}`, { fontSize: '15px', color: '#cccccc' })
          .setOrigin(0.5);

        const view: UnitView = { unit, x, y, box, visual, hpBar, hpText, statusText };
        this.views.set(unit.id, view);

        // Önceki dalgada ölenler yıkık başlar
        if (unit.hp <= 0) {
          visual.setDead();
          box.setAlpha(0.3);
          box.disableInteractive();
        }
        this.refreshView(view);
      });
    });
  }

  // ---------- Tur akışı ----------

  private startTurn() {
    this.clearMenu();
    this.pendingSkill = null;
    this.targetIds = [];

    const winner = this.battle.winner;
    if (winner) {
      this.currentActorId = null;
      this.refreshStrokes();
      this.showResult(winner === 'player');
      return;
    }

    const turn = this.battle.beginTurn();
    const actor = this.battle.units.find((u) => u.id === turn.actorId)!;
    const view = this.views.get(actor.id)!;

    this.currentActorId = actor.id;
    this.busy = true;
    this.refreshStrokes();
    this.updateOrderText();

    if (turn.poison > 0) {
      this.refreshView(view);
      this.floatText(view, `-${turn.poison}`, '#a7c957');
      sfx('poison');
      view.visual.glow(0xa7c957);
      this.info.setText(`${actor.name} zehirden ${turn.poison} hasar aldı`);
      this.time.delayedCall(900, () => this.afterTick(turn, actor, view));
    } else {
      this.afterTick(turn, actor, view);
    }
  }

  // Zehir/sersemlik işlendikten sonra: ölüm, atlama ya da normal hamle
  private afterTick(turn: TurnStart, actor: Unit, view: UnitView) {
    if (turn.died) {
      view.visual.die();
      view.box.setAlpha(0.3);
      this.refreshView(view);
      this.info.setText(`${actor.name} zehirden öldü`);
      sfx('death');
      this.time.delayedCall(800, () => this.startTurn());
      return;
    }

    if (turn.stunned) {
      this.info.setText(`${actor.name} sersemlemiş, sırasını kaybetti`);
      sfx('stun');
      this.floatText(view, 'Sersem!', '#ffffff');
      this.time.delayedCall(900, () => {
        this.refreshView(view);
        this.startTurn();
      });
      return;
    }

    this.refreshView(view);

    if (actor.team === 'player' && !this.auto) {
      this.busy = false;
      this.info.setText(`${actor.name} sırası - bir yetenek seç`);
      this.showMenu(actor);
    } else {
      this.playForActor(actor, actor.team === 'player' ? 650 : 800);
    }
  }
  // Yapay zeka bir hamle yapar: düşmanlar için rastgele, oto modundaki oyuncular için puanlı seçim
  private playForActor(actor: Unit, delay: number) {
    this.busy = true;
    this.info.setText(
      `${actor.name} hamle yapıyor...${actor.team === 'player' ? ' (oto)' : ''}`,
    );

    this.time.delayedCall(delay, () => {
      // Bekleme sırasında oto kapatıldıysa menüyü göster
      if (actor.team === 'player' && !this.auto) {
        this.busy = false;
        this.info.setText(`${actor.name} sırası - bir yetenek seç`);
        this.showMenu(actor);
        return;
      }
      const choice =
        actor.team === 'player'
          ? chooseAutoAction(this.battle, actor)
          : chooseAiAction(this.battle, actor);
      this.execute(choice.skillId, choice.targetId);
    });
  }
  // Savaşı dondurup duraklatma menüsünü üstüne açar
  private pauseBattle() {
    if (this.battle.winner || this.scene.isPaused()) return;

    const map = getMap(this.mapId) ?? getMaps()[0];
    const waveCount = getStageWaves(map, this.stage).length;

    this.scene.launch('Pause', {
      team: this.teamIds,
      mapId: map.id,
      stage: this.stage,
      title: `${map.name} - Bölüm ${this.stage} - Dalga ${this.waveIndex + 1}/${waveCount}`,
      pickScene: getStageCount(map) > 1 ? 'StageSelect' : 'MapSelect',
    });
    this.scene.pause();
  }

  private setAuto(on: boolean) {
    this.auto = on;
    this.registry.set('autoBattle', on);
    this.autoBtn.setAuto(on);
    this.hint.setText('');

    // Oyuncunun seçim yapmasını beklediği bir anda açıldıysa hemen oynat
    if (!on || this.busy || !this.currentActorId || this.battle.winner) return;
    const actor = this.battle.units.find((u) => u.id === this.currentActorId);
    if (!actor || actor.team !== 'player') return;

    this.clearMenu();
    this.pendingSkill = null;
    this.targetIds = [];
    this.refreshStrokes();
    this.playForActor(actor, 350);
  }
  private execute(skillId: string, targetId?: string) {
    this.busy = true;
    this.clearMenu();
    this.pendingSkill = null;
    this.targetIds = [];
    this.refreshStrokes();

    const actor = this.battle.currentUnit();
    const result = this.battle.useSkill(skillId, targetId);
    this.info.setText(`${actor.name}: ${result.skill.name}`);
    this.animate(actor, result);
  }

  // ---------- Oyuncu girdisi ----------

  private describe(skill: SkillDef): string {
    const parts = [skill.description];
    if (skill.accuracy !== undefined && skill.accuracy < 1) {
      parts.push(`İsabet %${Math.round(skill.accuracy * 100)}`);
    }
    if (skill.cooldown > 0) parts.push(`Bekleme ${skill.cooldown}`);
    return parts.join('  |  ');
  }

  private showMenu(actor: Unit) {
    const count = actor.skills.length;
    actor.skills.forEach((skill, i) => {
      const x = 640 + (i - (count - 1) / 2) * 270;
      const cd = actor.cooldowns[skill.id] ?? 0;
      const usable = cd === 0;
      const label = usable ? skill.name : `${skill.name} (${cd})`;

      const btn = this.add
        .text(x, 676, label, {
          fontSize: '20px',
          color: usable ? '#ffffff' : '#777777',
          backgroundColor: usable ? '#3a3f5c' : '#22242f',
          padding: { x: 14, y: 10 },
        })
        .setOrigin(0.5);

      btn.setInteractive({ useHandCursor: usable });
      if (usable) btn.on('pointerdown', () => this.onSkillClicked(actor, skill));
      btn.on('pointerover', () => this.hint.setText(this.describe(skill)));
      btn.on('pointerout', () => this.hint.setText(''));

      this.menu.push(btn);
    });
  }

  private onSkillClicked(actor: Unit, skill: SkillDef) {
    if (this.busy) return;
    sfx('click');

    if (!this.battle.needsTarget(skill)) {
      this.execute(skill.id);
      return;
    }

    // Aynı yeteneğe tekrar tıklamak seçimi iptal eder
    if (this.pendingSkill?.id === skill.id) {
      this.pendingSkill = null;
      this.targetIds = [];
      this.refreshStrokes();
      this.info.setText(`${actor.name} sırası - bir yetenek seç`);
      return;
    }

    this.pendingSkill = skill;
    this.targetIds = this.battle.validTargets(actor, skill).map((u) => u.id);
    this.refreshStrokes();
    this.info.setText(`${skill.name} - hedef seç (iptal için yeteneğe tekrar tıkla)`);
  }

  private onUnitClicked(unit: Unit) {
    if (this.busy || !this.pendingSkill) return;
    if (!this.targetIds.includes(unit.id)) return;
    this.execute(this.pendingSkill.id, unit.id);
  }

  // ---------- Animasyon ----------

  private animate(actor: Unit, result: ActionResult) {
    const av = this.views.get(actor.id)!;
    const holder = av.visual.holder;
    holder.setDepth(5); // saldırırken diğer karakterlerin üstünde çizilsin

    const done = () => {
      holder.setDepth(0);
      this.busy = false;
      this.startTurn();
    };

    // Hasar vermeyen yetenekler: olduğu yerde büyüme animasyonu
    if (result.skill.effect !== 'damage') {
      this.tweens.add({
        targets: holder,
        scale: 1.2,
        duration: 200,
        yoyo: true,
        hold: 100,
        onYoyo: () => this.showHits(result),
        onComplete: done,
      });
      return;
    }

    const targetViews = result.hits.map((h) => this.views.get(h.targetId)!);
    const tx = targetViews.reduce((s, v) => s + v.x, 0) / targetViews.length;
    const ty = targetViews.reduce((s, v) => s + v.y, 0) / targetViews.length;
    const dir = actor.team === 'player' ? 1 : -1;

    this.tweens.add({
      targets: holder,
      x: tx - dir * 130,
      y: ty,
      duration: 250,
      yoyo: true,
      hold: 100,
      ease: 'Quad.easeOut',
      onYoyo: () => this.showHits(result),
      onComplete: done,
    });
  }

  private showHits(result: ActionResult) {
    result.hits.forEach((hit) => {
      const tv = this.views.get(hit.targetId)!;

      if (hit.missed) {
        sfx('miss');
        this.floatText(tv, 'IŞKA', '#cccccc');
        return;
      }

      if (hit.kind === 'damage') {
        sfx(hit.crit ? 'crit' : 'hit');
        this.floatText(
          tv,
          `${hit.crit ? 'KRİTİK ' : ''}-${hit.amount}`,
          hit.crit ? '#ff9f1c' : '#ffd166',
          hit.crit ? 38 : 32,
        );
        tv.visual.hurt(hit.crit);
      } else if (hit.kind === 'heal') {
        sfx('heal');
        this.floatText(tv, `+${hit.amount}`, '#57cc99');
        tv.visual.glow(0x7dffb0);
      } else if (hit.applied.length === 0) {
        this.floatText(tv, 'Etkisiz', '#cccccc', 22);
      } else {
        tv.visual.glow(0x9bf6ff);
      }

      if (hit.kind !== 'damage' && hit.applied.length > 0) sfx(statusSfx(hit.applied[0]));

      if (hit.targetDied) {
        sfx('death');
        tv.visual.die();
        tv.box.setAlpha(0.3);
        tv.box.disableInteractive();
      }

      hit.applied.forEach((type, i) => {
        this.floatText(tv, STATUS_LABELS[type], '#9bf6ff', 20, 26 * (i + 1) - 10);
      });
    });

    const av = this.views.get(result.actorId)!;
    result.selfApplied.forEach((type, i) => {
      this.floatText(av, STATUS_LABELS[type], '#9bf6ff', 20, 26 * i);
    });

    // Tüm can çubuklarını ve durum yazılarını güncelle
    this.views.forEach((v) => this.refreshView(v));
  }

  // ---------- Yardımcılar ----------

  private refreshView(v: UnitView) {
    const u = v.unit;
    v.hpBar.width = BOX * (u.hp / u.maxHp);
    v.hpText.setText(`${u.hp}/${u.maxHp}`);
    v.statusText.setText(u.statuses.map((s) => `${STATUS_LABELS[s.type]} ${s.turns}`).join('\n'));
    if (u.hp <= 0) v.box.disableInteractive();
  }

  private floatText(view: UnitView, text: string, color: string, size = 32, offsetY = 0) {
    const t = this.add
      .text(view.x, view.y - 40 + offsetY, text, {
        fontSize: `${size}px`,
        color,
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(10);
    this.tweens.add({
      targets: t,
      y: t.y - 60,
      alpha: 0,
      duration: 900,
      onComplete: () => t.destroy(),
    });
  }

  private refreshStrokes() {
    this.views.forEach((v, id) => {
      if (this.targetIds.includes(id)) v.box.setStrokeStyle(4, 0xffd166);
      else if (id === this.currentActorId) v.box.setStrokeStyle(4, 0xffffff);
      else v.box.setStrokeStyle(2, FRAME_COLOR);
    });
  }

  private updateOrderText() {
    const names = this.battle.turnOrder().map((u) => u.name).join('  ›  ');
    this.orderText.setText(`Tur ${this.battle.round}  |  Sıra: ${names}`);
  }

  private clearMenu() {
    this.menu.forEach((b) => b.destroy());
    this.menu = [];
    this.hint.setText('');
  }

  private showResult(playerWon: boolean) {
    this.orderText.setText('');
    const map = getMap(this.mapId) ?? getMaps()[0];
    const waveCount = getStageWaves(map, this.stage).length;
    const stageCount = getStageCount(map);
    const hasNext = this.stage < stageCount;

    const pickStage = () =>
      stageCount > 1
        ? this.scene.start('StageSelect', { team: this.teamIds, mapId: map.id })
        : this.scene.start('MapSelect', { team: this.teamIds });

    const addButtons = (withNext: boolean) => {
      const items: [string, () => void][] = [];
      if (withNext) {
        items.push([
          'Sonraki Bölüm',
          () => this.scene.restart({ team: this.teamIds, mapId: map.id, stage: this.stage + 1 }),
        ]);
      }
      items.push([
        withNext ? 'Tekrar Farm' : 'Tekrar Dene',
        () => this.scene.restart({ team: this.teamIds, mapId: map.id, stage: this.stage }),
      ]);
      items.push([stageCount > 1 ? 'Bölüm Seç' : 'Harita Seç', pickStage]);
      items.push(['Takım Seç', () => this.scene.start('Select', { team: this.teamIds })]);
      items.push(['Ana Menü', () => this.scene.start('Menu')]);



      const gap = 230;
      const startX = 640 - ((items.length - 1) * gap) / 2;
      items.forEach(([label, action], i) => createButton(this, startX + i * gap, 676, label, action));
    };

    if (!playerWon) {
      this.info.setText('YENİLGİ...');
      sfx('defeat');
      addButtons(false);
      return;
    }

    // Bölüm bitmediyse sonraki dalgaya geç
    if (this.waveIndex < waveCount - 1) {
      this.info.setText(`Dalga ${this.waveIndex + 1} temizlendi!`);
      sfx('buff');
      const hp: Record<string, number> = {};
      this.battle.units
        .filter((u) => u.team === 'player')
        .forEach((u) => {
          hp[u.id] = u.hp > 0 ? Math.min(u.maxHp, u.hp + Math.round(u.maxHp * WAVE_HEAL)) : 0;
        });
      this.time.delayedCall(1200, () =>
        this.scene.restart({
          team: this.teamIds,
          mapId: map.id,
          stage: this.stage,
          wave: this.waveIndex + 1,
          hp,
        }),
      );
      return;
    }

    // Bölüm tamamlandı: ödülleri hesapla (ilk tamamlamada bonus), kaydet ve ilerlemeyi aç
    // Bölüm tamamlandı: ödülleri hesapla (ilk tamamlamada bonus), kaydet ve ilerlemeyi aç
    const first = this.stage > getStageProgress(map.id);
    const bonus = first ? FIRST_CLEAR_BONUS : 1;

    const drops = { ...rollDrops(map) };
    for (const part of [rollExpFruits(map, this.stage, bonus), rollItemDrops(map, this.stage)]) {
      for (const [id, n] of Object.entries(part)) drops[id] = (drops[id] ?? 0) + n;
    }
    const gold = rollGold(map, this.stage, bonus);

    // Satış eşiğinin altındaki eşyalar otomatik altına çevrilir
    const sale = autoSellDrops(drops);

    addItems(sale.kept);
    if (gold + sale.gold > 0) addGold(gold + sale.gold);
    recordClear(map.id);
    recordStageClear(map.id, this.stage);

    this.info.setText(`BÖLÜM ${this.stage} TAMAMLANDI!`);
    sfx('victory');

    const lines = Object.entries(sale.kept).map(([id, n]) => {
      const item = getItem(id);
      const label =
        item?.itemLevel !== undefined ? `${item.name} (Sv ${item.itemLevel})` : (item?.name ?? id);
      return `${label} x${n}`;
    });
    if (gold > 0) lines.unshift(`Altın: +${gold.toLocaleString('tr-TR')}`);

    const soldCount = Object.values(sale.sold).reduce((a, b) => a + b, 0);
    if (soldCount > 0) {
      lines.push(`Otomatik satıldı: ${soldCount} eşya (+${sale.gold.toLocaleString('tr-TR')} altın)`);
    }

    const bonusApplied = first && (map.exp || map.gold);
    const header = bonusApplied
      ? `İlk tamamlama bonusu (x${FIRST_CLEAR_BONUS})! Kazanılanlar:`
      : 'Kazanılanlar:';
    const rewardLines = lines.length > 0 ? [header, ...lines] : ['Bu seferlik eşya düşmedi.'];
    if (first && hasNext) rewardLines.push('', `Bölüm ${this.stage + 1} açıldı!`);

    this.add
      .text(640, 340, rewardLines, {
        fontSize: '24px',
        color: '#ffd166',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5);

    addButtons(hasNext);


  }
}