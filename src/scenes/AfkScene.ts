import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  AFK_EFFICIENCY,
  cancelAfk,
  checkAfkMap,
  claimAfk,
  formatDuration,
  formatRemaining,
} from '../afk';
import { getCharacter, getMap, getMaps } from '../data';
import { bgKey } from '../gfx/backgrounds';
import { addPortrait } from '../gfx/portrait';
import { loadSave } from '../save';
import type { AfkSession } from '../save';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addPanel, addTitle } from '../ui/panel';
import type { MapDef } from '../battle/types';

export class AfkScene extends Phaser.Scene {
  private result: string[] | null = null;
  private armedCancel = false;
  private message = '';
  private finishedRendered = false;
  private remainingText: Phaser.GameObjects.Text | null = null;
  private barGfx: Phaser.GameObjects.Graphics | null = null;
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Afk');
  }

  create() {
    this.result = null;
    this.armedCancel = false;
    this.message = '';
    this.dynamic = [];

    addTitle(this, 'AFK Farm');
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);

    this.render();
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tick() });
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  private render() {
    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];
    this.remainingText = null;
    this.barGfx = null;

    if (this.result) {
      this.drawResult(this.result);
    } else {
      const session = loadSave().afk;
      if (session) this.drawStatus(session);
      else this.drawMapList();
    }

    this.track(
      this.add.text(640, 640, this.message, { fontSize: '18px', color: TEXT.info }).setOrigin(0.5),
    );
  }

  // Her saniye: sayaç ve çubuk güncellenir; süre bitince ekran "ödül topla" haline geçer
  private tick() {
    const session = loadSave().afk;
    if (!session || this.result) return;

    const left = session.endsAt - Date.now();
    if (left <= 0) {
      if (!this.finishedRendered) this.render();
      return;
    }
    this.remainingText?.setText(formatRemaining(left));
    this.drawBar(session);
  }

  // ---------- 1) Harita listesi ----------

  private drawMapList() {
    this.track(
      this.add
        .text(
          640,
          92,
          `Bir harita seç, süreyi belirle ve takımını AFK'ye gönder. Ödüller normalin %${Math.round(AFK_EFFICIENCY * 100)} verimiyle hesaplanır.`,
          { fontSize: '16px', color: TEXT.muted },
        )
        .setOrigin(0.5),
    );
    getMaps().forEach((map, i) => this.mapCard(map, 175 + i * 140));
  }

  private mapCard(map: MapDef, y: number) {
    const check = checkAfkMap(map);
    this.track(addPanel(this, 640, y, 1040, 120));
    const left = 120;

    const theme = map.background ?? 'plains';
    const key = this.textures.exists(bgKey(theme)) ? bgKey(theme) : bgKey('plains');
    const thumb = this.track(this.add.image(left + 116, y, key).setDisplaySize(192, 108));
    if (!check.ok) thumb.setTint(0x30324a);
    this.track(this.add.rectangle(left + 116, y, 192, 108).setStrokeStyle(2, COLORS.border));

    const textX = left + 240;
    this.track(
      this.add.text(textX, y - 42, map.name, {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '24px',
        color: check.ok ? TEXT.accent : '#7b7ea8',
      }),
    );

    if (!check.ok) {
      this.track(
        this.add.text(textX, y - 4, check.reason, {
          fontSize: '16px',
          fontStyle: '700',
          color: '#7b7ea8',
        }),
      );
      return;
    }

    const rewards: string[] = [];
    if (map.exp) rewards.push('Tecrübe meyveleri');
    if (map.gold) rewards.push('Altın');
    if (map.itemDrops) rewards.push('Seviyeli ekipman');
    if (map.upgradeDrops) rewards.push('+ Basma parçacıkları');
    if (map.bookDrops) rewards.push('Yetenek kitapları');

    this.track(
      this.add.text(textX, y - 8, `AFK bölümü: ${check.stage} (tamamladığın en yüksek bölüm)`, {
        fontSize: '16px',
        color: TEXT.main,
      }),
    );
    this.track(
      this.add.text(textX, y + 18, `Ödüller: ${rewards.join(', ')}`, {
        fontSize: '15px',
        color: TEXT.accent,
      }),
    );

    const glow = this.track(this.add.graphics());
    glow.lineStyle(3, COLORS.accent, 1);
    glow.strokeRoundedRect(120, y - 60, 1040, 120, 14);
    glow.setVisible(false);

    const hit = this.track(this.add.rectangle(640, y, 1040, 120, 0xffffff, 0.001));
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => glow.setVisible(true));
    hit.on('pointerout', () => glow.setVisible(false));
    hit.on('pointerdown', () => {
      sfx('click');
      this.scene.start('AfkSetup', { mapId: map.id });
    });
  }

  // ---------- 2) Süren ya da biten AFK ----------

  private drawStatus(session: AfkSession) {
    const map = getMap(session.mapId);
    const left = session.endsAt - Date.now();
    const done = left <= 0;
    this.finishedRendered = done;

    this.track(addPanel(this, 640, 375, 960, 460));

    const theme = map?.background ?? 'plains';
    const key = this.textures.exists(bgKey(theme)) ? bgKey(theme) : bgKey('plains');
    this.track(this.add.image(330, 255, key).setDisplaySize(280, 158));
    this.track(this.add.rectangle(330, 255, 280, 158).setStrokeStyle(2, COLORS.border));

    this.track(
      this.add.text(520, 176, map?.name ?? 'Harita', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '28px',
        color: TEXT.accent,
      }),
    );
    this.track(
      this.add.text(
        520,
        222,
        `Bölüm ${session.stage}   |   ${formatDuration(session.minutes)}`,
        { fontSize: '18px', color: TEXT.main },
      ),
    );
    this.track(
      this.add.text(520, 268, 'TAKIM', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '15px',
        color: TEXT.muted,
      }),
    );
    session.team.forEach((id, i) => {
      const def = getCharacter(id);
      if (def) this.track(addPortrait(this, def, 565 + i * 95, 338, 80));
    });

    this.barGfx = this.track(this.add.graphics());
    this.drawBar(session);

    this.remainingText = this.track(
      this.add
        .text(640, 466, done ? 'AFK tamamlandı!' : formatRemaining(left), {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '36px',
          color: done ? TEXT.good : TEXT.main,
        })
        .setOrigin(0.5),
    );
    this.track(
      this.add
        .text(
          640,
          504,
          done
            ? 'Ödüllerini toplayabilirsin'
            : 'Kahramanlar süre bitene kadar savaşta kullanılamaz',
          { fontSize: '16px', color: TEXT.muted },
        )
        .setOrigin(0.5),
    );

    if (done) {
      this.track(
        createButton(
          this,
          640,
          564,
          'Ödülleri Topla',
          () => {
            const claim = claimAfk();
            if (claim.ok) {
              sfx('victory');
              this.result = claim.lines;
              this.message = '';
            } else {
              sfx('error');
              this.message = claim.message;
            }
            this.render();
          },
          26,
          280,
        ),
      );
    } else {
      this.track(
        createButton(
          this,
          640,
          564,
          this.armedCancel ? 'Emin misin? Ödül kaybolur' : "AFK'yi İptal Et",
          () => {
            if (!this.armedCancel) {
              this.armedCancel = true;
              this.message = "İptal edersen bu AFK'nin ödülleri kaybolur. Onaylamak için tekrar bas";
              this.render();
              return;
            }
            cancelAfk();
            this.armedCancel = false;
            this.message = 'AFK iptal edildi, kahramanlar serbest';
            sfx('equip');
            this.render();
          },
          20,
          280,
        ),
      );
    }
  }

  private drawBar(session: AfkSession) {
    const g = this.barGfx;
    if (!g) return;

    const total = session.endsAt - session.startedAt;
    const left = session.endsAt - Date.now();
    const ratio = Math.min(1, Math.max(0, 1 - left / total));
    const done = left <= 0;

    g.clear();
    g.fillStyle(0x0b0c1e, 1);
    g.fillRoundedRect(200, 420, 880, 20, 10);
    if (ratio > 0) {
      g.fillStyle(done ? 0x7ee8a2 : COLORS.accent2, 1);
      g.fillRoundedRect(200, 420, Math.max(20, 880 * ratio), 20, 10);
    }
    g.lineStyle(2, COLORS.border, 1);
    g.strokeRoundedRect(200, 420, 880, 20, 10);
  }

  // ---------- 3) Toplanan ödüller ----------

  private drawResult(lines: string[]) {
    this.track(addPanel(this, 640, 360, 700, 420));
    this.track(
      this.add
        .text(640, 215, 'AFK ÖDÜLLERİ', {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '34px',
          color: TEXT.accent,
          stroke: '#1a1020',
          strokeThickness: 5,
        })
        .setOrigin(0.5),
    );
    this.track(
      this.add
        .text(640, 360, lines, {
          fontSize: '24px',
          color: '#ffd166',
          align: 'center',
          lineSpacing: 8,
        })
        .setOrigin(0.5),
    );
    this.track(
      createButton(
        this,
        640,
        520,
        'Tamam',
        () => {
          this.result = null;
          this.render();
        },
        24,
        200,
      ),
    );
  }
}