import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Trash2, LogOut, Pencil, Check } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useCourses } from "../hooks/useCourses";

const input =
  "h-11 w-full rounded-xl border border-neutral-200 bg-white px-4 text-sm outline-none focus:border-black";
const button =
  "rounded-full bg-black px-6 py-3 text-xs font-medium text-white transition hover:bg-neutral-700 disabled:opacity-50";

// Accepts a full Drive link or a bare file ID and returns the ID.
function extractDriveId(value) {
  const v = value.trim();
  const match =
    v.match(/\/d\/([a-zA-Z0-9_-]+)/) || v.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return match ? match[1] : v;
}

// Groups a course's material rows into one entry per topic.
function groupTopics(materials) {
  const map = new Map();
  materials.forEach((m) => {
    const topic = m.topic?.trim() || "General";
    if (!map.has(topic)) map.set(topic, { topic, files: [], slides: null, notes: null });
    const g = map.get(topic);
    g.files.push(m);
    if (m.type === "Lecture Notes") g.notes = m;
    else g.slides = m;
  });
  return [...map.values()];
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setBusy(false);
  }

  return (
    <main className="mx-auto w-full max-w-sm flex-1 px-5 py-24">
      <h1 className="text-3xl font-semibold tracking-tight">Admin sign in</h1>
      <form onSubmit={signIn} className="mt-8 space-y-3">
        <input className={input} type="email" placeholder="Email" value={email}
          onChange={(e) => setEmail(e.target.value)} required />
        <input className={input} type="password" placeholder="Password" value={password}
          onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button className={button} disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}

