import Phaser from 'phaser';
import { sfx } from '../audio';
import { battleStartData, pickerScene } from '../battle/target';
import { getCharacter, getMap, getSkill, toColorNumber } from '../data';
import { checkEntry, getDungeon } from '../dungeons';
import { addPortrait } from '../gfx/portrait';
import { statsAtLevel } from '../leveling';
import { getLevelState, getStars, getUnlockedCharacters } from '../progression';
import { loadSave, setLastTeam } from '../save';
import type { SaveData } from '../save';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import type { UiButton } from '../ui/button';
import { addPanel } from '../ui/panel';
import type { BattleTarget, CharacterDef } from '../battle/types';

const TEAM_SIZE = 3;
const COLS = 6;
const CARD_W = 180;
const CARD_H = 110;
const GAP = 12;

export class SelectScene extends Phaser.Scene {
  private team: string[] = [];
  private target: BattleTarget | undefined;
  private minLevel = 0; // zindan giriş seviyesi (haritalarda 0)
  private saveData!: SaveData;
  private cards = new Map<string, Phaser.GameObjects.Rectangle>();
  private slotBoxes: Phaser.GameObjects.Rectangle[] = [];
  private slotTexts: Phaser.GameObjects.Text[] = [];
  private slotImages: (Phaser.GameObjects.Image | undefined)[] = [];
  private title!: Phaser.GameObjects.Text;
  private detail!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private startBtn!: UiButton;

  constructor() {
    super('Select');
  }

  init(data?: { target?: BattleTarget; team?: string[] }) {
    this.target = data?.target;

    // Önceki takım ön seçili gelir (artık açık olmayan karakterler elenir)
    const unlockedIds = getUnlockedCharacters().map((c) => c.id);
    const source = data?.team ?? loadSave().lastTeam;
    this.team = source.filter((id) => unlockedIds.includes(id)).slice(0, TEAM_SIZE);

    this.minLevel =
      this.target?.kind === 'dungeon' ? (getDungeon(this.target.dungeonId)?.minLevel ?? 0) : 0;
  }

  create() {
    if (!this.target) {
      this.scene.start('ModeSelect');
      return;
    }

    this.saveData = loadSave();
    this.cards.clear();
    this.slotBoxes = [];
    this.slotTexts = [];
    this.slotImages = [];

    addPanel(this, 640, 252, 1220, 380);
    addPanel(this, 640, 560, 1220, 170);

    this.add.text(20, 14, this.contextLabel(), { fontSize: '16px', color: TEXT.muted });
    this.title = this.add
      .text(640, 36, '', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '32px',
        color: TEXT.accent,
        stroke: '#1a1020',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    this.buildGrid();
    this.buildSlots();

    this.detail = this.add.text(520, 484, '', {
      fontSize: '16px',
      color: '#cccccc',
      lineSpacing: 6,
      wordWrap: { width: 720 },
    });
    this.showDetail(undefined);

    this.status = this.add
      .text(640, 676, '', { fontSize: '17px', color: TEXT.bad })
      .setOrigin(0.5);

    const picker = pickerScene(this.target);
    createButton(this, 120, 676, 'Geri', () => this.scene.start(picker.key, picker.data), 20);
    this.startBtn = createButton(this, 1090, 676, 'Savaşa Başla', () => this.start(), 24);

    this.refresh();
  }

  // Sol üstte nereye gidildiği
  private contextLabel(): string {
    const target = this.target;
    if (target?.kind === 'dungeon') {
      const dungeon = getDungeon(target.dungeonId);
      return dungeon ? `${dungeon.name} (giriş: takımdaki herkes Sv ${dungeon.minLevel}+)` : '';
    }
    if (target?.kind === 'map') {
      const map = getMap(target.mapId);
      return map ? `${map.name} - Bölüm ${target.stage}` : '';
    }
    return '';
  }

  private buildGrid() {
    const roster = getUnlockedCharacters(this.saveData);
    const startX = (1280 - (COLS * CARD_W + (COLS - 1) * GAP)) / 2 + CARD_W / 2;

    roster.forEach((def, i) => {
      const x = startX + (i % COLS) * (CARD_W + GAP);
      const y = 130 + Math.floor(i / COLS) * (CARD_H + GAP);

      const bg = this.add.rectangle(x, y, CARD_W, CARD_H, COLORS.card);
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => this.showDetail(def));
      bg.on('pointerdown', () => {
        sfx('click');
        this.showDetail(def);
        this.toggle(def.id);
      });

      addPortrait(this, def, x - CARD_W / 2 + 30, y - 18, 48);
      this.add.text(x - CARD_W / 2 + 58, y - 30, def.name, {
        fontSize: '17px',
        fontStyle: '700',
        color: '#ffffff',
      });

      const level = getLevelState(this.saveData, def.id).level;
      const st = statsAtLevel(def, level, getStars(this.saveData, def.id));
      this.add.text(
        x - CARD_W / 2 + 12,
        y + 8,
        `HP ${st.maxHp}  ATK ${st.atk}\nDEF ${st.def}  SPD ${st.spd}`,
        { fontSize: '14px', color: '#bbbbbb', lineSpacing: 4 },
      );

      // Zindan giriş seviyesinin altındaki karakterin seviyesi kırmızı
      const tooLow = this.minLevel > 0 && level < this.minLevel;
      this.add
        .text(x + CARD_W / 2 - 10, y - 30, `Sv ${level}`, {
          fontSize: '14px',
          fontStyle: '700',
          color: tooLow ? TEXT.bad : TEXT.accent,
        })
        .setOrigin(1, 0);

      this.cards.set(def.id, bg);
    });
  }

