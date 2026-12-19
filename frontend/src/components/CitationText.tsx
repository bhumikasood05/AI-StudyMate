import type { ReactNode } from "react";

/** Converts inline citation markers like [1] or [1, 2] into clickable pills. */
export function renderWithCitations(
  text: string,
  sourceCount: number,
  onCiteClick: (index: number) => void,
): ReactNode[] {
  const parts = text.split(/(\[\d+(?:\s*,\s*\d+)*\])/g);
  return parts.map((part, i) => {
    const match = part.match(/^\[(\d+(?:\s*,\s*\d+)*)\]$/);
    if (!match) return <span key={i}>{part}</span>;
    const nums = match[1].split(",").map((n) => Number(n.trim()));
    return (
      <span key={i} className="inline-flex items-center gap-0.5 align-baseline">
        {nums.map((n, j) => {
          const valid = n >= 1 && n <= sourceCount;
          if (!valid) return <span key={j}>[{n}]</span>;
          return (
            <button
              key={j}
              type="button"
              onClick={() => onCiteClick(n - 1)}
              className="mx-0.5 inline-flex h-[19px] min-w-[19px] cursor-pointer items-center justify-center rounded-md bg-brand-100 px-1 text-[11px] font-bold text-brand-700 transition hover:bg-brand-600 hover:text-white dark:bg-brand-500/25 dark:text-brand-200 dark:hover:bg-brand-500 dark:hover:text-white"
              title={`View source ${n}`}
            >
              {n}
            </button>
          );
        })}
      </span>
    );
  });
}
