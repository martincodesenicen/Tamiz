import { useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { Button } from './Button';
import { Input } from './Input';
import styles from './SkillListInput.module.css';

export interface SkillListInputProps {
  id: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  maxItems?: number;
}

export function SkillListInput({
  id,
  value,
  onChange,
  placeholder = 'Escribí una habilidad y presioná Enter',
  disabled = false,
  invalid = false,
  maxItems = 30,
}: SkillListInputProps) {
  const [draft, setDraft] = useState('');

  const addSkills = (raw: string) => {
    const candidates = raw
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);

    if (candidates.length === 0) {
      return;
    }

    const existing = new Set(value.map((item) => item.toLowerCase()));
    const next = [...value];
    for (const candidate of candidates) {
      if (next.length >= maxItems) {
        break;
      }
      const key = candidate.toLowerCase();
      if (!existing.has(key)) {
        existing.add(key);
        next.push(candidate);
      }
    }

    if (next.length !== value.length) {
      onChange(next);
    }
    setDraft('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addSkills(draft);
    }
  };

  const removeSkill = (target: string) => {
    onChange(value.filter((item) => item !== target));
  };

  return (
    <div className={styles.container}>
      <div className={styles.controls}>
        <Input
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || value.length >= maxItems}
          aria-invalid={invalid || undefined}
        />
        <Button
          variant="secondary"
          disabled={disabled || !draft.trim() || value.length >= maxItems}
          onClick={() => addSkills(draft)}
        >
          Agregar
        </Button>
      </div>
      {value.length > 0 && (
        <ul className={styles.list}>
          {value.map((skill) => (
            <li key={skill} className={styles.item}>
              <span>{skill}</span>
              <button
                type="button"
                className={styles.remove}
                onClick={() => removeSkill(skill)}
                disabled={disabled}
                aria-label={`Quitar ${skill}`}
              >
                <X className={styles.removeIcon} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}