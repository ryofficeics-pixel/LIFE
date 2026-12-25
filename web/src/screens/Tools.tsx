import { type ReactNode, useId, useState } from 'react';
import { TERRAIN_SWATCH } from '../render/palette';
import { SPECIES, type Species, TERRAIN } from '../sim/protocol';
import { Choice } from '../ui/choice';
import { HexMark, SpeciesMark } from '../ui/marks';
import { brushCells, PLURAL, signed } from '../ui/text';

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
      <p className="hint">Tap a land cell. They arrive as adults.</p>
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
        options={TERRAIN.map((label, value) => ({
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
      <p className="hint">Tap the map. Animals on new water or rock move to the nearest land.</p>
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
