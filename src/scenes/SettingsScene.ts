import Phaser from 'phaser';
import { getSettings, reloadSettings, setMusicEnabled, setSfxEnabled } from '../audio';
import { downloadSave, pickAndImportSave } from '../backup';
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

    section(155, 'SES');

    const sfxBtn: UiButton = createButton(
      this,
      640,
      205,
      `Efekt sesleri: ${onOff(getSettings().sfx)}`,
      () => {
        setSfxEnabled(!getSettings().sfx);
        sfxBtn.setText(`Efekt sesleri: ${onOff(getSettings().sfx)}`);
      },
      24,
    );

    const musicBtn: UiButton = createButton(
      this,
      640,
      275,
      `Müzik: ${onOff(getSettings().music)}`,
      () => {
        setMusicEnabled(!getSettings().music);
        musicBtn.setText(`Müzik: ${onOff(getSettings().music)}`);
      },
      24,
    );

    section(345, 'KAYIT');

    createButton(
      this,
      640,
      395,
      'Kaydı Dışa Aktar (yedek al)',
      () => {
        downloadSave();
        this.showMessage('Yedek dosyası indirildi', true);
      },
      22,
    );

    createButton(
      this,
      640,
      460,
      'Kaydı İçe Aktar (yedekten yükle)',
      () => {
        pickAndImportSave((ok, msg) => {
          if (ok) reloadSettings();
          this.showMessage(msg, ok);
        });
      },
      22,
    );

    let armed = false;
    const resetBtn: UiButton = createButton(
      this,
      640,
      540,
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
      22,
    );

    this.message = this.add
      .text(640, 602, '', { fontSize: '20px', color: TEXT.info })
      .setOrigin(0.5);

    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);
  }

  private showMessage(text: string, ok: boolean) {
    this.message.setText(text).setColor(ok ? TEXT.info : TEXT.bad);
  }
}