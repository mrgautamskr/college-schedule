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

function getStatusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [page, setPage] = useState("today");
  const [menuOpen, setMenuOpen] = useState(false);
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState("");

  const userId = session?.user?.id;
  const today = getToday();
  const [notificationPermission, setNotificationPermission] = useState(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );
  const [todayHoliday, setTodayHoliday] = useState(null);

  async function enableNotifications() {
    if (typeof Notification === "undefined") {
      alert("This browser does not support notifications.");
      return;
    }

    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);

    if (permission !== "granted") {
      alert("Notifications are blocked. Please allow notifications for this site in your browser settings.");
    }
  }

  useEffect(() => {
    if (!userId) {
      setTodayHoliday(null);
      return;
    }

    let mounted = true;
    const todayDate = getTodayDate();

    async function loadTodayHoliday() {
      const { data, error } = await supabase
        .from("holidays")
        .select("*")
        .eq("user_id", userId)
        .lte("start_date", todayDate)
        .gte("end_date", todayDate)
        .maybeSingle();

      if (error) {
        console.error("Holiday check error:", error);
        return;
      }

      if (mounted) setTodayHoliday(data || null);
    }

    loadTodayHoliday();
    const interval = window.setInterval(loadTodayHoliday, 60000);

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || typeof Notification === "undefined") return;

    function checkClassReminders() {
      if (Notification.permission !== "granted" || todayHoliday) return;

      const todayDate = getTodayDate();
      const now = Date.now();

      schedule.forEach((item) => {
        if (!item.start_time) return;

        const classStart = new Date(
          `${todayDate}T${formatTime(item.start_time)}:00+05:30`
        ).getTime();
        const reminderTime = classStart - 5 * 60 * 1000;
        const reminderKey = `college_schedule_reminder_${todayDate}_${item.id}`;

        if (now >= reminderTime && now < classStart && !localStorage.getItem(reminderKey)) {
          const roomText = item.room?.trim() ? ` in Room ${item.room.trim()}` : "";
          const timeText = formatTime(item.start_time);

          new Notification("Class Reminder", {
            body: `${item.subject} at ${timeText}${roomText}. Your class starts in 5 minutes.`,
            tag: reminderKey,
          });

          localStorage.setItem(reminderKey, "1");
        }
      });
    }

    checkClassReminders();
    const interval = window.setInterval(checkClassReminders, 15000);
    return () => window.clearInterval(interval);
  }, [userId, schedule, todayHoliday]);

  useEffect(() => {
    let mounted = true;

    async function getSession() {
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      if (!mounted) return;
      setSession(currentSession);
      setAuthLoading(false);
    }

    getSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    async function loadSchedule() {
      if (!userId) {
        setSchedule([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setScheduleError("");

      const { data, error } = await supabase
        .from("weekly_schedule")
        .select("*")
        .eq("user_id", userId)
        .order("start_time", { ascending: true });

      if (error) {
        console.error("Schedule load error:", error);
        setScheduleError("Failed to load your schedule.");
        setSchedule([]);
      } else {
        setSchedule(data || []);
      }

      setLoading(false);
    }

    loadSchedule();
  }, [userId]);

  function navigate(nextPage) {
    setPage(nextPage);
    setMenuOpen(false);
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error);
      alert("Failed to logout.");
    } else {
      setMenuOpen(false);
    }
  }

  if (authLoading) {
    return <div className="screen-message">Loading...</div>;
  }

  if (!session) {
    return <AuthPage />;
  }

  return (
    <div className="app">
      <button
        className="menu-button"
        aria-label="Open menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span></span>
        <span></span>
        <span></span>
      </button>

      {menuOpen && (
        <button
          className="menu-backdrop"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="logo">
          <div className="logo-icon">CS</div>
          <div>
            <h2>College</h2>
            <span>Schedule</span>
          </div>
        </div>

        <nav>
          <button
            className={`nav-item ${page === "today" ? "active" : ""}`}
            onClick={() => navigate("today")}
          >
            <span>⌂</span>
            <b>Today</b>
          </button>

          <button
            className={`nav-item ${page === "schedule" ? "active" : ""}`}
            onClick={() => navigate("schedule")}
          >
            <span>▦</span>
            <b>All Schedules</b>
          </button>

          <button
            className={`nav-item ${page === "history" ? "active" : ""}`}
            onClick={() => navigate("history")}
          >
            <span>◷</span>
            <b>History</b>
          </button>

          <button
            className={`nav-item ${page === "holidays" ? "active" : ""}`}
            onClick={() => navigate("holidays")}
          >
            <span>H</span>
            <b>Holiday List</b>
          </button>

          <button
            className={`nav-item ${page === "manage" ? "active" : ""}`}
            onClick={() => navigate("manage")}
          >
            <span>⚙</span>
            <b>Manage Schedule</b>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="database-status">
            <span className="status-dot"></span>
            <div>
              <strong>Database</strong>
              <small>Connected</small>
            </div>
          </div>

          <button className="logout-button" onClick={logout}>
            Logout
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-title">
            <p className="top-label">COLLEGE SCHEDULE</p>
            <h1>
              {page === "today" && "Today's Classes"}
              {page === "schedule" && "All Schedules"}
              {page === "history" && "Class History"}
              {page === "holidays" && "Holiday List"}
              {page === "manage" && "Manage Schedule"}
            </h1>
          </div>

          <div className="date-box">
            <span className="calendar-icon">▣</span>
            <div>
              <strong>{getFormattedDate()}</strong>
              <small>{today}</small>
            </div>
          </div>

          <button
            type="button"
            className="notification-button"
            onClick={enableNotifications}
            disabled={notificationPermission === "granted" || notificationPermission === "unsupported"}
          >
            {notificationPermission === "granted" ? "Reminders On" : "Enable Reminders"}
          </button>
        </header>

        {scheduleError && (
          <div className="error-banner">{scheduleError}</div>
        )}

        {page === "today" && (
          <TodayPage
            today={today}
            schedule={schedule}
            loading={loading}
            userId={userId}
          />
        )}

        {page === "schedule" && <SchedulePage schedule={schedule} />}

        {page === "history" && <HistoryPage userId={userId} />}

        {page === "holidays" && <HolidayPage userId={userId} />}

        {page === "manage" && (
          <ManagePage
            schedule={schedule}
            userId={userId}
            onScheduleChange={setSchedule}
          />
        )}
      </main>
    </div>
  );
}

function TodayPage({ today, schedule, loading, userId }) {
  const [history, setHistory] = useState([]);
  const [updatingId, setUpdatingId] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [holiday, setHoliday] = useState(null);
  const [holidayLoading, setHolidayLoading] = useState(true);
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
        setHolidayLoading(false);
        return;
      }

      const { data: holidayData, error: holidayError } = await supabase
        .from("holidays")
        .select("*")
        .eq("user_id", userId)
        .lte("start_date", todayDate)
        .gte("end_date", todayDate)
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

      if (mounted) {
        setHistory(historyData || []);
        setHoliday(holidayData || null);
        setHolidayLoading(false);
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
    if (holiday) return;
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
    if (holiday) return;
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
    if (!topic.trim()) {
      alert("Please enter the topic taught in this class.");
      return;
    }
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
      <section className={`welcome-card ${holiday ? "holiday-card" : ""}`}>
        <div>
          <span className="today-badge">TODAY</span>
          <h2>{today}</h2>
          <div className="today-date-row">
            <p>{todayDate}</p>
            {holiday && <span className="today-holiday-pill">Holiday</span>}
          </div>
        </div>
        <div className="class-count">
          <strong>{holiday ? 0 : classes.length}</strong>
          <span>{holiday ? "Holiday" : "Classes"}</span>
        </div>
      </section>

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
          <h2>{holiday ? "Holiday" : "Today's Schedule"}</h2>
          <span>{holiday ? holiday.holiday_name || "No class today" : `${classes.length} classes`}</span>
        </div>

        {loading || holidayLoading ? (
          <div className="empty-state"><h3>Loading schedule...</h3><p>Fetching today's information.</p></div>
        ) : holiday ? (
          <div className="empty-state holiday-empty-state">
            <h3>Today is a holiday</h3>
            <p>Your classes are saved in Holiday History and are not included in attendance or reminders.</p>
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
                    <div className="status-main"><span className={`class-status ${getStatusClass(status)}`}>{status}</span>{lockText && <small className="status-lock-text">{lockText}</small>}</div>
                    <div className="status-buttons">
                      {STATUS_OPTIONS.map((option) => (
                        <button key={option} className={`status-btn ${status === option ? "selected" : ""} ${!editable ? "locked" : ""}`} disabled={updatingId === item.id || !editable} onClick={() => updateStatus(item, option)}>{option}</button>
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
  const [loading, setLoading] = useState(true);
  const [historyTab, setHistoryTab] = useState("classes");

  async function loadHistory(date = "", subject = selectedSubject) {
    setLoading(true);
    if (!userId) {
      setHistory([]);
      setHolidayDates(new Set());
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

    const [historyResult, holidayResult] = await Promise.all([historyQuery, holidayQuery]);

    if (historyResult.error) {
      console.error("History load error:", historyResult.error);
      alert("Failed to load history.");
      setLoading(false);
      return;
    }

    if (holidayResult.error) {
      console.error("Holiday date load error:", holidayResult.error);
      alert(`Failed to load holiday dates: ${holidayResult.error.message}`);
      setLoading(false);
      return;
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

    setHistory(historyResult.data || []);
    setHolidayDates(dates);
    setLoading(false);
  }

  useEffect(() => { loadHistory(); }, [userId]);

  function handleSearch() { loadHistory(selectedDate, selectedSubject); }
  function clearSearch() {
    setSelectedDate("");
    setSelectedSubject("");
    loadHistory("", "");
  }

  const visibleHistory = history.filter((item) => !holidayDates.has(item.class_date));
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
      </div>

      {historyTab === "holidays" ? (
        <HolidayHistoryPanel userId={userId} />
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
                      <div><strong>{done}</strong><span>Done</span></div>
                      <div><strong>{cancelled}</strong><span>Cancelled</span></div>
                      <div><strong>{skip}</strong><span>Skip</span></div>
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
                      <span className={`class-status ${getStatusClass(item.status)}`}>{item.status}</span>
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
      .lte("start_date", todayDate)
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
