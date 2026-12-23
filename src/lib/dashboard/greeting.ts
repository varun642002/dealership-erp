/** Time-aware greeting and long date, in the dealership's timezone (India) so a UTC server still says the right thing. */
const TZ = "Asia/Kolkata";

export function greetingFor(date: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(date)) % 24;
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function longDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(date);
}
