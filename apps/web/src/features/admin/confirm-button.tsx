'use client';

import { useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/utils/cn';

interface ConfirmButtonProps extends Omit<ButtonProps, 'onClick' | 'type'> {
  /** Fires after the button is clicked twice in a row. */
  onConfirm: () => void;
  /** Label shown on the second (confirming) click. */
  confirmLabel: string;
  label: string;
}

/**
 * Two-step inline confirmation for destructive actions: the first click arms
 * the button, the second confirms, and losing focus disarms it.
 */
export function ConfirmButton({
  onConfirm,
  confirmLabel,
  label,
  className,
  ...props
}: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);

  return (
    <Button
      type="button"
      className={cn(armed && 'bg-danger text-on-danger hover:bg-danger/90', className)}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
      onBlur={() => setArmed(false)}
      {...props}
    >
      {armed ? confirmLabel : label}
    </Button>
  );
}
