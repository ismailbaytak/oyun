import Phaser from 'phaser';
import { sfx } from '../audio';
import { getCharacter, getItem, getPlayableCharacters } from '../data';
import {
  GOLD_MAX_PLUS,
  MAX_PLUS,
  RARITY_COLORS,
  RARITY_LABELS,
  SLOTS,
  SLOT_LABELS,
  bonusAtLevel,
  bulkSell,
  cycleAutoSellLevel,
  equip,
  findOwner,
  formatBonus,
  getAutoSellLevel,
  getLoadoutBonus,
  previewBulkSell,
  sellItem,
  sellPrice,
  toggleLock,
  unequip,
  upgrade,
  upgradeGoldCost,
  upgradeOdds,
} from '../equipment';
import { addPortrait } from '../gfx/portrait';
import { statsAtLevel } from '../leveling';
import { getLevelState } from '../progression';
import { loadSave } from '../save';
import type { SaveData } from '../save';
import { COLORS, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addGoldBadge } from '../ui/gold';
import { drawLock } from '../ui/icons';
import { addPanel, addTitle } from '../ui/panel';
import type { EquipSlot } from '../battle/types';

const MAX_LIST = 6;
const fmt = (n: number) => n.toLocaleString('tr-TR');

// İkinci tıklamayla onaylanması gereken riskli işlemler
type Pending = { kind: 'upgrade' | 'sell'; uid: string } | { kind: 'bulk' };

