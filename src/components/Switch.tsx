export function Switch({
  checked,
  onChange,
  label,
  hideLabel = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hideLabel?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="switch"
      onClick={() => onChange(!checked)}
    >
      <span className={hideLabel ? "visually-hidden" : "switch-label"}>{label}</span>
      <span className="switch-track" aria-hidden="true" />
    </button>
  );
}
