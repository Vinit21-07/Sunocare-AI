import { useEffect, useRef, useState } from "react";
import { Eraser, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "../../components/ui";

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  color: string;
  width: number;
  eraser: boolean;
}

const PEN_COLORS = ["#111827", "#2563eb", "#dc2626"];

function drawStrokes(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    context.globalCompositeOperation = stroke.eraser ? "destination-out" : "source-over";
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (const point of stroke.points.slice(1)) context.lineTo(point.x, point.y);
    context.stroke();
  }
  context.globalCompositeOperation = "source-over";
}

export function PrescriptionPad({ onExport }: { onExport: (image: Blob) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [color, setColor] = useState(PEN_COLORS[0]);
  const [eraser, setEraser] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) drawStrokes(canvas, strokes);
  }, [strokes]);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };

  const beginStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const next: Stroke = { points: [getPoint(event)], color, width: eraser ? 22 : 3, eraser };
    activeStrokeRef.current = next;
    setStrokes((current) => [...current, next]);
  };

  const continueStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const active = activeStrokeRef.current;
    if (!active) return;
    event.preventDefault();
    active.points.push(getPoint(event));
    setStrokes((current) => [...current.slice(0, -1), { ...active, points: [...active.points] }]);
  };

  const endStroke = () => { activeStrokeRef.current = null; };

  const exportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0) return;
    canvas.toBlob((blob) => {
      if (blob) onExport(blob);
    }, "image/png");
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {PEN_COLORS.map((penColor) => (
          <button key={penColor} type="button" aria-label={`Pen color ${penColor}`} aria-pressed={!eraser && color === penColor}
            onClick={() => { setColor(penColor); setEraser(false); }}
            className={`h-10 w-10 rounded-full border-2 ${!eraser && color === penColor ? "border-slate-900" : "border-slate-300"}`} style={{ backgroundColor: penColor }} />
        ))}
        <Button type="button" variant={eraser ? "primary" : "secondary"} size="sm" onClick={() => setEraser((current) => !current)}>
          <Eraser className="h-4 w-4" /> Eraser
        </Button>
        <Button type="button" variant="secondary" size="sm" disabled={strokes.length === 0} onClick={() => setStrokes((current) => current.slice(0, -1))}>
          <RotateCcw className="h-4 w-4" /> Undo
        </Button>
        <Button type="button" variant="secondary" size="sm" disabled={strokes.length === 0} onClick={() => setStrokes([])}>
          <Trash2 className="h-4 w-4" /> Clear
        </Button>
      </div>
      <canvas
        ref={canvasRef}
        aria-label="Draw a prescription image"
        className="h-80 w-full touch-none rounded-xl border border-slate-300 bg-white"
        onPointerDown={beginStroke}
        onPointerMove={continueStroke}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
      />
      <Button type="button" onClick={exportPng} disabled={strokes.length === 0} className="min-h-12 w-full">
        Use drawing
      </Button>
    </div>
  );
}