import * as React from 'react';

import { cn } from '@/lib/utils';
import { controlFocus, fieldSurface } from './control-styles';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        fieldSurface, controlFocus,
        'block field-sizing-content min-h-20 py-2 text-base md:text-[length:var(--board-type-body)]',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
