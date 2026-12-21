/**
 * Parse a backend ISO timestamp as UTC (appending 'Z' if no timezone offset is present)
 * so naive UTC strings from FastAPI/SQLAlchemy are never misinterpreted as local time.
 */
export function parseUtcDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  const trimmed = value.trim();
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    return new Date(trimmed);
  }
  return new Date(`${trimmed}Z`);
}

export function formatLocalTime(value: string | Date): string {
  return parseUtcDate(value).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function formatLocalDateTime(value: string | Date): string {
  return parseUtcDate(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}
