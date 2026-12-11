"use client";
import { Chart as ChartJS, LineElement, PointElement, LinearScale, Tooltip, Filler } from "chart.js";
import { Line } from "react-chartjs-2";
import { fmtHM } from "./ui";

ChartJS.register(LineElement, PointElement, LinearScale, Tooltip, Filler);

export type Marker = { t: number; label: string };
export const limitLine = (label: string, y: number, x0: number, x1: number, color: string) => ({
  label, isLimit: true, data: [{ x: x0, y }, { x: x1, y }], borderColor: color, borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0,
});

export default function LineChart({ datasets, yTitle, yMin, xMin, xMax, markers = [], height = 230 }:
  { datasets: any[]; yTitle?: string; yMin?: number; xMin?: number; xMax?: number; markers?: Marker[]; height?: number }) {
  const markerPlugin = {
    id: "markers",
    afterDatasetsDraw(chart: any) {
      const { ctx, chartArea: a, scales: { x } } = chart;
      for (const m of markers) {
        const px = x.getPixelForValue(m.t);
        if (px < a.left || px > a.right) continue;
        ctx.save(); ctx.strokeStyle = "#191919"; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
        ctx.setLineDash([]); ctx.fillStyle = "#191919"; ctx.font = "11px system-ui"; ctx.fillText(m.label, px + 4, a.top + 12); ctx.restore();
      }
    },
  };
  const options: any = {
    animation: false, responsive: true, maintainAspectRatio: false, parsing: false, normalized: true,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items: any[]) => (items.length ? new Date(items[0].parsed.x).toLocaleString("en-IN", { hour12: false }) : ""),
          label: (it: any) => `${it.dataset.label}: ${it.parsed.y}`,
        },
        filter: (it: any) => !it.dataset.isLimit,
      },
    },
    elements: { point: { radius: 0, hitRadius: 8 }, line: { borderWidth: 2, tension: 0.15 } },
    scales: {
      x: { type: "linear", min: xMin, max: xMax, ticks: { callback: (v: number) => fmtHM(v), maxTicksLimit: 8, color: "#666" }, grid: { color: "#f0f1f3" } },
      y: { title: { display: !!yTitle, text: yTitle, color: "#666" }, min: yMin, ticks: { color: "#666" }, grid: { color: "#f0f1f3" } },
    },
  };
  return (
    <div className="chart-box" style={{ height }}>
      <Line data={{ datasets }} options={options} plugins={[markerPlugin]} />
    </div>
  );
}
