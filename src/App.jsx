import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./services/supabase";
import "./App.css";

const ALL_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const STATUS_OPTIONS = ["Done", "Cancelled", "Skip"];
const SUBJECT_OPTIONS = [
  "Mathematics",
  "Statistics",
  "English",
  "Environmental Studies",
  "Disaster Risk Management",
  "Disasters",
  "Anthropology",
  "Computer Science",
  "Physics",
  "Chemistry",
  "Biology",
  "Economics",
  "Political Science",
  "History",
  "Geography",
  "Psychology",
  "Sociology",
  "Hindi",
  "Communication Skills",
  "Practical",
];
const INDIA_TZ = "Asia/Kolkata";

function getToday() {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: INDIA_TZ,
  }).format(new Date());
}

function getTodayDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TZ,
  }).format(new Date());
}

function getFormattedDate() {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: INDIA_TZ,
  }).format(new Date());
}

function parseDateOnly(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function calculateDaysInclusive(startDate, endDate) {
  if (!startDate || !endDate) return 0;
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  const difference = end.getTime() - start.getTime();
  return difference >= 0 ? Math.floor(difference / 86400000) + 1 : 0;
}

function formatDateOnly(dateString) {
  if (!dateString) return "";
  return parseDateOnly(dateString).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatHolidayRange(holiday) {
  if (!holiday) return "";
  if (holiday.start_date === holiday.end_date) return formatDateOnly(holiday.start_date);
  return `${formatDateOnly(holiday.start_date)} – ${formatDateOnly(holiday.end_date)}`;
}

function formatTime(time) {
  return time ? time.slice(0, 5) : "";
}

function formatRoom(room) {
  return room?.trim() ? `Room ${room.trim()}` : "Room not set";
}

function displayStatus(status) {
  if (status === "Done") return "Attended";
  if (status === "Skip") return "Missed";
  return status;
}

function getStatusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [page, setPage] = useState("home");
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState("");
  const [notificationPermission, setNotificationPermission] = useState(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );
  const [todayHoliday, setTodayHoliday] = useState(null);
  const [todayExam, setTodayExam] = useState(null);
  const userId = session?.user?.id;

  async function enableNotifications() {
    if (typeof Notification === "undefined") return alert("This browser does not support notifications.");
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission !== "granted") alert("Notifications are blocked. Please allow notifications for this site.");
  }

  useEffect(() => {
    let mounted = true;
    async function getSession() {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(currentSession);
      setAuthLoading(false);
    }
    getSession();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => setSession(currentSession));
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    async function loadSchedule() {
      if (!userId) { setSchedule([]); setLoading(false); return; }
      setLoading(true); setScheduleError("");
      const { data, error } = await supabase.from("weekly_schedule").select("*").eq("user_id", userId).order("start_time", { ascending: true });
      if (error) { console.error(error); setScheduleError("Failed to load your schedule."); setSchedule([]); }
      else setSchedule(data || []);
      setLoading(false);
    }
    loadSchedule();
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let mounted = true;
    async function loadDayFlags() {
      const todayDate = getTodayDate();
      const [{ data: holiday }, { data: exam }] = await Promise.all([
        supabase.from("holidays").select("*").eq("user_id", userId).lte("start_date", todayDate).gte("end_date", todayDate).maybeSingle(),
        supabase.from("exams").select("*").eq("user_id", userId).eq("exam_date", todayDate).order("exam_time", { ascending: true }).limit(1).maybeSingle(),
      ]);
      if (mounted) { setTodayHoliday(holiday || null); setTodayExam(exam || null); }
    }
    loadDayFlags();
    const interval = setInterval(loadDayFlags, 60000);
    return () => { mounted = false; clearInterval(interval); };
  }, [userId]);

  useEffect(() => {
    if (!userId || typeof Notification === "undefined") return;
    function checkClassReminders() {
      if (Notification.permission !== "granted" || todayHoliday || todayExam) return;
      const todayDate = getTodayDate();
      const now = Date.now();
      schedule.forEach((item) => {
        if (!item.start_time) return;
        const classStart = new Date(`${todayDate}T${formatTime(item.start_time)}:00+05:30`).getTime();
        const reminderTime = classStart - 5 * 60 * 1000;
        const reminderKey = `college_schedule_reminder_${todayDate}_${item.id}`;
        if (now >= reminderTime && now < classStart && !localStorage.getItem(reminderKey)) {
          const roomText = item.room?.trim() ? ` in Room ${item.room.trim()}` : "";
          new Notification("Class Reminder", { body: `${item.subject} at ${formatTime(item.start_time)}${roomText}. Your class starts in 5 minutes.`, tag: reminderKey });
          localStorage.setItem(reminderKey, "1");
        }
      });
    }
    checkClassReminders();
    const interval = setInterval(checkClassReminders, 15000);
    return () => clearInterval(interval);
  }, [userId, schedule, todayHoliday, todayExam]);

  function navigate(nextPage) { setPage(nextPage); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function isManagePage() { return page === "manage" || page.startsWith("manage-"); }
  function isHistoryPage() { return page === "history"; }
  function isSchedulePage() { return page === "schedules"; }

  async function logout() {
    const { error } = await supabase.auth.signOut();
    if (error) alert("Failed to logout.");
  }

  if (authLoading) return <div className="screen-message">Loading...</div>;
  if (!session) return <AuthPage />;

  return (
    <div className="app redesigned-app">
      <main className="main redesigned-main">
        {scheduleError && <div className="error-banner">{scheduleError}</div>}

        {page === "home" && <HomePage userId={userId} schedule={schedule} loading={loading} onNavigate={navigate} userName={session.user.user_metadata?.display_name || session.user.user_metadata?.full_name || "Student"} onEnableNotifications={enableNotifications} />}
        {page === "manage" && <ManageHub onNavigate={navigate} />}
        {page === "manage-classes" && <PageShell title="Manage Classes" back={() => navigate("manage")}><ManagePage schedule={schedule} userId={userId} onScheduleChange={setSchedule} /></PageShell>}
        {page === "manage-exams" && <PageShell title="Manage Exams" back={() => navigate("manage")}><StudyPage userId={userId} /></PageShell>}
        {page === "manage-holidays" && <PageShell title="Manage Holidays" back={() => navigate("manage")}><HolidayPage userId={userId} /></PageShell>}
        {page === "manage-tasks" && <PageShell title="Manage Tasks" back={() => navigate("manage")}><TaskPage userId={userId} /></PageShell>}
        {page === "history" && <HistoryPage userId={userId} />}
        {page === "schedules" && <AllSchedulesPage userId={userId} schedule={schedule} />}
        {page === "profile" && <ProfilePage session={session} onLogout={logout} />}
      </main>

      <nav className="bottom-nav" aria-label="Main navigation">
        <button className={`bottom-nav-item ${page === "home" ? "active" : ""}`} onClick={() => navigate("home")} aria-label="Home" title="Home"><span className="nav-icon home-icon">⌂</span></button>
        <button className={`bottom-nav-item ${isManagePage() ? "active" : ""}`} onClick={() => navigate("manage")} aria-label="Manage" title="Manage"><span className="nav-icon plus-icon">＋</span></button>
        <button className={`bottom-nav-item ${isHistoryPage() ? "active" : ""}`} onClick={() => navigate("history")} aria-label="History" title="History"><span className="nav-icon">◷</span></button>
        <button className={`bottom-nav-item ${isSchedulePage() ? "active" : ""}`} onClick={() => navigate("schedules")} aria-label="All schedules" title="All schedules"><span className="nav-icon">▦</span></button>
        <button className={`bottom-nav-item ${page === "profile" ? "active" : ""}`} onClick={() => navigate("profile")} aria-label="Profile" title="Profile"><span className="nav-icon">◉</span></button>
      </nav>
    </div>
  );
}

