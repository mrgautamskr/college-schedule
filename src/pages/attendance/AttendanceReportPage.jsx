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

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const FILTERS = [
  ["this", "This month"],
  ["last", "Last month"],
  ["pick", "Pick month"],
  ["all", "All time"],
];

const RECORD_LIMIT = 500;

const pad2 = (n) => String(n).padStart(2, "0");

/** First and last calendar day of a month, as YYYY-MM-DD strings. */
function monthBounds(year, month) {
  const days = new Date(year, month, 0).getDate();
  return {
    start: `${year}-${pad2(month)}-01`,
    end: `${year}-${pad2(month)}-${pad2(days)}`,
  };
}

/** Today's year/month in Asia/Kolkata (getTodayDate is already IST-based). */
function todayParts() {
  const today = getTodayDate();
  return { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
}

export default function AttendanceReportPage({ userId }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("this");
  const [pickYear, setPickYear] = useState(() => todayParts().year);
  const [pickMonth, setPickMonth] = useState(() => todayParts().month);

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

  const period = useMemo(() => {
    const { year, month } = todayParts();

    if (filter === "this") {
      return { ...monthBounds(year, month), label: `${MONTH_NAMES[month - 1]} ${year}` };
    }

    if (filter === "last") {
      const y = month === 1 ? year - 1 : year;
      const m = month === 1 ? 12 : month - 1;
      return { ...monthBounds(y, m), label: `${MONTH_NAMES[m - 1]} ${y}` };
    }

    if (filter === "pick") {
      return {
        ...monthBounds(pickYear, pickMonth),
        label: `${MONTH_NAMES[pickMonth - 1]} ${pickYear}`,
      };
    }

    return { start: null, end: null, label: "All time" };
  }, [filter, pickYear, pickMonth]);

  const yearOptions = useMemo(() => {
    const current = todayParts().year;
    let min = current;
    let max = current;
    for (const record of records) {
      const y = Number(String(record.class_date || "").slice(0, 4));
      if (!y) continue;
      if (y < min) min = y;
      if (y > max) max = y;
    }
    const years = [];
    for (let y = Math.max(max, pickYear); y >= min; y -= 1) years.push(y);
    return years;
  }, [records, pickYear]);

  const filtered = useMemo(() => {
    if (!period.start) return records;
    return records.filter(
      (record) => record.class_date >= period.start && record.class_date <= period.end,
    );
  }, [records, period]);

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
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`history-tab-button${filter === key ? " active" : ""}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {filter === "pick" && (
        <div className="month-picker" role="group" aria-label="Pick a month and year">
          <div className="month-picker-grid">
            {MONTH_NAMES.map((name, index) => (
              <button
                key={name}
                type="button"
                className={`month-picker-button${pickMonth === index + 1 ? " active" : ""}`}
                onClick={() => setPickMonth(index + 1)}
              >
                {name.slice(0, 3)}
              </button>
            ))}
          </div>
          <label className="month-picker-year">
            <span>Year</span>
            <select
              value={pickYear}
              onChange={(event) => setPickYear(Number(event.target.value))}
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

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
                <h2>{period.label}</h2>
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
