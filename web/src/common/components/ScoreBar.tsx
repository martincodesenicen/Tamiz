import { formatScore } from '../lib/format';
import styles from './ScoreBar.module.css';

export type ScoreBarTone = 'accent' | 'primary' | 'warning' | 'danger' | 'neutral';

export interface ScoreBarProps {
  label: string;
  value: number | null;
  max?: number;
  tone?: ScoreBarTone;
  suffix?: string;
}

export function ScoreBar({
  label,
  value,
  max = 100,
  tone = 'accent',
  suffix = '',
}: ScoreBarProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = value === null ? 0 : Math.min(safeMax, Math.max(0, value));
  const percent = (clamped / safeMax) * 100;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>
          {value === null ? '-' : `${formatScore(value)}${suffix}`}
        </span>
      </div>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={value === null ? undefined : Number(clamped.toFixed(1))}
      >
        <div
          className={`${styles.fill} ${styles[tone]}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}