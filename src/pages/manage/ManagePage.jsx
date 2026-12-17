import { useEffect, useRef, useState } from "react";
import { supabase } from "../../services/supabase";
import { ALL_DAYS, SUBJECT_OPTIONS } from "../../constants/schedule";
import {
  formatTime,
  formatRoom,
} from "../../utils/dateHelpers";

export default function ManagePage({ schedule, userId, onScheduleChange }) {
  const [showForm, setShowForm] = useState(false);
  const [day, setDay] = useState("Monday");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [subject, setSubject] = useState("");
  const [type, setType] = useState("Major");
  const [room, setRoom] = useState("");
  const [teacher, setTeacher] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const formRef = useRef(null);

  function resetForm() {
    setDay("Monday");
    setStartTime("");
    setEndTime("");
    setSubject("");
    setType("Major");
    setRoom("");
    setTeacher("");
    setNotes("");
    setEditingId(null);
    setShowForm(false);
  }

  function openAddForm(dayName) {
    setDay(dayName);
    setStartTime("");
    setEndTime("");
    setSubject("");
    setType("Major");
    setRoom("");
    setTeacher("");
    setNotes("");
    setEditingId(null);
    setShowForm(true);
  }

  useEffect(() => {
    if (!showForm || !formRef.current) return;

    // When Add Class/Edit is opened from a day card, bring the form into view
    // so the user can start filling it immediately.
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, [showForm, editingId]);

  function startEdit(item) {
    setEditingId(item.id);
    setDay(item.day_of_week);
    setStartTime(formatTime(item.start_time));
    setEndTime(formatTime(item.end_time));
    setSubject(item.subject || "");
    setType(item.class_type || "Major");
    setRoom(item.room || "");
    setTeacher(item.teacher || "");
    setNotes(item.notes || "");
    setShowForm(true);
  }

  async function saveClass(e) {
    e.preventDefault();

    if (!startTime || !subject.trim()) {
      alert("Please enter start time and subject.");
      return;
    }

    if (endTime && endTime <= startTime) {
      alert("End time must be later than start time.");
      return;
    }

    const dayClasses = schedule.filter((item) => item.day_of_week === day);

    if (!editingId && dayClasses.length >= 12) {
      alert(`Maximum 12 classes allowed for ${day}.`);
      return;
    }

    setSaving(true);

    const classData = {
      user_id: userId,
      day_of_week: day,
      start_time: startTime,
      end_time: endTime || null,
      subject: subject.trim(),
      class_type: type,
      room: room.trim() || null,
      teacher: teacher.trim() || null,
      notes: notes.trim() || null,
    };

    let result;

    if (editingId) {
      result = await supabase
        .from("weekly_schedule")
        .update(classData)
        .eq("id", editingId)
        .eq("user_id", userId)
        .select()
        .single();
    } else {
      result = await supabase
        .from("weekly_schedule")
        .insert([classData])
        .select()
        .single();
    }

    setSaving(false);

    if (result.error) {
      console.error("Save class error:", result.error);
      alert(`Failed to save class: ${result.error.message}`);
      return;
    }

    if (editingId) {
      onScheduleChange((current) =>
        current.map((item) =>
          item.id === editingId ? result.data : item
        )
      );
    } else {
      onScheduleChange((current) => [...current, result.data]);
    }

    resetForm();
  }

  async function deleteClass(id) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this class?"
    );
    if (!confirmed) return;

    const { error } = await supabase
      .from("weekly_schedule")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (error) {
      console.error("Delete class error:", error);
      alert("Failed to delete class.");
      return;
    }

    onScheduleChange((current) => current.filter((item) => item.id !== id));
  }

  return (
    <>
      <section className="manage-header">
        <div>
          <h2>Manage Schedule</h2>
          <p>Add and manage your weekly classes.</p>
        </div>
      </section>

      {showForm && (
        <section ref={formRef} className="add-class-card">
          <div className="form-title-row">
            <h2>{editingId ? "Edit Class" : `Add Class — ${day}`}</h2>
            <button type="button" className="form-close" onClick={resetForm}>
              ×
            </button>
          </div>

          <form onSubmit={saveClass}>
            <div className="form-grid">
              <div className="form-group">
                <label>Day</label>
                <select value={day} onChange={(e) => setDay(e.target.value)}>
                  {ALL_DAYS.map((dayName) => (
                    <option key={dayName} value={dayName}>
                      {dayName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Start Time</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>End Time</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Subject</label>
                <input
                  type="text"
                  list="subject-options"
                  placeholder="Start typing a subject..."
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                />
                <datalist id="subject-options">
                  {SUBJECT_OPTIONS.map((subjectName) => (
                    <option key={subjectName} value={subjectName} />
                  ))}
                </datalist>
              </div>

              <div className="form-group">
                <label>Type</label>
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="Major">Major</option>
                  <option value="Minor">Minor</option>
                  <option value="VAC">VAC</option>
                  <option value="SEC">SEC</option>
                  <option value="AEC">AEC</option>
                  <option value="IDC">IDC</option>
                  <option value="MDC">MDC</option>
                  <option value="GE">GE</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="form-group">
                <label>Room</label>
                <input
                  type="text"
                  placeholder="e.g. R-5"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Teacher (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Sharma"
                  value={teacher}
                  onChange={(e) => setTeacher(e.target.value)}
                />
              </div>

              <div className="form-group form-group-full">
                <label>Notes (optional)</label>
                <input
                  type="text"
                  placeholder="Any extra information"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="form-actions">
              <button type="button" onClick={resetForm}>
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button save-button"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Save Changes"
                  : "Save Class"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="schedule-grid">
        {ALL_DAYS.map((dayName) => {
          const dayClasses = schedule
            .filter((item) => item.day_of_week === dayName)
            .sort((a, b) => a.start_time.localeCompare(b.start_time));

          const isFull = dayClasses.length >= 12;

          return (
            <div className="day-card" key={dayName}>
              <div className="day-header">
                <div>
                  <h2>{dayName}</h2>
                  <small>{dayClasses.length} / 12 classes</small>
                </div>

                <button
                  className="day-add-button"
                  disabled={isFull}
                  onClick={() => openAddForm(dayName)}
                >
                  {isFull ? "Full" : "+ Add Class"}
                </button>
              </div>

              <div className="day-classes">
                {dayClasses.length === 0 ? (
                  <div className="no-day-classes">
                    <p>No classes added</p>
                    <button onClick={() => openAddForm(dayName)}>
                      Add your first class
                    </button>
                  </div>
                ) : (
                  dayClasses.map((item) => (
                    <div className="manage-class" key={item.id}>
                      <div className="manage-class-info">
                        <strong>
                          {formatTime(item.start_time)}
                          {item.end_time && ` - ${formatTime(item.end_time)}`}
                        </strong>
                        <b>{item.subject}</b>
                        <small>
                          {item.class_type || "Other"} • {formatRoom(item.room)}
                        </small>
                      </div>

                      <div className="action-buttons">
                        <button onClick={() => startEdit(item)}>Edit</button>
                        <button onClick={() => deleteClass(item.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
}