function PageShell({ title, back, children }) {
  return <>
    <header className="mobile-page-header"><button type="button" onClick={back} className="back-button">‹</button><div><span>COLLEGE ORGANIZER</span><h1>{title}</h1></div></header>
    {children}
  </>;
}

function HomePage({ userId, schedule, loading, onNavigate, userName, onEnableNotifications }) {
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
    async function loadTasks() {
      if (!userId) return setTasks([]);
      const { data, error } = await supabase.from("tasks").select("*").eq("user_id", userId).eq("task_date", selectedDate).order("task_time", { ascending: true });
      if (!error) setTasks(data || []); else setTasks([]);
    }
    loadTasks();
  }, [userId, selectedDate]);

  useEffect(() => {
    async function loadDayType() {
      if (!userId) return;
      const [{ data: holiday }, { data: exam }] = await Promise.all([
        supabase.from("holidays").select("*").eq("user_id", userId).lte("start_date", selectedDate).gte("end_date", selectedDate).maybeSingle(),
        supabase.from("exams").select("*").eq("user_id", userId).eq("exam_date", selectedDate).order("exam_time", { ascending: true }).limit(1).maybeSingle(),
      ]);
      setSelectedHoliday(holiday || null);
      setSelectedExam(exam || null);
    }
    loadDayType();
  }, [userId, selectedDate]);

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
    if (!record) return selectedDate >= todayDate;
    if (!record.status_set_at) return record.status === "Upcoming";
    return statusNow < new Date(record.status_set_at).getTime() + 60 * 60 * 1000;
  }

  async function saveClassStatus(classItem, newStatus, topic = "") {
    if (selectedHoliday || selectedExam || !userId) return;
    const existingRecord = getClassRecord(classItem);
    if (existingRecord && !canChangeClassStatus(existingRecord)) return;
    setStatusUpdatingId(classItem.id);
    const payload = {
      user_id: userId,
      schedule_id: classItem.id,
      class_date: selectedDate,
      day_of_week: classItem.day_of_week,
      start_time: classItem.start_time,
      end_time: classItem.end_time || null,
      subject: classItem.subject,
      class_type: classItem.class_type || null,
      room: classItem.room || null,
      teacher: classItem.teacher || null,
      notes: classItem.notes || null,
      topic_taught: newStatus === "Done" ? (topic.trim() || null) : (existingRecord?.topic_taught ?? null),
      status: newStatus,
      status_set_at: existingRecord?.status_set_at ?? null,
    };
    let result;
    if (existingRecord) {
      result = await supabase.from("class_history").update(payload).eq("id", existingRecord.id).eq("user_id", userId).select().single();
    } else {
      payload.status_set_at = new Date().toISOString();
      result = await supabase.from("class_history").insert([payload]).select().single();
    }
    if (result.error) {
      console.error("Class status save error:", result.error);
      alert(result.error.message?.includes("STATUS_CHANGE_LOCKED") ? "This status is locked. The 1-hour change window has ended." : "Failed to save class status.");
      setStatusUpdatingId(null);
      return;
    }
    setClassHistory((current) => existingRecord ? current.map((record) => record.id === existingRecord.id ? result.data : record) : [...current, result.data]);
    setStatusUpdatingId(null);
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
      <div className="home-greeting"><div><span>{greeting}</span><h1>{userName}</h1><p>{formatDateOnly(selectedDate)} • {selectedDay}</p></div><button className="home-notify" onClick={onEnableNotifications} aria-label="Notifications">♧</button></div>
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

function ManageHub({ onNavigate }) {
  const actions = [
    ["classes", "▦", "Classes", "Set your weekly timetable"],
    ["tasks", "✓", "Tasks", "Plan assignments and daily work"],
    ["exams", "◷", "Exams", "Add past, present or future exams"],
    ["holidays", "H", "Holidays", "Add, edit or delete holidays"],
  ];
  return <>
    <header className="page-hero"><span>ORGANIZE</span><h1>Manage everything</h1><p>Classes, tasks, exams and holidays in one place.</p></header>
    <section className="manage-grid">{actions.map(([id,icon,title,text])=><button className="manage-card" key={id} onClick={()=>onNavigate(`manage-${id}`)}><span className="manage-card-icon">{icon}</span><div><h2>{title}</h2><p>{text}</p></div><b>›</b></button>)}</section>
  </>;
}

function AllSchedulesPage({ userId, schedule }) {
  const [tasks, setTasks] = useState([]); const [exams, setExams] = useState([]); const [holidays, setHolidays] = useState([]);
  useEffect(()=>{ async function load(){ if(!userId)return; const [{data:t},{data:e},{data:h}] = await Promise.all([supabase.from("tasks").select("*").eq("user_id",userId).order("task_date",{ascending:true}),supabase.from("exams").select("*").eq("user_id",userId).order("exam_date",{ascending:true}),supabase.from("holidays").select("*").eq("user_id",userId).order("start_date",{ascending:true})]); setTasks(t||[]);setExams(e||[]);setHolidays(h||[]);} load(); },[userId]);
  return <><header className="page-hero"><span>ALL SCHEDULES</span><h1>Everything at a glance</h1><p>Classes, tasks, exams and holidays together.</p></header><section className="schedule-summary-grid"><div className="schedule-panel"><div className="panel-title"><span>CLASSES</span><strong>{schedule.length}</strong></div>{ALL_DAYS.map(day=><div className="compact-day" key={day}><b>{day}</b>{schedule.filter(x=>x.day_of_week===day).sort((a,b)=>a.start_time.localeCompare(b.start_time)).map(x=><div key={x.id}><span>{formatTime(x.start_time)}</span><strong>{x.subject}</strong></div>)}</div>)}</div><div className="schedule-panel"><div className="panel-title"><span>UPCOMING & PLANNED</span><strong>{tasks.length+exams.length+holidays.length}</strong></div>{exams.map(x=><div className="plan-row" key={`e${x.id}`}><span>EXAM</span><div><strong>{x.subject}</strong><small>{formatDateOnly(x.exam_date)} • {formatTime(x.exam_time)}</small></div></div>)}{tasks.map(x=><div className="plan-row" key={`t${x.id}`}><span>TASK</span><div><strong>{x.title}</strong><small>{formatDateOnly(x.task_date)}{x.task_time?` • ${formatTime(x.task_time)}`:""}</small></div></div>)}{holidays.map(x=><div className="plan-row" key={`h${x.id}`}><span>HOLIDAY</span><div><strong>{x.holiday_name||"Holiday"}</strong><small>{formatHolidayRange(x)}</small></div></div>)}</div></section></>;
}

function ProfilePage({ session, onLogout }) {
  const metadata = session.user.user_metadata || {};
  const [name,setName] = useState(metadata.display_name || metadata.full_name || "Student");
  const [course,setCourse] = useState(metadata.course || "");
  const [college,setCollege] = useState(metadata.college || "");
  const [department,setDepartment] = useState(metadata.department || "");
  const [avatar,setAvatar] = useState(metadata.avatar_url || "");
  const [avatarPath,setAvatarPath] = useState(metadata.avatar_path || "");
  const [selectedFile,setSelectedFile] = useState(null);
  const [saving,setSaving] = useState(false);
  const [uploading,setUploading] = useState(false);
  const [previewUrl,setPreviewUrl] = useState(metadata.avatar_url || "");
  const fileInputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function loadAvatar() {
      if (!avatarPath) {
        setPreviewUrl(avatar || "");
        return;
      }
      const { data, error } = await supabase.storage.from("avatars").createSignedUrl(avatarPath, 60 * 60);
      if (!cancelled) setPreviewUrl(!error && data?.signedUrl ? data.signedUrl : (avatar || ""));
    }
    loadAvatar();
    return () => { cancelled = true; };
  }, [avatarPath, avatar]);

  useEffect(() => {
    return () => {
      if (selectedFile?.preview) URL.revokeObjectURL(selectedFile.preview);
    };
  }, [selectedFile]);

  function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Please select an image file.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("Profile photo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }
    const preview = URL.createObjectURL(file);
    setSelectedFile({ file, preview });
    setPreviewUrl(preview);
  }

  async function uploadPhoto() {
    if (!selectedFile) return avatarPath;
    setUploading(true);
    const file = selectedFile.file;
    const extension = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${session.user.id}/avatar-${Date.now()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("avatars").upload(path, file, {
      upsert: false,
      contentType: file.type,
      cacheControl: "3600",
    });
    if (uploadError) {
      setUploading(false);
      alert(uploadError.message);
      return null;
    }
    if (avatarPath) {
      await supabase.storage.from("avatars").remove([avatarPath]);
    }
    setAvatarPath(path);
    setSelectedFile(null);
    setUploading(false);
    return path;
  }

  async function save(e){
    e.preventDefault();
    setSaving(true);
    const path = await uploadPhoto();
    if (selectedFile && !path) {
      setSaving(false);
      return;
    }
    const nextPath = path || avatarPath || null;
    const { error } = await supabase.auth.updateUser({data:{
      display_name:name.trim(),
      course:course.trim(),
      college:college.trim(),
      department:department.trim(),
      avatar_path:nextPath,
      avatar_url:nextPath ? "" : avatar.trim(),
    }});
    setSaving(false);
    if(error) alert(error.message); else alert("Profile saved.");
  }

  async function removePhoto() {
    if (!avatarPath && !avatar) return;
    setSaving(true);
    if (avatarPath) await supabase.storage.from("avatars").remove([avatarPath]);
    const { error } = await supabase.auth.updateUser({ data: { avatar_path: null, avatar_url: "" } });
    setAvatarPath("");
    setAvatar("");
    setPreviewUrl("");
    setSelectedFile(null);
    setSaving(false);
    if (error) alert(error.message);
  }

  const displayedAvatar = selectedFile?.preview || previewUrl;

  return <>
    <header className="profile-hero">
      <div className="avatar-large profile-avatar-wrap">
        {displayedAvatar ? <img src={displayedAvatar} alt="Profile"/> : (name||"S").slice(0,1).toUpperCase()}
        <button type="button" className="avatar-camera-button" onClick={()=>fileInputRef.current?.click()} aria-label="Upload profile photo" title="Upload profile photo">＋</button>
      </div>
      <span>PROFILE</span><h1>{name || "Student"}</h1><p>{course || "Add your course"}</p>
    </header>
    <form className="profile-form" onSubmit={save}>
      <div className="photo-upload-row">
        <div><strong>Profile photo</strong><small>Upload from your device · JPG, PNG or WebP · max 5 MB</small></div>
        <div className="photo-upload-actions">
          <button type="button" className="secondary-button" onClick={()=>fileInputRef.current?.click()}>{selectedFile ? "Change Photo" : "Upload Photo"}</button>
          {(displayedAvatar || avatarPath || avatar) && <button type="button" className="danger-outline-button" onClick={removePhoto}>Remove</button>}
        </div>
        <input ref={fileInputRef} className="hidden-file-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={choosePhoto}/>
      </div>
      <label>Name<input value={name} onChange={e=>setName(e.target.value)} required/></label>
      <label>Class / Course<input value={course} onChange={e=>setCourse(e.target.value)} placeholder="B.Sc. 1st Year"/></label>
      <label>School / College<input value={college} onChange={e=>setCollege(e.target.value)}/></label>
      <label>Department <small>(optional)</small><input value={department} onChange={e=>setDepartment(e.target.value)}/></label>
      <label>Email<input value={session.user.email||""} readOnly/></label>
      <button className="primary-button" disabled={saving || uploading}>{saving || uploading ? (uploading ? "Uploading photo..." : "Saving...") : "Save Profile"}</button>
    </form>
    <button className="logout-modern" onClick={onLogout}>Logout</button>
  </>;
}

