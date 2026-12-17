import { useEffect, useRef, useState } from "react";
import { supabase } from "../../services/supabase";

export default function ProfilePage({ session, onLogout }) {
  const metadata = session.user.user_metadata || {};
  const [name,setName] = useState(metadata.display_name || metadata.full_name || "Student");
  const [course,setCourse] = useState(metadata.course || "");
  const [college,setCollege] = useState(metadata.college || "");
  const [department,setDepartment] = useState(metadata.department || "");
  const [avatar,setAvatar] = useState(metadata.avatar_url || "");
  const [avatarPath,setAvatarPath] = useState(metadata.avatar_path || "");
  const [selectedFile,setSelectedFile] = useState(null);
  const [saving,setSaving] = useState(false);
  const [uploading,setUploading] = useState(false);
  const [previewUrl,setPreviewUrl] = useState(metadata.avatar_url || "");
  const fileInputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function loadAvatar() {
      if (!avatarPath) {
        setPreviewUrl(avatar || "");
        return;
      }
      const { data, error } = await supabase.storage.from("avatars").createSignedUrl(avatarPath, 60 * 60);
      if (!cancelled) setPreviewUrl(!error && data?.signedUrl ? data.signedUrl : (avatar || ""));
    }
    loadAvatar();
    return () => { cancelled = true; };
  }, [avatarPath, avatar]);

  useEffect(() => {
    return () => {
      if (selectedFile?.preview) URL.revokeObjectURL(selectedFile.preview);
    };
  }, [selectedFile]);

  function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Please select an image file.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("Profile photo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }
    const preview = URL.createObjectURL(file);
    setSelectedFile({ file, preview });
    setPreviewUrl(preview);
  }

  async function uploadPhoto() {
    if (!selectedFile) return avatarPath;
    setUploading(true);
    const file = selectedFile.file;
    const extension = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${session.user.id}/avatar-${Date.now()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("avatars").upload(path, file, {
      upsert: false,
      contentType: file.type,
      cacheControl: "3600",
    });
    if (uploadError) {
      setUploading(false);
      alert(uploadError.message);
      return null;
    }
    if (avatarPath) {
      await supabase.storage.from("avatars").remove([avatarPath]);
    }
    setAvatarPath(path);
    setSelectedFile(null);
    setUploading(false);
    return path;
  }

  async function save(e){
    e.preventDefault();
    setSaving(true);
    const path = await uploadPhoto();
    if (selectedFile && !path) {
      setSaving(false);
      return;
    }
    const nextPath = path || avatarPath || null;
    const { error } = await supabase.auth.updateUser({data:{
      display_name:name.trim(),
      course:course.trim(),
      college:college.trim(),
      department:department.trim(),
      avatar_path:nextPath,
      avatar_url:nextPath ? "" : avatar.trim(),
    }});
    setSaving(false);
    if(error) alert(error.message); else alert("Profile saved.");
  }

  async function removePhoto() {
    if (!avatarPath && !avatar) return;
    setSaving(true);
    if (avatarPath) await supabase.storage.from("avatars").remove([avatarPath]);
    const { error } = await supabase.auth.updateUser({ data: { avatar_path: null, avatar_url: "" } });
    setAvatarPath("");
    setAvatar("");
    setPreviewUrl("");
    setSelectedFile(null);
    setSaving(false);
    if (error) alert(error.message);
  }

  const displayedAvatar = selectedFile?.preview || previewUrl;

  return <>
    <header className="profile-hero">
      <div className="avatar-large profile-avatar-wrap">
        {displayedAvatar ? <img src={displayedAvatar} alt="Profile"/> : (name||"S").slice(0,1).toUpperCase()}
        <button type="button" className="avatar-camera-button" onClick={()=>fileInputRef.current?.click()} aria-label="Upload profile photo" title="Upload profile photo">＋</button>
      </div>
      <span>PROFILE</span><h1>{name || "Student"}</h1><p>{course || "Add your course"}</p>
    </header>
    <form className="profile-form" onSubmit={save}>
      <div className="photo-upload-row">
        <div><strong>Profile photo</strong><small>Upload from your device · JPG, PNG or WebP · max 5 MB</small></div>
        <div className="photo-upload-actions">
          <button type="button" className="secondary-button" onClick={()=>fileInputRef.current?.click()}>{selectedFile ? "Change Photo" : "Upload Photo"}</button>
          {(displayedAvatar || avatarPath || avatar) && <button type="button" className="danger-outline-button" onClick={removePhoto}>Remove</button>}
        </div>
        <input ref={fileInputRef} className="hidden-file-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={choosePhoto}/>
      </div>
      <label>Name<input value={name} onChange={e=>setName(e.target.value)} required/></label>
      <label>Class / Course<input value={course} onChange={e=>setCourse(e.target.value)} placeholder="B.Sc. 1st Year"/></label>
      <label>School / College<input value={college} onChange={e=>setCollege(e.target.value)}/></label>
      <label>Department <small>(optional)</small><input value={department} onChange={e=>setDepartment(e.target.value)}/></label>
      <label>Email<input value={session.user.email||""} readOnly/></label>
      <button className="primary-button" disabled={saving || uploading}>{saving || uploading ? (uploading ? "Uploading photo..." : "Saving...") : "Save Profile"}</button>
    </form>
    <button className="logout-modern" onClick={onLogout}>Logout</button>
  </>;
}
