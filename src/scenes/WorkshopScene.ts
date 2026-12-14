import Phaser from 'phaser';
import { sfx } from '../audio';
import { getCharacter, getItem } from '../data';
import {

  MAX_PLUS,
  RARITY_COLORS,
  RARITY_LABELS,
  SLOTS,
  SLOT_LABELS,
  bonusAtLevel,
  bulkSell,
  cycleAutoSellLevel,
  findOwner,
  formatBonus,
  getAutoSellLevel,
  previewBulkSell,
  sellItem,
  sellPrice,
  toggleLock,
  upgrade,
  upgradeOdds,
  upgradeCost,
} from '../equipment';
import { loadSave } from '../save';
import type { EquipInstance, SaveData } from '../save';
import { COLORS, FONT_TITLE, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addGoldBadge } from '../ui/gold';
import { TILE_SIZE, drawItemTile } from '../ui/itemTile';
import { CLASS_LABELS } from '../classes';
import { addPanel, addTitle } from '../ui/panel';
import type { UpgradeCost } from '../equipment';
import type { EquipSlot, ItemDef } from '../battle/types';


type Filter = 'all' | EquipSlot;
// İkinci tıklamayla onaylanması gereken işlemler
type Pending = { kind: 'upgrade' | 'sell'; uid: string } | { kind: 'bulk' };

const COLS = 7;
const ROWS = 4;
const PER_PAGE = COLS * ROWS;
const GAP = 10;
const GRID_X0 = 410 - (COLS * TILE_SIZE + (COLS - 1) * GAP) / 2 + TILE_SIZE / 2;
const GRID_Y0 = 194;
const BASE_HINT = 'Kare üzerinde: Sv = eşya seviyesi  |  + = geliştirme  |  E = takılı';
const fmt = (n: number) => n.toLocaleString('tr-TR');

const TABS: { key: Filter; label: string; x: number }[] = [
  { key: 'all', label: 'Tümü', x: 115 },
  { key: 'weapon', label: 'Silah', x: 275 },
  { key: 'armor', label: 'Zırh', x: 425 },
  { key: 'accessory', label: 'Aksesuar', x: 590 },
];

export class WorkshopScene extends Phaser.Scene {
  private filter: Filter = 'all';
  private page = 0;
  private selectedUid: string | null = null;
  private initialUid: string | null = null;
  private returnCharId: string | undefined;
  private fromInventory = false;
  private message = '';
  private pending: Pending | null = null;
  private dynamic: Phaser.GameObjects.GameObject[] = [];
  private modal: Phaser.GameObjects.Container | null = null;
  private modalTimer: Phaser.Time.TimerEvent | null = null;
  private modalTween: Phaser.Tweens.Tween | null = null;

  constructor() {
    super('Workshop');
  }

  init(data?: { uid?: string; charId?: string; from?: string }) {
    this.initialUid = data?.uid ?? null;
    this.returnCharId = data?.charId;
    this.fromInventory = data?.from === 'inventory';
  }

  create() {
    this.filter = 'all';
    this.page = 0;
    this.selectedUid = this.initialUid;
    this.message = '';
    this.pending = null;
    this.dynamic = [];
    this.modal = null;
    this.modalTimer = null;
    this.modalTween = null;

    addTitle(this, 'Ekipman İşlemleri', 36);
    addPanel(this, 410, 375, 760, 500);
    addPanel(this, 1030, 375, 440, 500);
    createButton(
      this,
      120,
      676,
      'Geri',
      () =>
        this.fromInventory
          ? this.scene.start('Inventory')
          : this.scene.start('Character', { charId: this.returnCharId }),
      20,
    );

    // Karakter ekranından bir eşyayla gelindiyse onun sayfasını aç
    if (this.selectedUid) {
      const index = this.visibleItems(loadSave()).findIndex((e) => e.uid === this.selectedUid);
      if (index >= 0) this.page = Math.floor(index / PER_PAGE);
    }

    this.render();
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  // Ekranın dinamik kısmı baştan çizilir. Onay bekleyen işlem sadece onay
  // tıklaması için `keepPending` ile korunur; başka her etkileşim onu sıfırlar.
  private render(keepPending = false) {
    if (!keepPending) this.pending = null;

    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];

    const save = loadSave();
    this.drawTabs(save);
    this.drawGrid(save);
    this.drawControls(save);
    this.drawDetail(save);

    addGoldBadge(this, 1090, 36, save.gold).forEach((o) => this.track(o));
    this.track(
      this.add
        .text(640, 648, this.message, { fontSize: '18px', color: TEXT.info })
        .setOrigin(0.5),
    );
  }

