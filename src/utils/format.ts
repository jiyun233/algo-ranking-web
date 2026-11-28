export function initials(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : '?';
}

export function formatDate(value: string): string {
  return value ? value.slice(0, 10) : '—';
}