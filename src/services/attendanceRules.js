
export const ATTENDANCE_STATUS = {
  ATTENDED: "Done",
  MISSED: "Skip",
  CANCELLED: "Cancelled",
};

export const ATTENDANCE_CHANGE_WINDOW_MS = 60 * 60 * 1000;

/**
 * Single source of truth for the one-hour status change window.
 * - no record yet            -> can mark
 * - record without set time  -> only editable while still "Upcoming"
 * - record with set time     -> editable for 1 hour after it was set
 */
export function canChangeAttendance(record, now = Date.now()) {
  if (!record) return true;
  if (!record.status_set_at) return record.status === "Upcoming";

  const setAt = new Date(record.status_set_at).getTime();

  if (!Number.isFinite(setAt)) return false;

  return now < setAt + ATTENDANCE_CHANGE_WINDOW_MS;
}

/** Alias kept for existing callers; same rule as canChangeAttendance. */
export function isStatusChangeAllowed(record, now = Date.now()) {
  return canChangeAttendance(record, now);
}

export function getStatusChangeRemainingMs(record, now = Date.now()) {
  if (!record?.status_set_at) return 0;

  const setAt = new Date(record.status_set_at).getTime();

  if (!Number.isFinite(setAt)) return 0;

  return Math.max(
    0,
    setAt + ATTENDANCE_CHANGE_WINDOW_MS - now
  );
}

export function getAttendanceLabel(status) {
  return {
    Done: "Attended",
    Skip: "Missed",
    Cancelled: "Cancelled",
    Upcoming: "Upcoming",
  }[status] || status || "Not marked";
}

export function normalizeAttendanceStatus(status) {
  return Object.values(ATTENDANCE_STATUS).includes(status)
    ? status
    : null;
}
