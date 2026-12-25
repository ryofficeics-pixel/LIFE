import { type ReactNode, useId } from 'react';

interface ChoiceProps<T extends string | number> {
  legend: string;
  /** Keeps the legend for screen readers only. */
  quiet?: boolean;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
}

/** One of a few options, as native radio buttons drawn side by side. */
export function Choice<T extends string | number>(props: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend className={props.quiet ? 'hidden' : undefined}>{props.legend}</legend>
      <div>
        {props.options.map(({ value, label }) => (
          <label key={value}>
            <input
              type="radio"
              name={name}
              checked={value === props.value}
              onChange={() => props.onChange(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
