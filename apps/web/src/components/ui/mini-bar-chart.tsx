import type { CSSProperties } from "react";

import styles from "./mini-bar-chart.module.css";

export type MiniBarChartPoint = {
  label: string;
  value: number;
  valueLabel?: string;
};

export type MiniBarChartProps = {
  points: MiniBarChartPoint[];
  height?: number;
  ariaLabel?: string;
};

export const MiniBarChart = ({ points, height = 64, ariaLabel }: MiniBarChartProps) => {
  const pointCount = Math.max(points.length, 1);
  const max = Math.max(...points.map((point) => Math.max(point.value, 0)), 1);
  const safeHeight = Math.max(height, 1);
  const barWidth = 100 / pointCount;

  return (
    <div
      className={styles.chart}
      role="img"
      aria-label={ariaLabel ?? "近段时间的柱状图"}
      style={{ height }}
    >
      {points.map((point, index) => {
        const value = Math.max(point.value, 0);
        const minimumBarHeight = value === 0 ? 100 / safeHeight : (2 / safeHeight) * 100;
        const barHeight = Math.min(
          100,
          value === 0 ? minimumBarHeight : Math.max((value / max) * 100, minimumBarHeight)
        );
        const tooltip = `${point.label}：${point.valueLabel ?? point.value}`;
        const position = points.length <= 1 ? 0.5 : index / (points.length - 1);
        const tooltipAlignment =
          position <= 0.15
            ? styles.tooltipAlignStart
            : position >= 0.85
              ? styles.tooltipAlignEnd
              : "";
        const style = {
          "--bar-height": `${barHeight}%`,
          "--bar-left": `${index * barWidth}%`,
          "--bar-width": `${barWidth}%`
        } as CSSProperties;

        return (
          <div
            key={`${point.label}-${index}`}
            className={[styles.barSlot, tooltipAlignment].filter(Boolean).join(" ")}
            aria-label={tooltip}
            style={style}
          >
            <span className={point.value === 0 ? styles.barEmpty : styles.bar} aria-hidden="true" />
            <span className={styles.tooltip} role="tooltip">
              {tooltip}
            </span>
          </div>
        );
      })}
    </div>
  );
};
