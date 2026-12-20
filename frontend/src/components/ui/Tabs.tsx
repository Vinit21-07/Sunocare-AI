import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";
import clsx from "clsx";

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  defaultTabId?: string;
  activeTabId?: string;
  onChange?: (tabId: string) => void;
  className?: string;
  ariaLabel?: string;
}

export function Tabs({
  items,
  defaultTabId,
  activeTabId,
  onChange,
  className,
  ariaLabel = "Tabs",
}: TabsProps) {
  const baseId = useId();
  const firstEnabled = items.find((item) => !item.disabled)?.id ?? items[0]?.id ?? "";
  const [internalId, setInternalId] = useState(defaultTabId ?? firstEnabled);
  const currentId = activeTabId ?? internalId;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectTab = (id: string) => {
    if (activeTabId === undefined) {
      setInternalId(id);
    }
    onChange?.(id);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabledIndices = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx !== -1);
    if (enabledIndices.length === 0) return;

    const currentEnabledPos = enabledIndices.indexOf(index);
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = enabledIndices[(currentEnabledPos + 1) % enabledIndices.length];
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        enabledIndices[
          (currentEnabledPos - 1 + enabledIndices.length) % enabledIndices.length
        ];
    } else if (event.key === "Home") {
      nextIndex = enabledIndices[0];
    } else if (event.key === "End") {
      nextIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetItem = items[nextIndex];
      selectTab(targetItem.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  const activeItem = items.find((item) => item.id === currentId) ?? items[0];

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex flex-wrap gap-1 border-b border-ink-200"
      >
        {items.map((item, index) => {
          const isSelected = item.id === activeItem?.id;
          const tabId = `${baseId}-tab-${item.id}`;
          const panelId = `${baseId}-panel-${item.id}`;

          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={panelId}
              tabIndex={isSelected ? 0 : -1}
              disabled={item.disabled}
              onClick={() => selectTab(item.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={clsx(
                "min-h-[44px] border-b-2 px-4 py-2 text-small font-medium transition-colors duration-150 cursor-pointer",
                "disabled:cursor-not-allowed disabled:opacity-45",
                isSelected
                  ? "border-brand-600 text-brand-700"
                  : "border-transparent text-ink-600 hover:border-ink-300 hover:text-ink-900"
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {activeItem && (
        <div
          id={`${baseId}-panel-${activeItem.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          tabIndex={0}
          className="pt-4"
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
