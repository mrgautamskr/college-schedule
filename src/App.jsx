import { useState, useEffect } from "react";
import { supabase } from "./services/supabase";

import "./App.css";

const weeklySchedule = {
  Monday: [
    { time: "09:00", subject: "Mathematics", type: "Major" },
    { time: "10:00", subject: "Statistics", type: "Minor" },
    { time: "11:00", subject: "VAC", type: "VAC" },
    { time: "12:00", subject: "SEC", type: "SEC" },
  ],
  Tuesday: [
    { time: "09:00", subject: "Mathematics", type: "Major" },
    { time: "10:00", subject: "Statistics", type: "Minor" },
  ],
  Wednesday: [
    { time: "09:00", subject: "Mathematics", type: "Major" },
    { time: "11:00", subject: "VAC", type: "VAC" },
  ],
  Thursday: [
    { time: "10:00", subject: "Statistics", type: "Minor" },
    { time: "12:00", subject: "SEC", type: "SEC" },
  ],
  Friday: [
    { time: "09:00", subject: "Mathematics", type: "Major" },
    { time: "11:00", subject: "Statistics", type: "Minor" },
  ],
  Saturday: [
    { time: "10:00", subject: "Mathematics", type: "Major" },
  ],
};

const days = Object.keys(weeklySchedule);

function getToday() {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
}

function getFormattedDate() {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
}

function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [page, setPage] = useState("today");

  const userId = session?.user?.id;

  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(true);

  const today = getToday();

  useEffect(() => {
  async function getSession() {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  setSession(session);
  setAuthLoading(false);
}

  getSession();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange(
    (_event, session) => {
      setSession(session);
    }
  );

  return () => subscription.unsubscribe();
}, []);

