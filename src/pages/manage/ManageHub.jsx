
import Logo from "../../components/Logo";

export default function ManageHub({ onNavigate }) {
  const actions = [
    ["manage-classes", "▦", "Classes", "Set your weekly timetable"],
    ["manage-attendance", "◑", "Attendance report", "Stats, subject breakdown and class history"],
    ["manage-tasks", "✓", "Tasks", "Plan assignments and daily work"],
    ["manage-exams", "◷", "Exams", "Add past, present or future exams"],
    ["manage-holidays", "H", "Holidays", "Add, edit or delete holidays"],
    ["schedules", "▤", "All schedules", "Browse your full week in one view"],
    ["history", "◷", "History", "Review past classes, exams and tasks"],
  ];
  return <>
    <header className="page-hero"><span className="hero-eyebrow"><Logo size={18} label="" /> ORGANIZE</span><h1>Manage everything</h1><p>Classes, attendance, tasks, exams, holidays and history in one place.</p></header>
    <section className="manage-grid">{actions.map(([id,icon,title,text])=><button className="manage-card" key={id} onClick={()=>onNavigate(id)}><span className="manage-card-icon">{icon}</span><div><h2>{title}</h2><p>{text}</p></div><b>›</b></button>)}</section>
  </>;
}
