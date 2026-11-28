import { Toaster as Sonner, type ToasterProps } from 'sonner';

import { useTheme } from '@/components/theme-provider';
import { cn } from '@/lib/utils';

function Toaster({ className, ...props }: ToasterProps) {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={theme}
      className={cn('ui-toaster', className)}
      {...props}
    />
  );
}

export { Toaster };