function TaskPage({ userId }) {
  const [tasks,setTasks]=useState([]); const [title,setTitle]=useState(""); const [date,setDate]=useState(getTodayDate()); const [time,setTime]=useState(""); const [notes,setNotes]=useState(""); const [editing,setEditing]=useState(null); const [saving,setSaving]=useState(false);
  async function load(){const {data,error}=await supabase.from("tasks").select("*").eq("user_id",userId).order("task_date",{ascending:true}).order("task_time",{ascending:true});if(!error)setTasks(data||[]);else setTasks([]);}
  useEffect(()=>{if(userId)load();},[userId]);
  function reset(){setTitle("");setDate(getTodayDate());setTime("");setNotes("");setEditing(null);}
  async function save(e){e.preventDefault();if(!title.trim())return;setSaving(true);const payload={user_id:userId,title:title.trim(),task_date:date,task_time:time||null,notes:notes.trim()||null,status:"pending"};const result=editing?await supabase.from("tasks").update(payload).eq("id",editing).eq("user_id",userId).select().single():await supabase.from("tasks").insert(payload).select().single();setSaving(false);if(result.error){alert(result.error.message);return;}if(editing)setTasks(x=>x.map(t=>t.id===editing?result.data:t));else setTasks(x=>[...x,result.data]);reset();}
  async function toggle(task){const status=task.status==="completed"?"pending":"completed";const {data,error}=await supabase.from("tasks").update({status}).eq("id",task.id).eq("user_id",userId).select().single();if(!error)setTasks(x=>x.map(t=>t.id===task.id?data:t));}
  async function remove(task){if(!confirm(`Delete ${task.title}?`))return;const {error}=await supabase.from("tasks").delete().eq("id",task.id).eq("user_id",userId);if(!error)setTasks(x=>x.filter(t=>t.id!==task.id));}
  return <><section className="task-manager"><div className="page-hero compact"><span>TASKS</span><h1>{editing?"Edit task":"Add a task"}</h1></div><form className="task-form" onSubmit={save}><input placeholder="Task title" value={title} onChange={e=>setTitle(e.target.value)} required/><input type="date" value={date} onChange={e=>setDate(e.target.value)} required/><input type="time" value={time} onChange={e=>setTime(e.target.value)}/><input placeholder="Notes (optional)" value={notes} onChange={e=>setNotes(e.target.value)}/><button className="primary-button" disabled={saving}>{saving?"Saving...":editing?"Save Changes":"Add Task"}</button>{editing&&<button type="button" className="secondary-button" onClick={reset}>Cancel</button>}</form></section><section className="task-manager-list"><div className="panel-title"><span>ALL TASKS</span><strong>{tasks.length}</strong></div>{tasks.length===0?<div className="soft-empty">No tasks yet.</div>:tasks.map(task=><div className={`task-manager-row ${task.status==="completed"?"completed":""}`} key={task.id}><button className="task-check-button" onClick={()=>toggle(task)}>{task.status==="completed"?"✓":""}</button><div><strong>{task.title}</strong><small>{formatDateOnly(task.task_date)}{task.task_time?` • ${formatTime(task.task_time)}`:""}{task.notes?` • ${task.notes}`:""}</small></div><button onClick={()=>{setEditing(task.id);setTitle(task.title);setDate(task.task_date);setTime(formatTime(task.task_time));setNotes(task.notes||"");}}>Edit</button><button className="danger-text" onClick={()=>remove(task)}>Delete</button></div>)}</section></>;
}

