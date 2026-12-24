import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrescriptionPad } from "./PrescriptionPad";

describe("PrescriptionPad", () => {
  afterEach(() => vi.restoreAllMocks());

  it("supports pointer drawing and exports a PNG blob", async () => {
    const drawingContext = {
      setTransform: vi.fn(), clearRect: vi.fn(), fillRect: vi.fn(), beginPath: vi.fn(),
      moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(drawingContext as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(new Blob(["png"], { type: "image/png" })));
    Object.defineProperty(HTMLCanvasElement.prototype, "clientWidth", { configurable: true, get: () => 400 });
    Object.defineProperty(HTMLCanvasElement.prototype, "clientHeight", { configurable: true, get: () => 320 });
    vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, top: 0, left: 0, right: 400, bottom: 320, width: 400, height: 320, toJSON: () => ({}),
    } as DOMRect);
    const onExport = vi.fn();

    const { container } = render(<PrescriptionPad onExport={onExport} />);
    const canvas = container.querySelector("canvas");
    expect(canvas).not.toBeNull();
    if (!canvas) throw new Error("Prescription canvas missing");
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 30, clientY: 20 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 30, clientY: 20 });
    fireEvent.click(screen.getByRole("button", { name: /use drawing/i }));

    expect(onExport).toHaveBeenCalledWith(expect.objectContaining({ type: "image/png" }));
  });
});