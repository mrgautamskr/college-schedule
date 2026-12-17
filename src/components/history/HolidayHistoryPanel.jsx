import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import {
  formatDateOnly,
  formatHolidayRange,
  formatRoom,
  formatTime,
  getTodayDate,
} from "../../utils/dateHelpers";

export default function HolidayHistoryPanel({ userId }) {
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

  useEffect(() => {
    loadHolidayHistory();
  }, [userId]);

  return (
    <section className="holiday-list-card history-holiday-panel">
      <div className="history-section-title">
        <div>
          <h2>Holiday History</h2>
          <p>Only holidays whose actual dates have arrived are shown here.</p>
        </div>
        <span>{holidayHistory.length}</span>
      </div>
      {loading ? (
        <div className="empty-state">
          <h3>Loading holiday history...</h3>
          <p>Fetching completed holiday records.</p>
        </div>
      ) : holidayHistory.length === 0 ? (
        <div className="empty-state">
          <h3>No holiday history yet</h3>
          <p>
            Holiday classes will appear here when their holiday date arrives.
          </p>
        </div>
      ) : (
        <div className="holiday-history-list">
          {holidayHistory.map((holiday) => {
            const coveredClasses = holidayClasses.filter(
              (item) => item.holiday_id === holiday.id
            );
            return (
              <div
                className="holiday-history-card holiday-history-card-large"
                key={holiday.id}
              >
                <div className="holiday-history-top">
                  <div className="holiday-history-icon">H</div>
                  <div>
                    <strong>{holiday.holiday_name || "Holiday"}</strong>
                    <small>
                      {formatHolidayRange(holiday)} • {holiday.days_count} day
                      {holiday.days_count === 1 ? "" : "s"}
                    </small>
                  </div>
                  <span>Holiday</span>
                </div>
                <div className="holiday-class-history">
                  <h3>Classes covered by this holiday</h3>
                  {coveredClasses.length === 0 ? (
                    <p>No classes were scheduled during this holiday.</p>
                  ) : (
                    <div className="holiday-class-history-list">
                      {coveredClasses.map((item) => (
                        <div className="holiday-class-history-row" key={item.id}>
                          <strong>{formatDateOnly(item.class_date)}</strong>
                          <span>
                            {formatTime(item.start_time)}
                            {item.end_time
                              ? ` - ${formatTime(item.end_time)}`
                              : ""}
                          </span>
                          <b>{item.subject}</b>
                          <small>
                            {item.class_type || "Other"} •{" "}
                            {formatRoom(item.room)}
                          </small>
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