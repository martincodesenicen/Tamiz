import styles from './Skeleton.module.css';

export interface SkeletonProps {
  height?: string;
  width?: string;
  className?: string;
}

export function Skeleton({ height, width, className }: SkeletonProps) {
  return (
    <span
      className={className ? `${styles.skeleton} ${className}` : styles.skeleton}
      style={{ height, width }}
      aria-hidden="true"
    />
  );
}

export interface SkeletonRowsProps {
  count?: number;
  label?: string;
}

export function SkeletonRows({ count = 4, label = 'Cargando registros' }: SkeletonRowsProps) {
  return (
    <div className={styles.rows} role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className={styles.row}>
          <Skeleton height="1rem" width="82%" />
          <Skeleton height="1rem" width="60%" />
          <Skeleton height="1rem" width="48%" />
        </div>
      ))}
    </div>
  );
}