  // Seçili sekmedeki eşyalar: yuva sırası, eşya seviyesi ve + seviyesine göre
  private visibleItems(save: SaveData): EquipInstance[] {
    const rank = (e: EquipInstance) => SLOTS.indexOf(getItem(e.itemId)?.slot ?? 'weapon');
    return save.equipment
      .filter((e) => this.filter === 'all' || getItem(e.itemId)?.slot === this.filter)
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          (getItem(b.itemId)?.itemLevel ?? 0) - (getItem(a.itemId)?.itemLevel ?? 0) ||
          b.level - a.level,
      );
  }

  private bulkTotals(save: SaveData): { count: number; gold: number } {
    const slots = this.filter === 'all' ? SLOTS : [this.filter];
    return slots.reduce(
      (acc, slot) => {
        const preview = previewBulkSell(save, slot);
        return { count: acc.count + preview.count, gold: acc.gold + preview.gold };
      },
      { count: 0, gold: 0 },
    );
  }

  private drawTabs(save: SaveData) {
    TABS.forEach((tab) => {
      const count = save.equipment.filter(
        (e) => tab.key === 'all' || getItem(e.itemId)?.slot === tab.key,
      ).length;
      const active = this.filter === tab.key;

      this.track(
        createButton(
          this,
          tab.x,
          92,
          `${tab.label} (${count})`,
          () => {
            this.filter = tab.key;
            this.page = 0;
            this.render();
          },
          16,
          100,
        ).setAlpha(active ? 1 : 0.55),
      );

      if (active) {
        const line = this.track(this.add.graphics());
        line.lineStyle(3, COLORS.accent, 1);
        line.lineBetween(tab.x - 50, 114, tab.x + 50, 114);
      }
    });
  }

  private drawGrid(save: SaveData) {
    const items = this.visibleItems(save);
    const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    this.page = Math.min(this.page, pages - 1);

    if (items.length === 0) {
      this.track(
        this.add
          .text(410, 330, 'Bu sekmede eşya yok.\nEşyaları Taş Mağara bölümlerinden kazanırsın.', {
            fontSize: '18px',
            color: TEXT.muted,
            align: 'center',
            lineSpacing: 8,
          })
          .setOrigin(0.5),
      );
      return;
    }

    const hint = this.track(
      this.add.text(410, 552, BASE_HINT, { fontSize: '13px', color: TEXT.muted }).setOrigin(0.5),
    );

    items.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE).forEach((inst, i) => {
      const item = getItem(inst.itemId);
      if (!item) return;

      const x = GRID_X0 + (i % COLS) * (TILE_SIZE + GAP);
      const y = GRID_Y0 + Math.floor(i / COLS) * (TILE_SIZE + GAP);
      const equipped = findOwner(save, inst.uid) !== undefined;

      drawItemTile(this, x, y, item, inst, {
        selected: inst.uid === this.selectedUid,
        equipped,
      }).forEach((o) => this.track(o));

      const hit = this.track(this.add.rectangle(x, y, TILE_SIZE, TILE_SIZE, 0xffffff, 0.001));
      hit.setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => hint.setText(`${item.name} +${inst.level}`));
      hit.on('pointerout', () => hint.setText(BASE_HINT));
      hit.on('pointerdown', () => {
        sfx('click');
        this.selectedUid = inst.uid;
        this.message = '';
        this.render();
      });
    });
  }

  // Izgaranın altı: satış eşiği, sayfalama ve toplu satış
  private drawControls(save: SaveData) {
    const items = this.visibleItems(save);
    const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    const threshold = getAutoSellLevel();

    this.track(
      this.add
        .text(55, 590, 'Satış eşiği:', { fontSize: '14px', color: TEXT.muted })
        .setOrigin(0, 0.5),
    );
    this.track(
      createButton(
        this,
        205,
        590,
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

    if (pages > 1) {
      this.track(
        createButton(
          this,
          400,
          590,
          '<',
          () => {
            this.page = Math.max(0, this.page - 1);
            this.render();
          },
          16,
          40,
        ),
      );
      this.track(
        this.add
          .text(440, 590, `${this.page + 1}/${pages}`, { fontSize: '16px', color: TEXT.muted })
          .setOrigin(0.5),
      );
      this.track(
        createButton(
          this,
          480,
          590,
          '>',
          () => {
            this.page = Math.min(pages - 1, this.page + 1);
            this.render();
          },
          16,
          40,
        ),
      );
    }

    const totals = this.bulkTotals(save);
    const confirming = this.pending?.kind === 'bulk';
    const label = confirming
      ? `Emin misin? (${totals.count})`
      : `Toplu Sat: ${totals.count} adet (+${fmt(totals.gold)})`;

    this.track(
      createButton(
        this,
        665,
        590,
        label,
        () => {
          if (totals.count === 0) {
            this.message =
              threshold > 0
                ? 'Satılacak eşya yok (+0, kilitsiz ve takılı olmayan eşyalar satılır)'
                : 'Önce bir satış eşiği seç';
            sfx('error');
            this.render();
            return;
          }
          if (!confirming) {
            this.pending = { kind: 'bulk' };
            this.message = `Sv ${threshold} ve altındaki ${totals.count} eşya satılacak. Onaylamak için tekrar bas`;
            this.render(true);
            return;
          }
          const slots = this.filter === 'all' ? SLOTS : [this.filter];
          slots.forEach((slot) => bulkSell(slot));
          this.message = `${totals.count} eşya satıldı: +${fmt(totals.gold)} altın`;
          sfx('equip');
          this.render();
        },
        15,
        160,
      ).setAlpha(totals.count > 0 ? 1 : 0.5),
    );
  }
  // Geliştirme sonucunu ortada bir pencerede gösterir; 3 sn sonra kendiliğinden kapanır
  private showUpgradeModal(
    kind: 'success' | 'destroyed' | 'fail',
    item: ItemDef,
    inst: EquipInstance,
    cost: UpgradeCost | null,
  ) {
    this.closeModal();

    // Harcananlar: altın ve/veya parçacık
    const spent: string[] = [];
    if (cost && cost.gold > 0) spent.push(`${fmt(cost.gold)} altın`);
    if (cost?.materialId) {
      spent.push(`${cost.materials} ${getItem(cost.materialId)?.name ?? 'malzeme'}`);
    }
    const ok = kind === 'success';
    const modal = this.add.container(0, 0).setDepth(100);
    this.modal = modal;

    // Arkadaki ekranı karartır ve tıklamaları engeller; tıklayınca erken kapanır
    const dim = this.add.rectangle(640, 360, 1280, 720, 0x05060f, 0.72);
    dim.setInteractive();
    dim.on('pointerdown', () => this.closeModal());
    modal.add(dim);

    modal.add(addPanel(this, 640, 360, 520, 380, 0.97));

    modal.add(
      this.add
        .text(640, 214, ok ? 'BAŞARILI!' : 'BAŞARISIZ!', {
          fontFamily: FONT_TITLE,
          fontStyle: '700',
          fontSize: '38px',
          color: ok ? TEXT.good : TEXT.bad,
          stroke: '#1a1020',
          strokeThickness: 5,
        })
        .setOrigin(0.5),
    );

    // Eşya karesi; yok olduysa üstüne çarpı çizilir
    modal.add(drawItemTile(this, 640, 310, item, inst, { size: 110 }));
    if (kind === 'destroyed') {
      const cross = this.add.graphics();
      cross.lineStyle(7, 0xff6b81, 0.9);
      cross.lineBetween(590, 260, 690, 360);
      cross.lineBetween(690, 260, 590, 360);
      modal.add(cross);
    }

    const headline = ok
      ? `${item.name} +${inst.level} oldu!`
      : kind === 'destroyed'
        ? `${item.name} +${inst.level} yok oldu!`
        : 'Geliştirme başarısız oldu, eşya korundu';
    const detail = ok
      ? `Yeni bonus: ${formatBonus(bonusAtLevel(item, inst.level))}`
      : kind === 'destroyed'
        ? 'Eşya kalıcı olarak yok oldu.'
        : `Eşya +${inst.level} olarak kaldı.`;

    modal.add(
      this.add
        .text(640, 398, headline, {
          fontSize: '24px',
          fontStyle: '700',
          color: ok ? RARITY_COLORS[item.rarity ?? 'common'] : TEXT.bad,
          align: 'center',
          wordWrap: { width: 460 },
        })
        .setOrigin(0.5),
    );
    modal.add(
      this.add
        .text(640, 436, detail, {
          fontSize: '17px',
          color: '#cccccc',
          align: 'center',
          wordWrap: { width: 460 },
        })
        .setOrigin(0.5),
    );
    modal.add(
      this.add
        .text(640, 466, `Harcanan: ${spent.join(' + ') || '-'}`, {
          fontSize: '16px',
          color: TEXT.accent,
        })
        .setOrigin(0.5),
    );

    // 3 saniyelik geri sayım çubuğu
    modal.add(this.add.rectangle(420, 508, 440, 6, 0x2a2e45).setOrigin(0, 0.5));
    const bar = this.add.rectangle(420, 508, 440, 6, ok ? 0x7ee8a2 : 0xff8fa0).setOrigin(0, 0.5);
    modal.add(bar);
    modal.add(
      this.add
        .text(640, 532, 'Kapatmak için tıkla', { fontSize: '13px', color: TEXT.muted })
        .setOrigin(0.5),
    );

    this.modalTween = this.tweens.add({ targets: bar, scaleX: 0, duration: 3000, ease: 'Linear' });
    this.modalTimer = this.time.delayedCall(3000, () => this.closeModal());
  }

  private closeModal() {
    this.modalTimer?.remove(false);
    this.modalTimer = null;
    this.modalTween?.stop();
    this.modalTween = null;
    this.modal?.destroy();
    this.modal = null;
  }
  private drawDetail(save: SaveData) {
    const inst = this.selectedUid
      ? save.equipment.find((e) => e.uid === this.selectedUid)
      : undefined;
    const item = inst ? getItem(inst.itemId) : undefined;

    if (!inst || !item || !item.slot) {
      this.track(
        this.add
          .text(1030, 330, 'Soldan bir eşya seç', { fontSize: '20px', color: TEXT.muted })
          .setOrigin(0.5),
      );
      this.track(
        this.add
          .text(1030, 372, 'Geliştirme, satış ve kilitleme\nburada yapılır', {
            fontSize: '16px',
            color: TEXT.muted,
            align: 'center',
            lineSpacing: 6,
          })
          .setOrigin(0.5),
      );
      return;
    }

    const slot = item.slot;
    const plus = inst.level;
    const rarity = item.rarity ?? 'common';
    const ownerId = findOwner(save, inst.uid);
    const ownerName = ownerId ? getCharacter(ownerId)?.name : undefined;
    const sellable = ownerId === undefined && !inst.locked;

    // Büyük eşya karesi ve temel bilgiler
    drawItemTile(this, 880, 195, item, inst, { size: 100, equipped: ownerId !== undefined }).forEach(
      (o) => this.track(o),
    );
    this.track(
      this.add.text(945, 148, `${item.name} +${plus}`, {
        fontSize: '22px',
        fontStyle: '700',
        color: RARITY_COLORS[rarity],
        wordWrap: { width: 290 },
      }),
    );
    const info = [
      `${SLOT_LABELS[slot]} | ${RARITY_LABELS[rarity]}`,
      `Eşya seviyesi: ${item.itemLevel ?? '-'}`,
      `Sınıf: ${item.classId ? CLASS_LABELS[item.classId] : 'Tüm sınıflar'}`,
      ownerName ? `Takılı: ${ownerName}` : 'Takılı değil',
    ];
    if (inst.locked) info.push('Kilitli (satılamaz)');
    this.track(
      this.add.text(945, 186, info, { fontSize: '16px', color: '#cccccc', lineSpacing: 5 }),
    );

    // Mevcut ve sonraki + seviyesinin bonusu
    const next =
      plus < MAX_PLUS
        ? `+${plus + 1}: ${formatBonus(bonusAtLevel(item, plus + 1))}`
        : `En yüksek seviyede (+${MAX_PLUS})`;
    this.track(
      this.add.text(840, 306, [`Şu an: ${formatBonus(bonusAtLevel(item, plus))}`, next], {
        fontSize: '16px',
        color: '#e6e6f0',
        lineSpacing: 8,
        wordWrap: { width: 390 },
      }),
    );

    // Geliştirme bilgisi: sadece maliyet ve genel uyarı (oranlar gösterilmez)
    this.track(
      this.add.text(840, 372, 'GELİŞTİRME', {
        fontFamily: FONT_TITLE,
        fontStyle: '700',
        fontSize: '15px',
        color: TEXT.muted,
      }),
    ); 
        const cost = upgradeCost(item, plus);
    const materialName = cost?.materialId ? (getItem(cost.materialId)?.name ?? 'Malzeme') : '';
    const ownedMaterials = cost?.materialId ? (save.inventory[cost.materialId] ?? 0) : 0;
    const affordable =
      cost !== null && save.gold >= cost.gold && ownedMaterials >= cost.materials;

    if (plus >= MAX_PLUS) {
      this.track(
        this.add.text(840, 396, 'Maksimum seviyeye ulaştı', { fontSize: '16px', color: TEXT.good }),
      );
    } else if (cost === null) {
      this.track(
        this.add.text(840, 396, 'Bu eşya geliştirilemez', { fontSize: '16px', color: TEXT.bad }),
      );
    } else {
      let y = 396;
      if (cost.gold > 0) {
        this.track(
          this.add.text(840, y, `Altın: ${fmt(save.gold)} / ${fmt(cost.gold)}`, {
            fontSize: '16px',
            color: save.gold >= cost.gold ? TEXT.good : TEXT.bad,
          }),
        );
        y += 24;
      }
      if (cost.materialId) {
        this.track(
          this.add.text(840, y, `${materialName}: ${ownedMaterials} / ${cost.materials}`, {
            fontSize: '16px',
            color: ownedMaterials >= cost.materials ? TEXT.good : TEXT.bad,
          }),
        );
        y += 24;
      }
      this.track(
        this.add.text(840, y + 2, 'Dikkat: başarısız olursa eşya yok olur.', {
          fontSize: '14px',
          color: TEXT.bad,
        }),
      );
    }

    // Satır 1: Geliştir
    const canUpgrade = affordable;
    const confirmingUpgrade = this.pending?.kind === 'upgrade' && this.pending.uid === inst.uid;
    const upgradeLabel = plus >= MAX_PLUS ? 'Maks. seviye' : confirmingUpgrade ? 'Onayla' : 'Geliştir';

    this.track(
      createButton(
        this,
        1030,
        500,
        upgradeLabel,
        () => {
          // Başarısızlık ihtimali olan denemede önce uyar, ikinci tıklamada dene
          const odds = upgradeOdds(plus + 1);
          if (canUpgrade && odds.success < 1 && odds.destroy > 0 && !confirmingUpgrade) {
            this.pending = { kind: 'upgrade', uid: inst.uid };
            this.message = 'Dikkat: başarısız olursa eşya yok olur. Denemek için tekrar bas';
            this.render(true);
            return;
          }

          const result = upgrade(inst.uid);
          this.message = result.message;
          if (result.outcome === 'success') {
            sfx('upgrade');
            this.showUpgradeModal('success', item, { ...inst, level: plus + 1 }, cost);
          } else if (result.outcome === 'destroyed') {
            sfx('death');
            this.selectedUid = null;
            this.showUpgradeModal('destroyed', item, inst, cost);
          } else if (result.outcome === 'fail') {
            sfx('miss');
            this.showUpgradeModal('fail', item, inst, cost);
          } else {
            sfx('error');
          }
          this.render();
        },
        22,
        220,
      ).setAlpha(canUpgrade ? 1 : 0.4),
    );

    // Satır 2: Sat ve Kilitle
    const price = item.itemLevel !== undefined ? sellPrice(item.itemLevel, plus) : 0;
    const confirmingSell = this.pending?.kind === 'sell' && this.pending.uid === inst.uid;

    this.track(
      createButton(
        this,
        945,
        560,
        confirmingSell ? `Emin misin? (+${fmt(price)})` : `Sat (+${fmt(price)})`,
        () => {
          if (!sellable) {
            this.message = ownerId ? 'Takılı eşya satılamaz' : 'Kilitli eşya satılamaz';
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
        150,
      ).setAlpha(sellable ? 1 : 0.4),
    );

    this.track(
      createButton(
        this,
        1130,
        560,
        inst.locked ? 'Kilidi Aç' : 'Kilitle',
        () => {
          const result = toggleLock(inst.uid);
          this.message = result.message;
          this.render();
        },
        18,
        120,
      ),
    );

    this.track(
      this.add
        .text(1030, 604, 'Parçacıklar Kadim Demirhane haritasından düşer', {
          fontSize: '13px',
          color: TEXT.muted,
        })
        .setOrigin(0.5),
    );
  }
}