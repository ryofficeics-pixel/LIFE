import { expect, test } from 'vitest';
import type { SimEvent } from '../sim/protocol';
import { ageText, describeEvent, eventGroup, seasonName } from './text';

test('every event reads as a sentence', () => {
  const cases: [SimEvent, string][] = [
    [{ type: 'season', season: 'autumn' }, 'Autumn begins.'],
    [{ type: 'extinction', species: 'wolf' }, 'The last wolf died.'],
    [{ type: 'surge', species: 'rabbit', from: 1000, to: 1600 }, 'Rabbits rose from 1,000 to 1,600 in 30 days.'],
    [{ type: 'crash', species: 'deer', from: 300, to: 120 }, 'Deer fell from 300 to 120 in 30 days.'],
    [{ type: 'drought', water: 18.4 }, 'Drought: soil water averages 18 mm.'],
    [
      { type: 'intervention', command: { type: 'spawn', species: 'wolf', count: 1, cell: 5 } },
      'You added 1 wolf.',
    ],
    [
      { type: 'intervention', command: { type: 'spawn', species: 'deer', count: 10, cell: 5 } },
      'You added 10 deer.',
    ],
    [
      { type: 'intervention', command: { type: 'paint', cell: 1, radius: 2, terrain: 5 } },
      'You painted mountain on up to 19 cells.',
    ],
    [
      { type: 'intervention', command: { type: 'climate', tempOffset: -2, rainMult: 0.5 } },
      'You set temperature to −2 °C and rain to 50%.',
    ],
  ];
  cases.push(
    [{ type: 'disaster', disaster: 'hardWinter' }, 'Hard winter struck.'],
    [{ type: 'disasterOver', disaster: 'wildfire' }, 'Wildfire ended.'],
    [{ type: 'arrived', species: 'otter' }, 'Otters arrived from outside the island.'],
    [{ type: 'advanced', stage: 'portTown' }, 'A settlement grew into a port town.'],
    [{ type: 'intervention', command: { type: 'disaster', kind: 'spill', cell: 1 } }, 'You set off a spill.'],
    [{ type: 'intervention', command: { type: 'settle', cell: 1 } }, 'You founded a camp.'],
    [{ type: 'extinction', species: 'herring' }, 'The last herring died.'],
  );
  for (const [event, text] of cases) expect(describeEvent(event)).toBe(text);
  expect(eventGroup(cases[2]![0])).toBe('swings');
});

test('days read as seasons and ages', () => {
  expect([0, 90, 180, 270, 360].map(seasonName)).toEqual([
    'Spring', 'Summer', 'Autumn', 'Winter', 'Spring',
  ]);
  expect(ageText(1)).toBe('1 day');
  expect(ageText(359)).toBe('359 days');
  expect(ageText(750)).toBe('2.1 years');
});
