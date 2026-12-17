// Single source of truth for attendance data + status locking.
// (Merged from the former attendanceService.js + attendanceRepository.js.)

import { supabase } from "./supabase";
import { canChangeAttendance } from "./attendanceRules";

// Re-exported so existing callers keep one import path for attendance.
export { canChangeAttendance };

const VALID_STATUSES = ["Done", "Skip", "Cancelled"];

function buildPayload({
  userId,
  classItem,
  classDate,
  status,
  topic = "",
  existingRecord = null,
}) {
  return {
    user_id: userId,
    schedule_id: classItem.id,
    class_date: classDate,
    day_of_week: classItem.day_of_week,
    start_time: classItem.start_time,
    end_time: classItem.end_time || null,
    subject: classItem.subject,
    class_type: classItem.class_type || null,
    room: classItem.room || null,
    teacher: classItem.teacher || null,
    notes: classItem.notes || null,
    topic_taught:
      status === "Done"
        ? topic.trim() || null
        : existingRecord?.topic_taught ?? null,
    status,
    // Preserve the original lock timestamp on updates (a DB trigger blocks
    // changing it); only stamp a fresh time when creating the first record.
    status_set_at: existingRecord
      ? existingRecord.status_set_at ?? null
      : new Date().toISOString(),
  };
}

/* ------------------------------ reads ------------------------------ */

export async function fetchAttendanceForDate(userId, classDate) {
  if (!userId || !classDate) return [];

  const { data, error } = await supabase
    .from("class_history")
    .select("*")
    .eq("user_id", userId)
    .eq("class_date", classDate)
    .order("start_time", { ascending: true });

  if (error) throw error;

  return data || [];
}

export async function fetchAttendanceHistory(
  userId,
  { fromDate, toDate, limit = 100 } = {}
) {
  if (!userId) return [];

  let query = supabase
    .from("class_history")
    .select("*")
    .eq("user_id", userId);

  if (fromDate) query = query.gte("class_date", fromDate);
  if (toDate) query = query.lte("class_date", toDate);

  const { data, error } = await query
    .order("class_date", { ascending: false })
    .order("start_time", { ascending: true })
    .limit(Math.min(Math.max(Number(limit) || 100, 1), 500));

  if (error) throw error;

  return data || [];
}

/* ----------------------------- writes ----------------------------- */

/** Insert/update a class_history row. Throws on failure. */
export async function persistAttendanceStatus({
  userId,
  classItem,
  classDate,
  status,
  topic = "",
  existingRecord = null,
}) {
  if (!userId || !classItem?.id || !classDate) {
    throw new Error("Missing user, class, or date.");
  }

  const payload = buildPayload({
    userId,
    classItem,
    classDate,
    status,
    topic,
    existingRecord,
  });

  const query = existingRecord
    ? supabase
        .from("class_history")
        .update(payload)
        .eq("id", existingRecord.id)
        .eq("user_id", userId)
    : supabase
        .from("class_history")
        .insert([payload]);

  const { data, error } = await query.select().single();

  if (error) throw error;

  return data;
}

/** Validated save returning { data, error } (never throws). */
export async function saveAttendance({
  userId,
  classItem,
  classDate,
  status,
  topic = "",
  existingRecord,
}) {
  if (!userId || !classItem || !classDate) {
    return { data: null, error: new Error("Missing attendance information.") };
  }

  if (!VALID_STATUSES.includes(status)) {
    return { data: null, error: new Error("Invalid attendance status.") };
  }

  if (existingRecord && !canChangeAttendance(existingRecord)) {
    return { data: null, error: new Error("STATUS_CHANGE_LOCKED") };
  }

  try {
    const data = await persistAttendanceStatus({
      userId,
      classItem,
      classDate,
      status,
      topic,
      existingRecord,
    });
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}
