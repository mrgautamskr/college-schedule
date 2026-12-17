import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import { SUBJECT_OPTIONS } from "../../constants/schedule";
import {
  getTodayDate,
  parseDateOnly,
  formatTime,
  formatRoom,
  displayStatus,
  getStatusClass,
} from "../../utils/dateHelpers";
import TaskHistoryPanel from "../../components/history/TaskHistoryPanel";
import ExamHistoryPanel from "../../components/history/ExamHistoryPanel";
import HolidayHistoryPanel from "../../components/history/HolidayHistoryPanel";

export default function HistoryPage({ userId }) {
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