export class CharacterScene extends Phaser.Scene {
  private charId = '';
  private slot: EquipSlot = 'weapon';
  private selectedUid: string | null = null;
  private listPage = 0;
  private message = '';
  private pending: Pending | null = null;
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Character');
  }

  init(data?: { charId?: string }) {
    this.charId = data?.charId ?? getPlayableCharacters()[0].id;
  }

  create() {
    this.slot = 'weapon';
    this.selectedUid = loadSave().loadouts[this.charId]?.weapon ?? null;
    this.listPage = 0;
    this.message = '';
    this.pending = null;
    this.dynamic = [];

    addTitle(this, 'Karakterler ve Ekipman', 36);
    addPanel(this, 640, 143, 1220, 150);
    addPanel(this, 230, 417, 380, 365);
    addPanel(this, 640, 417, 410, 365);
    addPanel(this, 1055, 417, 380, 365);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);

    this.render();
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  // Ekranın dinamik kısmı baştan çizilir. Onay bekleyen işlem, sadece
  // onay tıklaması için `keepPending` ile korunur; başka her etkileşim onu sıfırlar.
  private render(keepPending = false) {
    if (!keepPending) this.pending = null;

    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];

    const save = loadSave();
    this.drawCharacterGrid(save);
    this.drawStats(save);
    this.drawSlots(save);
    this.drawList(save);
    this.drawBulk(save);
    this.drawDetail(save);

    addGoldBadge(this, 1090, 36, save.gold).forEach((o) => this.track(o));
    this.track(
      this.add
        .text(640, 632, this.message, { fontSize: '18px', color: TEXT.info })
        .setOrigin(0.5),
    );
  }

  private equippedUid(save: SaveData, charId = this.charId, slot = this.slot): string | null {
    return save.loadouts[charId]?.[slot] ?? null;
  }

  private drawCharacterGrid(save: SaveData) {
    getPlayableCharacters().forEach((def, i) => {
      const x = 160 + (i % 6) * 192;
      const y = 95 + Math.floor(i / 6) * 48;
      const selected = def.id === this.charId;

      const bg = this.track(
        this.add
          .rectangle(x, y, 180, 40, selected ? COLORS.cardSelected : COLORS.card)
          .setStrokeStyle(selected ? 3 : 2, selected ? COLORS.accent : COLORS.border),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        this.charId = def.id;
        this.selectedUid = this.equippedUid(save, def.id);
        this.listPage = 0;
        this.message = '';
        this.render();
      });

      this.track(addPortrait(this, def, x - 76, y, 32));
      this.track(
        this.add.text(x - 60, y, def.name, { fontSize: '17px', color: '#ffffff' }).setOrigin(0, 0.5),
      );
      this.track(
        this.add
          .text(x + 82, y, `Sv ${getLevelState(save, def.id).level}`, {
            fontSize: '14px',
            fontStyle: '700',
            color: TEXT.accent,
          })
          .setOrigin(1, 0.5),
      );
    });
  }

  private drawStats(save: SaveData) {
    const def = getCharacter(this.charId);
    if (!def) return;
    const level = getLevelState(save, this.charId).level;
    const base = statsAtLevel(def, level);
    const b = getLoadoutBonus(this.charId, save);

    const line = (label: string, value: number, bonus?: number) =>
      `${label}: ${value + (bonus ?? 0)}${bonus ? `  (+${bonus})` : ''}`;

    this.track(
      this.add.text(60, 250, `${def.name}  Sv ${level}`, { fontSize: '24px', color: '#ffffff' }),
    );
    this.track(
      this.add.text(
        60,
        286,
        [
          line('Can', base.maxHp, b.maxHp),
          line('Saldırı', base.atk, b.atk),
          line('Savunma', base.def, b.def),
          line('Hız', base.spd, b.spd),
        ],
        { fontSize: '18px', color: '#cccccc', lineSpacing: 6 },
      ),
    );
  }

  private drawSlots(save: SaveData) {
    SLOTS.forEach((slot, i) => {
      const y = 440 + i * 52;
      const active = slot === this.slot;
      const uid = this.equippedUid(save, this.charId, slot);
      const inst = uid ? save.equipment.find((e) => e.uid === uid) : undefined;
      const item = inst ? getItem(inst.itemId) : undefined;

      const bg = this.track(
        this.add
          .rectangle(230, y, 340, 44, active ? COLORS.cardSelected : COLORS.card)
          .setStrokeStyle(active ? 3 : 2, active ? COLORS.accent : COLORS.border),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        this.slot = slot;
        this.selectedUid = this.equippedUid(save, this.charId, slot);
        this.listPage = 0;
        this.message = '';
        this.render();
      });

      const label = item && inst ? `${item.name} +${inst.level}` : '—';
      this.track(
        this.add
          .text(70, y, `${SLOT_LABELS[slot]}: ${label}`, {
            fontSize: '18px',
            color: item ? RARITY_COLORS[item.rarity ?? 'common'] : '#888888',
          })
          .setOrigin(0, 0.5),
      );
    });
  }

  private drawList(save: SaveData) {
    this.track(
      this.add.text(440, 250, `${SLOT_LABELS[this.slot]} envanteri`, {
        fontSize: '20px',
        color: '#ffffff',
      }),
    );

    // En yüksek eşya seviyesi ve + seviyesi üstte
    const list = save.equipment
      .filter((e) => getItem(e.itemId)?.slot === this.slot)
      .sort(
        (a, b) =>
          (getItem(b.itemId)?.itemLevel ?? 0) - (getItem(a.itemId)?.itemLevel ?? 0) ||
          b.level - a.level,
      );

    const pages = Math.max(1, Math.ceil(list.length / MAX_LIST));
    this.listPage = Math.min(this.listPage, pages - 1);

    if (pages > 1) {
      this.track(
        createButton(
          this,
          700,
          252,
          '<',
          () => {
            this.listPage = Math.max(0, this.listPage - 1);
            this.render();
          },
          18,
          40,
        ),
      );
      this.track(
        this.add
          .text(745, 252, `${this.listPage + 1}/${pages}`, { fontSize: '16px', color: TEXT.muted })
          .setOrigin(0.5),
      );
      this.track(
        createButton(
          this,
          790,
          252,
          '>',
          () => {
            this.listPage = Math.min(pages - 1, this.listPage + 1);
            this.render();
          },
          18,
          40,
        ),
      );
    }

    if (list.length === 0) {
      this.track(
        this.add.text(440, 290, 'Bu yuva için eşyan yok.\nTaş Mağara bölümlerinden kazan.', {
          fontSize: '16px',
          color: '#aaaaaa',
          lineSpacing: 6,
        }),
      );
      return;
    }

    const charLevel = getLevelState(save, this.charId).level;
    const visible = list.slice(this.listPage * MAX_LIST, (this.listPage + 1) * MAX_LIST);

    visible.forEach((inst, i) => {
      const item = getItem(inst.itemId);
      if (!item) return;
      const y = 305 + i * 38;
      const selected = inst.uid === this.selectedUid;
      const reqOk = item.itemLevel === undefined || charLevel >= item.itemLevel;

      const bg = this.track(
        this.add
          .rectangle(640, y, 400, 34, selected ? COLORS.cardSelected : COLORS.card)
          .setStrokeStyle(selected ? 3 : 1, selected ? COLORS.accent : COLORS.border),
      );
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        this.selectedUid = inst.uid;
        this.message = '';
        this.render();
      });

      this.track(
        this.add
          .text(452, y, `${item.name} +${inst.level}`, {
            fontSize: '18px',
            color: RARITY_COLORS[item.rarity ?? 'common'],
          })
          .setOrigin(0, 0.5),
      );
      if (item.itemLevel !== undefined) {
        this.track(
          this.add
            .text(716, y, `Sv ${item.itemLevel}`, {
              fontSize: '14px',
              fontStyle: '700',
              color: reqOk ? TEXT.muted : TEXT.bad,
            })
            .setOrigin(1, 0.5),
        );
      }
      if (inst.locked) {
        const lock = this.track(this.add.graphics());
        drawLock(lock, 742, y - 5, 0xf2b950);
      }

      const owner = findOwner(save, inst.uid);
      if (owner) {
        const tag = owner === this.charId ? '[Takılı]' : `[${getCharacter(owner)?.name ?? '?'}]`;
        this.track(
          this.add
            .text(828, y, tag, { fontSize: '14px', color: '#aaaaaa' })
            .setOrigin(1, 0.5),
        );
      }
    });
  }

  // Orta panelin altı: satış eşiği ve toplu satış
  private drawBulk(save: SaveData) {
    const threshold = getAutoSellLevel();

    this.track(
      this.add
        .text(445, 540, 'Satış eşiği (toplu/otomatik):', { fontSize: '14px', color: TEXT.muted })
        .setOrigin(0, 0.5),
    );
    this.track(
      createButton(
        this,
        790,
        540,
        threshold > 0 ? `Sv ≤ ${threshold}` : 'Kapalı',
        () => {
          const next = cycleAutoSellLevel();
          this.message = next > 0 ? `Satış eşiği: Sv ${next} ve altı` : 'Satış eşiği kapatıldı';
          this.render();
        },
        15,
        80,
      ),
    );

    const preview = previewBulkSell(save, this.slot);
    const confirming = this.pending?.kind === 'bulk';
    const label = confirming
      ? `Emin misin? ${preview.count} eşya satılacak`
      : `Toplu Sat: ${preview.count} adet (+${fmt(preview.gold)} altın)`;

    this.track(
      createButton(
        this,
        640,
        580,
        label,
        () => {
          if (preview.count === 0) {
            this.message =
              threshold > 0
                ? 'Bu yuvada satılacak eşya yok (+0, kilitsiz, takılı olmayan)'
                : 'Önce bir satış eşiği seç';
            sfx('error');
            this.render();
            return;
          }
          if (!confirming) {
            this.pending = { kind: 'bulk' };
            this.message = `Sv ≤ ${threshold} olan ${preview.count} eşya satılacak. Onaylamak için tekrar bas`;
            this.render(true);
            return;
          }
          const result = bulkSell(this.slot);
          this.message = result.message;
          sfx(result.ok ? 'equip' : 'error');
          this.render();
        },
        15,
        200,
      ).setAlpha(preview.count > 0 ? 1 : 0.5),
    );
  }

  private drawDetail(save: SaveData) {
    const inst = this.selectedUid
      ? save.equipment.find((e) => e.uid === this.selectedUid)
      : undefined;
    const item = inst ? getItem(inst.itemId) : undefined;
    const slot = item?.slot;

    if (!inst || !item || !slot) {
      this.track(
        this.add.text(880, 250, 'Listeden bir eşya seç', { fontSize: '18px', color: '#aaaaaa' }),
      );
      return;
    }

    const rarity = item.rarity ?? 'common';
    const plus = inst.level;
    const charLevel = getLevelState(save, this.charId).level;
    const owner = findOwner(save, inst.uid);
    const mine = owner === this.charId;

    this.track(
      this.add.text(880, 250, `${item.name} +${plus}`, {
        fontSize: '24px',
        color: RARITY_COLORS[rarity],
      }),
    );

    const next =
      plus < MAX_PLUS
        ? `+${plus + 1}: ${formatBonus(bonusAtLevel(item, plus + 1))}`
        : `En yüksek seviyede (+${MAX_PLUS})`;
    this.track(
      this.add.text(
        880,
        286,
        [
          `${SLOT_LABELS[slot]} | ${RARITY_LABELS[rarity]} | Eşya Sv ${item.itemLevel ?? '-'}${inst.locked ? ' | Kilitli' : ''}`,
          `Şu an: ${formatBonus(bonusAtLevel(item, plus))}`,
          next,
        ],
        { fontSize: '16px', color: '#cccccc', lineSpacing: 6, wordWrap: { width: 340 } },
      ),
    );

    // Karakter seviyesi şartı
    if (item.itemLevel !== undefined) {
      const ok = charLevel >= item.itemLevel;
      const who = getCharacter(this.charId)?.name ?? '';
      this.track(
        this.add.text(880, 384, `Gerekli seviye: ${item.itemLevel}  (${who} Sv ${charLevel})`, {
          fontSize: '16px',
          color: ok ? TEXT.good : TEXT.bad,
          wordWrap: { width: 340 },
        }),
      );
    }

    // Geliştirme: maliyet ve risk
    const cost = upgradeGoldCost(item, plus);
    const odds = upgradeOdds(plus + 1);
    if (plus >= MAX_PLUS) {
      this.track(
        this.add.text(880, 412, 'Geliştirme tamamlandı', { fontSize: '16px', color: TEXT.good }),
      );
    } else if (cost === null) {
      this.track(
        this.add.text(
          880,
          412,
          `+${GOLD_MAX_PLUS} sonrası için özel + basma malzemesi gerekir (yakında)`,
          { fontSize: '16px', color: TEXT.info, wordWrap: { width: 340 } },
        ),
      );
    } else {
      this.track(
        this.add.text(880, 412, `Altın: ${fmt(save.gold)} / ${fmt(cost)}`, {
          fontSize: '16px',
          color: save.gold >= cost ? TEXT.good : TEXT.bad,
        }),
      );
      const successPct = Math.round(odds.success * 100);
      const destroyPct = Math.round(odds.destroy * 100);
      this.track(
        this.add.text(
          880,
          438,
          destroyPct > 0
            ? `Başarı %${successPct} | Yok olma riski %${destroyPct}`
            : `Başarı %${successPct} | Başarısızlıkta eşya korunur`,
          { fontSize: '15px', color: destroyPct > 0 ? TEXT.bad : TEXT.good },
        ),
      );
    }

    // Satır 1: Tak/Çıkar ve Geliştir
    this.track(
      createButton(
        this,
        965,
        500,
        mine ? 'Çıkar' : 'Tak',
        () => {
          if (mine) {
            unequip(this.charId, slot);
            this.message = `${item.name} çıkarıldı`;
            sfx('equip');
          } else {
            const result = equip(this.charId, inst.uid);
            this.message = result.message;
            sfx(result.ok ? 'equip' : 'error');
          }
          this.render();
        },
        18,
      ),
    );

    const confirmingUpgrade = this.pending?.kind === 'upgrade' && this.pending.uid === inst.uid;
    const canUpgrade = cost !== null && save.gold >= cost;
    const upgradeLabel =
      plus >= MAX_PLUS
        ? 'Maks. seviye'
        : confirmingUpgrade
          ? `Onayla (%${Math.round(odds.destroy * 100)} risk)`
          : 'Geliştir';

    this.track(
      createButton(
        this,
        1135,
        500,
        upgradeLabel,
        () => {
          // Riskli denemede önce uyar, ikinci tıklamada dene
          if (cost !== null && canUpgrade && odds.destroy > 0 && !confirmingUpgrade) {
            this.pending = { kind: 'upgrade', uid: inst.uid };
            this.message = `Dikkat: başarısız olursa eşya %${Math.round(odds.destroy * 100)} ihtimalle yok olur. Denemek için tekrar bas`;
            this.render(true);
            return;
          }

          const result = upgrade(inst.uid);
          this.message = result.message;
          if (result.outcome === 'success') sfx('upgrade');
          else if (result.outcome === 'fail') sfx('miss');
          else sfx(result.outcome === 'destroyed' ? 'death' : 'error');
          if (result.outcome === 'destroyed') this.selectedUid = null;
          this.render();
        },
        18,
      ).setAlpha(canUpgrade ? 1 : 0.4),
    );

    // Satır 2: Sat ve Kilitle
    const price = item.itemLevel !== undefined ? sellPrice(item.itemLevel, plus) : 0;
    const confirmingSell = this.pending?.kind === 'sell' && this.pending.uid === inst.uid;
    const sellable = !mine && !owner && !inst.locked;

    this.track(
      createButton(
        this,
        965,
        552,
        confirmingSell ? `Emin misin? (+${fmt(price)})` : `Sat (+${fmt(price)})`,
        () => {
          if (!sellable) {
            this.message = owner ? 'Takılı eşya satılamaz' : 'Kilitli eşya satılamaz';
            sfx('error');
            this.render();
            return;
          }
          if (!confirmingSell) {
            this.pending = { kind: 'sell', uid: inst.uid };
            this.message = `${item.name} +${plus} satılacak. Onaylamak için tekrar bas`;
            this.render(true);
            return;
          }
          const result = sellItem(inst.uid);
          this.message = result.message;
          sfx(result.ok ? 'equip' : 'error');
          this.selectedUid = null;
          this.render();
        },
        18,
      ).setAlpha(sellable ? 1 : 0.4),
    );

    this.track(
      createButton(
        this,
        1135,
        552,
        inst.locked ? 'Kilidi Aç' : 'Kilitle',
        () => {
          const result = toggleLock(inst.uid);
          this.message = result.message;
          sfx('click');
          this.render();
        },
        18,
      ),
    );
  }
}