import { useEffect, useState } from "react";
import { supabase } from "./services/supabase";
import { useAuth } from "./hooks/useAuth";
import { getTodayDate, formatTime } from "./utils/dateHelpers";
import AuthPage from "./pages/AuthPage/AuthPage";
import HomePage from "./pages/home/HomePage";
import ManageHub from "./pages/manage/ManageHub";
import ManagePage from "./pages/manage/ManagePage";
import TaskPage from "./pages/tasks/TaskPage";
import StudyPage from "./pages/exams/StudyPage";
import HolidayPage from "./pages/holidays/HolidayPage";
import AttendanceReportPage from "./pages/attendance/AttendanceReportPage";
import HistoryPage from "./pages/history/HistoryPage";
import AllSchedulesPage from "./pages/schedules/AllSchedulesPage";
import ProfilePage from "./pages/profile/ProfilePage";
import PageShell from "./components/layout/PageShell";
import "./App.css";
function App() {
  const { session, authLoading, userId, signIn, signUp, signOut } = useAuth();
  const [page, setPage] = useState("home");
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState("");
  const [notificationPermission, setNotificationPermission] = useState(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );
  const [todayHoliday, setTodayHoliday] = useState(null);
  const [todayExam, setTodayExam] = useState(null);

  async function enableNotifications() {
    if (typeof Notification === "undefined") return alert("This browser does not support notifications.");
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission !== "granted") alert("Notifications are blocked. Please allow notifications for this site.");
  }

  useEffect(() => {
    let active = true;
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
        .select("id, user_id, day_of_week, start_time, end_time, subject, class_type, room, teacher, notes")
        .eq("user_id", userId)
        .order("start_time", { ascending: true });
      if (!active) return;
      if (error) {
        console.error("Schedule load error:", error);
        setScheduleError("Failed to load your schedule. Please try again.");
        setSchedule([]);
      } else {
        setSchedule(data || []);
      }
      setLoading(false);
    }
    loadSchedule();
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let mounted = true;
    async function loadDayFlags() {
      const todayDate = getTodayDate();
      const [{ data: holiday, error: holidayError }, { data: exam, error: examError }] = await Promise.all([
        supabase.from("holidays").select("id, holiday_name, start_date, end_date").eq("user_id", userId).lte("start_date", todayDate).gte("end_date", todayDate).maybeSingle(),
        supabase.from("exams").select("id, subject, exam_date, exam_time").eq("user_id", userId).eq("exam_date", todayDate).order("exam_time", { ascending: true }).limit(1).maybeSingle(),
      ]);
      if (holidayError) console.error("Today's holiday lookup failed:", holidayError);
      if (examError) console.error("Today's exam lookup failed:", examError);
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
    const { error } = await signOut();
    if (error) alert("Failed to logout.");
  }

  if (authLoading) return <div className="screen-message">Loading...</div>;
  if (!session) return <AuthPage signIn={signIn} signUp={signUp} />;

  return (
    <div className="app redesigned-app">
      <main className="main redesigned-main">
        {scheduleError && <div className="error-banner">{scheduleError}</div>}

        {page === "home" && <HomePage userId={userId} schedule={schedule} loading={loading} todayHoliday={todayHoliday} todayExam={todayExam} onNavigate={navigate} userName={session.user.user_metadata?.display_name || session.user.user_metadata?.full_name || "Student"} onEnableNotifications={enableNotifications} />}
        {page === "manage" && <ManageHub onNavigate={navigate} />}
        {page === "manage-classes" && <PageShell title="Manage Classes" back={() => navigate("manage")}><ManagePage schedule={schedule} userId={userId} onScheduleChange={setSchedule} /></PageShell>}
        {page === "manage-exams" && <PageShell title="Manage Exams" back={() => navigate("manage")}><StudyPage userId={userId} /></PageShell>}
        {page === "manage-holidays" && <PageShell title="Manage Holidays" back={() => navigate("manage")}><HolidayPage userId={userId} /></PageShell>}
        {page === "manage-tasks" && <PageShell title="Manage Tasks" back={() => navigate("manage")}><TaskPage userId={userId} /></PageShell>}
        {page === "manage-attendance" && <PageShell title="Attendance Report" back={() => navigate("manage")}><AttendanceReportPage userId={userId} /></PageShell>}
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

export default App;
