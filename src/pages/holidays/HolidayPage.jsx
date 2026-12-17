import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import {
  getTodayDate,
  calculateDaysInclusive,
  formatHolidayRange,
} from "../../utils/dateHelpers";

export default function HolidayPage({ userId }) {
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
