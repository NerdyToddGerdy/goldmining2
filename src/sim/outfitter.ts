import type { PanningSession } from './panningSession';
import { REPAIR_KIT } from './wear';

/**
 * The outfitter in town. Buying gear never unlocks where it can be used: a sluice only sets up
 * where the ground has a sluice site, and a pump only matters where the creek runs too thin to
 * feed one. Money buys the tool; the land decides the operation.
 */

export type GearId =
  | 'sluice'
  | 'bigJar'
  | 'classifier'
  | 'riffleMat'
  | 'legs'
  | 'pump'
  | 'magnet'
  | 'rocker'
  | 'highbanker'
  | 'drywasher'
  | 'washTub'
  | 'finishingPan'
  | 'riffledPan'
  | 'snuffer'
  | 'trommel'
  | 'spiralWheel';

/** The shop's shelves, in the order they're shown. */
export type Shelf = 'anywhere' | 'stretches' | 'sluice';

export const SHELF_TITLES: Readonly<Record<Shelf, string>> = {
  anywhere: 'Useful now, at the Home Creek too',
  stretches: 'For the stretches you find',
  sluice: 'To fit a hand sluice',
};

export interface GearItem {
  readonly id: GearId;
  readonly name: string;
  readonly price: number;
  /** What it does, in a sentence or two. */
  readonly description: string;
  /** Where it can be used, in a few words. */
  readonly where: string;
  readonly shelf: Shelf;
  /** Gear this fits onto, which has to be owned first. */
  readonly requires?: GearId;
}

/**
 * What the outfitter sells, shelf by shelf and cheapest first. The Home Creek takes only a shovel
 * and a pan, and it's the only ground a new player has, so what's useful there comes first.
 */
export const OUTFITTER: readonly GearItem[] = [
  {
    id: 'riffledPan',
    name: 'Riffled pan',
    price: 8,
    shelf: 'anywhere',
    where: 'Anywhere you pan',
    description: 'Grooves on one side catch the heavies, so you can tip it harder and wash faster. Flip to the smooth side to finish: packed grooves hide the fines.',
  },
  {
    id: 'bigJar',
    name: 'Big concentrate jar',
    price: 10,
    shelf: 'anywhere',
    where: 'In town and anywhere you pan',
    description: 'Holds three times as much black sand as your jar, so you stop to pan it down less often.',
  },
  {
    id: 'snuffer',
    name: 'Snuffer bottle',
    price: 4,
    shelf: 'stretches',
    where: 'In town and on stretches you find',
    description: 'At the reveal, touch it to the black-sand tail to draw up the fine gold. Work the tail thin first, or it misses specks.',
  },
  {
    id: 'magnet',
    name: 'Magnet in a sleeve',
    price: 6,
    shelf: 'stretches',
    where: 'In town and on stretches you find',
    description: 'Pulls magnetite out of your jar of black sand, so it holds more and pans down faster. Shake the clump back before you strip it, or fine gold goes too.',
  },
  {
    id: 'finishingPan',
    name: 'Finishing pan',
    price: 8,
    shelf: 'stretches',
    where: 'In town and on stretches you find',
    description: 'A small pan for panning down your jar. Tip it a little less than the steel pan and it keeps far more of the fine gold.',
  },
  {
    id: 'washTub',
    name: 'Wash tub',
    price: 8,
    shelf: 'stretches',
    where: 'Dry ground',
    description: 'Carries water to dry ground, so you can pan where there is no creek. Every pan muddies it, and muddy water hides colour.',
  },
  {
    id: 'classifier',
    name: 'Hand classifier',
    price: 15,
    shelf: 'stretches',
    where: 'On stretches you find',
    description: 'A screen over a bucket. Shake gravel through it: big rocks stay on top, and clean, even gravel goes to the pan or sluice.',
  },
  {
    id: 'rocker',
    name: 'Rocker box',
    price: 20,
    shelf: 'stretches',
    where: 'On stretches you find',
    description: 'Ladle water over the gravel and rock it on a steady beat. Quicker than panning, and it needs no sluice site. Rock too fast and gold goes out the end.',
  },
  {
    id: 'sluice',
    name: 'Hand sluice',
    price: 40,
    shelf: 'stretches',
    where: 'Creek bends and other sluice sites',
    description: 'A four-foot box with riffles and miner’s moss. Sets up where a creek has steady water and a drop: look for creek bends.',
  },
  {
    id: 'drywasher',
    name: 'Drywasher',
    price: 45,
    shelf: 'stretches',
    where: 'Dry washes',
    description: 'Pump the bellows: air lifts the light sand away and the gold settles in the drawer. Needs no water, so it’s the tool for a dry wash.',
  },
  {
    id: 'spiralWheel',
    name: 'Spiral wheel',
    price: 70,
    shelf: 'stretches',
    where: 'In town and on creek stretches you find',
    description: 'A tilted wheel that finishes your jar: black sand spills off the rim while gold rides to a cup in the centre. Set the tilt, spray and feed.',
  },
  {
    id: 'highbanker',
    name: 'Highbanker',
    price: 90,
    shelf: 'stretches',
    where: 'Creek bends, gravel bars and ravines',
    description: 'A sluice on a stand with a hopper, pump and small engine. Moves far more gravel than the hand sluice. Mind the throttle and heat, and keep it fuelled.',
  },
  {
    id: 'trommel',
    name: 'Trommel',
    price: 180,
    shelf: 'stretches',
    where: 'Gravel bars',
    description: 'A turning screen drum with a spray bar, for rocky, clayey gravel a highbanker would choke on. Too slow and clay carries gold out; too fast and it flings out the fines.',
  },
  {
    id: 'legs',
    name: 'Adjustable legs',
    price: 12,
    shelf: 'sluice',
    requires: 'sluice',
    where: 'With your hand sluice',
    description: 'Set the sluice’s slope yourself. Worth it where a site is too flat (gravel piles up) or too steep (gold shoots through).',
  },
  {
    id: 'riffleMat',
    name: 'Riffle insert and ribbed mat',
    price: 25,
    shelf: 'sluice',
    requires: 'sluice',
    where: 'With your hand sluice',
    description: 'Deeper riffles over a ribbed mat. Catches more fine gold and holds it when the water runs hard. You see the difference at cleanout.',
  },
  {
    id: 'pump',
    name: 'Recirculating pump',
    price: 60,
    shelf: 'sluice',
    requires: 'sluice',
    where: 'With your hand sluice',
    description: 'Feeds the sluice from a settling pool where the creek is too thin, for as long as its fuel lasts. It buys nothing at a strong creek.',
  },
];

