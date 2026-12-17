import { INDIA_TZ } from "./constants";

export function getToday() {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: INDIA_TZ,
  }).format(new Date());
}

export function getTodayDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: INDIA_TZ }).format(new Date());
}

export function getGreeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone: INDIA_TZ,
    }).format(new Date())
  );
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

/** "YYYY-MM-DD" -> UTC Date (no timezone drift) */
export function parseDateOnly(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function toDateString(date) {
  return date.toISOString().slice(0, 10);
}

export function getDayName(dateString) {
  return parseDateOnly(dateString).toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  });
}

/** Monday-first week containing the given date */
export function getWeekDates(dateString) {
  const base = parseDateOnly(dateString);
  const dayIndex = (base.getUTCDay() + 6) % 7;
  base.setUTCDate(base.getUTCDate() - dayIndex);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + i);
    return toDateString(d);
  });
}

export function calculateDaysInclusive(startDate, endDate) {
  if (!startDate || !endDate) return 0;
  const diff = parseDateOnly(endDate).getTime() - parseDateOnly(startDate).getTime();
  return diff >= 0 ? Math.floor(diff / 86400000) + 1 : 0;
}

export function formatDateOnly(dateString) {
  if (!dateString) return "";
  return parseDateOnly(dateString).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatLongDate(dateString) {
  if (!dateString) return "";
  return parseDateOnly(dateString).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatHolidayRange(holiday) {
  if (!holiday) return "";
  if (holiday.start_date === holiday.end_date) return formatDateOnly(holiday.start_date);
  return `${formatDateOnly(holiday.start_date)} – ${formatDateOnly(holiday.end_date)}`;
}

/** "09:30:00" -> "09:30" */
export function formatTime(time) {
  return time ? time.slice(0, 5) : "";
}

export function formatRoom(room) {
  return room?.trim() ? `Room ${room.trim()}` : "Room not set";
}

export function displayStatus(status) {
  if (status === "Done") return "Attended";
  if (status === "Skip") return "Missed";
  return status || "Upcoming";
}

export function getStatusClass(status) {
  return (status || "upcoming").toLowerCase().replace(/\s+/g, "-");
}

export function sortByStartTime(a, b) {
  return (a.start_time || "").localeCompare(b.start_time || "");
}