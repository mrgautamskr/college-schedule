import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import {
  getTodayDate,
  formatDateOnly,
  formatTime,
} from "../../utils/dateHelpers";

export default function ExamHistoryPanel({ userId }) {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!userId) { setExams([]); setLoading(false); return; }
      const todayDate = getTodayDate();
      const { data, error } = await supabase.from("exams").select("*").eq("user_id", userId).lte("exam_date", todayDate).order("exam_date", { ascending: false }).order("exam_time", { ascending: true });
      if (error) console.error("Exam history load error:", error);
      if (mounted) { setExams(data || []); setLoading(false); }
    }
    load();
    return () => { mounted = false; };
  }, [userId]);
  return <section className="holiday-list-card history-holiday-panel"><div className="history-section-title"><div><h2>Exam History</h2><p>Every exam you add is kept here with its date and time.</p></div><span>{exams.length}</span></div>{loading ? <div className="empty-state"><h3>Loading exams...</h3></div> : exams.length === 0 ? <div className="empty-state"><h3>No exam records</h3><p>Add an exam from Study.</p></div> : <div className="exam-history-list">{exams.map((exam) => <div className="exam-history-card" key={exam.id}><div className="exam-history-date"><strong>{formatDateOnly(exam.exam_date)}</strong><span>{formatTime(exam.exam_time)}</span></div><div><h3>{exam.subject}</h3><p>{exam.exam_type || "Exam"}</p>{exam.notes && <small>{exam.notes}</small>}</div></div>)}</div>}</section>;
}
