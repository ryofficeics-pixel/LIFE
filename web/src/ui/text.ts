import { type Command, type SimEvent, type Species, TERRAIN } from '../sim/protocol';

const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
const SINGULAR: Record<Species, string> = { rabbit: 'rabbit', deer: 'deer', wolf: 'wolf' };
export const PLURAL: Record<Species, string> = { rabbit: 'Rabbits', deer: 'Deer', wolf: 'Wolves' };

const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
export const count = (n: number) => whole.format(n);

export const seasonName = (day: number) => SEASONS[Math.floor((day % 360) / 90)]!;

export const ageText = (days: number) =>
  days < 360 ? `${days} ${days === 1 ? 'day' : 'days'}` : `${(days / 360).toFixed(1)} years`;

export const signed = (n: number) => `${n < 0 ? '−' : n > 0 ? '+' : ''}${Math.abs(n)}`;

/** Cells within a brush radius on a hex grid. */
export const brushCells = (radius: number) => 1 + 3 * radius * (radius + 1);

export const animals = (n: number, species: Species) =>
  `${count(n)} ${n === 1 ? SINGULAR[species] : PLURAL[species].toLowerCase()}`;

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
  }
}

export function describeEvent(event: SimEvent): string {
  switch (event.type) {
    case 'season':
      return `${event.season[0]!.toUpperCase()}${event.season.slice(1)} begins.`;
    case 'extinction':
      return `The last ${SINGULAR[event.species]} died.`;
    case 'surge':
      return `${PLURAL[event.species]} rose from ${count(event.from)} to ${count(event.to)} in 30 days.`;
    case 'crash':
      return `${PLURAL[event.species]} fell from ${count(event.from)} to ${count(event.to)} in 30 days.`;
    case 'drought':
      return `Drought: soil water averages ${count(event.water)} mm.`;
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
      return 'swings';
    case 'drought':
      return 'droughts';
    case 'intervention':
      return 'you';
  }
}