/** Fuel for the pump or the highbanker's engine: one can fills a tank. */
export const FUEL_CAN = { name: 'Can of fuel', price: 2, carryLimit: 6 } as const;

export type BuyResult = 'bought' | 'alreadyOwned' | 'cantAfford' | 'needsBase';

export function buyGear(session: PanningSession, id: GearId): BuyResult {
  const item = OUTFITTER.find((g) => g.id === id);
  if (!item) throw new Error(`No gear ${id}`);
  if (session.owns(id)) return 'alreadyOwned';
  if (item.requires && !session.owns(item.requires)) return 'needsBase';
  if (session.cash < item.price) return 'cantAfford';
  session.cash = Math.round((session.cash - item.price) * 100) / 100;
  session.acquire(id);
  return 'bought';
}

export type FuelResult = 'bought' | 'noPump' | 'full' | 'cantAfford';

/** A repair kit, for any worn machine: the player's own or the crew's. */
export function buyRepairKit(session: PanningSession): 'bought' | 'full' | 'cantAfford' {
  if (session.repairKits >= REPAIR_KIT.carryLimit) return 'full';
  if (session.cash < REPAIR_KIT.price) return 'cantAfford';
  session.cash = Math.round((session.cash - REPAIR_KIT.price) * 100) / 100;
  session.repairKits += 1;
  return 'bought';
}

export function buyFuel(session: PanningSession): FuelResult {
  if (!session.owns('pump') && !session.owns('highbanker')) return 'noPump';
  if (session.fuelCans >= FUEL_CAN.carryLimit) return 'full';
  if (session.cash < FUEL_CAN.price) return 'cantAfford';
  session.cash = Math.round((session.cash - FUEL_CAN.price) * 100) / 100;
  session.fuelCans += 1;
  return 'bought';
}
