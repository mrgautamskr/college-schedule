import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import { formatDateOnly, formatTime } from "../../utils/dateHelpers";

export default function TaskHistoryPanel({ userId }) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!userId) {
        setTasks([]);
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", userId)
        .order("task_date", { ascending: false })
        .order("task_time", { ascending: true });
      if (error) console.error(error);
      if (mounted) {
        setTasks(data || []);
        setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [userId]);

  return (
    <section className="history-panel-modern">
      <div className="history-section-title">
        <div>
          <h2>Task History</h2>
          <p>Tasks you planned and completed are kept here.</p>
        </div>
        <span>{tasks.length}</span>
      </div>
      {loading ? (
        <div className="soft-empty">Loading tasks...</div>
      ) : tasks.length === 0 ? (
        <div className="soft-empty">No task records yet.</div>
      ) : (
        <div className="task-history-list">
          {tasks.map((task) => (
            <div className="task-history-row" key={task.id}>
              <span
                className={`task-history-status ${task.status}`}
              >
                {task.status === "completed" ? "✓" : "•"}
              </span>
              <div>
                <strong>{task.title}</strong>
                <small>
                  {formatDateOnly(task.task_date)}
                  {task.task_time ? ` • ${formatTime(task.task_time)}` : ""}
                </small>
              </div>
              <b>{task.status === "completed" ? "Completed" : "Pending"}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}