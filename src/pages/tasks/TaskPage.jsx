import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import {
  getTodayDate,
  formatDateOnly,
  formatTime,
} from "../../utils/dateHelpers";

export default function TaskPage({ userId }) {
  const [tasks,setTasks]=useState([]); const [title,setTitle]=useState(""); const [date,setDate]=useState(getTodayDate()); const [time,setTime]=useState(""); const [notes,setNotes]=useState(""); const [editing,setEditing]=useState(null); const [saving,setSaving]=useState(false);
  async function load(){const {data,error}=await supabase.from("tasks").select("*").eq("user_id",userId).order("task_date",{ascending:true}).order("task_time",{ascending:true});if(!error)setTasks(data||[]);else setTasks([]);}
  useEffect(()=>{if(userId)load();},[userId]);
  function reset(){setTitle("");setDate(getTodayDate());setTime("");setNotes("");setEditing(null);}
  async function save(e){e.preventDefault();if(!title.trim())return;setSaving(true);const payload={user_id:userId,title:title.trim(),task_date:date,task_time:time||null,notes:notes.trim()||null,status:"pending"};const result=editing?await supabase.from("tasks").update(payload).eq("id",editing).eq("user_id",userId).select().single():await supabase.from("tasks").insert(payload).select().single();setSaving(false);if(result.error){alert(result.error.message);return;}if(editing)setTasks(x=>x.map(t=>t.id===editing?result.data:t));else setTasks(x=>[...x,result.data]);reset();}
  async function toggle(task){const status=task.status==="completed"?"pending":"completed";const {data,error}=await supabase.from("tasks").update({status}).eq("id",task.id).eq("user_id",userId).select().single();if(!error)setTasks(x=>x.map(t=>t.id===task.id?data:t));}
  async function remove(task){if(!confirm(`Delete ${task.title}?`))return;const {error}=await supabase.from("tasks").delete().eq("id",task.id).eq("user_id",userId);if(!error)setTasks(x=>x.filter(t=>t.id!==task.id));}
  return <><section className="task-manager"><div className="page-hero compact"><span>TASKS</span><h1>{editing?"Edit task":"Add a task"}</h1></div><form className="task-form" onSubmit={save}><input placeholder="Task title" value={title} onChange={e=>setTitle(e.target.value)} required/><input type="date" value={date} onChange={e=>setDate(e.target.value)} required/><input type="time" value={time} onChange={e=>setTime(e.target.value)}/><input placeholder="Notes (optional)" value={notes} onChange={e=>setNotes(e.target.value)}/><button className="primary-button" disabled={saving}>{saving?"Saving...":editing?"Save Changes":"Add Task"}</button>{editing&&<button type="button" className="secondary-button" onClick={reset}>Cancel</button>}</form></section><section className="task-manager-list"><div className="panel-title"><span>ALL TASKS</span><strong>{tasks.length}</strong></div>{tasks.length===0?<div className="soft-empty">No tasks yet.</div>:tasks.map(task=><div className={`task-manager-row ${task.status==="completed"?"completed":""}`} key={task.id}><button className="task-check-button" onClick={()=>toggle(task)}>{task.status==="completed"?"✓":""}</button><div><strong>{task.title}</strong><small>{formatDateOnly(task.task_date)}{task.task_time?` • ${formatTime(task.task_time)}`:""}{task.notes?` • ${task.notes}`:""}</small></div><button onClick={()=>{setEditing(task.id);setTitle(task.title);setDate(task.task_date);setTime(formatTime(task.task_time));setNotes(task.notes||"");}}>Edit</button><button className="danger-text" onClick={()=>remove(task)}>Delete</button></div>)}</section></>;
}
