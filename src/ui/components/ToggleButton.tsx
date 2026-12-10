import { Button, type ButtonProps } from '@lobehub/ui';
import { Check } from 'lucide-react';

interface Props extends Omit<ButtonProps, 'variant'> {
  /** whether this option is currently on */
  pressed: boolean;
}

/**
 * A button that is clearly "on" or "off". Selected: filled, with a strong border, a check and bold text, so the state never
 * depends on a faint grey difference. It is not the primary colour, which stays reserved for the one main action per view.
 */
export function ToggleButton({ pressed, children, style, ...rest }: Props) {
  return (
    <Button
      {...rest}
      aria-pressed={pressed}
      icon={pressed ? Check : rest.icon}
      style={{
        ...style,
        ...(pressed
          ? { background: 'var(--lobe-color-fill-secondary, rgba(128,128,128,.25))', borderColor: 'var(--lobe-color-text, currentColor)', fontWeight: 600 }
          : { fontWeight: 400 }),
      }}
      variant={'outline'}
    >
      {children}
    </Button>
  );
}
