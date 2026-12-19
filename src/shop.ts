import shopJson from './data/shop.json';
import type { ItemDef } from './battle/types';
import { getItem, getPlayableCharacters } from './data';
import { generateGearItems, sellPrice } from './gear';
import { getLevelState } from './progression';
import { grantItems, loadSave, writeSave } from './save';
import type { SaveData, ShopOffer, ShopState } from './save';
import { MAX_STARS, getStars, shardId } from './shards';

interface RangeEntry {
  itemId: string;
  weight: number;
  unitPrice: number;
  count: [number, number];
}

interface ShopConfig {
  slots: number;
  refreshHours: number;
  guaranteeEachCategory: boolean;
  categories: { id: Category; weight: number }[];
  gear: { priceMultiplier: number; levelCapBonus: number; minCap: number };
  shard: { pricePerShard: number; count: [number, number] };
  fruits: RangeEntry[];
  upgrades: RangeEntry[];
}

type Category = 'gear' | 'shard' | 'fruit' | 'upgrade';

const cfg = shopJson as unknown as ShopConfig;
const REFRESH_MS = cfg.refreshHours * 3_600_000;
export const SHOP_SLOTS = cfg.slots;
export const REFRESH_HOURS = cfg.refreshHours;

// Şu anki 4 saatlik dilim (yerel saate göre 00:00, 04:00, ...) ve bitiş zamanı
export function currentWindow(now = Date.now()): { index: number; endsAt: number } {
  const offset = new Date(now).getTimezoneOffset() * 60_000;
  const index = Math.floor((now - offset) / REFRESH_MS);
  return { index, endsAt: (index + 1) * REFRESH_MS + offset };
}

// Oyuncu bu dilimdeki stoğu henüz görmediyse true
export function hasNewStock(save: SaveData, now = Date.now()): boolean {
  return save.shop?.seen !== currentWindow(now).index;
}

// ---------- Stok üretimi ----------

const randInt = (range: [number, number], rng: () => number) =>
  range[0] + Math.floor(rng() * (range[1] - range[0] + 1));

function pickWeighted<T extends { weight: number }>(list: T[], rng: () => number): T | undefined {
  const total = list.reduce((sum, e) => sum + e.weight, 0);
  if (list.length === 0 || total <= 0) return undefined;
  let roll = rng() * total;
  for (const entry of list) {
    roll -= entry.weight;
    if (roll < 0) return entry;
  }
  return list[list.length - 1];
}

let gearCache: ItemDef[] | null = null;
const gearItems = () => (gearCache ??= generateGearItems());

function gearOffer(save: SaveData, rng: () => number): ShopOffer | null {
  const topLevel = Math.max(1, ...save.unlocked.map((id) => getLevelState(save, id).level));
  const cap = Math.max(cfg.gear.minCap, topLevel + cfg.gear.levelCapBonus);
  const pool = gearItems()
    .filter((i) => (i.itemLevel ?? 0) <= cap)
    .map((item) => ({ item, weight: Math.sqrt(item.itemLevel ?? 1) }));
  const pick = pickWeighted(pool, rng);
  if (!pick) return null;
  const level = pick.item.itemLevel ?? 1;
  return {
    itemId: pick.item.id,
    count: 1,
    price: Math.max(1, Math.round(sellPrice(level, 0) * cfg.gear.priceMultiplier)),
    sold: false,
  };
}

function shardOffer(save: SaveData, rng: () => number): ShopOffer | null {
  const pool = getPlayableCharacters().filter((c) => getStars(save, c.id) < MAX_STARS);
  if (pool.length === 0) return null;
  const hero = pool[Math.floor(rng() * pool.length)];
  const count = randInt(cfg.shard.count, rng);
  return { itemId: shardId(hero.id), count, price: count * cfg.shard.pricePerShard, sold: false };
}

function rangeOffer(list: RangeEntry[], rng: () => number): ShopOffer | null {
  const pick = pickWeighted(list, rng);
  if (!pick || !getItem(pick.itemId)) return null;
  const count = randInt(pick.count, rng);
  return { itemId: pick.itemId, count, price: count * pick.unitPrice, sold: false };
}

function makeOffer(category: Category, save: SaveData, rng: () => number): ShopOffer | null {
  switch (category) {
    case 'gear':
      return gearOffer(save, rng);
    case 'shard':
      return shardOffer(save, rng);
    case 'fruit':
      return rangeOffer(cfg.fruits, rng);
    case 'upgrade':
      return rangeOffer(cfg.upgrades, rng);
  }
}

export function generateOffers(save: SaveData, rng: () => number = Math.random): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const used = new Set<string>();
  const add = (category: Category): boolean => {
    for (let attempt = 0; attempt < 12; attempt++) {
      const offer = makeOffer(category, save, rng);
      if (offer && !used.has(offer.itemId)) {
        used.add(offer.itemId);
        offers.push(offer);
        return true;
      }
    }
    return false;
  };

  // Her çeşitten en az bir ürün
  if (cfg.guaranteeEachCategory) {
    const order = [...cfg.categories].sort(() => rng() - 0.5);
    for (const c of order) {
      if (offers.length < cfg.slots) add(c.id);
    }
  }
  for (let guard = 0; offers.length < cfg.slots && guard < 80; guard++) {
    const pick = pickWeighted(cfg.categories, rng);
    if (pick) add(pick.id);
  }

  // Slotlar karışık görünsün
  return offers.sort(() => rng() - 0.5);
}

// ---------- Kayıt ----------

// Dilim değiştiyse stoğu yeniler; güncel stoğu ve yenilenme zamanını döndürür
export function getShop(now = Date.now()): { shop: ShopState; endsAt: number; refreshed: boolean } {
  const save = loadSave();
  const win = currentWindow(now);
  let refreshed = false;

  if (!save.shop || save.shop.window !== win.index || save.shop.offers.length === 0) {
    save.shop = { window: win.index, seen: save.shop?.seen ?? -1, offers: generateOffers(save) };
    writeSave(save);
    refreshed = true;
  }
  return { shop: save.shop, endsAt: win.endsAt, refreshed };
}

export function markShopSeen() {
  const save = loadSave();
  const index = currentWindow().index;
  if (save.shop && save.shop.seen !== index) {
    save.shop.seen = index;
    writeSave(save);
  }
}

export interface BuyResult {
  ok: boolean;
  message: string;
}

export function buyOffer(index: number): BuyResult {
  const fail = (message: string): BuyResult => ({ ok: false, message });
  const save = loadSave();

  if (!save.shop || save.shop.window !== currentWindow().index) {
    return fail('Dükkan yenilendi, ürünler değişti');
  }
  const offer = save.shop.offers[index];
  if (!offer) return fail('Ürün bulunamadı');
  if (offer.sold) return fail('Bu ürün tükendi');
  if (save.gold < offer.price) return fail('Yeterli altın yok');

  save.gold -= offer.price;
  offer.sold = true;
  grantItems(save, { [offer.itemId]: offer.count });
  writeSave(save);

  const name = getItem(offer.itemId)?.name ?? 'Ürün';
  return { ok: true, message: `${name}${offer.count > 1 ? ` x${offer.count}` : ''} satın alındı` };
}