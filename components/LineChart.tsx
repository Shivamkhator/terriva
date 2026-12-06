"use client";

import { useMemo } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
  ChartOptions,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
);

type PeriodData = {
  month: string;
  cycleDays: number;
};

interface Props {
  data: PeriodData[];
}

const LINE_OPTIONS: ChartOptions<"line"> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: {
    duration: 900,
    easing: "easeOutQuart",
  },
  plugins: {
    legend: {
      display: false,
    },
    tooltip: {
      backgroundColor: "rgba(0,0,0,0.85)",
      padding: 10,
      animation: {
        duration: 200,
        easing: "easeOutCubic",
      },
      callbacks: {
        label: (ctx) => `${ctx.parsed.y} days`,
      },
    },
  },
  scales: {
    y: {
      beginAtZero: true,
      suggestedMax: 8,
      ticks: {
        stepSize: 1,
      },
      grid: {
        color: "rgba(0,0,0,0.06)",
      },
    },
    x: {
      grid: {
        display: false,
      },
    },
  },
};

export default function LineChart({ data }: Props) {
  const chartData = useMemo(() => {
    const labels = data.map((item) => {
      const date = new Date(item.month + "-01T00:00:00");
      return date.toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      });
    });

    return {
      labels,
      datasets: [
        {
          label: "Period Duration (Days)",
          data: data.map((d) => d.cycleDays),
          borderColor: "#EC4899",
          backgroundColor: "rgba(236,72,153,0.15)",
          tension: 0.4,
          fill: true,
          pointRadius: 5,
          pointHoverRadius: 7,
        },
      ],
    };
  }, [data]);

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[230px]">
        <svg
          className="w-12 h-12 text-gray-400 mb-3"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M4 19V5M4 19H20"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M6 15l4-4 4 3 4-6"
          />
          <circle cx="6" cy="15" r="0.75" fill="currentColor" />
          <circle cx="10" cy="11" r="0.75" fill="currentColor" />
          <circle cx="14" cy="14" r="0.75" fill="currentColor" />
          <circle cx="18" cy="8" r="0.75" fill="currentColor" />
        </svg>

        <p className="text-gray-500">No period data available.</p>
      </div>
    );
  }

  return (
    <div className="relative h-[230px]">
      <Line data={chartData} options={LINE_OPTIONS} />
    </div>
  );
}
