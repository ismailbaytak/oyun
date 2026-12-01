export type Team = 'player' | 'enemy';
export type SkillEffect = 'damage' | 'heal' | 'support';
export type TargetType = 'enemy' | 'allEnemies' | 'ally' | 'allAllies';
export type StatusType = 'poison' | 'stun' | 'atkUp' | 'atkDown' | 'defUp' | 'defDown';

// Bir yeteneğin uyguladığı durum etkisi
export interface StatusApply {
  type: StatusType;
  turns: number; // kaç tur sürer
  value?: number; // zehir: maxHp oranı, buff/debuff: stat oranı (0.3 = %30)
  chance?: number; // 0-1 arası, varsayılan 1
  onSelf?: boolean; // true ise hedefe değil kullanıcıya uygulanır
}

export interface SkillDef {
  id: string;
  name: string;
  effect: SkillEffect;
  target: TargetType;
  power: number; // saldırı değeri çarpanı
  cooldown: number;
  description: string;
  accuracy?: number; // 0-1 arası, varsayılan 1 (sadece hasar yeteneklerinde)
  effects?: StatusApply[];
}

export interface CharacterDef {
  id: string;
  name: string;
  color: string;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  crit?: number; // kritik şansı, varsayılan 0.1
  playable?: boolean; // oyuncu takımı seçiminde görünür mü
  skills: string[];
  sprite?: SpriteDef;
  look?: Look;
}

export interface ActiveStatus {
  type: StatusType;
  turns: number;
  value: number;
}

export interface Unit {
  id: string;
  level: number;
  characterId: string;
  name: string;
  team: Team;
  color: number;
  maxHp: number;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
  skills: SkillDef[];
  cooldowns: Record<string, number>;
  statuses: ActiveStatus[];
}

export interface HitResult {
  targetId: string;
  amount: number;
  kind: SkillEffect;
  targetHp: number;
  targetDied: boolean;
  missed: boolean;
  crit: boolean;

  applied: StatusType[]; // bu vuruşla hedefe uygulanan etkiler
}

export interface ActionResult {
  actorId: string;
  skill: SkillDef;
  hits: HitResult[];
  selfApplied: StatusType[]; // kullanıcıya uygulanan etkiler
}

// Bir birimin sırası başlarken olanlar
export interface TurnStart {
  actorId: string;
  poison: number; // zehirden alınan hasar (0 = yok)
  died: boolean; // zehirden öldü mü
  stunned: boolean; // sersemlemiş, sırasını kaybediyor
}
export type ItemType = 'equipment' | 'material' | 'fruit';
export type EquipSlot = 'weapon' | 'armor' | 'accessory';
export type Rarity = 'common' | 'rare' | 'epic';

export interface ItemDef {
  id: string;
  name: string;
  type: ItemType;
  rarity?: Rarity;
  description: string;
  slot?: EquipSlot; // sadece ekipmanlarda
  bonus?: StatBonus;
  exp?: number;
  itemLevel?: number;
}

export interface DropDef {
  itemId: string;
  chance: number; // 0-1 arası
  min?: number; // varsayılan 1
  max?: number; // varsayılan min
}

export interface StageTemplate {
  from: number; // bu şablonun geçerli olduğu ilk bölüm
  to: number; // son bölüm
  waves: string[][]; // her dalga: düşman karakter id'leri (en fazla 3)
}

export interface ItemDropConfig {
  chances: number[]; // her biri ayrı bir "eşya düşer mi" zarı, örn. [0.3, 0.08]
  milestoneBonus?: number; // 10'un katı bölümlerde ilk zara eklenen şans
  lookAhead: number; // bölüm numarasından en fazla kaç seviye yüksek eşya düşebilir
  lookBehind: number; // en fazla kaç seviye düşük eşya düşebilir
}

export interface MapDef {
  id: string;
  name: string;
  description: string;
  background?: string; // 'forest' | 'cave' | 'fortress' | 'plains'
  enabled?: boolean; // false: kilitli ("Yakında") gösterilir
  stageCount?: number; // birden çok bölümü olan haritalar için
  stages?: StageTemplate[]; // bölüm aralıklarına göre düşman şablonları
  waves?: string[][]; // tek bölümlü (eski tip) haritalar için
  exp?: { base: number; exponent: number }; // bölüm n tecrübe bütçesi = base × n^exponent
  gold?: { base: number; exponent: number }; // bölüm n altını = base × n^exponent
  itemDrops?: ItemDropConfig; // bölüme göre seviyeli ekipman düşmesi
  unlock?: { mapId: string; stage: number }; // bu haritanın açılma şartı
  drops: DropDef[]; // her bölüm sonunda ayrıca çalışan sabit düşme tablosu
}
export type StatBonus = Partial<Record<'maxHp' | 'atk' | 'def' | 'spd', number>>;

export interface SpriteDef {
  file: string; // public/assets/characters/ içindeki dosya adı
  frameWidth?: number; // verilirse spritesheet olarak yüklenir
  frameHeight?: number;
  idleFrames?: [number, number]; // bekleme animasyonu: [ilk kare, son kare]
  frameRate?: number; // varsayılan 6
  scale?: number; // otomatik boyuta ek çarpan, varsayılan 1
  facing?: 'left' | 'right'; // görselin baktığı yön, varsayılan 'right'
  pixelArt?: boolean; // keskin ölçekleme; varsayılan: yükseklik ≤ 128 ise true
}

// Görsel yokken çizilen yer tutucu figürün görünümü
export interface Look {
  head?: 'helm' | 'hat' | 'hood' | 'horns' | 'ears' | 'none';
  hold?: 'sword' | 'dagger' | 'staff' | 'bow' | 'shield' | 'club' | 'none';
  skin?: string; // '#rrggbb'
}