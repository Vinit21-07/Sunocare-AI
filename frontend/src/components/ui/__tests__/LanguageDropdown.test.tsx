import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageDropdown } from "../LanguageDropdown";

const options = [
  { code: "en-IN", native: "English", english: "English", beta: false },
  { code: "ur-IN", native: "اردو", english: "Urdu", beta: true, rtl: true },
  { code: "ks-IN", native: "کٲشُر", english: "Kashmiri", beta: true, rtl: true },
  { code: "sd-IN", native: "سنڌي", english: "Sindhi", beta: true, rtl: true },
] as const;

afterEach(() => cleanup());

describe("LanguageDropdown", () => {
  it("opens one searchable panel and keeps RTL language rows left-to-right", async () => {
    render(<LanguageDropdown options={options} value="en-IN" onChange={vi.fn()} label="Choose language" searchPlaceholder="Search language" betaLabel="Beta" />);
    fireEvent.click(screen.getByRole("button", { name: "Choose language" }));
    const listbox = await screen.findByRole("listbox", { name: "Choose language" });
    const urdu = within(listbox).getByRole("option", { name: /اردو.*Urdu.*Beta/ });
    expect(urdu).toHaveAttribute("dir", "ltr");
    expect(within(urdu).getByText("اردو").tagName.toLowerCase()).toBe("bdi");
    expect(within(listbox).getAllByRole("option")).toHaveLength(4);
    fireEvent.change(screen.getByRole("combobox", { name: "Search language" }), { target: { value: "kashmiri" } });
    expect(within(listbox).getAllByRole("option")).toHaveLength(1);
    expect(within(listbox).getByRole("option", { name: /Kashmiri/ })).toBeInTheDocument();
  });

  it("supports arrow movement, Enter selection, and Escape dismissal", async () => {
    const onChange = vi.fn();
    render(<LanguageDropdown options={options} value="en-IN" onChange={onChange} label="Choose language" searchPlaceholder="Search language" />);
    const triggers = screen.getAllByRole("button", { name: "Choose language" });
    const trigger = triggers[triggers.length - 1];
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(await screen.findByRole("listbox", { name: "Choose language" })).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Search language" }), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Search language" }), { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("ur-IN");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    const closedTrigger = screen.getAllByRole("button", { name: "Choose language" })[0];
    fireEvent.click(closedTrigger);
    expect(screen.getByRole("listbox", { name: "Choose language" })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Search language" }), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  });
});
