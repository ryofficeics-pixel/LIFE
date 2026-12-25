import { useState } from 'react';
import { useSession, useSim } from '../app/instance';
import { Choice } from '../ui/choice';
import { count, describeEvent, EVENT_GROUPS, type EventGroup, eventGroup, seasonName } from '../ui/text';

const PAGE = 100;

export function Events() {
  const events = useSim((s) => s.events);
  const open = useSession((s) => s.open);
  const [group, setGroup] = useState<EventGroup>('all');
  const [shown, setShown] = useState(PAGE);
  const matching = events.filter(({ event }) => group === 'all' || eventGroup(event) === group);
  const newest = matching.toReversed().slice(0, shown);
  return (
    <div className="page">
      <h1>Events</h1>
      {!open || events.length === 0 ? (
        <p>{open ? 'No events yet. Press Play on the World screen.' : 'No world is open.'}</p>
      ) : (
        <>
          <Choice
            legend="Show"
            quiet
            options={Object.entries(EVENT_GROUPS).map(([value, label]) => ({
              value: value as EventGroup,
              label,
            }))}
            value={group}
            onChange={(next) => {
              setGroup(next);
              setShown(PAGE);
            }}
          />
          {newest.length === 0 && <p>None so far.</p>}
          <ol className="events" reversed>
            {newest.map((row, i) => (
              <li key={matching.length - i} data-group={eventGroup(row.event)}>
                <span>
                  Day {count(row.day)}, {seasonName(row.day).toLowerCase()}
                </span>
                {describeEvent(row.event)}
              </li>
            ))}
          </ol>
          {matching.length > shown && (
            <button type="button" onClick={() => setShown(shown + PAGE)}>
              Show older events
            </button>
          )}
        </>
      )}
    </div>
  );
}
