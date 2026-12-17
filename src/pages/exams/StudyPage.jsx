import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import { SUBJECT_OPTIONS } from "../../constants/schedule";
import {
  getTodayDate,
  parseDateOnly,
  formatDateOnly,
  formatTime,
} from "../../utils/dateHelpers";

export default function StudyPage({ userId }) {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [subject, setSubject] = useState("");
  const [examType, setExamType] = useState("");
  const [examDate, setExamDate] = useState(getTodayDate());
  const [examTime, setExamTime] = useState("");
  const [notes, setNotes] = useState("");

  async function loadExams() {
    if (!userId) { setExams([]); setLoading(false); return; }
    setLoading(true);
    const { data, error } = await supabase.from("exams").select("*").eq("user_id", userId).order("exam_date", { ascending: true }).order("exam_time", { ascending: true });
    if (error) { console.error(error); alert(`Failed to load exams: ${error.message}`); setExams([]); }
    else setExams(data || []);
    setLoading(false);
  }

  useEffect(() => { loadExams(); }, [userId]);

  function resetForm() {
    setEditingId(null); setSubject(""); setExamType(""); setExamDate(getTodayDate()); setExamTime(""); setNotes("");
  }

  function editExam(exam) {
    setEditingId(exam.id); setSubject(exam.subject || ""); setExamType(exam.exam_type || ""); setExamDate(exam.exam_date); setExamTime(exam.exam_time ? formatTime(exam.exam_time) : ""); setNotes(exam.notes || "");
    window.setTimeout(() => document.querySelector(".study-exam-form")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  async function saveExam(e) {
    e.preventDefault();
    if (!subject.trim() || !examDate || !examTime) { alert("Please enter subject, exam date and exam time."); return; }
    setSaving(true);
    const payload = { user_id: userId, subject: subject.trim(), exam_type: examType.trim() || null, exam_date: examDate, exam_time: examTime, notes: notes.trim() || null };
    const result = editingId
      ? await supabase.from("exams").update(payload).eq("id", editingId).eq("user_id", userId).select().single()
      : await supabase.from("exams").insert([payload]).select().single();
    setSaving(false);
    if (result.error) { alert(`Failed to save exam: ${result.error.message}`); return; }
    setExams((current) => editingId ? current.map((item) => item.id === editingId ? result.data : item) : [...current, result.data].sort((a,b) => `${a.exam_date}${a.exam_time}`.localeCompare(`${b.exam_date}${b.exam_time}`)));
    resetForm();
  }

  async function deleteExam(exam) {
    if (!window.confirm(`Delete ${exam.subject} exam on ${formatDateOnly(exam.exam_date)}?`)) return;
    const { error } = await supabase.from("exams").delete().eq("id", exam.id).eq("user_id", userId);
    if (error) { alert(`Failed to delete exam: ${error.message}`); return; }
    setExams((current) => current.filter((item) => item.id !== exam.id));
  }

  const todayDate = getTodayDate();
  const upcoming = exams.filter((item) => item.exam_date >= todayDate);
  const past = exams.filter((item) => item.exam_date < todayDate).reverse();

  function ExamCard({ exam }) {
    const isToday = exam.exam_date === todayDate;
    const label = isToday ? "Today" : exam.exam_date > todayDate ? "Upcoming" : "Past";
    return <div className={`study-exam-card ${isToday ? "today" : ""}`}>
      <div className="study-exam-date"><strong>{parseDateOnly(exam.exam_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" })}</strong><span>{label}</span></div>
      <div className="study-exam-info"><h3>{exam.subject}</h3><p>{exam.exam_type || "Exam"} • {formatTime(exam.exam_time)}</p>{exam.notes && <small>{exam.notes}</small>}</div>
      <div className="study-exam-actions"><button type="button" onClick={() => editExam(exam)}>Edit</button><button type="button" className="danger" onClick={() => deleteExam(exam)}>Delete</button></div>
    </div>;
  }

  return <>
    <section className="study-hero"><div><span>STUDY CENTER</span><h2>Stay ahead of your classes and exams.</h2><p>Add an exam anytime — before, during, or after it happens. Past, present and future dates are allowed.</p></div><div className="study-hero-stat"><strong>{upcoming.length}</strong><span>Upcoming exams</span></div></section>
    <div className="study-module-grid"><div className="study-module active"><strong>Subjects</strong><span>Coming next</span></div><div className="study-module active"><strong>Assignments</strong><span>Coming next</span></div><div className="study-module selected"><strong>Exam Dates</strong><span>Active</span></div><div className="study-module active"><strong>Study Sessions</strong><span>Coming next</span></div><div className="study-module active"><strong>Progress</strong><span>Coming next</span></div></div>
    <section className="study-exam-form"><div className="study-section-title"><div><span>EXAM DATES</span><h2>{editingId ? "Edit exam" : "Add an exam"}</h2></div>{editingId && <button type="button" className="secondary-button" onClick={resetForm}>Cancel</button>}</div>
      <form onSubmit={saveExam} className="exam-form-grid"><input list="exam-subject-options" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required /><datalist id="exam-subject-options">{SUBJECT_OPTIONS.map((item) => <option key={item} value={item} />)}</datalist><input placeholder="Exam type (optional)" value={examType} onChange={(e) => setExamType(e.target.value)} /><input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} required /><input type="time" value={examTime} onChange={(e) => setExamTime(e.target.value)} required /><input className="exam-notes-input" placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} /><button type="submit" className="primary-button" disabled={saving}>{saving ? "Saving..." : editingId ? "Save Changes" : "Add Exam"}</button></form>
    </section>
    <section className="study-exam-list"><div className="study-section-title"><div><span>UPCOMING</span><h2>Exam schedule</h2></div><span className="study-count">{exams.length}</span></div>{loading ? <div className="empty-state"><h3>Loading exams...</h3></div> : upcoming.length === 0 ? <div className="empty-state"><h3>No upcoming exams</h3><p>Add your next exam above.</p></div> : upcoming.map((exam) => <ExamCard key={exam.id} exam={exam} />)}</section>
    {past.length > 0 && <section className="study-exam-list past-exams"><div className="study-section-title"><div><span>HISTORY</span><h2>Past exams</h2></div></div>{past.map((exam) => <ExamCard key={exam.id} exam={exam} />)}</section>}
  </>;
}
