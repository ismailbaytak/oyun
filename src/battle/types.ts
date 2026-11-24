export type Team = 'player' | 'enemy';

export interface Unit {
  id: string;
  name: string;
  team: Team;
  maxHp: number;
  hp: number;
  atk: number;
  def: number;
  spd: number;
}

export interface BattleEvent {
  attackerId: string;
  targetId: string;
  damage: number;
  targetHp: number;
  targetDied: boolean;
}