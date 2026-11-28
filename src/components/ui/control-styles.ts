/** Shared by focusable controls, whether they render in a page or in a dialog. */
export const controlFocus =
  'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive';

export const fieldSurface =
  'w-full min-w-0 rounded-md border border-input bg-card px-3 text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground transition-colors enabled:hover:border-ring/60 focus-visible:border-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground';
