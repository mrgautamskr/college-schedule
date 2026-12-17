import { useEffect, useMemo, useState } from "react";
import Logo from "../../components/Logo";
import { supabase } from "../../services/supabase";
import {
  canChangeAttendance,
  persistAttendanceStatus,
} from "../../services/attendanceService";
import { INDIA_TZ } from "../../constants/schedule";
import {
  getTodayDate,
  parseDateOnly,
  formatDateOnly,
  formatTime,
  formatRoom,
  displayStatus,
  getStatusClass,
} from "../../utils/dateHelpers";

export default function HomePage({ userId, schedule, loading, todayHoliday, todayExam, onNavigate, userName, onEnableNotifications }) {
  const [selectedDate, setSelectedDate] = useState(getTodayDate());
  const [tasks, setTasks] = useState([]);
  const [selectedHoliday, setSelectedHoliday] = useState(null);
  const [selectedExam, setSelectedExam] = useState(null);
  const [classHistory, setClassHistory] = useState([]);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);
  const [statusNow, setStatusNow] = useState(Date.now());
  const [topicModal, setTopicModal] = useState({ open: false, classItem: null, status: null, topic: "" });
  const todayDate = getTodayDate();
  const selected = parseDateOnly(selectedDate);
  const selectedDay = selected.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const greetingHour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: INDIA_TZ }).format(new Date()));
  const greeting = greetingHour < 12 ? "Good Morning" : greetingHour < 17 ? "Good Afternoon" : "Good Evening";
  
  const weekDates = useMemo(() => {
    const base = parseDateOnly(todayDate);
    const dayIndex = (base.getUTCDay() + 6) % 7;
    base.setUTCDate(base.getUTCDate() - dayIndex);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base); d.setUTCDate(base.getUTCDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, [todayDate]);

  useEffect(() => {
    let active = true;
    async function loadTasks() {
      if (!userId) {
        setTasks([]);
        return;
      }
      const { data, error } = await supabase
        .from("tasks")
        .select("id, title, task_date, task_time, notes, status")
        .eq("user_id", userId)
        .eq("task_date", selectedDate)
        .order("task_time", { ascending: true });
      if (!active) return;
      if (error) {
        console.error("Tasks load error:", error);
        setTasks([]);
      } else {
        setTasks(data || []);
      }
    }
    loadTasks();
    return () => { active = false; };
  }, [userId, selectedDate]);

  // Today's holiday/exam data is already fetched once by App for reminders.
  // Reuse it here instead of issuing a second pair of identical requests.
  useEffect(() => {
    if (selectedDate === todayDate) {
      setSelectedHoliday(todayHoliday || null);
      setSelectedExam(todayExam || null);
    }
  }, [selectedDate, todayDate, todayHoliday, todayExam]);

  // Only fetch day-specific flags when the user selects a date other than today.
  useEffect(() => {
    if (!userId || selectedDate === todayDate) return;
    let active = true;
    async function loadDayType() {
      const [{ data: holiday, error: holidayError }, { data: exam, error: examError }] = await Promise.all([
        supabase.from("holidays").select("id, holiday_name, start_date, end_date").eq("user_id", userId).lte("start_date", selectedDate).gte("end_date", selectedDate).maybeSingle(),
        supabase.from("exams").select("id, subject, exam_date, exam_time").eq("user_id", userId).eq("exam_date", selectedDate).order("exam_time", { ascending: true }).limit(1).maybeSingle(),
      ]);
      if (!active) return;
      if (holidayError) console.error("Holiday lookup error:", holidayError);
      if (examError) console.error("Exam lookup error:", examError);
      setSelectedHoliday(holiday || null);
      setSelectedExam(exam || null);
    }
    loadDayType();
    return () => { active = false; };
  }, [userId, selectedDate, todayDate]);

  useEffect(() => {
    let mounted = true;
    async function loadClassHistory() {
      if (!userId) { setClassHistory([]); return; }
      const { data, error } = await supabase.from("class_history").select("*").eq("user_id", userId).eq("class_date", selectedDate).order("start_time", { ascending: true });
      if (error) { console.error("Class status history load error:", error); return; }
      if (mounted) setClassHistory(data || []);
    }
    loadClassHistory();
    return () => { mounted = false; };
  }, [userId, selectedDate]);

  useEffect(() => {
    const timer = window.setInterval(() => setStatusNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  function getClassRecord(classItem) {
    return classHistory.find((record) => record.schedule_id === classItem.id);
  }

  function canChangeClassStatus(record) {
    // Past dates can't be marked; the one-hour lock rule itself lives in
    // attendanceRules (single source of truth).
    if (!record) return selectedDate >= todayDate;
    return canChangeAttendance(record, statusNow);
  }

  async function saveClassStatus(classItem, newStatus, topic = "") {
    if (selectedHoliday || selectedExam || !userId) return;
    const existingRecord = getClassRecord(classItem);
    if (existingRecord && !canChangeClassStatus(existingRecord)) return;
    setStatusUpdatingId(classItem.id);
    try {
      const saved = await persistAttendanceStatus({
        userId,
        classItem,
        classDate: selectedDate,
        status: newStatus,
        topic,
        existingRecord,
      });
      setClassHistory((current) => existingRecord
        ? current.map((record) => record.id === existingRecord.id ? saved : record)
        : [...current, saved]);
    } catch (error) {
      console.error("Class status save error:", error);
      alert(error.message?.includes("STATUS_CHANGE_LOCKED") ? "This status is locked. The 1-hour change window has ended." : "Failed to save class status.");
    } finally {
      setStatusUpdatingId(null);
    }
  }

  function chooseClassStatus(classItem, status) {
    if (selectedHoliday || selectedExam) return;
    const record = getClassRecord(classItem);
    if (!canChangeClassStatus(record) || statusUpdatingId === classItem.id) return;
    if (status === "Done") {
      setTopicModal({ open: true, classItem, status, topic: record?.topic_taught || "" });
    } else {
      saveClassStatus(classItem, status);
    }
  }

  async function confirmClassTopic() {
    const { classItem, status, topic } = topicModal;
    if (!classItem) return;
    await saveClassStatus(classItem, status, topic);
    setTopicModal({ open: false, classItem: null, status: null, topic: "" });
  }

  const classes = selectedHoliday || selectedExam ? [] : schedule.filter((item) => item.day_of_week === selectedDay).sort((a,b) => a.start_time.localeCompare(b.start_time));
  const selectedIsToday = selectedDate === todayDate;
  const selectedIsPast = selectedDate < todayDate;

  return <>
    <section className="home-top">
      <div className="home-greeting"><div className="home-greeting-id"><Logo size={46} /><div><span>{greeting}</span><h1>{userName}</h1><p>{formatDateOnly(selectedDate)} • {selectedDay}</p></div></div><button className="home-notify" onClick={onEnableNotifications} aria-label="Notifications">♧</button></div>
      <div className="home-week-label">WEEKLY VIEW <button type="button" onClick={() => onNavigate("profile")}>Profile</button></div>
      <div className="date-scroller">{weekDates.map((date) => { const d=parseDateOnly(date); const day=d.toLocaleDateString("en-US",{weekday:"short",timeZone:"UTC"}); const num=d.getUTCDate(); return <button key={date} className={`date-chip ${selectedDate===date?"active":""}`} onClick={()=>setSelectedDate(date)}><span>{day}</span><strong>{num}</strong></button>; })}</div>
    </section>

    <section className="home-section">
      <div className="home-section-heading"><div><span>YOUR DAY</span><h2>{selectedIsToday ? "Today's Classes" : `${selectedDay}'s Classes`}</h2></div><span>{classes.length} classes</span></div>
      {loading ? <div className="soft-empty">Loading classes...</div> : selectedHoliday ? <div className="special-day-card holiday-day"><strong>{selectedHoliday.holiday_name || "Holiday"}</strong><p>No regular classes on this holiday.</p></div> : selectedExam ? <div className="special-day-card exam-day"><strong>{selectedExam.subject} — Exam</strong><p>{formatDateOnly(selectedExam.exam_date)} • {formatTime(selectedExam.exam_time)}</p><small>No regular classes are shown on an exam day.</small></div> : classes.length===0 ? <div className="soft-empty">No classes scheduled for this day.</div> : <div className="timeline-list">{classes.map((item,index)=>{
        const record = getClassRecord(item);
        const status = record?.status || "Upcoming";
        const editable = canChangeClassStatus(record);
        return <div className="timeline-row" key={item.id}><div className="timeline-time"><strong>{formatTime(item.start_time)}</strong><span>{item.end_time ? formatTime(item.end_time) : ""}</span></div><div className={`timeline-dot dot-${index%4}`}></div><div className="home-class-card"><div className="home-class-main"><span className="class-type-pill">{item.class_type || "Class"}</span><h3>{item.subject}</h3><p>{formatRoom(item.room)}{item.teacher ? ` • ${item.teacher}` : ""}</p><span className={`home-status-label ${getStatusClass(status)}`}>{displayStatus(status)}</span><div className="home-status-buttons">{[["Done","Attended"],["Skip","Missed"],["Cancelled","Cancelled"]].map(([value,label])=><button type="button" key={value} className={`home-status-btn ${getStatusClass(value)} ${status===value?"selected":""}`} disabled={!editable || statusUpdatingId===item.id || selectedDate>todayDate} onClick={()=>chooseClassStatus(item,value)}>{label}</button>)}</div>{record?.topic_taught && <small className="home-topic-saved">Topic: {record.topic_taught}</small>}</div>{selectedIsToday && <span className="today-live">TODAY</span>}</div></div>})}</div>}
    </section>
    {topicModal.open && <div className="topic-modal-backdrop" onClick={()=>setTopicModal({open:false,classItem:null,status:null,topic:""})}><div className="topic-modal" onClick={(e)=>e.stopPropagation()}><div className="topic-modal-header"><div><span className="today-badge">CLASS COMPLETED</span><h2>What was taught today?</h2><p>{topicModal.classItem?.subject} • {formatTime(topicModal.classItem?.start_time || "")}</p></div><button type="button" className="topic-modal-close" onClick={()=>setTopicModal({open:false,classItem:null,status:null,topic:""})}>×</button></div><label className="topic-label">Topic taught (optional)</label><textarea className="topic-textarea" rows="4" placeholder="You can leave this empty" value={topicModal.topic} onChange={(e)=>setTopicModal((current)=>({...current,topic:e.target.value}))}/><div className="topic-modal-actions"><button type="button" className="secondary-button" onClick={()=>setTopicModal({open:false,classItem:null,status:null,topic:""})}>Cancel</button><button type="button" className="primary-button save-button" onClick={confirmClassTopic} disabled={statusUpdatingId===topicModal.classItem?.id}>Save Attended</button></div></div></div>}

    <section className="home-section task-section"><div className="home-section-heading"><div><span>YOUR PLANS</span><h2>{selectedIsToday ? "Today's Tasks" : "Tasks"}</h2></div><button type="button" onClick={()=>onNavigate("manage-tasks")}>+ Add</button></div>{tasks.length===0?<div className="soft-empty">No tasks for this date.</div>:<div className="home-task-list">{tasks.map(task=><div className={`home-task ${task.status === "completed" ? "completed" : ""}`} key={task.id}><span className="task-check">{task.status === "completed" ? "✓" : ""}</span><div><strong>{task.title}</strong><small>{task.task_time ? formatTime(task.task_time) : "Any time"}{task.notes ? ` • ${task.notes}` : ""}</small></div></div>)}</div>}</section>

    {selectedIsPast && <div className="past-note">Past date selected. Your saved history remains in History.</div>}
  </>;
}