function RequestsInbox() {
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState("");
  const [showDone, setShowDone] = useState(false);

  async function load() {
    const { data, error } = await supabase
      .from("requests")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) setErr(error.message);
    else { setErr(""); setRows(data); }
  }

  useEffect(() => { load(); }, []);

  async function markDone(id, status) {
    const { error } = await supabase.from("requests").update({ status }).eq("id", id);
    if (error) setErr(error.message); else load();
  }

  async function remove(id) {
    const { error } = await supabase.from("requests").delete().eq("id", id);
    if (error) setErr(error.message); else load();
  }

  const open = rows.filter((r) => r.status === "new");
  const done = rows.filter((r) => r.status === "done");
  const list = showDone ? done : open;

  return (
    <section className="mt-10">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">
          Requests & suggestions{" "}
          {open.length > 0 && (
            <span className="ml-1 rounded-full bg-black px-2 py-0.5 text-[10px] font-medium text-white">
              {open.length} new
            </span>
          )}
        </h2>
        <button onClick={() => setShowDone(!showDone)} className="text-xs text-neutral-500 hover:text-black">
          {showDone ? "Show new" : `Show done (${done.length})`}
        </button>
      </div>

      {err && <p className="mt-3 text-xs text-red-600">{err}</p>}

      <div className="mt-4 divide-y divide-neutral-100 rounded-2xl border border-neutral-200">
        {list.map((r) => (
          <div key={r.id} className="flex items-start justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="text-[11px] text-neutral-400">
                {r.kind}
                {r.course_code && ` · ${r.course_code}`} · {new Date(r.created_at).toLocaleDateString()}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{r.message}</p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <button
                onClick={() => markDone(r.id, showDone ? "new" : "done")}
                className="text-neutral-400 hover:text-black"
                aria-label={showDone ? "Mark as new" : "Mark as done"}
                title={showDone ? "Mark as new" : "Mark as done"}
              >
                <Check size={15} />
              </button>
              <button onClick={() => remove(r.id)} className="text-neutral-400 hover:text-red-600" aria-label="Delete request">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
        {list.length === 0 && (
          <p className="p-6 text-center text-xs text-neutral-400">
            {showDone ? "Nothing marked done yet." : "No new requests."}
          </p>
        )}
      </div>
    </section>
  );
}

function Dashboard() {
  const { courses, loading, error, reload } = useCourses();
  const [message, setMessage] = useState("");

  const emptyCourse = {
    code: "", name: "", department: "", level: "200", semester: "First",
    lecturer: "", description: "",
  };
  const emptyMaterial = {
    course_code: "", topic: "", lecturer: "", details: "",
    slidesLink: "", notesLink: "",
  };

  const [course, setCourse] = useState(emptyCourse);
  const [editingCode, setEditingCode] = useState(null);
  const [material, setMaterial] = useState(emptyMaterial);
  const [editing, setEditing] = useState(null); // { id, type }

  async function run(promise, success) {
    const { error } = await promise;
    setMessage(error ? `Error: ${error.message}` : success);
    if (!error) reload();
    return !error;
  }

  async function saveCourse(e) {
    e.preventDefault();
    const payload = { ...course, code: course.code.trim() };
    const ok = editingCode
      ? await run(supabase.from("courses").update(payload).eq("code", editingCode), "Course updated.")
      : await run(supabase.from("courses").insert(payload), "Course added.");
    if (ok) cancelCourse();
  }

  function editCourse(c) {
    setEditingCode(c.code);
    setCourse({
      code: c.code, name: c.name, department: c.department, level: c.level,
      semester: c.semester, lecturer: c.lecturer || "", description: c.description || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelCourse() {
    setEditingCode(null);
    setCourse(emptyCourse);
  }

  async function saveMaterial(e) {
    e.preventDefault();
    const { slidesLink, notesLink, ...base } = material;
    const topic = base.topic.trim();
    const common = { ...base, topic, title: topic };

    const slidesFile = slidesLink.trim() ? extractDriveId(slidesLink) : "";
    const notesFile = notesLink.trim() ? extractDriveId(notesLink) : "";
    if (!slidesFile && !notesFile) {
      setMessage("Error: add a link for the slides, the notes, or both. To remove a topic, use the bin icon.");
      return;
    }

    const targets = [
      { type: "Lecturer Slides", file_id: slidesFile, id: editing?.slidesId },
      { type: "Lecture Notes", file_id: notesFile, id: editing?.notesId },
    ];

    const ops = [];
    for (const { type, file_id, id } of targets) {
      const row = { ...common, type, file_id };
      if (file_id && id) ops.push(supabase.from("materials").update(row).eq("id", id));
      else if (file_id) ops.push(supabase.from("materials").insert(row));
      else if (id) ops.push(supabase.from("materials").delete().eq("id", id));
    }

    const results = await Promise.all(ops);
    const failed = results.find((r) => r.error);
    if (failed) {
      setMessage(`Error: ${failed.error.message}`);
      return;
    }
    setMessage(editing ? "Topic updated." : "Materials added.");
    reload();
    if (editing) cancelMaterial();
    else setMaterial({ ...material, topic: "", details: "", slidesLink: "", notesLink: "" });
  }

  function editTopic(course_code, g) {
    setEditing({ slidesId: g.slides?.id, notesId: g.notes?.id });
    setMaterial({
      course_code,
      topic: g.topic === "General" ? "" : g.topic,
      lecturer: g.files.find((f) => f.lecturer)?.lecturer || "",
      details: g.files.find((f) => f.details)?.details || "",
      slidesLink: g.slides?.file_id || "",
      notesLink: g.notes?.file_id || "",
    });
    window.scrollTo({ top: 400, behavior: "smooth" });
  }

  function cancelMaterial() {
    setEditing(null);
    setMaterial(emptyMaterial);
  }

  const setC = (k) => (e) => setCourse({ ...course, [k]: e.target.value });
  const setM = (k) => (e) => setMaterial({ ...material, [k]: e.target.value });

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-24 pt-12 sm:px-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <button onClick={() => supabase.auth.signOut()}
          className="inline-flex items-center gap-2 text-xs text-neutral-500 hover:text-black">
          <LogOut size={14} /> Sign out
        </button>
      </div>

      {message && <p className="mt-4 rounded-xl bg-neutral-50 px-4 py-3 text-xs">{message}</p>}

      <RequestsInbox />

      <section className="mt-10">
        <h2 className="text-lg font-semibold">{editingCode ? `Edit ${editingCode}` : "Add a course"}</h2>
        <form onSubmit={saveCourse} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input className={input} placeholder="Code (e.g. ANA 201)" value={course.code} onChange={setC("code")} required disabled={!!editingCode} />
          <input className={input} placeholder="Name" value={course.name} onChange={setC("name")} required />
          <input className={input} placeholder="Department" value={course.department} onChange={setC("department")} required />
          <input className={input} placeholder="Lecturer" value={course.lecturer} onChange={setC("lecturer")} />
          <select className={input} value={course.level} onChange={setC("level")}>
            <option value="200">200 Level</option>
            <option value="300">300 Level</option>
          </select>
          <select className={input} value={course.semester} onChange={setC("semester")}>
            <option value="First">First Semester</option>
            <option value="Second">Second Semester</option>
          </select>
          <input className={`${input} sm:col-span-2`} placeholder="Description" value={course.description} onChange={setC("description")} />
          <div className="flex gap-3">
            <button className={button}>{editingCode ? "Save changes" : "Add course"}</button>
            {editingCode && <button type="button" onClick={cancelCourse} className="text-xs text-neutral-500">Cancel</button>}
          </div>
        </form>
      </section>

      <section className="mt-14">
        <h2 className="text-lg font-semibold">
          {editing ? `Edit topic: ${material.topic || "General"}` : "Add materials for a topic"}
        </h2>
        <p className="mt-1 text-xs text-neutral-500">
          Upload each PDF to Google Drive, set sharing to "Anyone with the link", and paste the links.
          Fill in one or both. You can add the missing one later by editing the topic.
        </p>
        <form onSubmit={saveMaterial} className="mt-4 grid gap-3 sm:grid-cols-2">
          <select className={`${input} sm:col-span-2`} value={material.course_code} onChange={setM("course_code")} required>
            <option value="">Select course</option>
            {courses.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
          </select>
          <input className={input} placeholder="Topic" value={material.topic} onChange={setM("topic")} required />
          <input className={input} placeholder="Lecturer (optional)" value={material.lecturer} onChange={setM("lecturer")} />
          <input className={`${input} sm:col-span-2`} placeholder="Details (optional)" value={material.details} onChange={setM("details")} />
          <input className={input} placeholder="Lecture slides: Google Drive link" value={material.slidesLink} onChange={setM("slidesLink")} />
          <input className={input} placeholder="Lecture notes: Google Drive link" value={material.notesLink} onChange={setM("notesLink")} />
          <div className="flex gap-3">
            <button className={button}>{editing ? "Save changes" : "Add materials"}</button>
            {editing && <button type="button" onClick={cancelMaterial} className="text-xs text-neutral-500">Cancel</button>}
          </div>
        </form>
        {editing && (
          <p className="mt-3 text-xs text-neutral-400">Clearing a link removes that file from the topic.</p>
        )}
      </section>

      <section className="mt-14">
        <h2 className="text-lg font-semibold">All courses</h2>
        {loading && <p className="mt-4 text-xs text-neutral-400">Loading...</p>}
        {error && <p className="mt-4 text-xs text-red-600">{error}</p>}
        <div className="mt-4 divide-y divide-neutral-100">
          {courses.map((c) => (
            <div key={c.code} className="py-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">
                  {c.code} <span className="font-normal text-neutral-400">{c.level} · {c.semester}</span>
                </p>
                <div className="flex items-center gap-3">
                  <button onClick={() => editCourse(c)} className="text-neutral-400 hover:text-black" aria-label={`Edit ${c.code}`}>
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() => confirm(`Delete ${c.code} and its materials?`) &&
                      run(supabase.from("courses").delete().eq("code", c.code), "Course deleted.")}
                    className="text-neutral-400 hover:text-red-600" aria-label={`Delete ${c.code}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              {groupTopics(c.materials).map((g) => (
                <div key={g.topic} className="mt-2 flex items-center justify-between pl-4 text-xs text-neutral-600">
                  <span>
                    {g.topic}
                    <span className="text-neutral-400">
                      {" · "}{[g.slides && "Slides", g.notes && "Notes"].filter(Boolean).join(" + ")}
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    <button onClick={() => editTopic(c.code, g)} className="text-neutral-400 hover:text-black" aria-label={`Edit ${g.topic}`}>
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={() => confirm(`Delete "${g.topic}" and its files?`) &&
                        run(supabase.from("materials").delete().in("id", g.files.map((f) => f.id)), "Topic deleted.")}
                      className="text-neutral-400 hover:text-red-600" aria-label={`Delete ${g.topic}`}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

export default function Admin() {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [isAdmin, setIsAdmin] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setIsAdmin(null); return; }
    supabase.from("admins").select("user_id").eq("user_id", session.user.id).maybeSingle()
      .then(({ data }) => setIsAdmin(!!data));
  }, [session]);

  if (session === undefined || (session && isAdmin === null))
    return <main className="flex-1 px-5 py-24 text-center text-xs text-neutral-400">Loading...</main>;

  if (!session) return <Login />;

  if (!isAdmin)
    return (
      <main className="mx-auto max-w-sm flex-1 px-5 py-24 text-center">
        <p className="text-sm font-medium">This account isn't an administrator.</p>
        <button onClick={() => supabase.auth.signOut()} className={`${button} mt-6`}>Sign out</button>
        <Link to="/" className="mt-4 block text-xs text-neutral-500">Back to library</Link>
      </main>
    );

  return <Dashboard />;
}