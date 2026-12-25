import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export interface LanguageDropdownOption {
  code: string;
  native: string;
  english: string;
  beta: boolean;
  rtl?: boolean;
}

export function LanguageDropdown({
  options,
  value,
  onChange,
  label,
  searchPlaceholder,
  betaLabel = "Beta",
  noResults = "No matching language found.",
  className = "",
}: {
  options: readonly LanguageDropdownOption[];
  value: string;
  onChange: (language: string) => void;
  label: string;
  searchPlaceholder: string;
  betaLabel?: string;
  noResults?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [openedByKeyboard, setOpenedByKeyboard] = useState(false);
  const wasOpenRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const selected = options.find((option) => option.code === value) ?? options[0];
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return options;
    return options.filter((option) => `${option.native} ${option.english} ${option.code}`.toLocaleLowerCase().includes(normalized));
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
        setOpenedByKeyboard(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    wasOpenRef.current = true;
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, openedByKeyboard]);

  const choose = (option: LanguageDropdownOption) => {
    onChange(option.code);
    setOpen(false);
    setOpenedByKeyboard(false);
    setQuery("");
  };

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setActiveIndex(Math.max(0, options.findIndex((option) => option.code === value)));
      setOpenedByKeyboard(true);
      setOpen(true);
      window.setTimeout(() => searchRef.current?.focus(), 0);
    }
  };

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setOpenedByKeyboard(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, filtered.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && filtered[activeIndex]) {
      event.preventDefault();
      choose(filtered[activeIndex]);
    }
  };

  return (
    <div ref={rootRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setQuery("");
          setOpenedByKeyboard(false);
          setOpen((current) => {
            const next = !current;
            if (next) window.setTimeout(() => searchRef.current?.focus(), 0);
            return next;
          });
        }}
        onKeyDown={onTriggerKeyDown}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-current/30 bg-white px-3 text-left text-ink-900 shadow-sm hover:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
      >
        <span className="grid min-w-0 flex-1 grid-cols-[minmax(5.5rem,1fr)_minmax(5rem,1fr)_auto] items-center gap-2 text-sm">
          <bdi dir="auto" className="truncate">{selected?.native}</bdi>
          <span className="truncate text-ink-600">{selected?.english}</span>
          {selected?.beta ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-center text-xs font-semibold text-amber-900">{betaLabel}</span> : <span />}
        </span>
        <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 right-0 z-50 mt-2 max-h-[min(360px,65vh)] overflow-hidden rounded-xl border border-slate-300 bg-white text-left text-ink-900 shadow-xl">
          <div className="border-b border-slate-200 p-2">
            <input
              ref={searchRef}
              type="search"
              role="combobox"
              aria-label={searchPlaceholder}
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={filtered[activeIndex] ? `${listId}-option-${filtered[activeIndex].code}` : undefined}
              placeholder={searchPlaceholder}
              value={query}
              onChange={(event) => { const next = event.target.value; setQuery(next); const matchIndex = options.findIndex((option) => option.code === value); setActiveIndex(next ? 0 : Math.max(matchIndex, 0)); }}
              onKeyDown={onSearchKeyDown}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-left text-sm"
            />
          </div>
          <div id={listId} role="listbox" aria-label={label} className="max-h-[min(300px,55vh)] overflow-y-auto overscroll-contain">
            {filtered.length ? filtered.map((option, index) => (
              <button
                type="button"
                role="option"
                aria-selected={option.code === value}
                id={`${listId}-option-${option.code}`}
                key={option.code}
                dir="ltr"
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(option)}
                className={`grid min-h-12 w-full grid-cols-[minmax(5.5rem,1fr)_minmax(5rem,1fr)_auto] items-center gap-2 border-b border-slate-200 px-3 text-left text-sm last:border-b-0 hover:bg-sky-50 focus-visible:bg-sky-50 focus-visible:outline-none ${index === activeIndex ? "bg-sky-50" : "bg-white"}`}
              >
                <bdi dir="auto" className="truncate">{option.native}</bdi>
                <span className="truncate text-ink-700">{option.english}</span>
                {option.beta ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-center text-xs font-semibold text-amber-900">{betaLabel}</span> : <span />}
              </button>
            )) : <p className="px-3 py-4 text-sm text-ink-600">{noResults}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
