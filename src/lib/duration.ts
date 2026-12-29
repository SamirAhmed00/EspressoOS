export function formatMinutes(minutes: number, units: { hour: string; minute: string }): string {
  const total = Math.max(0, Math.trunc(minutes));
  const hours = Math.floor(total / 60);
  const remainder = total % 60;
  if (!hours) return `${remainder} ${units.minute}`;
  return remainder
    ? `${hours} ${units.hour} ${remainder} ${units.minute}`
    : `${hours} ${units.hour}`;
}
