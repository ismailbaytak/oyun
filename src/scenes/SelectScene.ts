import Phaser from 'phaser';
import { getCharacter, getPlayableCharacters, getSkill, toColorNumber } from '../data';
import { createButton } from '../ui/button';
import { addPortrait } from '../gfx/portrait';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { addPanel } from '../ui/panel';
import { loadSave, setLastTeam } from '../save';
import type { SaveData } from '../save';
import { statsAtLevel } from '../leveling';
import { getLevelState } from '../progression';
import type { UiButton } from '../ui/button';
import type { CharacterDef } from '../battle/types';

const TEAM_SIZE = 3;
const COLS = 6;
const CARD_W = 180;
const CARD_H = 110;
const GAP = 12;

export class SelectScene extends Phaser.Scene {
    private team: string[] = [];
    private cards = new Map<string, Phaser.GameObjects.Rectangle>();
    private slotBoxes: Phaser.GameObjects.Rectangle[] = [];
    private slotTexts: Phaser.GameObjects.Text[] = [];
    private title!: Phaser.GameObjects.Text;
    private detail!: Phaser.GameObjects.Text;
    private saveData!: SaveData;
    //private startBtn!: Phaser.GameObjects.Text;
    private startBtn!: UiButton;
    private slotImages: (Phaser.GameObjects.Image | undefined)[] = [];

    constructor() {
        super('Select');
    }

    init(data?: { team?: string[] }) {
        // Önceki takım varsa ön seçili gelir (artık seçilemeyen karakterler elenir)
        this.team = (data?.team ?? []).filter((id) => getCharacter(id)?.playable);
    }

    create() {
        this.saveData = loadSave();
        this.cards.clear();
        this.slotBoxes = [];
        this.slotTexts = [];
        this.slotImages = [];
        addPanel(this, 640, 252, 1220, 380);
        addPanel(this, 640, 560, 1220, 170);

        this.title = this.add
            .text(640, 40, '', {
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

        createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);
        this.startBtn = createButton(this, 1090, 676, 'Haritaya Geç', () => this.start(), 24);

        this.refresh();
    }

    private buildGrid() {
        const roster = getPlayableCharacters();
        const startX = (1280 - (COLS * CARD_W + (COLS - 1) * GAP)) / 2 + CARD_W / 2;

        roster.forEach((def, i) => {
            const x = startX + (i % COLS) * (CARD_W + GAP);
            const y = 130 + Math.floor(i / COLS) * (CARD_H + GAP);

            const bg = this.add.rectangle(x, y, CARD_W, CARD_H, COLORS.card);
            bg.setInteractive({ useHandCursor: true });
            bg.on('pointerover', () => this.showDetail(def));
            bg.on('pointerdown', () => {
                this.showDetail(def);
                this.toggle(def.id);
            });

            addPortrait(this, def, x - CARD_W / 2 + 30, y - 18, 48);
            this.add.text(x - CARD_W / 2 + 58, y - 30, def.name, {
                fontSize: '18px',
                color: '#ffffff',
            });
            const level = getLevelState(this.saveData, def.id).level;
            const st = statsAtLevel(def, level);
            this.add.text(
                x - CARD_W / 2 + 12,
                y + 8,
                `HP ${st.maxHp}  ATK ${st.atk}\nDEF ${st.def}  SPD ${st.spd}`,
                { fontSize: '14px', color: '#bbbbbb', lineSpacing: 4 },
            );
            this.add
                .text(x + CARD_W / 2 - 10, y - 30, `Sv ${level}`, {
                    fontSize: '14px',
                    fontStyle: '700',
                    color: '#f2c46b',
                })
                .setOrigin(1, 0);

            this.cards.set(def.id, bg);
        });
    }

    private buildSlots() {
        this.add
            .text(230, 484, 'Takımın (savaşta yukarıdan aşağıya dizilir)', {
                fontSize: '14px',
                color: '#aaaaaa',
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
        const i = this.team.indexOf(id);
        if (i >= 0) this.team.splice(i, 1);
        else if (this.team.length < TEAM_SIZE) this.team.push(id);
        this.refresh();
    }

    private refresh() {
        const full = this.team.length >= TEAM_SIZE;
        this.title.setText(`Takımını Seç (${this.team.length}/${TEAM_SIZE})`);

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

        this.startBtn.setAlpha(full ? 1 : 0.4);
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
        const st = statsAtLevel(def, level);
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
        if (this.team.length < TEAM_SIZE) {
            this.title.setText(`Devam etmek için ${TEAM_SIZE} karakter seç`);
            return;
        }
        setLastTeam(this.team);
        this.scene.start('MapSelect', { team: this.team });
    }
}