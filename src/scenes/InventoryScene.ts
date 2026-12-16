import Phaser from 'phaser';
import { sfx } from '../audio';
import { CLASS_LABELS } from '../classes';
import { getCharacter, getItems } from '../data';
import {
  RARITY_COLORS,
  RARITY_LABELS,
  SLOTS,
  SLOT_LABELS,
  bonusAtLevel,
  formatBonus,
} from '../equipment';
import { getStars, shardCount } from '../progression';
import { loadSave } from '../save';
import type { EquipInstance, SaveData } from '../save';
import { UNLOCK_COST, starCost } from '../shards';
import { COLORS, TEXT } from '../theme';
import { createButton } from '../ui/button';
import { addGoldBadge } from '../ui/gold';
import { TILE_SIZE, drawItemTile, drawStackTile } from '../ui/itemTile';
import { addPanel, addTitle } from '../ui/panel';
import type { ItemDef, ItemType } from '../battle/types';

type Filter = 'all' | ItemType;

// Izgaradaki bir kare: aynı eşyadan birikmiş yığın
interface Stack {
  key: string;
  item: ItemDef;
  count: number;
  inst?: EquipInstance; // ekipman yığınlarında örnek parça
  uids: string[]; // ekipman yığınındaki parçaların kimlikleri
}

const COLS = 7;
const PER_PAGE = COLS * 4;
const GAP = 10;
const GRID_X0 = 410 - (COLS * TILE_SIZE + (COLS - 1) * GAP) / 2 + TILE_SIZE / 2;
const GRID_Y0 = 194;
const BASE_HINT = 'Bir eşyaya tıkla: detayları sağda görünür';
const fmt = (n: number) => n.toLocaleString('tr-TR');

const TABS: { key: Filter; label: string; x: number }[] = [
  { key: 'all', label: 'Tümü', x: 95 },
  { key: 'equipment', label: 'Ekipman', x: 225 },
  { key: 'fruit', label: 'Meyve', x: 355 },
  { key: 'shard', label: 'Parça', x: 485 },
  { key: 'book', label: 'Kitap', x: 615 },
  { key: 'material', label: 'Malzeme', x: 745 },
];

function typeLabel(item: ItemDef): string {
  if (item.type === 'equipment') return SLOT_LABELS[item.slot ?? ''] ?? 'Ekipman';
  if (item.type === 'fruit') return 'Tecrübe Meyvesi';
  if (item.type === 'shard') return 'Karakter Parçası';
  if (item.type === 'book') return 'Yetenek Kitabı';
  return 'Malzeme';
}

// Envanterdeki tüm yığınlar: takılı olmayan ekipmanlar (eşya, + ve kilit durumuna göre),
// ardından meyve, parça ve malzemeler
function buildStacks(save: SaveData): Stack[] {
  const equippedUids = new Set<string>();
  Object.values(save.loadouts).forEach((slots) =>
    Object.values(slots).forEach((uid) => {
      if (uid) equippedUids.add(uid);
    }),
  );

  const equipment: Stack[] = [];
  const others: Stack[] = [];

  for (const item of getItems()) {
    if (item.type === 'equipment') {
      const groups = new Map<string, EquipInstance[]>();
      for (const inst of save.equipment) {
        if (inst.itemId !== item.id || equippedUids.has(inst.uid)) continue;
        const key = `${inst.level}|${inst.locked ? 1 : 0}`;
        groups.set(key, [...(groups.get(key) ?? []), inst]);
      }
      for (const list of groups.values()) {
        equipment.push({
          key: `${item.id}|${list[0].level}|${list[0].locked ? 1 : 0}`,
          item,
          count: list.length,
          inst: list[0],
          uids: list.map((e) => e.uid),
        });
      }
    } else {
      const count = save.inventory[item.id] ?? 0;
      if (count > 0) others.push({ key: item.id, item, count, uids: [] });
    }
  }

  // Ekipman: yuva sırası, eşya seviyesi ve + seviyesi (yüksek önce)
  const slotRank = (s: Stack) => SLOTS.indexOf(s.item.slot ?? 'weapon');
  equipment.sort(
    (a, b) =>
      slotRank(a) - slotRank(b) ||
      (b.item.itemLevel ?? 0) - (a.item.itemLevel ?? 0) ||
      (b.inst?.level ?? 0) - (a.inst?.level ?? 0),
  );

  const typeRank: Record<string, number> = { fruit: 0, shard: 1, book: 2, material: 3 };
  others.sort((a, b) => (typeRank[a.item.type] ?? 9) - (typeRank[b.item.type] ?? 9));

  return [...equipment, ...others];
}

