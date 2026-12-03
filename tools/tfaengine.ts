// Bridge for the TFA simulator: builds players and runs the osrs-dps-calc engine (GPL-3.0, weirdgloop/osrs-dps-calc).
import { Player, PlayerEquipment, PlayerSkills, EquipmentPiece } from '@/types/Player';
import { Monster } from '@/types/Monster';
import PlayerVsNPCCalc from '@/lib/PlayerVsNPCCalc';
import { availableEquipment, calculateEquipmentBonusesFromGear } from '@/lib/Equipment';
import { getMonsters, createMonsterInputs } from '@/lib/Monsters';
import { PotionMap, getCombatStylesForCategory } from '@/utils';
import { EquipmentCategory } from '@/enums/EquipmentCategory';
import Potion from '@/enums/Potion';
import { Prayer, PrayerMap } from '@/enums/Prayer';
import { spells } from '@/types/Spell';

const SKILLS: (keyof PlayerSkills)[] = ['atk', 'def', 'hp', 'magic', 'prayer', 'ranged', 'str', 'mining', 'herblore', 'farming'];

export interface Loadout {
  equipment: Partial<Record<keyof PlayerEquipment, number | null>>;
  skills?: Partial<PlayerSkills>;
  potions?: Potion[];
  prayers?: Prayer[];
  styleIndex?: number;
  spellName?: string | null;
}

const byId = new Map<number, EquipmentPiece>();
for (const e of availableEquipment) byId.set(e.id, e);

export function buildPlayer(l: Loadout, monster: Pick<Monster, 'id'>): Player {
  const skills: PlayerSkills = Object.fromEntries(SKILLS.map((s) => [s, l.skills?.[s] ?? 99])) as unknown as PlayerSkills;
  const equipment = {
    head: null, cape: null, neck: null, ammo: null, weapon: null, body: null, shield: null, legs: null, hands: null, feet: null, ring: null,
  } as PlayerEquipment;
  for (const [slot, id] of Object.entries(l.equipment)) {
    if (id != null && byId.has(id)) (equipment as any)[slot] = byId.get(id);
  }
  const boosts = Object.fromEntries(SKILLS.map((s) => [s, 0])) as unknown as PlayerSkills;
  for (const p of l.potions ?? []) {
    const r = PotionMap[p].calculateFn(skills);
    for (const s of SKILLS) boosts[s] = Math.max(boosts[s], (r as any)[s] ?? 0);
  }
  const styles = getCombatStylesForCategory(equipment.weapon?.category || EquipmentCategory.NONE);
  let style = styles[Math.min(l.styleIndex ?? 0, styles.length - 1)];
  const spell = l.spellName ? spells.find((s) => s.name === l.spellName) ?? null : null;
  // a chosen spell is always cast: use the weapon's casting style if the picked style isn't one
  if (spell && style?.type !== 'magic') style = styles.find((s) => s.type === 'magic' && s.name === 'Spell') ?? styles.find((s) => s.type === 'magic') ?? style;
  const base: any = {
    uuid: 'sim', name: 'sim', style, skills, boosts, equipment, prayers: l.prayers ?? [], spell,
    buffs: {
      potions: l.potions ?? [], onSlayerTask: false, inWilderness: false, kandarinDiary: true, chargeSpell: false,
      markOfDarknessSpell: false, forinthrySurge: false, soulreaperStacks: 5, baAttackerLevel: 0, chinchompaDistance: 4,
      usingSunfireRunes: false, fragmentOfWind: false, fragmentOfWater: false, fragmentOfEarth: false, fragmentOfFire: false,
    },
  };
  const bonuses = calculateEquipmentBonusesFromGear(base, monster);
  return { ...base, ...bonuses } as Player;
}

export interface Reductions { elderMaul?: number; dwh?: number; tonalztic?: number; bgs?: number; arclight?: number; emberlight?: number; vulnerability?: boolean }

export function monsterFor(id: number, version: string, partySize: number, phase?: string, red?: Reductions): Monster {
  const m = getMonsters().find((x) => x.id === id && (x.version || '') === version) ?? getMonsters().find((x) => x.id === id)!;
  const base = createMonsterInputs(id);
  const defenceReductions = { ...base.defenceReductions } as any;
  for (const [k, v] of Object.entries(red ?? {})) if (k in defenceReductions && v != null) defenceReductions[k] = typeof v === 'boolean' ? v : Math.max(0, Math.floor(Number(v) || 0));
  // TFA bosses have well over 500 HP for most of a fight, so ruby bolt procs hit their cap; the calculator's stored HP for some phases is far lower
  const inputs = { ...base, partySize, phase, defenceReductions, monsterCurrentHp: Math.max(base.monsterCurrentHp || 0, 1000) } as any;
  return { ...(m as any), inputs } as Monster;
}

/** Hit distribution for one attack: [[damage, probability], ...], plus speed and max hit. */
export function attackProfile(l: Loadout, monsterId: number, version: string, partySize: number, phase?: string, red?: Reductions, spec?: boolean) {
  const monster = monsterFor(monsterId, version, partySize, phase, red);
  const player = buildPlayer(l, monster);
  let calc = new PlayerVsNPCCalc(player, monster, { loadoutName: 'sim', disableMonsterScaling: false } as any);
  let specCost: number | undefined;
  if (spec) {
    specCost = calc.getSpecCost();
    const sc = specCost ? calc.getSpecCalc() : null;
    if (!sc) throw new Error('No special attack for ' + (player.equipment.weapon?.name ?? 'no weapon'));
    calc = sc;
  }
  const dist = calc.getDistribution();
  const flat = new Map<number, number>();
  for (const h of dist.asHistogram()) if (h.value > 0) flat.set(Number(h.name), (flat.get(Number(h.name)) ?? 0) + h.value);
  return {
    hits: [...flat.entries()].sort((a, b) => a[0] - b[0]),
    speed: calc.getAttackSpeed(),
    maxHit: dist.getMax(),
    expected: dist.getExpectedDamage(),
    accuracy: calc.getHitChance(),
    dps: calc.getDps(),
    def: (calc as any).monster?.skills?.def,
    specCost,
    style: player.style.type,
    styleName: player.style.name,
  };
}

export { WEAPON_SPEC_COSTS as specCosts } from '@/lib/Equipment';
export const items = availableEquipment.map((e) => ({ id: e.id, name: e.name, version: e.version, slot: e.slot, speed: e.speed, category: e.category, twoHanded: e.isTwoHanded }));
export const potions = Object.entries(PotionMap).map(([k, v]) => ({ id: Number(k), name: v.name }));
export const prayers = Object.entries(PrayerMap).map(([k, v]: any) => ({ id: Number(k), name: v.name, combat: v.combatStyle }));
export const spellList = spells.map((s) => ({ name: s.name, spellbook: s.spellbook, max: s.max_hit }));
export const monsters = getMonsters().map((m) => ({ id: m.id, name: m.name, version: m.version, hp: m.skills.hp, def: m.skills.def, magic: m.skills.magic, defensive: m.defensive, attributes: m.attributes, size: m.size }));
export function stylesFor(itemId: number | null) {
  const w = itemId != null ? byId.get(itemId) : undefined;
  return getCombatStylesForCategory(w?.category || EquipmentCategory.NONE).map((s) => ({ name: s.name, type: s.type, stance: s.stance }));
}
