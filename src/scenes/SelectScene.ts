import Phaser from 'phaser';
import { sfx } from '../audio';
import { formatDuration, formatRemaining, getBusyCharacterIds, startAfk } from '../afk';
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
import { MASTERY_NAMES } from '../books';
import { checkMapLevel, getMastery } from '../mastery';
import type { BattleTarget, CharacterDef } from '../battle/types';

const TEAM_SIZE = 3;
const COLS = 6;
const CARD_W = 180;
const CARD_H = 110;
const GAP = 12;

interface AfkRequest {
  mapId: string;
  minutes: number;
}

export class SelectScene extends Phaser.Scene {
  private team: string[] = [];
  private target: BattleTarget | undefined;
  private afk: AfkRequest | undefined;
  private busyIds: string[] = []; // AFK'de olan kahramanlar
  private minLevel = 0; // zindan giriş seviyesi (diğerlerinde 0)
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

  init(data?: { target?: BattleTarget; afk?: AfkRequest; team?: string[] }) {
    this.target = data?.target;
    this.afk = data?.afk;

    const save = loadSave();
    this.busyIds = getBusyCharacterIds(save);

    // Önceki takım ön seçili gelir (açık olmayan ve AFK'deki kahramanlar elenir)
    const unlockedIds = getUnlockedCharacters(save).map((c) => c.id);
    const source = data?.team ?? save.lastTeam;
    this.team = source
      .filter((id) => unlockedIds.includes(id) && !this.busyIds.includes(id))
      .slice(0, TEAM_SIZE);

    const targetMap =
      this.target?.kind === 'map'
        ? getMap(this.target.mapId)
        : this.afk
          ? getMap(this.afk.mapId)
          : undefined;
    this.minLevel =
      this.target?.kind === 'dungeon'
        ? (getDungeon(this.target.dungeonId)?.minLevel ?? 0)
        : (targetMap?.minLevel ?? 0);
  }