function TodayPage({ today, schedule, loading, userId }) {
  const [history, setHistory] = useState([]);
  const [updatingId, setUpdatingId] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [holiday, setHoliday] = useState(null);
  const [exam, setExam] = useState(null);
  const [holidayLoading, setHolidayLoading] = useState(true);
  const [examLoading, setExamLoading] = useState(true);
  const [topicModal, setTopicModal] = useState({ open: false, classItem: null, status: null, topic: "" });

  const todayDate = getTodayDate();

  const classes = useMemo(
    () =>
      schedule
        .filter((item) => item.day_of_week === today)
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [schedule, today]
  );

  useEffect(() => {
    let mounted = true;

    async function loadHistoryAndHoliday() {
      if (!userId) {
        setHistory([]);
        setHoliday(null);
        setExam(null);
        setHolidayLoading(false);
        setExamLoading(false);
        return;
      }

      const { data: holidayData, error: holidayError } = await supabase
        .from("holidays")
        .select("*")
        .eq("user_id", userId)
        .lte("start_date", todayDate)
        .gte("end_date", todayDate)
        .maybeSingle();

      const { data: examData, error: examError } = await supabase
        .from("exams")
        .select("*")
        .eq("user_id", userId)
        .eq("exam_date", todayDate)
        .order("exam_time", { ascending: true })
        .limit(1)
        .maybeSingle();

      // If today is a holiday, make sure only TODAY's holiday classes are recorded.
      if (holidayData) {
        const { error: holidayRecordError } = await supabase.rpc("record_holiday_classes_for_date", { p_date: todayDate });
        if (holidayRecordError) console.error("Holiday class recording error:", holidayRecordError);
      }

      const { data: historyData, error: historyError } = await supabase
        .from("class_history")
        .select("*")
        .eq("user_id", userId)
        .eq("class_date", todayDate)
        .order("start_time", { ascending: true });

      if (historyError) console.error("History load error:", historyError);
      if (holidayError) console.error("Holiday load error:", holidayError);
      if (examError) console.error("Exam load error:", examError);

      if (mounted) {
        setHistory(historyData || []);
        setHoliday(holidayData || null);
        setExam(examData || null);
        setHolidayLoading(false);
        setExamLoading(false);
      }
    }

    loadHistoryAndHoliday();

    return () => {
      mounted = false;
    };
  }, [todayDate, userId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  function getRecord(classItem) {
    return history.find((item) => item.schedule_id === classItem.id);
  }

  function canModify(record) {
    if (!record) return true;
    if (!record.status_set_at) return record.status === "Upcoming";
    const setAt = new Date(record.status_set_at).getTime();
    return Number.isFinite(setAt) && now < setAt + 60 * 60 * 1000;
  }

  function getLockText(record) {
    if (!record) return "";
    if (!record.status_set_at) {
      return record.status === "Upcoming" ? "Choose a status" : "Locked";
    }
    const remaining =
      new Date(record.status_set_at).getTime() + 60 * 60 * 1000 - now;
    if (remaining <= 0) return "Locked";
    return `${Math.max(1, Math.ceil(remaining / 60000))} min left to change`;
  }

  async function saveStatus(classItem, newStatus, topic = "") {
    if (holiday || exam) return;
    const existingRecord = getRecord(classItem);
    if (existingRecord && !canModify(existingRecord)) return;

    setUpdatingId(classItem.id);
    const historyData = {
      user_id: userId,
      schedule_id: classItem.id,
      class_date: todayDate,
      day_of_week: classItem.day_of_week,
      start_time: classItem.start_time,
      end_time: classItem.end_time,
      subject: classItem.subject,
      class_type: classItem.class_type,
      room: classItem.room || null,
      teacher: classItem.teacher || null,
      notes: classItem.notes || null,
      topic_taught: newStatus === "Done" ? (topic.trim() || null) : (existingRecord?.topic_taught ?? null),
      status: newStatus,
      status_set_at: existingRecord?.status_set_at ?? null,
    };

    let result;
    if (existingRecord) {
      result = await supabase
        .from("class_history")
        .update(historyData)
        .eq("id", existingRecord.id)
        .eq("user_id", userId)
        .select()
        .single();
    } else {
      historyData.status_set_at = new Date().toISOString();
      result = await supabase.from("class_history").insert([historyData]).select().single();
    }

    if (result.error) {
      console.error("Status update error:", result.error);
      alert(
        result.error.message?.includes("STATUS_CHANGE_LOCKED")
          ? "This status is locked. The 1-hour change window has ended."
          : "Failed to update class status."
      );
      setUpdatingId(null);
      return;
    }

    setHistory((current) =>
      existingRecord
        ? current.map((item) => item.id === existingRecord.id ? result.data : item)
        : [...current, result.data]
    );
    setUpdatingId(null);
  }

  function updateStatus(classItem, newStatus) {
    if (holiday || exam) return;
    const existingRecord = getRecord(classItem);
    if (existingRecord && !canModify(existingRecord)) return;

    if (newStatus === "Done") {
      setTopicModal({
        open: true,
        classItem,
        status: newStatus,
        topic: existingRecord?.topic_taught || "",
      });
      return;
    }

    saveStatus(classItem, newStatus);
  }

  async function confirmTopic() {
    const { classItem, status, topic } = topicModal;
    if (!classItem) return;
    setTopicModal({ open: false, classItem: null, status: null, topic: "" });
    await saveStatus(classItem, status, topic);
  }

  return (
    <>
      {topicModal.open && (
        <div className="topic-modal-backdrop" onClick={() => setTopicModal({ open: false, classItem: null, status: null, topic: "" })}>
          <div className="topic-modal" onClick={(e) => e.stopPropagation()}>
            <div className="topic-modal-header">
              <div><span className="today-badge">CLASS COMPLETED</span><h2>What was taught today?</h2><p>{topicModal.classItem?.subject} • {formatTime(topicModal.classItem?.start_time || "")}</p></div>
              <button type="button" className="topic-modal-close" onClick={() => setTopicModal({ open: false, classItem: null, status: null, topic: "" })}>×</button>
            </div>
            <label className="topic-label">Topic taught</label>
            <textarea className="topic-textarea" autoFocus rows="5" placeholder="e.g. Types of Matrices and their properties" value={topicModal.topic} onChange={(e) => setTopicModal((current) => ({ ...current, topic: e.target.value }))} />
            <div className="topic-modal-actions">
              <button type="button" className="secondary-button" onClick={() => setTopicModal({ open: false, classItem: null, status: null, topic: "" })}>Cancel</button>
              <button type="button" className="primary-button save-button" onClick={confirmTopic} disabled={updatingId === topicModal.classItem?.id}>Save Done</button>
            </div>
          </div>
        </div>
      )}
      <section className={`welcome-card ${holiday ? "holiday-card" : exam ? "exam-card" : ""}`}>
        <div>
          <span className="today-badge">TODAY</span>
          <h2>{today}</h2>
          <div className="today-date-row">
            <p>{todayDate}</p>
            {holiday && <span className="today-holiday-pill">Holiday</span>}
            {exam && <span className="today-exam-pill">Exam Day</span>}
          </div>
        </div>
        <div className="class-count">
          <strong>{holiday || exam ? 0 : classes.length}</strong>
          <span>{holiday ? "Holiday" : exam ? "Exam Day" : "Classes"}</span>
        </div>
      </section>

      {exam && !holiday && (
        <section className="exam-banner">
          <div>
            <strong>{exam.subject} — Exam</strong>
            <p>{exam.exam_time ? `Exam time: ${formatTime(exam.exam_time)}` : "Exam scheduled today"}{exam.exam_type ? ` • ${exam.exam_type}` : ""}</p>
          </div>
          <span>EXAM DAY</span>
        </section>
      )}

      {holiday && (
        <section className="holiday-banner">
          <div>
            <strong>{holiday.holiday_name || "Holiday"}</strong>
            <p>{formatHolidayRange(holiday)} • {holiday.days_count} day{holiday.days_count === 1 ? "" : "s"}. No classes are shown today.</p>
          </div>
          <span>Holiday</span>
        </section>
      )}

      <section className="section">
        <div className="section-heading">
          <h2>{holiday ? "Holiday" : exam ? "Exam Day" : "Today's Schedule"}</h2>
          <span>{holiday ? holiday.holiday_name || "No class today" : exam ? "No classes today" : `${classes.length} classes`}</span>
        </div>

        {loading || holidayLoading ? (
          <div className="empty-state"><h3>Loading schedule...</h3><p>Fetching today's information.</p></div>
        ) : holiday ? (
          <div className="empty-state holiday-empty-state">
            <h3>Today is a holiday</h3>
            <p>Your classes are saved in Holiday History and are not included in attendance or reminders.</p>
          </div>
        ) : exam ? (
          <div className="empty-state exam-empty-state">
            <h3>{exam.subject} exam today</h3>
            <p>No regular classes are shown on an exam day. The exam is saved in your history.</p>
            {exam.exam_time && <strong className="exam-time-large">{formatTime(exam.exam_time)}</strong>}
          </div>
        ) : classes.length === 0 ? (
          <div className="empty-state"><h3>No classes today</h3><p>There are no classes scheduled for today.</p></div>
        ) : (
          <div className="class-list">
            {classes.map((item) => {
              const record = getRecord(item);
              const status = record?.status || "Upcoming";
              const editable = canModify(record);
              const lockText = getLockText(record);
              return (
                <div className="class-card" key={item.id}>
                  <div className="class-time">{formatTime(item.start_time)}{item.end_time && <small>{formatTime(item.end_time)}</small>}</div>
                  <div className="class-info">
                    <h3>{item.subject}</h3>
                    <span>{item.class_type || "Other"}</span>
                    <div className="class-meta"><span>{formatRoom(item.room)}</span>{item.teacher && <span>{item.teacher}</span>}</div>
                  </div>
                  <div className="status-controls">
                    <div className="status-main"><span className={`class-status ${getStatusClass(status)}`}>{displayStatus(status)}</span>{lockText && <small className="status-lock-text">{lockText}</small>}</div>
                    <div className="status-buttons">
                      {STATUS_OPTIONS.map((option) => (
                        <button key={option} className={`status-btn ${status === option ? "selected" : ""} ${!editable ? "locked" : ""}`} disabled={updatingId === item.id || !editable} onClick={() => updateStatus(item, option)}>{displayStatus(option)}</button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

function SchedulePage({ schedule }) {
  return (
    <section className="schedule-grid">
      {ALL_DAYS.map((day) => {
        const dayClasses = schedule
          .filter((item) => item.day_of_week === day)
          .sort((a, b) => a.start_time.localeCompare(b.start_time));

        return (
          <div className="day-card" key={day}>
            <div className="day-header">
              <h2>{day}</h2>
              <span>{dayClasses.length}</span>
            </div>

            <div className="day-classes">
              {dayClasses.length === 0 ? (
                <p className="no-day-classes">No classes</p>
              ) : (
                dayClasses.map((item) => (
                  <div className="mini-class" key={item.id}>
                    <strong>
                      {formatTime(item.start_time)}
                      {item.end_time && ` - ${formatTime(item.end_time)}`}
                    </strong>

                    <div>
                      <b>{item.subject}</b>
                      <small>{item.class_type || "Other"}</small>
                      <small>{formatRoom(item.room)}</small>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function HistoryPage({ userId }) {
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [history, setHistory] = useState([]);
  const [holidayDates, setHolidayDates] = useState(new Set());
  const [examDates, setExamDates] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [historyTab, setHistoryTab] = useState("classes");

  async function loadHistory(date = "", subject = selectedSubject) {
    setLoading(true);
    if (!userId) {
      setHistory([]);
      setHolidayDates(new Set());
      setExamDates(new Set());
      setLoading(false);
      return;
    }

    const todayDate = getTodayDate();
    let historyQuery = supabase
      .from("class_history")
      .select("*")
      .eq("user_id", userId)
      .order("class_date", { ascending: false })
      .order("start_time", { ascending: true });

    if (date) historyQuery = historyQuery.eq("class_date", date);
    if (subject.trim()) historyQuery = historyQuery.ilike("subject", `%${subject.trim()}%`);

    // Holidays are used only to hide holiday dates from normal Class History.
    // Their actual records are shown separately on the Holiday List page.
    const holidayQuery = supabase
      .from("holidays")
      .select("start_date,end_date")
      .eq("user_id", userId)
      .lte("start_date", todayDate);

    const examQuery = supabase
      .from("exams")
      .select("exam_date")
      .eq("user_id", userId)
      .lte("exam_date", todayDate);

    // Load the original class history independently. Optional newer tables
    // (holidays/exams) must never prevent legacy class history from loading.
    const [historyResult, holidayResult, examResult] = await Promise.all([historyQuery, holidayQuery, examQuery]);

    if (historyResult.error) {
      console.error("History load error:", historyResult.error);
      alert(`Failed to load class history: ${historyResult.error.message}`);
      setLoading(false);
      return;
    }

    // If an optional table/migration is unavailable, keep the class history
    // visible instead of returning an empty History page.
    if (holidayResult.error) {
      console.warn("Holiday filter unavailable; keeping class history visible:", holidayResult.error);
    }
    if (examResult.error) {
      console.warn("Exam filter unavailable; keeping class history visible:", examResult.error);
    }

    const dates = new Set();
    (holidayResult.data || []).forEach((holiday) => {
      let current = holiday.start_date;
      while (current <= holiday.end_date && current <= todayDate) {
        dates.add(current);
        const next = parseDateOnly(current);
        next.setUTCDate(next.getUTCDate() + 1);
        current = next.toISOString().slice(0, 10);
      }
    });

    const examDateSet = new Set((examResult.data || []).map((item) => item.exam_date));
    setHistory(historyResult.data || []);
    setHolidayDates(dates);
    setExamDates(examDateSet);
    setLoading(false);
  }

  useEffect(() => { loadHistory(); }, [userId]);

  function handleSearch() { loadHistory(selectedDate, selectedSubject); }
  function clearSearch() {
    setSelectedDate("");
    setSelectedSubject("");
    loadHistory("", "");
  }

  const visibleHistory = history.filter((item) => !holidayDates.has(item.class_date) && !examDates.has(item.class_date));
  const normalizedSubjectSearch = selectedSubject.trim().toLowerCase();
  const displayedHistory = normalizedSubjectSearch
    ? visibleHistory.filter((item) => (item.subject || "").toLowerCase().includes(normalizedSubjectSearch))
    : visibleHistory;

  const groupedHistory = displayedHistory.reduce((groups, item) => {
    if (!groups[item.class_date]) groups[item.class_date] = [];
    groups[item.class_date].push(item);
    return groups;
  }, {});

  function formatDate(dateString) {
    return parseDateOnly(dateString).toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  return (
    <>
      <div className="history-tab-switcher" role="tablist" aria-label="History type">
        <button
          type="button"
          role="tab"
          aria-selected={historyTab === "classes"}
          className={`history-tab-button ${historyTab === "classes" ? "active" : ""}`}
          onClick={() => setHistoryTab("classes")}
        >
          Class History
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={historyTab === "holidays"}
          className={`history-tab-button ${historyTab === "holidays" ? "active" : ""}`}
          onClick={() => setHistoryTab("holidays")}
        >
          Holiday History
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={historyTab === "exams"}
          className={`history-tab-button ${historyTab === "exams" ? "active" : ""}`}
          onClick={() => setHistoryTab("exams")}
        >
          Exam History
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={historyTab === "tasks"}
          className={`history-tab-button ${historyTab === "tasks" ? "active" : ""}`}
          onClick={() => setHistoryTab("tasks")}
        >
          Task History
        </button>
      </div>

      {historyTab === "holidays" ? (
        <HolidayHistoryPanel userId={userId} />
      ) : historyTab === "exams" ? (
        <ExamHistoryPanel userId={userId} />
      ) : historyTab === "tasks" ? (
        <TaskHistoryPanel userId={userId} />
      ) : (
        <>
      <section className="search-card">
        <div>
          <h2>Search History</h2>
          <p>Search by date or subject to see your class record and progress.</p>
        </div>
        <div className="search-area history-search-area">
          <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
          <input
            type="text"
            list="history-subject-options"
            placeholder="Search subject..."
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
          />
          <datalist id="history-subject-options">
            {SUBJECT_OPTIONS.map((subject) => <option key={subject} value={subject} />)}
          </datalist>
          <button onClick={handleSearch}>Search</button>
          {(selectedDate || selectedSubject) && <button onClick={clearSearch}>Clear</button>}
        </div>
      </section>

      {loading ? (
        <div className="empty-state"><h3>Loading history...</h3><p>Fetching records from database.</p></div>
      ) : displayedHistory.length === 0 ? (
        <section className="history-empty">
          <div className="history-icon">◷</div>
          <h2>No class history found</h2>
          <p>No normal class records match your search.</p>
        </section>
      ) : (
        <>
          {selectedSubject.trim() && (
            <section className="subject-summary-card">
              {(() => {
                const subjectRecords = displayedHistory;
                const total = subjectRecords.length;
                const done = subjectRecords.filter((item) => item.status === "Done").length;
                const cancelled = subjectRecords.filter((item) => item.status === "Cancelled").length;
                const skip = subjectRecords.filter((item) => item.status === "Skip").length;
                const upcoming = subjectRecords.filter((item) => item.status === "Upcoming").length;
                return (
                  <>
                    <div className="subject-summary-heading">
                      <div><span>SUBJECT SUMMARY</span><h2>{selectedSubject}</h2></div>
                      <strong>{total}</strong>
                    </div>
                    <div className="subject-summary-grid">
                      <div><strong>{total}</strong><span>Total classes</span></div>
                      <div><strong>{done}</strong><span>Attended</span></div>
                      <div><strong>{cancelled}</strong><span>Cancelled</span></div>
                      <div><strong>{skip}</strong><span>Missed</span></div>
                      {upcoming > 0 && <div><strong>{upcoming}</strong><span>Upcoming</span></div>}
                    </div>
                  </>
                );
              })()}
            </section>
          )}

          <div className="history-groups">
            {Object.entries(groupedHistory).map(([date, classes]) => (
              <section className="history-day" key={date}>
                <div className="history-day-header">
                  <h2>{formatDate(date)}</h2>
                  <p>{classes.length} class{classes.length === 1 ? "" : "es"}</p>
                </div>
                <div className="class-list">
                  {classes.map((item) => (
                    <div className="class-card" key={item.id}>
                      <div className="class-time">
                        {formatTime(item.start_time)}
                        {item.end_time && <small>{formatTime(item.end_time)}</small>}
                      </div>
                      <div className="class-info">
                        <h3>{item.subject}</h3>
                        <span>{item.class_type || "Other"}</span>
                        <div className="class-meta">
                          <span>{formatRoom(item.room)}</span>
                          {item.teacher && <span>{item.teacher}</span>}
                        </div>
                        {item.topic_taught && <div className="topic-history"><strong>Topic:</strong> {item.topic_taught}</div>}
                      </div>
                      <span className={`class-status ${getStatusClass(item.status)}`}>{displayStatus(item.status)}</span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
        </>
      )}
    </>
  );
}

function TaskHistoryPanel({ userId }) {
  const [tasks,setTasks]=useState([]); const [loading,setLoading]=useState(true);
  useEffect(()=>{let mounted=true;async function load(){if(!userId){setTasks([]);setLoading(false);return;}const {data,error}=await supabase.from("tasks").select("*").eq("user_id",userId).order("task_date",{ascending:false}).order("task_time",{ascending:true});if(error)console.error(error);if(mounted){setTasks(data||[]);setLoading(false);}}load();return()=>{mounted=false};},[userId]);
  return <section className="history-panel-modern"><div className="history-section-title"><div><h2>Task History</h2><p>Tasks you planned and completed are kept here.</p></div><span>{tasks.length}</span></div>{loading?<div className="soft-empty">Loading tasks...</div>:tasks.length===0?<div className="soft-empty">No task records yet.</div>:<div className="task-history-list">{tasks.map(task=><div className="task-history-row" key={task.id}><span className={`task-history-status ${task.status}`}>{task.status==="completed"?"✓":"•"}</span><div><strong>{task.title}</strong><small>{formatDateOnly(task.task_date)}{task.task_time?` • ${formatTime(task.task_time)}`:""}</small></div><b>{task.status==="completed"?"Completed":"Pending"}</b></div>)}</div>}</section>;
}

function StudyPage({ userId }) {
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

function ExamHistoryPanel({ userId }) {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!userId) { setExams([]); setLoading(false); return; }
      const todayDate = getTodayDate();
      const { data, error } = await supabase.from("exams").select("*").eq("user_id", userId).lte("exam_date", todayDate).order("exam_date", { ascending: false }).order("exam_time", { ascending: true });
      if (error) console.error("Exam history load error:", error);
      if (mounted) { setExams(data || []); setLoading(false); }
    }
    load();
    return () => { mounted = false; };
  }, [userId]);
  return <section className="holiday-list-card history-holiday-panel"><div className="history-section-title"><div><h2>Exam History</h2><p>Every exam you add is kept here with its date and time.</p></div><span>{exams.length}</span></div>{loading ? <div className="empty-state"><h3>Loading exams...</h3></div> : exams.length === 0 ? <div className="empty-state"><h3>No exam records</h3><p>Add an exam from Study.</p></div> : <div className="exam-history-list">{exams.map((exam) => <div className="exam-history-card" key={exam.id}><div className="exam-history-date"><strong>{formatDateOnly(exam.exam_date)}</strong><span>{formatTime(exam.exam_time)}</span></div><div><h3>{exam.subject}</h3><p>{exam.exam_type || "Exam"}</p>{exam.notes && <small>{exam.notes}</small>}</div></div>)}</div>}</section>;
}

function HolidayHistoryPanel({ userId }) {
  const [holidayHistory, setHolidayHistory] = useState([]);
  const [holidayClasses, setHolidayClasses] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadHolidayHistory() {
    if (!userId) {
      setHolidayHistory([]);
      setHolidayClasses([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const todayDate = getTodayDate();

    const { data: historyData, error: historyError } = await supabase
      .from("holidays")
      .select("*")
      .eq("user_id", userId)
      .lt("end_date", todayDate)
      .order("start_date", { ascending: false });

    if (historyError) {
      console.error("Holiday history load error:", historyError);
      setHolidayHistory([]);
      setHolidayClasses([]);
      setLoading(false);
      return;
    }

    const loadedHistory = historyData || [];
    const holidayIds = loadedHistory.map((item) => item.id);
    let classData = [];

    if (holidayIds.length > 0) {
      const { data, error } = await supabase
        .from("holiday_class_history")
        .select("*")
        .eq("user_id", userId)
        .in("holiday_id", holidayIds)
        .lte("class_date", todayDate)
        .order("class_date", { ascending: false })
        .order("start_time", { ascending: true });

      if (error) {
        console.error("Holiday class history load error:", error);
      } else {
        classData = data || [];
      }
    }

    setHolidayHistory(loadedHistory);
    setHolidayClasses(classData);
    setLoading(false);
  }

  useEffect(() => { loadHolidayHistory(); }, [userId]);

  return (
    <section className="holiday-list-card history-holiday-panel">
      <div className="history-section-title">
        <div><h2>Holiday History</h2><p>Only holidays whose actual dates have arrived are shown here.</p></div>
        <span>{holidayHistory.length}</span>
      </div>

      {loading ? (
        <div className="empty-state"><h3>Loading holiday history...</h3><p>Fetching completed holiday records.</p></div>
      ) : holidayHistory.length === 0 ? (
        <div className="empty-state"><h3>No holiday history yet</h3><p>Holiday classes will appear here when their holiday date arrives.</p></div>
      ) : (
        <div className="holiday-history-list">
          {holidayHistory.map((holiday) => {
            const coveredClasses = holidayClasses.filter((item) => item.holiday_id === holiday.id);
            return (
              <div className="holiday-history-card holiday-history-card-large" key={holiday.id}>
                <div className="holiday-history-top">
                  <div className="holiday-history-icon">H</div>
                  <div><strong>{holiday.holiday_name || "Holiday"}</strong><small>{formatHolidayRange(holiday)} • {holiday.days_count} day{holiday.days_count === 1 ? "" : "s"}</small></div>
                  <span>Holiday</span>
                </div>
                <div className="holiday-class-history">
                  <h3>Classes covered by this holiday</h3>
                  {coveredClasses.length === 0 ? <p>No classes were scheduled during this holiday.</p> : (
                    <div className="holiday-class-history-list">
                      {coveredClasses.map((item) => (
                        <div className="holiday-class-history-row" key={item.id}>
                          <strong>{formatDateOnly(item.class_date)}</strong>
                          <span>{formatTime(item.start_time)}{item.end_time ? ` - ${formatTime(item.end_time)}` : ""}</span>
                          <b>{item.subject}</b>
                          <small>{item.class_type || "Other"} • {formatRoom(item.room)}</small>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function HolidayPage({ userId }) {
  const [holidayName, setHolidayName] = useState("");
  const [startDate, setStartDate] = useState(getTodayDate());
  const [endDate, setEndDate] = useState(getTodayDate());
  const [holidays, setHolidays] = useState([]);
  const [holidayHistory, setHolidayHistory] = useState([]);
  const [holidayClasses, setHolidayClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingHolidayId, setEditingHolidayId] = useState(null);

  async function loadHolidays() {
    if (!userId) {
      setHolidays([]);
      setHolidayHistory([]);
      setHolidayClasses([]);
      setLoading(false);
      setHistoryLoading(false);
      return;
    }

    setLoading(true);
    setHistoryLoading(true);
    const todayDate = getTodayDate();

    const [listResult, historyResult] = await Promise.all([
      supabase
        .from("holidays")
        .select("*")
        .eq("user_id", userId)
        .gte("end_date", todayDate)
        .order("start_date", { ascending: true }),
      supabase
        .from("holidays")
        .select("*")
        .eq("user_id", userId)
        .lte("start_date", todayDate)
        .order("start_date", { ascending: false }),
    ]);

    if (listResult.error) {
      console.error("Holiday list load error:", listResult.error);
      alert(`Failed to load holidays: ${listResult.error.message}`);
      setHolidays([]);
    } else {
      setHolidays(listResult.data || []);
    }
    setLoading(false);

    if (historyResult.error) {
      console.error("Holiday history load error:", historyResult.error);
      alert(`Failed to load holiday history: ${historyResult.error.message}`);
      setHolidayHistory([]);
      setHolidayClasses([]);
      setHistoryLoading(false);
      return;
    }

    const loadedHistory = historyResult.data || [];
    const holidayIds = loadedHistory.map((item) => item.id);
    let classData = [];

    if (holidayIds.length > 0) {
      const { data, error } = await supabase
        .from("holiday_class_history")
        .select("*")
        .eq("user_id", userId)
        .in("holiday_id", holidayIds)
        .lte("class_date", todayDate)
        .order("class_date", { ascending: false })
        .order("start_time", { ascending: true });

      if (error) {
        console.error("Holiday class history load error:", error);
        alert(`Failed to load holiday classes: ${error.message}`);
        setHolidayClasses([]);
      } else {
        classData = data || [];
      }
    }

    setHolidayHistory(loadedHistory);
    setHolidayClasses(classData);
    setHistoryLoading(false);
  }

  useEffect(() => { loadHolidays(); }, [userId]);

  const dayCount = calculateDaysInclusive(startDate, endDate);
  const dateError = startDate && endDate && endDate < startDate;

  function resetHolidayForm() {
    setHolidayName("");
    setStartDate(getTodayDate());
    setEndDate(getTodayDate());
    setEditingHolidayId(null);
  }

  function startEditHoliday(holiday) {
    setEditingHolidayId(holiday.id);
    setHolidayName(holiday.holiday_name || "");
    setStartDate(holiday.start_date);
    setEndDate(holiday.end_date);
    window.setTimeout(() => {
      document.querySelector(".holiday-form-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  }

  async function addHoliday(e) {
    e.preventDefault();
    if (!holidayName.trim()) { alert("Please enter the holiday name."); return; }
    if (!startDate || !endDate || dateError) { alert("Please select a valid start and end date."); return; }

    if (editingHolidayId) {
      const todayDate = getTodayDate();
      const existingHoliday = holidays.find((item) => item.id === editingHolidayId);
      const hasStarted = existingHoliday && existingHoliday.start_date <= todayDate;

      if (hasStarted && startDate !== existingHoliday.start_date) {
        alert("This holiday has already started, so its start date cannot be changed. You can still edit its name and end date.");
        return;
      }

      const overlap = holidays.some((item) => {
        if (item.id === editingHolidayId) return false;
        return item.start_date <= endDate && item.end_date >= startDate;
      });
      if (overlap) {
        alert("These dates overlap with another holiday.");
        return;
      }

      setSaving(true);
      const { data, error } = await supabase
        .from("holidays")
        .update({
          holiday_name: holidayName.trim(),
          start_date: startDate,
          end_date: endDate,
          holiday_date: startDate,
          day_of_week: new Date(`${startDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "long" }),
          days_count: calculateDaysInclusive(startDate, endDate),
        })
        .eq("id", editingHolidayId)
        .eq("user_id", userId)
        .select()
        .single();
      setSaving(false);

      if (error) {
        console.error("Update holiday error:", error);
        alert(`Failed to update holiday: ${error.message}`);
        return;
      }

      setHolidays((current) =>
        current
          .map((item) => (item.id === editingHolidayId ? data : item))
          .filter((item) => item.end_date >= todayDate)
          .sort((a, b) => a.start_date.localeCompare(b.start_date))
      );
      resetHolidayForm();
      return;
    }

    setSaving(true);
    const { data, error } = await supabase.rpc("create_holiday", {
      p_name: holidayName.trim(),
      p_start_date: startDate,
      p_end_date: endDate,
    });
    setSaving(false);
    if (error) {
      console.error("Create holiday error:", error);
      alert(
        error.message?.includes("HOLIDAY_ALREADY_EXISTS")
          ? "A holiday already starts on this date."
          : error.message?.includes("HOLIDAY_OVERLAP")
          ? "These dates overlap with an existing holiday."
          : `Failed to add holiday: ${error.message}`
      );
      return;
    }
    setHolidays((current) => [...current, data].sort((a, b) => a.start_date.localeCompare(b.start_date)));
    setHolidayName("");
    setStartDate(endDate);
    setEndDate(endDate);
  }

  async function deleteHoliday(holiday) {
    const confirmed = window.confirm(
      `Delete "${holiday.holiday_name || "Holiday"}"?\n\nIf this holiday already has Holiday History records, those records will also be removed.`
    );
    if (!confirmed) return;

    setSaving(true);
    const { error } = await supabase
      .from("holidays")
      .delete()
      .eq("id", holiday.id)
      .eq("user_id", userId);
    setSaving(false);

    if (error) {
      console.error("Delete holiday error:", error);
      alert(`Failed to delete holiday: ${error.message}`);
      return;
    }

    setHolidays((current) => current.filter((item) => item.id !== holiday.id));
    if (editingHolidayId === holiday.id) resetHolidayForm();
  }

  return (
    <>
      <section className="holiday-page-header">
        <div><h2>Holiday List</h2><p>Add college holidays once instead of marking every day separately.</p></div>
      </section>

      <section className="holiday-form-card">
        <div className="form-title-row"><div><h2>{editingHolidayId ? "Edit Holiday" : "Add Holiday"}</h2><p>Classes are added to Holiday History only when their actual holiday date arrives.</p></div>{editingHolidayId && <button type="button" className="secondary-button holiday-cancel-edit" onClick={resetHolidayForm}>Cancel Edit</button>}</div>
        <form onSubmit={addHoliday}>
          <div className="holiday-form-grid">
            <div className="form-group holiday-name-field"><label>Holiday Name</label><input type="text" placeholder="e.g. Durga Puja Holiday" value={holidayName} onChange={(e) => setHolidayName(e.target.value)} required /></div>
            <div className="form-group"><label>Start Date</label><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required /></div>
            <div className="form-group"><label>End Date</label><input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required /></div>
            <div className="holiday-day-count"><span>How many days?</span><strong>{dateError ? "—" : dayCount}</strong><small>{dateError ? "End date must be after start date" : dayCount === 1 ? "1 day" : `${dayCount} days`}</small></div>
          </div>
          <div className="form-actions holiday-form-actions"><button type="submit" className="primary-button save-button" disabled={saving || Boolean(dateError)}>{saving ? (editingHolidayId ? "Saving..." : "Adding...") : (editingHolidayId ? "Save Changes" : "Add Holiday")}</button></div>
        </form>
      </section>

      <section className="holiday-list-card">
        <div className="history-section-title"><div><h2>Upcoming & Current Holidays</h2><p>Past holidays automatically disappear from this list.</p></div><span>{holidays.length}</span></div>
        {loading ? (
          <div className="empty-state"><h3>Loading holidays...</h3><p>Fetching your holiday list.</p></div>
        ) : holidays.length === 0 ? (
          <div className="empty-state"><h3>No upcoming holidays</h3><p>Add a holiday above to hide its classes automatically.</p></div>
        ) : (
          <div className="holiday-upcoming-list">
            {holidays.map((holiday) => (
              <div className="holiday-upcoming-card" key={holiday.id}>
                <div className="holiday-history-icon">H</div>
                <div className="holiday-upcoming-info"><strong>{holiday.holiday_name || "Holiday"}</strong><span>{formatHolidayRange(holiday)}</span><small>{holiday.days_count} day{holiday.days_count === 1 ? "" : "s"}</small></div>
                <span className="holiday-upcoming-badge">{holiday.start_date === getTodayDate() ? "Today" : "Upcoming"}</span>
                <div className="holiday-card-actions">
                  <button type="button" className="holiday-edit-button" onClick={() => startEditHoliday(holiday)} disabled={saving}>Edit</button>
                  <button type="button" className="holiday-delete-button" onClick={() => deleteHoliday(holiday)} disabled={saving}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>


    </>
  );
}

function ManagePage({ schedule, userId, onScheduleChange }) {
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

function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    if (isLogin) {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) setMessage(error.message);
    } else {
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) {
        setMessage(error.message);
      } else {
        setMessage(
          "Account created successfully. Please check your email if confirmation is required."
        );
      }
    }

    setLoading(false);
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>College Schedule</h1>
        <p>{isLogin ? "Login to your account" : "Create your account"}</p>

        <form onSubmit={handleSubmit}>
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
          <button
            type="submit"
            className="primary-button"
            disabled={loading}
          >
            {loading ? "Please wait..." : isLogin ? "Login" : "Create Account"}
          </button>
        </form>

        {message && <p className="auth-message">{message}</p>}

        <button
          className="auth-switch"
          onClick={() => {
            setIsLogin(!isLogin);
            setMessage("");
          }}
        >
          {isLogin ? "Create a new account" : "Already have an account? Login"}
        </button>
      </div>
    </div>
  );
}

export default App;
