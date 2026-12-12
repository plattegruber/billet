import { cn } from "@/lib/cn";

export interface NumberTickerProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** The already-formatted value, e.g. "1,284" or "93.4%". Digits roll; other characters stay put. */
  value: string;
}

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * A mechanical counter. Each digit is a wheel that rolls to its new position,
 * so you can see *that* a number changed and roughly by how much.
 */
export function NumberTicker({ value, className, ...props }: NumberTickerProps) {
  const chars = value.split("");
  return (
    <span {...props} className={cn("num inline-flex whitespace-pre", className)}>
      <span className="sr-only">{value}</span>
      <span aria-hidden className="inline-flex">
        {chars.map((ch, i) => {
          // Key from the right so "99" → "100" keeps the low digits' wheels mounted.
          const key = chars.length - i;
          const digit = DIGITS.indexOf(ch);
          if (digit === -1) return <span key={key}>{ch}</span>;
          return (
            <span key={key} className="inline-block h-[1lh] overflow-hidden">
              <span
                className="flex flex-col transition-transform duration-500 ease-snap"
                style={{ transform: `translateY(-${digit}lh)` }}
              >
                {DIGITS.map((d) => (
                  <span key={d} className="h-[1lh]">{d}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
