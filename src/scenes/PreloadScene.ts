import Phaser from 'phaser';
import { getCharacters } from '../data';
import { generateAvatar, textureKey } from '../gfx/avatars';
import { generateBackgrounds } from '../gfx/backgrounds';

const TR_SAMPLE = 'ÇĞİÖŞÜçğıöşü';

// Fontların (Türkçe karakterler dahil) hazır olmasını bekler; en fazla 3 sn
function loadFonts(): Promise<unknown> {
    const loads = [
        document.fonts.load('700 34px "Cinzel"', TR_SAMPLE),
        document.fonts.load('400 18px "Nunito"', TR_SAMPLE),
        document.fonts.load('700 18px "Nunito"', TR_SAMPLE),
    ];
    const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
    return Promise.race([Promise.all(loads), timeout]).catch(() => undefined);
}
export class PreloadScene extends Phaser.Scene {
    constructor() {
        super('Preload');
    }

    preload() {
        const bar = this.add.rectangle(440, 360, 0, 14, 0x57cc99).setOrigin(0, 0.5);
        this.add.rectangle(640, 360, 400, 14).setStrokeStyle(2, 0x3a3f5c);
        this.add
            .text(640, 320, 'Yükleniyor...', { fontSize: '22px', color: '#aaaaaa' })
            .setOrigin(0.5);
        this.load.on('progress', (p: number) => {
            bar.width = 400 * p;
        });
        this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
            console.warn(`Görsel yüklenemedi (yer tutucu figür kullanılacak): ${file.src}`);
        });

        this.load.setPath(`${import.meta.env.BASE_URL}assets/characters/`);
        getCharacters().forEach((def) => {
            const s = def.sprite;
            if (!s) return;
            const key = textureKey(def.id);
            if (s.frameWidth && s.frameHeight) {
                this.load.spritesheet(key, s.file, {
                    frameWidth: s.frameWidth,
                    frameHeight: s.frameHeight,
                });
            } else {
                this.load.image(key, s.file);
            }
        });
        this.load.setPath(`${import.meta.env.BASE_URL}assets/`);
        this.load.image('menu-map', 'menu-map.png');
    }

    create() {
        getCharacters().forEach((def) => {
            const key = textureKey(def.id);

            // Dosya tanımlı değilse ya da yüklenemediyse yer tutucu figür çiz
            if (!this.textures.exists(key)) {
                generateAvatar(this, def, key);
                return;
            }

            const s = def.sprite;
            if (!s) return;
            const texture = this.textures.get(key);

            // Küçük piksel sanatı keskin kalsın
            const sourceHeight = s.frameHeight ?? texture.source[0].height;
            if (s.pixelArt ?? sourceHeight <= 128) {
                texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
            }

            if (s.frameWidth && s.idleFrames) {
                this.anims.create({
                    key: `idle-${def.id}`,
                    frames: this.anims.generateFrameNumbers(key, {
                        start: s.idleFrames[0],
                        end: s.idleFrames[1],
                    }),
                    frameRate: s.frameRate ?? 6,
                    repeat: -1,
                });
            }
        });

        generateBackgrounds(this);
        loadFonts().then(() => this.scene.start('Menu'));
    }
}