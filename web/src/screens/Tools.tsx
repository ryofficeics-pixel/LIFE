import { type ReactNode, useId, useState } from 'react';
import { TERRAIN_SWATCH } from '../render/palette';
import { type Disaster, DISASTERS, SPECIES, type Species, TERRAIN } from '../sim/protocol';
import { Choice } from '../ui/choice';
import { HexMark, SpeciesMark } from '../ui/marks';
import { brushCells, DISASTER_NAMES, PLURAL, signed } from '../ui/text';

export function Panel(props: { title: string; onClose: () => void; children: ReactNode }) {
  const label = useId();
  return (
    <section className="panel" aria-labelledby={label}>
      <header>
        <h2 id={label}>{props.title}</h2>
        <button type="button" onClick={props.onClose}>
          Close
        </button>
      </header>
      {props.children}
    </section>
  );
}

interface AddProps {
  species: Species;
  amount: number;
  setSpecies: (species: Species) => void;
  setAmount: (amount: number) => void;
  onClose: () => void;
}

export function AddPanel({ species, amount, setSpecies, setAmount, onClose }: AddProps) {
  return (
    <Panel title="Add animals" onClose={onClose}>
      <Choice
        legend="Species"
        options={SPECIES.map((value) => ({
          value,
          label: (
            <>
              <SpeciesMark species={value} /> {PLURAL[value]}
            </>
          ),
        }))}
        value={species}
        onChange={setSpecies}
      />
      <Choice
        legend="How many"
        options={[1, 10, 50, 200].map((value) => ({ value, label: value }))}
        value={amount}
        onChange={setAmount}
      />
      <p className="hint">Tap a place where they can live. They arrive as adults.</p>
    </Panel>
  );
}

interface PaintProps {
  terrain: number;
  radius: number;
  setTerrain: (terrain: number) => void;
  setRadius: (radius: number) => void;
  onClose: () => void;
}

export function PaintPanel({ terrain, radius, setTerrain, setRadius, onClose }: PaintProps) {
  return (
    <Panel title="Paint terrain" onClose={onClose}>
      <Choice
        legend="Terrain"
        // Towns and ports are built by settlements.
        options={TERRAIN.slice(0, 10).map((label, value) => ({
          value,
          label: (
            <>
              <HexMark colour={TERRAIN_SWATCH[value]!} /> {label}
            </>
          ),
        }))}
        value={terrain}
        onChange={setTerrain}
      />
      <Choice
        legend="Cells at once"
        options={[0, 1, 2, 3].map((value) => ({ value, label: brushCells(value) }))}
        value={radius}
        onChange={setRadius}
      />
      <p className="hint">Tap the map. Animals that cannot live on the new ground move to the nearest place they can.</p>
    </Panel>
  );
}

interface DisasterProps {
  disaster: Disaster;
  setDisaster: (disaster: Disaster) => void;
  onClose: () => void;
}

export function DisasterPanel({ disaster, setDisaster, onClose }: DisasterProps) {
  return (
    <Panel title="Disaster" onClose={onClose}>
      <Choice
        legend="Kind"
        options={DISASTERS.map((value) => ({ value, label: DISASTER_NAMES[value] }))}
        value={disaster}
        onChange={setDisaster}
      />
      <p className="hint">
        Tap where it starts. Drought, hard winter and ashfall cover the whole island.
      </p>
    </Panel>
  );
}

export function SettlePanel({ onClose }: { onClose: () => void }) {
  return (
    <Panel title="Settlement" onClose={onClose}>
      <p className="hint">
        Tap open land to found a camp. It farms, plants, builds and may grow into a port town. The
        island holds 4 at most.
      </p>
    </Panel>
  );
}

interface ClimateProps {
  tempOffset: number;
  rainMult: number;
  onApply: (tempOffset: number, rainMult: number) => void;
  onClose: () => void;
}

export function ClimatePanel({ tempOffset, rainMult, onApply, onClose }: ClimateProps) {
  const [temperature, setTemperature] = useState(tempOffset);
  const [rain, setRain] = useState(Math.round(rainMult * 100));
  return (
    <Panel title="Climate" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onApply(temperature, rain / 100);
        }}
      >
        <Slider
          label="Temperature"
          value={temperature}
          text={`${signed(temperature)} °C`}
          min={-10}
          max={10}
          step={1}
          onChange={setTemperature}
        />
        <Slider
          label="Rain"
          value={rain}
          text={`${rain}%`}
          min={0}
          max={200}
          step={10}
          onChange={setRain}
        />
        <button type="submit" className="primary">
          Apply
        </button>
      </form>
    </Panel>
  );
}

interface SliderProps {
  label: string;
  value: number;
  text: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export function Slider({ label, value, text, min, max, step, onChange }: SliderProps) {
  const id = useId();
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{text}</output>
      <input
        id={id}
        type="range"
        aria-valuetext={text}
        {...{ min, max, step, value }}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </div>
  );
}
