import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Input, Modal, Tabs, ToastProvider, useToast } from "../index";

afterEach(() => {
  cleanup();
});

describe("Design System UI Components", () => {
  it("Button shows spinner and is disabled when loading", () => {
    render(<Button loading>Save Report</Button>);

    const button = screen.getByRole("button", { name: /save report/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status", { name: /loading/i })).toBeInTheDocument();
  });

  it("Input shows error text and sets aria-invalid", () => {
    render(<Input label="Phone Number" error="Phone number is required" />);

    const input = screen.getByLabelText(/phone number/i);
    expect(input).toHaveAttribute("aria-invalid", "true");

    const errorMessage = screen.getByRole("alert");
    expect(errorMessage).toHaveTextContent("Phone number is required");
    expect(input).toHaveAttribute("aria-describedby", errorMessage.id);
  });

  it("Modal closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Confirm Report">
        <p>Body content</p>
      </Modal>
    );

    expect(screen.getByRole("dialog", { name: /confirm report/i })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Tabs change with arrow keys", () => {
    render(
      <Tabs
        items={[
          { id: "first", label: "Original", content: <p>Original panel</p> },
          { id: "second", label: "Translation", content: <p>Translation panel</p> },
        ]}
      />
    );

    const firstTab = screen.getByRole("tab", { name: "Original" });
    const secondTab = screen.getByRole("tab", { name: "Translation" });

    expect(firstTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Original panel")).toBeInTheDocument();

    firstTab.focus();
    fireEvent.keyDown(firstTab, { key: "ArrowRight" });

    expect(secondTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Translation panel")).toBeInTheDocument();

    fireEvent.keyDown(secondTab, { key: "ArrowLeft" });
    expect(firstTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Original panel")).toBeInTheDocument();
  });

  it("Toast appears and is announced", () => {
    function ToastTrigger() {
      const { toast } = useToast();
      return (
        <Button
          onClick={() =>
            toast({
              title: "Summary saved",
              description: "Confirmed by patient.",
              variant: "success",
            })
          }
        >
          Trigger Toast
        </Button>
      );
    }

    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Trigger Toast" }));

    const toastRegion = screen.getByText("Summary saved").closest("[aria-live]");
    expect(toastRegion).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Confirmed by patient.")).toBeInTheDocument();
  });
});
