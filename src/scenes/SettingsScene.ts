import Phaser from 'phaser';
import { getSettings, reloadSettings, setMusicEnabled, setSfxEnabled } from '../audio';
import { downloadSave, pickAndImportSave } from '../backup';
import { resetSave } from '../save';
import { createButton } from '../ui/button';

export class SettingsScene extends Phaser.Scene {
  private message!: Phaser.GameObjects.Text;

  constructor() {
    super('Settings');
  }

  create() {
    this.add.text(640, 40, 'Ayarlar', { fontSize: '30px', color: '#ffffff' }).setOrigin(0.5);

    const onOff = (on: boolean) => (on ? 'Açık' : 'Kapalı');

    const sfxBtn: Phaser.GameObjects.Text = createButton(
      this,
      640,
      150,
      `Efekt sesleri: ${onOff(getSettings().sfx)}`,
      () => {
        setSfxEnabled(!getSettings().sfx);
        sfxBtn.setText(`Efekt sesleri: ${onOff(getSettings().sfx)}`);
      },
      24,
    );

    const musicBtn: Phaser.GameObjects.Text = createButton(
      this,
      640,
      230,
      `Müzik: ${onOff(getSettings().music)}`,
      () => {
        setMusicEnabled(!getSettings().music);
        musicBtn.setText(`Müzik: ${onOff(getSettings().music)}`);
      },
      24,
    );

    createButton(
      this,
      640,
      340,
      'Kaydı Dışa Aktar (yedek al)',
      () => {
        downloadSave();
        this.showMessage('Yedek dosyası indirildi', true);
      },
      24,
    );

    createButton(
      this,
      640,
      420,
      'Kaydı İçe Aktar (yedekten yükle)',
      () => {
        pickAndImportSave((ok, msg) => {
          if (ok) reloadSettings();
          this.showMessage(msg, ok);
        });
      },
      24,
    );

    let armed = false;
    const resetBtn: Phaser.GameObjects.Text = createButton(
      this,
      640,
      520,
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
      24,
    );

    this.message = this.add
      .text(640, 610, '', { fontSize: '20px', color: '#9bf6ff' })
      .setOrigin(0.5);

    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);
  }

  private showMessage(text: string, ok: boolean) {
    this.message.setText(text).setColor(ok ? '#9bf6ff' : '#ff6b6b');
  }
}