import { useEffect, useState } from "react";
import Logo from "../../components/Logo";
import { supabase } from "../../services/supabase";
import { ALL_DAYS } from "../../constants/schedule";
import {
  formatDateOnly,
  formatHolidayRange,
  formatTime,
} from "../../utils/dateHelpers";

export default function AllSchedulesPage({ userId, schedule }) {
  const [tasks, setTasks] = useState([]); const [exams, setExams] = useState([]); const [holidays, setHolidays] = useState([]);
  useEffect(()=>{ async function load(){ if(!userId)return; const [{data:t},{data:e},{data:h}] = await Promise.all([supabase.from("tasks").select("*").eq("user_id",userId).order("task_date",{ascending:true}),supabase.from("exams").select("*").eq("user_id",userId).order("exam_date",{ascending:true}),supabase.from("holidays").select("*").eq("user_id",userId).order("start_date",{ascending:true})]); setTasks(t||[]);setExams(e||[]);setHolidays(h||[]);} load(); },[userId]);
  return <><header className="page-hero"><span className="hero-eyebrow"><Logo size={18} label="" /> ALL SCHEDULES</span><h1>Everything at a glance</h1><p>Classes, tasks, exams and holidays together.</p></header><section className="schedule-summary-grid"><div className="schedule-panel"><div className="panel-title"><span>CLASSES</span><strong>{schedule.length}</strong></div>{ALL_DAYS.map(day=><div className="compact-day" key={day}><b>{day}</b>{schedule.filter(x=>x.day_of_week===day).sort((a,b)=>a.start_time.localeCompare(b.start_time)).map(x=><div key={x.id}><span>{formatTime(x.start_time)}</span><strong>{x.subject}</strong></div>)}</div>)}</div><div className="schedule-panel"><div className="panel-title"><span>UPCOMING & PLANNED</span><strong>{tasks.length+exams.length+holidays.length}</strong></div>{exams.map(x=><div className="plan-row" key={`e${x.id}`}><span>EXAM</span><div><strong>{x.subject}</strong><small>{formatDateOnly(x.exam_date)} • {formatTime(x.exam_time)}</small></div></div>)}{tasks.map(x=><div className="plan-row" key={`t${x.id}`}><span>TASK</span><div><strong>{x.title}</strong><small>{formatDateOnly(x.task_date)}{x.task_time?` • ${formatTime(x.task_time)}`:""}</small></div></div>)}{holidays.map(x=><div className="plan-row" key={`h${x.id}`}><span>HOLIDAY</span><div><strong>{x.holiday_name||"Holiday"}</strong><small>{formatHolidayRange(x)}</small></div></div>)}</div></section></>;
}
