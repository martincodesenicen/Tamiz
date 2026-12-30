import type { ReactNode } from 'react';
import styles from './Surface.module.css';

export interface SurfaceProps {
  tone?: 'default' | 'subtle';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  className?: string;
  children: ReactNode;
}

const padMap = {
  none: styles.padNone,
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
} as const;

export function Surface({
  tone = 'default',
  padding = 'md',
  className,
  children,
}: SurfaceProps) {
  const classes = [
    styles.surface,
    tone === 'subtle' ? styles.subtle : '',
    padMap[padding],
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return <div className={classes}>{children}</div>;
}