  private buildSlots() {
    this.add
      .text(230, 484, 'Takımın (savaşta yukarıdan aşağıya dizilir)', {
        fontSize: '14px',
        color: TEXT.muted,
      })
      .setOrigin(0.5);

    for (let i = 0; i < TEAM_SIZE; i++) {
      const x = 110 + i * 120;
      const box = this.add.rectangle(x, 565, 96, 96, COLORS.cardDim).setStrokeStyle(2, COLORS.border);
      box.setInteractive({ useHandCursor: true });
      // Dolu kutuya tıklamak karakteri takımdan çıkarır
      box.on('pointerdown', () => {
        if (this.team[i] === undefined) return;
        this.team.splice(i, 1);
        this.refresh();
      });

      const text = this.add
        .text(x, 565, '', {
          fontSize: '16px',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 3,
          align: 'center',
          wordWrap: { width: 88 },
        })
        .setOrigin(0.5);

      this.slotBoxes.push(box);
      this.slotTexts.push(text);
    }
  }

  private toggle(id: string) {
    const index = this.team.indexOf(id);
    if (index >= 0) this.team.splice(index, 1);
    else if (this.team.length < TEAM_SIZE) this.team.push(id);
    this.refresh();
  }

  // Zindan girişinin sebebini döndürür (takım doluysa); uygunsa boş metin
  private entryReason(): string {
    if (this.target?.kind !== 'dungeon' || this.team.length < TEAM_SIZE) return '';
    const dungeon = getDungeon(this.target.dungeonId);
    if (!dungeon) return '';
    return checkEntry(dungeon, this.team, this.saveData).reason;
  }

  private refresh() {
    const full = this.team.length >= TEAM_SIZE;
    this.title.setText(`Takım Seç (${this.team.length}/${TEAM_SIZE})`);

    this.cards.forEach((bg, id) => {
      const selected = this.team.includes(id);
      bg.setStrokeStyle(selected ? 4 : 2, selected ? COLORS.accent : COLORS.border);
      bg.setFillStyle(!selected && full ? COLORS.cardDim : COLORS.card);
    });

    for (let i = 0; i < TEAM_SIZE; i++) {
      const def = this.team[i] ? getCharacter(this.team[i]) : undefined;
      this.slotBoxes[i].setFillStyle(def ? toColorNumber(def.color) : COLORS.cardDim, def ? 0.35 : 1);
      this.slotImages[i]?.destroy();
      this.slotImages[i] = def ? addPortrait(this, def, 110 + i * 120, 555, 72) : undefined;
      this.slotTexts[i].setText(def ? def.name : `${i + 1}`).setY(def ? 603 : 565);
    }

    const reason = this.entryReason();
    this.status.setText(reason);
    this.startBtn.setAlpha(full && reason === '' ? 1 : 0.4);
  }

  private showDetail(def: CharacterDef | undefined) {
    if (!def) {
      this.detail.setText([
        'Bir karakterin üzerine gel ya da tıkla: yetenekleri burada görünür.',
        'Karta tıklayarak takıma ekle, takım kutusuna tıklayarak çıkar.',
      ]);
      return;
    }

    const crit = Math.round((def.crit ?? 0.1) * 100);
    const level = getLevelState(this.saveData, def.id).level;
    const st = statsAtLevel(def, level, getStars(this.saveData, def.id));
    const lines = [
      `${def.name}  Sv ${level}   HP ${st.maxHp} | ATK ${st.atk} | DEF ${st.def} | SPD ${st.spd} | Kritik %${crit}`,
    ];
    def.skills.forEach((id) => {
      const s = getSkill(id);
      if (!s) return;
      const cd = s.cooldown > 0 ? ` (Bekleme ${s.cooldown})` : '';
      lines.push(`• ${s.name}: ${s.description}${cd}`);
    });
    this.detail.setText(lines);
  }

  private start() {
    const target = this.target;
    if (!target) return;

    if (this.team.length < TEAM_SIZE) {
      this.status.setText(`Savaşa başlamak için ${TEAM_SIZE} karakter seç`);
      sfx('error');
      return;
    }

    const reason = this.entryReason();
    if (reason !== '') {
      this.status.setText(reason);
      sfx('error');
      return;
    }

    setLastTeam(this.team);
    this.scene.start('Battle', battleStartData(this.team, target));
  }
}