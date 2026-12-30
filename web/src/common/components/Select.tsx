import { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './Select.module.css';

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, children, ...props },
  ref
) {
  return (
    <span className={styles.wrapper}>
      <select
        ref={ref}
        className={className ? `${styles.select} ${className}` : styles.select}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className={styles.icon} aria-hidden="true" />
    </span>
  );
});