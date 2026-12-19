import type { Doc } from "../api";
import { inputClass } from "./ui";

export default function DocumentSelect({
  docs,
  value,
  onChange,
  allLabel = "All documents",
}: {
  docs: Doc[];
  value: number | undefined;
  onChange: (id: number | undefined) => void;
  allLabel?: string;
}) {
  return (
    <select
      className={inputClass}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}
      aria-label="Choose document"
    >
      <option value="">{allLabel}</option>
      {docs.map((d) => (
        <option key={d.id} value={d.id}>
          {d.filename}
        </option>
      ))}
    </select>
  );
}
