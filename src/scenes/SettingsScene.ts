import Phaser from 'phaser';
import { getSettings, reloadSettings, setMusicEnabled, setSfxEnabled } from '../audio';
import { downloadSave, pickAndImportSave } from '../backup';
import { cycleAutoSellLevel, getAutoSellLevel } from '../equipment';
import { resetSave } from '../save';
import { FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import type { UiButton } from '../ui/button';
import { addPanel, addTitle } from '../ui/panel';

export class SettingsScene extends Phaser.Scene {
  private message!: Phaser.GameObjects.Text;

  constructor() {
    super('Settings');
  }

  create() {
    addTitle(this, 'Ayarlar');
    addPanel(this, 640, 385, 760, 520);

    const onOff = (on: boolean) => (on ? 'Açık' : 'Kapalı');
    const section = (y: number, label: string) =>
      this.add
        .text(640, y, label, {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '18px',
          color: TEXT.muted,
        })
        .setOrigin(0.5);
    const autoSellText = () => {
      const level = getAutoSellLevel();
      return `Otomatik satış: ${level > 0 ? `Sv ≤ ${level}` : 'Kapalı'}`;
    };

    section(150, 'SES');

    const sfxBtn: UiButton = createButton(
      this,
      640,
      192,
      `Efekt sesleri: ${onOff(getSettings().sfx)}`,
      () => {
        setSfxEnabled(!getSettings().sfx);
        sfxBtn.setText(`Efekt sesleri: ${onOff(getSettings().sfx)}`);
      },
      22,
    );

    const musicBtn: UiButton = createButton(
      this,
      640,
      250,
      `Müzik: ${onOff(getSettings().music)}`,
      () => {
        setMusicEnabled(!getSettings().music);
        musicBtn.setText(`Müzik: ${onOff(getSettings().music)}`);
      },
      22,
    );

    section(305, 'EŞYA');

    const autoSellBtn: UiButton = createButton(
      this,
      640,
      348,
      autoSellText(),
      () => {
        cycleAutoSellLevel();
        autoSellBtn.setText(autoSellText());
      },
      22,
    );
    this.add
      .text(640, 385, 'Bu seviye ve altındaki yeni eşyalar düşünce otomatik altına çevrilir', {
        fontSize: '14px',
        color: TEXT.muted,
      })
      .setOrigin(0.5);

    section(425, 'KAYIT');

    createButton(
      this,
      640,
      468,
      'Kaydı Dışa Aktar (yedek al)',
      () => {
        downloadSave();
        this.showMessage('Yedek dosyası indirildi', true);
      },
      20,
    );

    createButton(
      this,
      640,
      524,
      'Kaydı İçe Aktar (yedekten yükle)',
      () => {
        pickAndImportSave((ok, msg) => {
          if (ok) reloadSettings();
          this.showMessage(msg, ok);
        });
      },
      20,
    );

    let armed = false;
    const resetBtn: UiButton = createButton(
      this,
      640,
      584,
      'Kaydı Sıfırla',
      () => {
        if (!armed) {
          armed = true;
          resetBtn.setText('Emin misin? Tekrar tıkla (geri alınamaz)');
          return;
        }
        resetSave();
        reloadSettings();
        this.scene.restart();
      },
      20,
    );

    this.message = this.add
      .text(640, 626, '', { fontSize: '18px', color: TEXT.info })
      .setOrigin(0.5);

    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);
  }

  private showMessage(text: string, ok: boolean) {
    this.message.setText(text).setColor(ok ? TEXT.info : TEXT.bad);
  }
}