export class InventoryScene extends Phaser.Scene {
  private filter: Filter = 'all';
  private page = 0;
  private selectedKey: string | null = null;
  private dynamic: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Inventory');
  }

  create() {
    this.filter = 'all';
    this.page = 0;
    this.selectedKey = null;
    this.dynamic = [];

    addTitle(this, 'Envanter', 36);
    addPanel(this, 410, 375, 760, 500);
    addPanel(this, 1030, 375, 440, 500);
    createButton(this, 120, 676, 'Geri', () => this.scene.start('Menu'), 20);

    this.render();
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.dynamic.push(obj);
    return obj;
  }

  private render() {
    this.dynamic.forEach((o) => o.destroy());
    this.dynamic = [];

    const save = loadSave();
    const stacks = buildStacks(save);
    const visible = stacks.filter((s) => this.filter === 'all' || s.item.type === this.filter);

    this.drawTabs(stacks);
    this.drawGrid(visible);
    this.drawPaging(visible);
    this.drawDetail(save, stacks);

    addGoldBadge(this, 1090, 36, save.gold).forEach((o) => this.track(o));
  }

  private drawTabs(stacks: Stack[]) {
    TABS.forEach((tab) => {
      const total = stacks
        .filter((s) => tab.key === 'all' || s.item.type === tab.key)
        .reduce((sum, s) => sum + s.count, 0);
      const active = this.filter === tab.key;

      this.track(
        createButton(
          this,
          tab.x,
          92,
          `${tab.label} (${total})`,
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

  private drawGrid(visible: Stack[]) {
    if (visible.length === 0) {
      this.track(
        this.add
          .text(410, 330, 'Burada henüz bir şey yok.\nHaritalardan ve zindanlardan eşya kazan.', {
            fontSize: '18px',
            color: TEXT.muted,
            align: 'center',
            lineSpacing: 8,
          })
          .setOrigin(0.5),
      );
      return;
    }

    const pages = Math.max(1, Math.ceil(visible.length / PER_PAGE));
    this.page = Math.min(this.page, pages - 1);

    const hint = this.track(
      this.add.text(410, 552, BASE_HINT, { fontSize: '13px', color: TEXT.muted }).setOrigin(0.5),
    );

    visible.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE).forEach((stack, i) => {
      const x = GRID_X0 + (i % COLS) * (TILE_SIZE + GAP);
      const y = GRID_Y0 + Math.floor(i / COLS) * (TILE_SIZE + GAP);
      const selected = stack.key === this.selectedKey;

      const objects = stack.inst
        ? drawItemTile(this, x, y, stack.item, stack.inst, { selected, count: stack.count })
        : drawStackTile(this, x, y, stack.item, stack.count, { selected });
      objects.forEach((o) => this.track(o));

      const hit = this.track(this.add.rectangle(x, y, TILE_SIZE, TILE_SIZE, 0xffffff, 0.001));
      hit.setInteractive({ useHandCursor: true });
      hit.on('pointerover', () =>
        hint.setText(
          `${stack.item.name}${stack.inst ? ` +${stack.inst.level}` : ''}  |  Adet: ${stack.count}`,
        ),
      );
      hit.on('pointerout', () => hint.setText(BASE_HINT));
      hit.on('pointerdown', () => {
        sfx('click');
        this.selectedKey = stack.key;
        this.render();
      });
    });
  }

  private drawPaging(visible: Stack[]) {
    const pages = Math.max(1, Math.ceil(visible.length / PER_PAGE));
    if (pages <= 1) return;

    this.track(
      createButton(
        this,
        350,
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
        .text(410, 590, `${this.page + 1}/${pages}`, { fontSize: '16px', color: TEXT.muted })
        .setOrigin(0.5),
    );
    this.track(
      createButton(
        this,
        470,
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

  // Sağ panel: seçili yığının bilgileri ve ilgili sayfaya kısayol
  private drawDetail(save: SaveData, stacks: Stack[]) {
    const stack = stacks.find((s) => s.key === this.selectedKey);
    if (!stack) {
      this.track(
        this.add
          .text(1030, 330, 'Soldan bir eşya seç', { fontSize: '20px', color: TEXT.muted })
          .setOrigin(0.5),
      );
      return;
    }

    const { item, count, inst } = stack;
    const rarity = item.rarity ?? 'common';

    // Büyük kare, ad ve temel bilgiler
    const tile = inst
      ? drawItemTile(this, 880, 195, item, inst, { size: 100 })
      : drawStackTile(this, 880, 195, item, count, { size: 100 });
    tile.forEach((o) => this.track(o));

    this.track(
      this.add.text(945, 148, `${item.name}${inst ? ` +${inst.level}` : ''}`, {
        fontSize: '22px',
        fontStyle: '700',
        color: RARITY_COLORS[rarity],
        wordWrap: { width: 290 },
      }),
    );

    const info = [`${typeLabel(item)} | ${RARITY_LABELS[rarity]}`, `Adet: ${count}`];
    if (item.type === 'equipment') {
      info.push(
        `Eşya seviyesi: ${item.itemLevel ?? '-'}`,
        `Sınıf: ${item.classId ? CLASS_LABELS[item.classId] : 'Tüm sınıflar'}`,
      );
      if (inst?.locked) info.push('Kilitli');
    }
    this.track(
      this.add.text(945, 186, info, { fontSize: '15px', color: '#cccccc', lineSpacing: 4 }),
    );

    // Türe göre ayrıntılar
    const extra: string[] = [];
    if (item.type === 'equipment' && inst) {
      extra.push(`Bonus: ${formatBonus(bonusAtLevel(item, inst.level))}`, '', item.description);
    } else if (item.type === 'fruit') {
      extra.push(`Verdiği tecrübe: +${fmt(item.exp ?? 0)} EXP`, '', 'Seviye Sayfası\'ndan kahramanlara yedirilir.');
    } else if (item.type === 'shard') {
      const hero = item.characterId ? getCharacter(item.characterId) : undefined;
      const unlocked = !!hero && save.unlocked.includes(hero.id);
      const goal = hero ? (unlocked ? starCost(getStars(save, hero.id)) : UNLOCK_COST) : null;
      extra.push(
        `Kahraman: ${hero?.name ?? '-'} (${unlocked ? 'açık' : 'kilitli'})`,
        goal === null
          ? 'Maksimum yıldıza ulaştı'
          : `${unlocked ? 'Sonraki yıldız' : 'Kilidi açmak'} için: ${hero ? shardCount(save, hero.id) : 0}/${goal} parça`,
        '',
        item.description,
      );
    } else {
      extra.push(item.description);
    }
    this.track(
      this.add.text(840, 318, extra, {
        fontSize: '16px',
        color: '#e6e6f0',
        lineSpacing: 6,
        wordWrap: { width: 390 },
      }),
    );

    // İlgili sayfaya kısayol
    const shortcut = (label: string, action: () => void) =>
      this.track(createButton(this, 1030, 540, label, action, 20, 260));

    if (item.type === 'equipment') {
      shortcut('Ekipman İşlemleri', () =>
        this.scene.start('Workshop', { uid: stack.uids[0], from: 'inventory' }),
      );
    } else if (item.type === 'fruit') {
      shortcut('Seviye Sayfası', () => this.scene.start('Level'));
    } else if (item.type === 'shard' && item.characterId) {
      const characterId = item.characterId;
      shortcut('Yıldız Sayfası', () => this.scene.start('Stars', { charId: characterId }));
    }
  }
}