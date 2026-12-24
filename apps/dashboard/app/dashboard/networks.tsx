import type { ProjectNetwork } from "@3rike-connect/contracts";

export function Networks({
  value,
  onChange,
  disabled,
}: {
  value: ProjectNetwork[];
  onChange: (value: ProjectNetwork[]) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="field" disabled={disabled}>
      <legend className="label mb-2">Stellar network</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {(["testnet", "mainnet"] as const).map((network) => (
          <label key={network} className="flex cursor-pointer items-center gap-2.5 capitalize">
            <input
              type="checkbox"
              className="tick"
              checked={value.includes(network)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...value, network]
                    : value.filter((other) => other !== network),
                )
              }
            />
            {network}
          </label>
        ))}
      </div>
      {!value.length && <p className="hint">Pick at least one.</p>}
    </fieldset>
  );
}