useEffect(() => {
  async function loadSchedule() {
    if (!userId) {
      setSchedule([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from("weekly_schedule")
      .select("*")
      .eq("user_id", userId)
      .order("start_time");

    if (error) {
      console.error("Supabase error:", error);
    } else {
      setSchedule(data || []);
    }

    setLoading(false);
  }

  loadSchedule();
}, [userId]);

  if (authLoading) {
    return <div>Loading...</div>;
  }

  if (!session) {
    return <AuthPage />;
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon">CS</div>
          <div>
            <h2>College</h2>
            <span>Schedule</span>
          </div>
        </div>

        <nav>
          <button
            className={page === "today" ? "nav-item active" : "nav-item"}
            onClick={() => setPage("today")}
          >
            <span>⌂</span>
            Today
          </button>

          <button
            className={page === "schedule" ? "nav-item active" : "nav-item"}
            onClick={() => setPage("schedule")}
          >
            <span>▦</span>
            All Schedules
          </button>

          <button
            className={page === "history" ? "nav-item active" : "nav-item"}
            onClick={() => setPage("history")}
          >
            <span>◷</span>
            History
          </button>

          <button
            className={page === "manage" ? "nav-item active" : "nav-item"}
            onClick={() => setPage("manage")}
          >
            <span>⚙</span>
            Manage Schedule
          </button>
        </nav>

       <div className="sidebar-bottom">
  <div className="database-status">
    <span className="status-dot"></span>

    <div>
      <strong>Database</strong>
      <small>Ready to connect</small>
    </div>
  </div>

  <button
    className="logout-button"
    onClick={async () => {
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error("Logout error:", error);
        alert("Failed to logout.");
      }
    }}
  >
    Logout
  </button>
</div>
      </aside>


      <main className="main">
        <header className="topbar">
          <div>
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
        </header>

        {page === "today" && (
          <TodayPage
  today={today}
  schedule={schedule}
  loading={loading}
  userId={userId}
/>
        )}
{page === "schedule" && (
  <SchedulePage schedule={schedule} />
)}

        {page === "history" && (
          <HistoryPage userId={userId} />
        )}

        {page === "manage" && (
  <ManagePage schedule={schedule} userId={userId} />
)}
      </main>
    </div>
  );
}

function TodayPage({ today, schedule, loading, userId }) {
  const [history, setHistory] = useState([]);
  const [updatingId, setUpdatingId] = useState(null);

  const classes = schedule
    .filter((item) => item.day_of_week === today)
    .sort((a, b) =>
      a.start_time.localeCompare(b.start_time)
    );

  const todayDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  useEffect(() => {
    async function loadHistory() {
      if (!userId) {
        setHistory([]);
        return;
      }

      const { data, error } = await supabase
        .from("class_history")
        .select("*")
        .eq("user_id", userId)
        .eq("class_date", todayDate);

      if (error) {
        console.error("History load error:", error);
        return;
      }

      setHistory(data || []);
    }

    loadHistory();
  }, [todayDate, userId]);

  function getStatus(classItem) {
    const record = history.find(
      (item) => item.schedule_id === classItem.id
    );

    return record?.status || "Upcoming";
  }

async function updateStatus(classItem, newStatus) {
  setUpdatingId(classItem.id);

  const existingRecord = history.find(
    (item) => item.schedule_id === classItem.id
  );

  const historyData = {
    user_id: userId,
    schedule_id: classItem.id,
    class_date: todayDate,
    day_of_week: classItem.day_of_week,
    start_time: classItem.start_time,
    end_time: classItem.end_time,
    subject: classItem.subject,
    class_type: classItem.class_type,
    room: classItem.room,
    teacher: classItem.teacher,
    status: newStatus,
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
    result = await supabase
      .from("class_history")
      .insert([historyData])
      .select()
      .single();
  }

  if (result.error) {
    console.error("Status update error:", result.error);
    alert("Failed to update class status.");
    setUpdatingId(null);
    return;
  }

  const savedRecord = result.data;

  setHistory((current) => {
    if (existingRecord) {
      return current.map((item) =>
        item.id === existingRecord.id
          ? savedRecord
          : item
      );
    }

    return [...current, savedRecord];
  });

  setUpdatingId(null);
}

  return (
    <>
      <section className="welcome-card">
        <div>
          <span className="today-badge">TODAY</span>

          <h2>{today}</h2>

          <p>
            {todayDate}
          </p>
        </div>

        <div className="class-count">
          <strong>{classes.length}</strong>
          <span>Classes</span>
        </div>
      </section>

      <section className="section">

        <div className="section-heading">
          <h2>Today's Schedule</h2>

          <span>
            {classes.length} classes
          </span>
        </div>

        {loading ? (
          <div className="empty-state">
            <h3>Loading schedule...</h3>

            <p>
              Fetching classes from database.
            </p>
          </div>
        ) : classes.length === 0 ? (
          <div className="empty-state">
            <h3>No classes today</h3>

            <p>
              There are no classes scheduled for today.
            </p>
          </div>
        ) : (
          <div className="class-list">

            {classes.map((item) => {
              const status = getStatus(item);

              return (
                <div
                  className="class-card"
                  key={item.id}
                >

                  <div className="class-time">
                    {item.start_time.slice(0, 5)}
                  </div>

                  <div className="class-info">
                    <h3>{item.subject}</h3>

                    <span>
                      {item.class_type || "Other"}
                    </span>
                  </div>

                  <div className="status-controls">

                    <span
                      className={`class-status ${status
                        .toLowerCase()
                        .replace(" ", "-")}`}
                    >
                      {status}
                    </span>

                    <div className="status-buttons">

                      <button
                        className={
                          status === "Done"
                            ? "status-btn selected"
                            : "status-btn"
                        }
                        disabled={
                          updatingId === item.id
                        }
                        onClick={() =>
                          updateStatus(
                            item,
                            "Done"
                          )
                        }
                      >
                        Done
                      </button>

                      <button
                        className={
                          status === "Cancelled"
                            ? "status-btn selected"
                            : "status-btn"
                        }
                        disabled={
                          updatingId === item.id
                        }
                        onClick={() =>
                          updateStatus(
                            item,
                            "Cancelled"
                          )
                        }
                      >
                        Cancelled
                      </button>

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
  const allDays = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];

  return (
    <section className="schedule-grid">
      {allDays.map((day) => {
        const dayClasses = schedule
          .filter((item) => item.day_of_week === day)
          .sort((a, b) =>
            a.start_time.localeCompare(b.start_time)
          );

        return (
          <div className="day-card" key={day}>
            <div className="day-header">
              <h2>{day}</h2>
              <span>{dayClasses.length}</span>
            </div>

            <div className="day-classes">
              {dayClasses.length === 0 ? (
                <p className="no-day-classes">
                  No classes
                </p>
              ) : (
                dayClasses.map((item) => (
                  <div className="mini-class" key={item.id}>
                    <strong>
                      {item.start_time.slice(0, 5)}
                    </strong>

                    <div>
                      <b>{item.subject}</b>

                      <small>
                        {item.class_type || "Other"}
                      </small>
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
  const [loading, setLoading] = useState(true);

  async function loadHistory(date = "") {
    setLoading(true);

    if (!userId) {
      setHistory([]);
      setLoading(false);
      return;
    }

    let query = supabase
      .from("class_history")
      .select("*")
      .eq("user_id", userId)
      .order("class_date", { ascending: false })
      .order("start_time", { ascending: true });

    if (date) {
      query = query.eq("class_date", date);
    }

    const { data, error } = await query;

    if (error) {
      console.error("History load error:", error);
      alert("Failed to load history.");
      setLoading(false);
      return;
    }

    setHistory(data || []);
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

  const groupedHistory = history.reduce((groups, item) => {
    if (!groups[item.class_date]) {
      groups[item.class_date] = [];
    }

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
          <p>Find classes recorded for a particular date.</p>
        </div>

        <div className="search-area">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />

          <button onClick={handleSearch}>
            Search
          </button>

          {selectedDate && (
            <button onClick={clearSearch}>
              Clear
            </button>
          )}
        </div>
      </section>

      {loading ? (
        <div className="empty-state">
          <h3>Loading history...</h3>
          <p>Fetching records from database.</p>
        </div>
      ) : history.length === 0 ? (
        <section className="history-empty">
          <div className="history-icon">◷</div>
          <h2>No history found</h2>
          <p>No classes have been recorded yet.</p>
        </section>
      ) : (
        <div className="history-groups">
          {Object.entries(groupedHistory).map(
            ([date, classes]) => (
              <section className="history-day" key={date}>
                <div className="history-day-header">
                  <div>
                    <h2>{formatDate(date)}</h2>
                    <p>{classes.length} classes</p>
                  </div>
                </div>

                <div className="class-list">
                  {classes.map((item) => (
                    <div
                      className="class-card"
                      key={item.id}
                    >
                      <div className="class-time">
                        {item.start_time.slice(0, 5)}
                      </div>

                      <div className="class-info">
                        <h3>{item.subject}</h3>
                        <span>
                          {item.class_type || "Other"}
                        </span>
                      </div>

                      <span
                        className={`class-status ${item.status
                          .toLowerCase()
                          .replace(" ", "-")}`}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )
          )}
        </div>
      )}
    </>
  );
}

function ManagePage({ schedule, userId }) {
  const allDays = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];

  const [showForm, setShowForm] = useState(false);
  const [day, setDay] = useState("Monday");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [subject, setSubject] = useState("");
  const [type, setType] = useState("Major");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);

  function resetForm() {
    setDay("Monday");
    setStartTime("");
    setEndTime("");
    setSubject("");
    setType("Major");
    setEditingId(null);
    setShowForm(false);
  }

  function openAddForm(dayName) {
    setDay(dayName);
    setStartTime("");
    setEndTime("");
    setSubject("");
    setType("Major");
    setEditingId(null);
    setShowForm(true);
  }

  function startEdit(item) {
    setEditingId(item.id);
    setDay(item.day_of_week);
    setStartTime(item.start_time.slice(0, 5));
    setEndTime(
      item.end_time ? item.end_time.slice(0, 5) : ""
    );
    setSubject(item.subject);
    setType(item.class_type || "Major");
    setShowForm(true);
  }

  async function saveClass(e) {
    e.preventDefault();

    if (!startTime || !subject.trim()) {
      alert("Please enter start time and subject.");
      return;
    }

    const dayClasses = schedule.filter(
      (item) => item.day_of_week === day
    );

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
    };

    let error;

    if (editingId) {
      const result = await supabase
        .from("weekly_schedule")
        .update(classData)
        .eq("id", editingId)
        .eq("user_id", userId);

      error = result.error;
    } else {
      const result = await supabase
        .from("weekly_schedule")
        .insert([classData]);

      error = result.error;
    }

    setSaving(false);

    if (error) {
      console.error("Save class error:", error);
      alert("Failed to save class.");
      return;
    }

    alert(
      editingId
        ? "Class updated successfully!"
        : "Class added successfully!"
    );

    resetForm();
    window.location.reload();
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

    alert("Class deleted successfully!");
    window.location.reload();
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
        <section className="add-class-card">
          <h2>
            {editingId ? "Edit Class" : `Add Class — ${day}`}
          </h2>

          <form onSubmit={saveClass}>
            <div className="form-grid">
              <div className="form-group">
                <label>Day</label>

                <select
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                >
                  {allDays.map((dayName) => (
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
                  onChange={(e) =>
                    setStartTime(e.target.value)
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label>End Time</label>

                <input
                  type="time"
                  value={endTime}
                  onChange={(e) =>
                    setEndTime(e.target.value)
                  }
                />
              </div>

              <div className="form-group">
                <label>Subject</label>

                <input
                  type="text"
                  placeholder="e.g. Mathematics"
                  value={subject}
                  onChange={(e) =>
                    setSubject(e.target.value)
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label>Type</label>

                <select
                  value={type}
                  onChange={(e) =>
                    setType(e.target.value)
                  }
                >
                  <option value="Major">Major</option>
                  <option value="Minor">Minor</option>
                  <option value="VAC">VAC</option>
                  <option value="SEC">SEC</option>
                  <option value="AEC">AEC</option>
                  <option value="GE">GE</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                onClick={resetForm}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Update Class"
                  : "Add Class"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="schedule-grid">
        {allDays.map((dayName) => {
          const dayClasses = schedule
            .filter(
              (item) => item.day_of_week === dayName
            )
            .sort((a, b) =>
              a.start_time.localeCompare(b.start_time)
            );

          const isFull = dayClasses.length >= 12;

          return (
            <div className="day-card" key={dayName}>
              <div className="day-header">
                <div>
                  <h2>{dayName}</h2>
                  <small>
                    {dayClasses.length} / 12 classes
                  </small>
                </div>

                <button
                  className="day-add-button"
                  disabled={isFull}
                  onClick={() =>
                    openAddForm(dayName)
                  }
                >
                  {isFull ? "Full" : "+ Add Class"}
                </button>
              </div>

              <div className="day-classes">
                {dayClasses.length === 0 ? (
                  <div className="no-day-classes">
                    <p>No classes added</p>

                    <button
                      onClick={() =>
                        openAddForm(dayName)
                      }
                    >
                      Add your first class
                    </button>
                  </div>
                ) : (
                  dayClasses.map((item) => (
                    <div
                      className="manage-class"
                      key={item.id}
                    >
                      <div>
                        <strong>
                          {item.start_time.slice(0, 5)}
                          {item.end_time
                            ? ` - ${item.end_time.slice(
                                0,
                                5
                              )}`
                            : ""}
                        </strong>

                        <b>{item.subject}</b>

                        <small>
                          {item.class_type || "Other"}
                        </small>
                      </div>

                      <div className="action-buttons">
                        <button
                          onClick={() =>
                            startEdit(item)
                          }
                        >
                          Edit
                        </button>

                        <button
                          onClick={() =>
                            deleteClass(item.id)
                          }
                        >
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

export default App;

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
      const { error } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (error) {
        setMessage(error.message);
      }
    } else {
      const { error } =
        await supabase.auth.signUp({
          email,
          password,
        });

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

        <p>
          {isLogin
            ? "Login to your account"
            : "Create your account"}
        </p>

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
            {loading
              ? "Please wait..."
              : isLogin
              ? "Login"
              : "Create Account"}
          </button>
        </form>

        {message && (
          <p className="auth-message">{message}</p>
        )}

        <button
          className="auth-switch"
          onClick={() => {
            setIsLogin(!isLogin);
            setMessage("");
          }}
        >
          {isLogin
            ? "Create a new account"
            : "Already have an account? Login"}
        </button>
      </div>
    </div>
  );
}