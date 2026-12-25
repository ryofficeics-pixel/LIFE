import {
  type Command,
  type Disaster,
  type SimEvent,
  type Species,
  type Stage,
  TERRAIN,
} from '../sim/protocol';

const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
/** One and many, lower case. */
const NAMES: Record<Species, readonly [string, string]> = {
  rabbit: ['rabbit', 'rabbits'],
  deer: ['deer', 'deer'],
  wolf: ['wolf', 'wolves'],
  vole: ['vole', 'voles'],
  beaver: ['beaver', 'beavers'],
  boar: ['wild boar', 'wild boar'],
  fox: ['fox', 'foxes'],
  lynx: ['lynx', 'lynx'],
  bear: ['bear', 'bears'],
  otter: ['otter', 'otters'],
  seal: ['seal', 'seals'],
  mallard: ['mallard', 'mallards'],
  heron: ['heron', 'herons'],
  stork: ['stork', 'storks'],
  owl: ['owl', 'owls'],
  eagle: ['eagle', 'eagles'],
  gull: ['gull', 'gulls'],
  frog: ['frog', 'frogs'],
  pike: ['pike', 'pike'],
  carp: ['carp', 'carp'],
  herring: ['herring', 'herring'],
};
const capital = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}`;
export const PLURAL = Object.fromEntries(
  Object.entries(NAMES).map(([species, [, many]]) => [species, capital(many)]),
) as Record<Species, string>;

export const DISASTER_NAMES: Record<Disaster, string> = {
  wildfire: 'Wildfire',
  flood: 'Flood',
  drought: 'Drought',
  hardWinter: 'Hard winter',
  storm: 'Storm',
  epidemic: 'Epidemic',
  earthquake: 'Earthquake',
  ashfall: 'Ashfall',
  locusts: 'Locusts',
  spill: 'Spill',
};

export const STAGE_NAMES: Record<Stage, string> = {
  camp: 'camp',
  village: 'village',
  town: 'town',
  portTown: 'port town',
};

const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
export const count = (n: number) => whole.format(n);

export const seasonName = (day: number) => SEASONS[Math.floor((day % 360) / 90)]!;

export const ageText = (days: number) =>
  days < 360 ? `${days} ${days === 1 ? 'day' : 'days'}` : `${(days / 360).toFixed(1)} years`;

export const signed = (n: number) => `${n < 0 ? '−' : n > 0 ? '+' : ''}${Math.abs(n)}`;

/** Cells within a brush radius on a hex grid. */
export const brushCells = (radius: number) => 1 + 3 * radius * (radius + 1);

export const animals = (n: number, species: Species) =>
  `${count(n)} ${NAMES[species][n === 1 ? 0 : 1]}`;

function describeCommand(command: Command): string {
  switch (command.type) {
    case 'spawn':
      return `You added ${animals(command.count, command.species)}.`;
    case 'paint': {
      const cells = brushCells(command.radius);
      const name = TERRAIN[command.terrain]?.toLowerCase() ?? 'terrain';
      return `You painted ${name} on ${cells === 1 ? '1 cell' : `up to ${cells} cells`}.`;
    }
    case 'climate':
      return `You set temperature to ${signed(command.tempOffset)} °C and rain to ${Math.round(command.rainMult * 100)}%.`;
    case 'disaster': {
      const name = DISASTER_NAMES[command.kind].toLowerCase();
      const article = /^[aeiou]/.test(name) ? 'an ' : command.kind === 'locusts' ? '' : 'a ';
      return `You set off ${article}${name}.`;
    }
    case 'settle':
      return 'You founded a camp.';
  }
}

export function describeEvent(event: SimEvent): string {
  switch (event.type) {
    case 'season':
      return `${event.season[0]!.toUpperCase()}${event.season.slice(1)} begins.`;
    case 'extinction':
      return `The last ${NAMES[event.species][0]} died.`;
    case 'surge':
      return `${PLURAL[event.species]} rose from ${count(event.from)} to ${count(event.to)} in 30 days.`;
    case 'crash':
      return `${PLURAL[event.species]} fell from ${count(event.from)} to ${count(event.to)} in 30 days.`;
    case 'drought':
      return `Drought: soil water averages ${count(event.water)} mm.`;
    case 'disaster':
      return `${DISASTER_NAMES[event.disaster]} struck.`;
    case 'disasterOver':
      return `${DISASTER_NAMES[event.disaster]} ended.`;
    case 'arrived':
      return `${PLURAL[event.species]} arrived from outside the island.`;
    case 'founded':
      return 'Settlers founded a new camp.';
    case 'advanced':
      return `A settlement grew into a ${STAGE_NAMES[event.stage]}.`;
    case 'abandoned':
      return 'A settlement was abandoned.';
    case 'intervention':
      return describeCommand(event.command);
  }
}

export const EVENT_GROUPS = {
  all: 'All',
  you: 'Your changes',
  swings: 'Population swings',
  extinctions: 'Extinctions',
  droughts: 'Droughts',
  disasters: 'Disasters',
  people: 'Settlements',
  seasons: 'Seasons',
} as const;
export type EventGroup = keyof typeof EVENT_GROUPS;

export function eventGroup(event: SimEvent): EventGroup {
  switch (event.type) {
    case 'season':
      return 'seasons';
    case 'extinction':
      return 'extinctions';
    case 'surge':
    case 'crash':
    case 'arrived':
      return 'swings';
    case 'disaster':
    case 'disasterOver':
      return 'disasters';
    case 'founded':
    case 'advanced':
    case 'abandoned':
      return 'people';
    case 'drought':
      return 'droughts';
    case 'intervention':
      return 'you';
  }
}
