import { useEffect, useMemo, useState } from "react";
import { fetchAttendanceHistory } from "../../services/attendanceService";
import {
  formatDateOnly,
  formatTime,
  formatRoom,
  displayStatus,
  getStatusClass,
  getTodayDate,
} from "../../utils/dateHelpers";

const RANGES = [
  [7, "7 days"],
  [30, "30 days"],
  [90, "90 days"],
  [0, "All time"],
];

const RECORD_LIMIT = 500;

export default function AttendanceReportPage({ userId }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [range, setRange] = useState(30);

  useEffect(() => {
    if (!userId) {
      setRecords([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError("");

    fetchAttendanceHistory(userId, { limit: RECORD_LIMIT })
      .then((data) => {
        if (active) setRecords(data);
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load your attendance report.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [userId]);

  const filtered = useMemo(() => {
    if (!range) return records;
    const cutoffDate = new Date(`${getTodayDate()}T00:00:00+05:30`);
    cutoffDate.setDate(cutoffDate.getDate() - range);
    const cutoff = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(cutoffDate);
    return records.filter((record) => record.class_date >= cutoff);
  }, [records, range]);

  const stats = useMemo(() => {
    const attended = filtered.filter((r) => r.status === "Done").length;
    const missed = filtered.filter((r) => r.status === "Skip").length;
    const cancelled = filtered.filter((r) => r.status === "Cancelled").length;
    const graded = attended + missed;
    return {
      total: filtered.length,
      attended,
      missed,
      cancelled,
      percent: graded ? Math.round((attended / graded) * 100) : null,
    };
  }, [filtered]);

  const subjects = useMemo(() => {
    const map = new Map();
    for (const record of filtered) {
      const key = record.subject || "Unknown subject";
      const row = map.get(key) || { subject: key, total: 0, attended: 0, missed: 0, cancelled: 0 };
      row.total += 1;
      if (record.status === "Done") row.attended += 1;
      else if (record.status === "Skip") row.missed += 1;
      else if (record.status === "Cancelled") row.cancelled += 1;
      map.set(key, row);
    }
    return [...map.values()]
      .map((row) => ({
        ...row,
        percent:
          row.attended + row.missed
            ? Math.round((row.attended / (row.attended + row.missed)) * 100)
            : null,
      }))
      .sort((a, b) => b.total - a.total);
  }, [filtered]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const record of filtered) {
      if (!map.has(record.class_date)) map.set(record.class_date, []);
      map.get(record.class_date).push(record);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  return (
    <>
      <header className="page-hero">
        <span>ATTENDANCE</span>
        <h1>Attendance report</h1>
        <p>Track your attendance across every class, subject and date.</p>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="history-tab-switcher">
        {RANGES.map(([days, label]) => (
          <button
            key={days}
            type="button"
            className={`history-tab-button${range === days ? " active" : ""}`}
            onClick={() => setRange(days)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="soft-empty">Loading attendance report...</div>
      ) : filtered.length === 0 ? (
        <div className="soft-empty">
          No marked classes in this period. Mark a class as Attended or Missed from the Home page.
        </div>
      ) : (
        <>
          <section className="subject-summary-card">
            <div className="subject-summary-heading">
              <div>
                <span>OVERALL</span>
                <h2>{range ? `Last ${range} days` : "All time"}</h2>
              </div>
              <strong>{stats.total}</strong>
            </div>
            <div className="subject-summary-grid">
              <div><strong>{stats.percent === null ? "—" : `${stats.percent}%`}</strong><span>Attendance</span></div>
              <div><strong>{stats.attended}</strong><span>Attended</span></div>
              <div><strong>{stats.missed}</strong><span>Missed</span></div>
              <div><strong>{stats.cancelled}</strong><span>Cancelled</span></div>
            </div>
            {records.length >= RECORD_LIMIT && (
              <p className="attendance-limit-note">
                Showing the most recent {RECORD_LIMIT} records.
              </p>
            )}
          </section>

          <section className="home-section">
            <div className="home-section-heading">
              <div><span>BY SUBJECT</span><h2>Subject breakdown</h2></div>
              <span>{subjects.length} subject{subjects.length === 1 ? "" : "s"}</span>
            </div>
            <div className="attendance-subject-list">
              {subjects.map((row) => (
                <div className="attendance-subject-row" key={row.subject}>
                  <div className="attendance-subject-info">
                    <h3>{row.subject}</h3>
                    <p>
                      {row.attended} attended · {row.missed} missed
                      {row.cancelled ? ` · ${row.cancelled} cancelled` : ""}
                    </p>
                  </div>
                  <div className="attendance-subject-bar">
                    <span style={{ width: `${row.percent ?? 0}%` }}></span>
                  </div>
                  <strong className="attendance-subject-pct">
                    {row.percent === null ? "—" : `${row.percent}%`}
                  </strong>
                </div>
              ))}
            </div>
          </section>

          <section className="home-section">
            <div className="home-section-heading">
              <div><span>RECENT</span><h2>Class history</h2></div>
              <span>{filtered.length} record{filtered.length === 1 ? "" : "s"}</span>
            </div>
            <div className="history-groups">
              {grouped.map(([date, rows]) => (
                <section className="history-day" key={date}>
                  <div className="history-day-header">
                    <h2>{formatDateOnly(date)}</h2>
                    <p>{rows.length} class{rows.length === 1 ? "" : "es"}</p>
                  </div>
                  <div className="class-list">
                    {rows.map((item) => (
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
                          {item.topic_taught && (
                            <div className="topic-history"><strong>Topic:</strong> {item.topic_taught}</div>
                          )}
                        </div>
                        <span className={`class-status ${getStatusClass(item.status)}`}>
                          {displayStatus(item.status)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
