import type { ReactNode } from 'react';
import styles from './StatusTag.module.css';

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface StatusTagProps {
  tone?: StatusTone;
  children: ReactNode;
}

export function StatusTag({ tone = 'neutral', children }: StatusTagProps) {
  return <span className={`${styles.tag} ${styles[tone]}`}>{children}</span>;
}