  create() {
    if (!this.target && !this.afk) {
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

    const afk = this.afk;
    const target = this.target;
    createButton(
      this,
      120,
      676,
      'Geri',
      () => {
        if (afk) {
          this.scene.start('AfkSetup', { mapId: afk.mapId, minutes: afk.minutes });
        } else if (target) {
          const picker = pickerScene(target);
          this.scene.start(picker.key, picker.data);
        }
      },
      20,
    );
    this.startBtn = createButton(
      this,
      1090,
      676,
      afk ? "AFK'yi Başlat" : 'Savaşa Başla',
      () => this.start(),
      24,
    );

    this.refresh();
  }

  // Sol üstte nereye gidildiği
  private contextLabel(): string {
    if (this.afk) {
      const map = getMap(this.afk.mapId);
      return map
        ? `AFK Farm: ${map.name} - ${formatDuration(this.afk.minutes)} (kahramanlar süre bitene kadar kullanılamaz)`
        : '';
    }
    const target = this.target;
    if (target?.kind === 'dungeon') {
      const dungeon = getDungeon(target.dungeonId);
      return dungeon ? `${dungeon.name} (giriş: takımdaki herkes Sv ${dungeon.minLevel}+)` : '';
    }
    if (target?.kind === 'map') {
      const map = getMap(target.mapId);
      return map
        ? `${map.name} - Bölüm ${target.stage}${map.minLevel ? ` (giriş: takımdaki herkes Sv ${map.minLevel}+)` : ''}`
        : '';
    }
    return '';
  }

  private buildGrid() {
    const roster = getUnlockedCharacters(this.saveData);
    const startX = (1280 - (COLS * CARD_W + (COLS - 1) * GAP) / 1) / 2 + CARD_W / 2;

    roster.forEach((def, i) => {
      const x = startX + (i % COLS) * (CARD_W + GAP);
      const y = 130 + Math.floor(i / COLS) * (CARD_H + GAP);
      const busy = this.busyIds.includes(def.id);

      const bg = this.add.rectangle(x, y, CARD_W, CARD_H, busy ? COLORS.cardDim : COLORS.card);
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => this.showDetail(def));
      bg.on('pointerdown', () => {
        sfx('click');
        this.showDetail(def);
        this.toggle(def.id);
      });

      const portrait = addPortrait(this, def, x - CARD_W / 2 + 30, y - 18, 48);
      if (busy) portrait.setTint(0x2a2d4a);
      this.add.text(x - CARD_W / 2 + 58, y - 30, def.name, {
        fontSize: '17px',
        fontStyle: '700',
        color: busy ? TEXT.muted : '#ffffff',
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

      if (busy) {
        this.add
          .text(x + CARD_W / 2 - 10, y + CARD_H / 2 - 8, 'AFK', {
            fontSize: '14px',
            fontStyle: '700',
            color: '#6fe3d1',
          })
          .setOrigin(1, 1);
      }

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
    // AFK'deki kahraman seçilemez
    if (this.busyIds.includes(id)) {
      const session = this.saveData.afk;
      const left = session ? formatRemaining(session.endsAt - Date.now()) : '';
      this.status.setText(`${getCharacter(id)?.name ?? 'Kahraman'} AFK farmda${left ? ` (${left} sonra biter)` : ''}`);
      sfx('error');
      return;
    }

    const index = this.team.indexOf(id);
    if (index >= 0) this.team.splice(index, 1);
    else if (this.team.length < TEAM_SIZE) this.team.push(id);
    this.refresh();
  }

  // Zindan girişinin sebebini döndürür (takım doluysa); uygunsa boş metin
  // Giriş şartının sebebini döndürür (takım doluysa); uygunsa boş metin
  private entryReason(): string {
    if (this.team.length < TEAM_SIZE) return '';
    if (this.target?.kind === 'dungeon') {
      const dungeon = getDungeon(this.target.dungeonId);
      return dungeon ? checkEntry(dungeon, this.team, this.saveData).reason : '';
    }
    const map =
      this.target?.kind === 'map'
        ? getMap(this.target.mapId)
        : this.afk
          ? getMap(this.afk.mapId)
          : undefined;
    return map ? checkMapLevel(map, this.team, this.saveData).reason : '';
  }

  // Başlamayı engelleyen sebep: boşta yeterli kahraman yok ya da zindan şartı
  private blockReason(): string {
    const roster = getUnlockedCharacters(this.saveData);
    const free = roster.filter((c) => !this.busyIds.includes(c.id)).length;
    if (free < TEAM_SIZE) {
      const session = this.saveData.afk;
      const left = session ? formatRemaining(session.endsAt - Date.now()) : '';
      return `Boşta ${TEAM_SIZE} kahraman gerekir: kahramanların AFK farmda${left ? ` (${left} sonra biter)` : ''}`;
    }
    return this.entryReason();
  }

  private refresh() {
    const full = this.team.length >= TEAM_SIZE;
    this.title.setText(`Takım Seç (${this.team.length}/${TEAM_SIZE})`);

    this.cards.forEach((bg, id) => {
      const selected = this.team.includes(id);
      const busy = this.busyIds.includes(id);
      bg.setStrokeStyle(selected ? 4 : 2, selected ? COLORS.accent : COLORS.border);
      bg.setFillStyle(busy || (!selected && full) ? COLORS.cardDim : COLORS.card);
    });

    for (let i = 0; i < TEAM_SIZE; i++) {
      const def = this.team[i] ? getCharacter(this.team[i]) : undefined;
      this.slotBoxes[i].setFillStyle(def ? toColorNumber(def.color) : COLORS.cardDim, def ? 0.35 : 1);
      this.slotImages[i]?.destroy();
      this.slotImages[i] = def ? addPortrait(this, def, 110 + i * 120, 555, 72) : undefined;
      this.slotTexts[i].setText(def ? def.name : `${i + 1}`).setY(def ? 603 : 565);
    }

    const reason = this.blockReason();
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
      const stage = getMastery(this.saveData, def.id, id).stage;
      const tag = stage > 0 ? ` [${MASTERY_NAMES[stage]}]` : '';
      lines.push(`• ${s.name}${tag}: ${s.description}${cd}`);
    });
    this.detail.setText(lines);
  }

  private start() {
    if (this.team.length < TEAM_SIZE) {
      this.status.setText(`Başlamak için ${TEAM_SIZE} karakter seç`);
      sfx('error');
      return;
    }

    const reason = this.blockReason();
    if (reason !== '') {
      this.status.setText(reason);
      sfx('error');
      return;
    }

    // AFK farm: oturumu başlat ve durum ekranına git
    if (this.afk) {
      const result = startAfk(this.afk.mapId, this.afk.minutes, this.team);
      if (!result.ok) {
        this.status.setText(result.message);
        sfx('error');
        return;
      }
      sfx('buff');
      this.scene.start('Afk');
      return;
    }

    const target = this.target;
    if (!target) return;
    setLastTeam(this.team);
    this.scene.start('Battle', battleStartData(this.team, target));
  }
}