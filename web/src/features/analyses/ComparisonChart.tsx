import { toNullableNumber, toNumber } from '../../common/api/numeric';
import type { AnalysisComparisonPoint } from '../../common/api/types';
import { formatDate, formatScore } from '../../common/lib/format';
import styles from './ComparisonChart.module.css';

const WIDTH = 760;
const HEIGHT = 260;
const PAD_LEFT = 40;
const PAD_RIGHT = 24;
const PAD_TOP = 16;
const PAD_BOTTOM = 42;

const PLOT_WIDTH = WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = HEIGHT - PAD_TOP - PAD_BOTTOM;

function yForScore(score: number): number {
  const clamped = Math.min(100, Math.max(0, score));
  return PAD_TOP + PLOT_HEIGHT - (clamped / 100) * PLOT_HEIGHT;
}

function xForIndex(index: number, count: number): number {
  if (count <= 1) {
    return PAD_LEFT + PLOT_WIDTH / 2;
  }
  return PAD_LEFT + (index / (count - 1)) * PLOT_WIDTH;
}

interface PlotPoint {
  x: number;
  y: number;
  label: string;
}

function toPolyline(points: PlotPoint[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

export function ComparisonChart({ history }: { history: AnalysisComparisonPoint[] }) {
  const gridTicks = [0, 25, 50, 75, 100];

  const finalPoints: PlotPoint[] = history.map((point, index) => ({
    x: xForIndex(index, history.length),
    y: yForScore(toNumber(point.finalScore)),
    label: `${point.cvLabel}: Final ${formatScore(point.finalScore)} (${formatDate(point.createdAt)})`,
  }));

  const detPoints: PlotPoint[] = history.map((point, index) => ({
    x: xForIndex(index, history.length),
    y: yForScore(toNumber(point.deterministicScore)),
    label: `${point.cvLabel}: Determinista ${formatScore(point.deterministicScore)} (${formatDate(point.createdAt)})`,
  }));

  const aiPoints: PlotPoint[] = [];
  history.forEach((point, index) => {
    const score = toNullableNumber(point.aiScore);
    if (score !== null) {
      aiPoints.push({
        x: xForIndex(index, history.length),
        y: yForScore(score),
        label: `${point.cvLabel}: IA ${formatScore(score)} (${formatDate(point.createdAt)})`,
      });
    }
  });

  return (
    <div className={styles.wrapper}>
      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span className={styles.swatchFinal} aria-hidden="true" />
          Puntaje final
        </span>
        <span className={styles.legendItem}>
          <span className={styles.swatchDet} aria-hidden="true" />
          Determinista
        </span>
        <span className={styles.legendItem}>
          <span className={styles.swatchAi} aria-hidden="true" />
          Semántico (IA)
        </span>
      </div>

      <div className={styles.svgWrap}>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className={styles.svg}
          role="img"
          aria-label="Gráfico cronológico comparando puntaje final, determinista y semántico entre corridas"
        >
          {gridTicks.map((tick) => {
            const y = yForScore(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={WIDTH - PAD_RIGHT}
                  y2={y}
                  stroke="var(--color-border)"
                  strokeWidth="1"
                />
                <text
                  x={PAD_LEFT - 8}
                  y={y + 4}
                  textAnchor="end"
                  className={styles.axisLabel}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {detPoints.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--color-text-secondary)"
              strokeWidth="1.75"
              strokeDasharray="6 4"
              points={toPolyline(detPoints)}
            />
          )}

          {aiPoints.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--color-text-muted)"
              strokeWidth="1.75"
              strokeDasharray="2 4"
              points={toPolyline(aiPoints)}
            />
          )}

          {finalPoints.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="2.5"
              points={toPolyline(finalPoints)}
            />
          )}

          {detPoints.map((pt, idx) => (
            <circle
              key={`det-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r="3"
              fill="var(--color-text-secondary)"
            >
              <title>{pt.label}</title>
            </circle>
          ))}

          {aiPoints.map((pt, idx) => (
            <circle
              key={`ai-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r="3"
              fill="var(--color-bg)"
              stroke="var(--color-text-muted)"
              strokeWidth="1.5"
            >
              <title>{pt.label}</title>
            </circle>
          ))}

          {finalPoints.map((pt, idx) => (
            <circle
              key={`final-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r="4.5"
              fill="var(--color-accent)"
              stroke="var(--color-bg)"
              strokeWidth="1.5"
            >
              <title>{pt.label}</title>
            </circle>
          ))}

          {history.map((point, idx) => {
            const showLabel =
              history.length <= 6 ||
              idx === 0 ||
              idx === history.length - 1 ||
              idx % Math.ceil(history.length / 5) === 0;
            if (!showLabel) {
              return null;
            }
            return (
              <text
                key={`xlabel-${point.analysisRunId}`}
                x={xForIndex(idx, history.length)}
                y={HEIGHT - 14}
                textAnchor="middle"
                className={styles.axisLabel}
              >
                {formatDate(point.createdAt)}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
}