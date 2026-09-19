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
    if (!userId) return;

    async function syncTodayHolidayForReminders() {
      const todayDate = getTodayDate();
      const holidayKey = `college_schedule_holiday_${userId}_${todayDate}`;

      if (localStorage.getItem(holidayKey)) return;

      const { data, error } = await supabase
        .from("holidays")
        .select("id")
        .eq("user_id", userId)
        .eq("holiday_date", todayDate)
        .maybeSingle();

      if (error) {
        console.error("Holiday reminder check error:", error);
        return;
      }

      if (data) localStorage.setItem(holidayKey, "1");
    }

    syncTodayHolidayForReminders();
  }, [userId]);

  useEffect(() => {
    if (!userId || typeof Notification === "undefined") return;

    function checkClassReminders() {
      if (Notification.permission !== "granted") return;

      const todayDate = getTodayDate();
      const holidayKey = `college_schedule_holiday_${userId}_${todayDate}`;
      if (localStorage.getItem(holidayKey)) return;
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
  }, [userId, schedule]);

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

      const [{ data: historyData, error: historyError }, { data: holidayData, error: holidayError }] =
        await Promise.all([
          supabase
            .from("class_history")
            .select("*")
            .eq("user_id", userId)
            .eq("class_date", todayDate)
            .order("start_time", { ascending: true }),
          supabase
            .from("holidays")
            .select("*")
            .eq("user_id", userId)
            .eq("holiday_date", todayDate)
            .maybeSingle(),
        ]);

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

    const minutes = Math.max(1, Math.ceil(remaining / 60000));
    return `${minutes} min left to change`;
  }

  async function markHoliday() {
    if (holiday || holidayLoading) return;

    const confirmed = window.confirm(
      `Mark ${todayDate} (${today}) as a holiday? Today's classes will be shown as a holiday in History.`
    );
    if (!confirmed) return;

    setHolidayLoading(true);

    const { data, error } = await supabase
      .from("holidays")
      .insert([
        {
          user_id: userId,
          holiday_date: todayDate,
          day_of_week: today,
        },
      ])
      .select()
      .single();

    if (error) {
      console.error("Holiday save error:", error);
      alert(
        error.code === "23505"
          ? "This date is already marked as a holiday."
          : `Failed to mark holiday: ${error.message}`
      );
      setHolidayLoading(false);
      return;
    }

    setHoliday(data);
    localStorage.setItem(`college_schedule_holiday_${userId}_${todayDate}`, "1");
    setHolidayLoading(false);
  }

  async function updateStatus(classItem, newStatus) {
    if (holiday) return;

    const existingRecord = getRecord(classItem);

    if (existingRecord && !canModify(existingRecord)) {
      return;
    }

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
      result = await supabase
        .from("class_history")
        .insert([historyData])
        .select()
        .single();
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

    setHistory((current) => {
      if (existingRecord) {
        return current.map((item) =>
          item.id === existingRecord.id ? result.data : item
        );
      }

      return [...current, result.data];
    });

    setUpdatingId(null);
  }

  return (
    <>
      <section className={`welcome-card ${holiday ? "holiday-card" : ""}`}>
        <div>
          <span className="today-badge">TODAY</span>
          <h2>{today}</h2>
          <div className="today-date-row">
            <p>{todayDate}</p>
            <button
              type="button"
              className={`holiday-button ${holiday ? "holiday-active" : ""}`}
              onClick={markHoliday}
              disabled={Boolean(holiday) || holidayLoading}
            >
              {holiday ? "Holiday Marked" : holidayLoading ? "Checking..." : "Holiday"}
            </button>
          </div>
        </div>

        <div className="class-count">
          <strong>{classes.length}</strong>
          <span>{holiday ? "Holiday" : "Classes"}</span>
        </div>
      </section>

      {holiday && (
        <section className="holiday-banner">
          <div>
            <strong>Holiday</strong>
            <p>This date is marked as a holiday. Classes are kept in your weekly schedule but no status is required today.</p>
          </div>
          <span>{todayDate}</span>
        </section>
      )}

      <section className="section">
        <div className="section-heading">
          <h2>{holiday ? "Holiday" : "Today's Schedule"}</h2>
          <span>{holiday ? "No class attendance required" : `${classes.length} classes`}</span>
        </div>

        {loading ? (
          <div className="empty-state">
            <h3>Loading schedule...</h3>
            <p>Fetching classes from database.</p>
          </div>
        ) : holiday ? (
          <div className="empty-state holiday-empty-state">
            <h3>Today is a holiday</h3>
            <p>The date has been saved in Holiday History.</p>
          </div>
        ) : classes.length === 0 ? (
          <div className="empty-state">
            <h3>No classes today</h3>
            <p>There are no classes scheduled for today.</p>
          </div>
        ) : (
          <div className="class-list">
            {classes.map((item) => {
              const record = getRecord(item);
              const status = record?.status || "Upcoming";
              const editable = canModify(record);
              const lockText = getLockText(record);

              return (
                <div className="class-card" key={item.id}>
                  <div className="class-time">
                    {formatTime(item.start_time)}
                    {item.end_time && (
                      <small>{formatTime(item.end_time)}</small>
                    )}
                  </div>

                  <div className="class-info">
                    <h3>{item.subject}</h3>
                    <span>{item.class_type || "Other"}</span>
                    <div className="class-meta">
                      <span>{formatRoom(item.room)}</span>
                      {item.teacher && <span>{item.teacher}</span>}
                    </div>
                  </div>

                  <div className="status-controls">
                    <div className="status-main">
                      <span
                        className={`class-status ${getStatusClass(status)}`}
                      >
                        {status}
                      </span>
                      {lockText && (
                        <small className="status-lock-text">
                          {lockText}
                        </small>
                      )}
                    </div>

                    <div className="status-buttons">
                      {STATUS_OPTIONS.map((option) => (
                        <button
                          key={option}
                          className={`status-btn ${
                            status === option ? "selected" : ""
                          } ${!editable ? "locked" : ""}`}
                          disabled={updatingId === item.id || !editable}
                          onClick={() => updateStatus(item, option)}
                        >
                          {option}
                        </button>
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
  const [history, setHistory] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadHistory(date = "") {
    setLoading(true);

    if (!userId) {
      setHistory([]);
      setHolidays([]);
      setLoading(false);
      return;
    }

    let historyQuery = supabase
      .from("class_history")
      .select("*")
      .eq("user_id", userId)
      .order("class_date", { ascending: false })
      .order("start_time", { ascending: true });

    let holidayQuery = supabase
      .from("holidays")
      .select("*")
      .eq("user_id", userId)
      .order("holiday_date", { ascending: false });

    if (date) {
      historyQuery = historyQuery.eq("class_date", date);
      holidayQuery = holidayQuery.eq("holiday_date", date);
    }

    const [historyResult, holidayResult] = await Promise.all([
      historyQuery,
      holidayQuery,
    ]);

    if (historyResult.error) {
      console.error("History load error:", historyResult.error);
      alert("Failed to load history.");
      setLoading(false);
      return;
    }

    if (holidayResult.error) {
      console.error("Holiday history load error:", holidayResult.error);
      alert(`Failed to load holiday history: ${holidayResult.error.message}`);
      setLoading(false);
      return;
    }

    setHistory(historyResult.data || []);
    setHolidays(holidayResult.data || []);
    setLoading(false);
  }

  useEffect(() => {
    loadHistory();
  }, [userId]);

  function handleSearch() {
    loadHistory(selectedDate);
  }

  function clearSearch() {
    setSelectedDate("");
    loadHistory();
  }

  const holidayDates = new Set(holidays.map((item) => item.holiday_date));
  const visibleHistory = history.filter(
    (item) => !holidayDates.has(item.class_date)
  );

  const groupedHistory = visibleHistory.reduce((groups, item) => {
    if (!groups[item.class_date]) groups[item.class_date] = [];
    groups[item.class_date].push(item);
    return groups;
  }, {});

  function formatDate(dateString) {
    const date = new Date(dateString + "T00:00:00");
    return date.toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  return (
    <>
      <section className="search-card">
        <div>
          <h2>Search History</h2>
          <p>Find classes or holidays recorded for a particular date.</p>
        </div>

        <div className="search-area">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
          <button onClick={handleSearch}>Search</button>
          {selectedDate && <button onClick={clearSearch}>Clear</button>}
        </div>
      </section>

      {loading ? (
        <div className="empty-state">
          <h3>Loading history...</h3>
          <p>Fetching records from database.</p>
        </div>
      ) : visibleHistory.length === 0 && holidays.length === 0 ? (
        <section className="history-empty">
          <div className="history-icon">◷</div>
          <h2>No history found</h2>
          <p>No classes or holidays have been recorded yet.</p>
        </section>
      ) : (
        <>
          {holidays.length > 0 && (
            <section className="holiday-history-section">
              <div className="history-section-title">
                <div>
                  <h2>Holiday History</h2>
                  <p>Dates you marked as holidays.</p>
                </div>
                <span>{holidays.length}</span>
              </div>

              <div className="holiday-history-list">
                {holidays.map((item) => (
                  <div className="holiday-history-card" key={item.id}>
                    <div className="holiday-history-icon">H</div>
                    <div>
                      <strong>{formatDate(item.holiday_date)}</strong>
                      <small>{item.day_of_week} • Holiday</small>
                    </div>
                    <span>Holiday</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {visibleHistory.length > 0 && (
            <div className="history-groups">
              {Object.entries(groupedHistory).map(([date, classes]) => (
                <section className="history-day" key={date}>
                  <div className="history-day-header">
                    <h2>{formatDate(date)}</h2>
                    <p>{classes.length} classes</p>
                  </div>

                  <div className="class-list">
                    {classes.map((item) => (
                      <div className="class-card" key={item.id}>
                        <div className="class-time">
                          {formatTime(item.start_time)}
                          {item.end_time && (
                            <small>{formatTime(item.end_time)}</small>
                          )}
                        </div>

                        <div className="class-info">
                          <h3>{item.subject}</h3>
                          <span>{item.class_type || "Other"}</span>
                          <div className="class-meta">
                            <span>{formatRoom(item.room)}</span>
                            {item.teacher && <span>{item.teacher}</span>}
                          </div>
                        </div>

                        <span
                          className={`class-status ${getStatusClass(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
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
