import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "../../../lib/api";
import { TranslationPanel } from "../TranslationPanel";

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("TranslationPanel", () => {
  it("shows AI not configured alert and disables Translate when not configured", () => {
    render(<TranslationPanel translationConfigured={false} />);

    expect(screen.getByText(/ai not configured/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^translate$/i })).toBeDisabled();
  });

  it("renders side-by-side original and translation, AI disclaimer badge, and amber warnings", async () => {
    vi.spyOn(api, "translateText").mockResolvedValue({
      original_text: "मला ३ दिवसांपासून ताप आहे.",
      translated_text: "I have had a fever.",
      provider: "sarvam",
      model: "sarvam-translate:v1",
      ai_generated: true,
      warnings: ["numbers_may_have_changed"],
    });

    render(<TranslationPanel translationConfigured={true} />);

    const textarea = screen.getByLabelText(/original text/i);
    fireEvent.change(textarea, { target: { value: "मला ३ दिवसांपासून ताप आहे." } });
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));

    expect(
      await screen.findByText(/AI-generated translation\. May contain errors\./i)
    ).toBeInTheDocument();
    expect(screen.getByText("I have had a fever.")).toBeInTheDocument();
    expect(screen.getByText(/some numbers or dosages in the source text/i)).toBeInTheDocument();
  });

  it("shows error state and allows retry on failure", async () => {
    const spy = vi
      .spyOn(api, "translateText")
      .mockRejectedValueOnce(new api.ApiError(504, "Translation timed out."))
      .mockResolvedValueOnce({
        original_text: "Hello",
        translated_text: "नमस्कार",
        provider: "sarvam",
        model: "sarvam-translate:v1",
        ai_generated: true,
        warnings: [],
      });

    render(<TranslationPanel translationConfigured={true} initialText="Hello" />);
    fireEvent.click(screen.getByRole("button", { name: /^translate$/i }));

    expect(await screen.findByText("Translation timed out.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^retry$/i }));

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("नमस्कार")).toBeInTheDocument();
  });
});
