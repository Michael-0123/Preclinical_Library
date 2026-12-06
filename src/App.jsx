import { useMemo, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useParams,
} from "react-router-dom";

import {
  BookOpen,
  Search,
  ChevronDown,
  ArrowUpRight,
  ArrowLeft,
  FileText,
  Download,
  Presentation,
  GraduationCap,
  CalendarDays,
  UserRound,
  Mail,
} from "lucide-react";

import { useCourses } from "./hooks/useCourses";
import Admin from "./pages/Admin";
import { supabase } from "./lib/supabase";



function Header() {
  
  return (  
    <header className="sticky top-0 z-50 border-b border-neutral-100 bg-white/80 backdrop-blur-xl">
      <nav className="mx-auto flex h-[72px] max-w-7xl items-center px-5 sm:px-8 lg:px-12">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center  text-black">
            <BookOpen size={19} strokeWidth={1.8} />
          </div>

          <p className="text-sm font-bold tracking-tight">
            PRECLINICAL LIBRARY
          </p>
        </Link>
      </nav>
    </header>
  );
}


const norm = (s) => (s || "").toLowerCase();
const squash = (s) => norm(s).replace(/\s+/g, "");
const realLecturer = (s) => (s && s !== "Not yet added" ? s : "");
const fileLabel = (type) =>
  type === "Lecturer Slides" ? "Slides" : type === "Lecture Notes" ? "Notes" : type;
const fileOrder = { "Lecturer Slides": 0, "Lecture Notes": 1 };
const driveLink = (id) =>
  `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;

// Every word typed must appear somewhere in the course, topic or lecturer.
function searchLibrary(courses, query) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return { courses: [], materials: [] };

  const matches = (fields) => {
    const text = fields.map(norm).join(" ");
    const squashed = squash(fields.join(" "));
    return words.every((w) => text.includes(w) || squashed.includes(w));
  };

  const courseHits = courses.filter((c) =>
    matches([c.code, c.name, c.department, realLecturer(c.lecturer)])
  );

  const materialHits = [];
  courses.forEach((c) => {
    const byTopic = new Map();
    c.materials.forEach((m) => {
      const topic = m.topic?.trim() || "General";
      if (!byTopic.has(topic)) byTopic.set(topic, []);
      byTopic.get(topic).push(m);
    });

    byTopic.forEach((files, topic) => {
      files.sort((a, b) => (fileOrder[a.type] ?? 2) - (fileOrder[b.type] ?? 2));
      const lecturer = files.find((f) => f.lecturer)?.lecturer || realLecturer(c.lecturer);
      const details = files.find((f) => f.details)?.details || "";

      if (matches([topic, ...files.map((f) => f.title), lecturer, details, c.code, c.name, c.department])) {
        const score = words.reduce(
          (n, w) => n + (norm(topic).includes(w) ? 2 : 0) + (norm(lecturer).includes(w) ? 1 : 0),
          0
        );
        materialHits.push({ course: c, topic, files, lecturer, details, score });
      }
    });
  });

  materialHits.sort((a, b) => b.score - a.score);
  return { courses: courseHits, materials: materialHits };
}

// One search result, styled like a web search result.
function MaterialResult({ hit }) {
  const { course, topic, files, lecturer, details } = hit;
  const snippet = [lecturer, details].filter(Boolean).join(" · ");

  return (
    <article className="py-5">
      <p className="text-[11px] text-neutral-400">
        {course.code} · {course.name} · {course.level} Level, {course.semester} Semester
      </p>

      <Link
        to={`/course/${encodeURIComponent(course.code)}`}
        className="mt-1 block text-base font-medium text-neutral-900 hover:underline"
      >
        {topic}
      </Link>

      {snippet && <p className="mt-1 text-xs leading-5 text-neutral-500">{snippet}</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        {files.filter((f) => f.fileId).map((f) => (
          <a
            key={f.id}
            href={driveLink(f.fileId)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Download ${fileLabel(f.type)} for ${topic}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-3.5 py-2 text-[11px] font-medium transition hover:border-black hover:bg-black hover:text-white"
          >
            <Download size={13} />
            {fileLabel(f.type)}
          </a>
        ))}
      </div>
    </article>
  );
}

function RequestSection() {
  const [kind, setKind] = useState("Request material");
  const [course, setCourse] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // hidden field: bots fill it, people don't
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error

  async function submit(e) {
    e.preventDefault();
    if (website) {
      setStatus("sent");
      return;
    }
    setStatus("sending");
    const { error } = await supabase.from("requests").insert({
      kind,
      course_code: course.trim() || null,
      message: message.trim(),
    });
    if (error) {
      setStatus("error");
    } else {
      setStatus("sent");
      setMessage("");
      setCourse("");
    }
  }

  const field =
    "w-full rounded-xl border border-neutral-200 bg-white px-4 text-sm outline-none transition placeholder:text-neutral-400 focus:border-black";

  return (
    <section id="request" className="mx-auto max-w-3xl px-5 pb-24 sm:px-8">
      <div className="border-t border-neutral-100 pt-12">
        <h2 className="text-lg font-semibold tracking-tight">Can't find something?</h2>
        <p className="mt-2 text-sm text-neutral-500">
          Request a material or send a suggestion. It goes straight to the team.
        </p>

        {status === "sent" ? (
          <div className="mt-6 rounded-2xl border border-neutral-200 px-5 py-8 text-center">
            <p className="text-sm font-medium">Thank you, we've received it.</p>
            <button
              onClick={() => setStatus("idle")}
              className="mt-3 text-xs text-neutral-500 underline hover:text-black"
            >
              Send another
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 grid gap-3 sm:grid-cols-2">
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={`${field} h-11`}>
              <option>Request material</option>
              <option>Suggestion</option>
            </select>
            <input
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder="Course code (optional)"
              maxLength={30}
              className={`${field} h-11`}
            />
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What would you like to see?"
              rows={4}
              maxLength={1000}
              required
              className={`${field} py-3 sm:col-span-2`}
            />
            <input
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="absolute -left-[9999px] h-0 w-0 opacity-0"
            />
            <div className="flex items-center gap-3">
              <button
                disabled={status === "sending"}
                className="inline-flex items-center gap-2 rounded-full bg-black px-6 py-3 text-xs font-medium text-white transition hover:bg-neutral-700 disabled:opacity-50"
              >
                <Mail size={14} />
                {status === "sending" ? "Sending..." : "Send"}
              </button>
              {status === "error" && (
                <span className="text-xs text-red-600">Couldn't send. Please try again.</span>
              )}
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

function Credit({ label, names }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400">{label}</p>
      <div className="mt-3 space-y-1">
        {names.map((n) => (
          <p key={n} className="text-xs text-neutral-600">{n}</p>
        ))}
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-auto border-t border-neutral-100">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:px-12">
        <div className="grid gap-8 text-center sm:grid-cols-3 sm:text-left">
          <Credit label="Creator" names={["Akinwumi Mayokun Michael"]} />
          <Credit
            label="Initiators"
            names={["Samuel Nwankwo (’30 Course Rep)", "Ezidimma Chukwuemeka"]}
          />
          <Credit
            label="Contributors"
            names={["Rejoice Mbachu", "Godwin Divine", "Ikechukwu Chidera", "Nnabuchi Emmanuella"]}
          />
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-neutral-100 pt-6 sm:flex-row">
          <div className="flex items-center gap-2">
            <BookOpen size={15} className="text-neutral-500" />
            <span className="text-xs font-semibold tracking-tight">PRECLINICAL LIBRARY</span>
          </div>
          <p className="text-[11px] text-neutral-400">
            © {new Date().getFullYear()} PRECLINICAL
          </p>
        </div>
      </div>
    </footer>
  );
}


// HOMEPAGE

function Home() {
  const { courses, loading, error } = useCourses();
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("200");
  const [semester, setSemester] = useState("First");

  const query = search.trim();

  const filteredCourses = useMemo(
    () => courses.filter((c) => c.level === level && c.semester === semester),
    [courses, level, semester]
  );

  const results = useMemo(() => searchLibrary(courses, query), [courses, query]);
  const resultCount = results.courses.length + results.materials.length;

  return (
    <main className="flex-1">

      {/* HERO */}

      <section className="mx-auto max-w-7xl px-5 pb-16 pt-24 sm:px-8 sm:pt-32 lg:px-12">

        <div className="mx-auto max-w-3xl text-center">

          <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.055em] sm:text-5xl lg:text-[72px]">
            Your preclinical
            <br />
            years, <span className="text-neutral-400">organized.</span>
          </h1>


          {/* SEARCH */}

          <div className="mx-auto mt-10 flex max-w-xl items-center rounded-full border border-neutral-200 bg-white p-2 shadow-[0_8px_35px_rgba(0,0,0,0.045)] transition focus-within:border-neutral-400">

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search courses, topics, lecturers..."
              className="h-12 w-full bg-transparent px-4 text-sm outline-none placeholder:text-neutral-400"
            />

            <Search className="mr-3 shrink-0 text-neutral-500" size={19} />

          </div>

          {/* ACADEMIC SELECTORS */}

          <div className="mx-auto mt-9 max-w-xl">

            <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
              Explore your library
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">

              <div className="flex rounded-full border border-neutral-200 bg-neutral-50 p-1">
                {["200", "300"].map((item) => (
                  <button
                    key={item}
                    onClick={() => setLevel(item)}
                    className={`rounded-full px-5 py-2.5 text-xs font-medium transition ${
                      level === item
                        ? "bg-black text-white shadow-sm"
                        : "text-neutral-500 hover:text-black"
                    }`}
                  >
                    {item} Level
                  </button>
                ))}
              </div>

              <div className="relative">
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="h-11 appearance-none rounded-full border border-neutral-200 bg-white py-2 pl-4 pr-10 text-xs font-medium outline-none transition hover:border-neutral-400 focus:border-black"
                >
                  <option value="First">First Semester</option>
                  <option value="Second">Second Semester</option>
                </select>

                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400"
                />
              </div>

            </div>

          </div>

        </div>
      </section>


      {/* RESULTS / COURSE LIST */}

      <section className="mx-auto max-w-3xl px-5 pb-20 sm:px-8">

        {loading && <p className="py-6 text-xs text-neutral-400">Loading...</p>}
        {error && <p className="py-6 text-xs text-red-600">{error}</p>}

        {query ? (
          <>
            <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
              <p className="text-sm font-semibold tracking-tight">Search results</p>
              <span className="text-xs text-neutral-400">
                {resultCount} {resultCount === 1 ? "result" : "results"}
              </span>
            </div>

            {results.courses.length > 0 && (
              <div className="divide-y divide-neutral-100 border-b border-neutral-100">
                {results.courses.map((c) => (
                  <Link
                    key={c.code}
                    to={`/course/${encodeURIComponent(c.code)}`}
                    className="group flex items-center justify-between py-4 transition hover:text-neutral-500"
                  >
                    <div>
                      <p className="text-sm font-semibold text-neutral-900">
                        {c.code} <span className="font-normal text-neutral-400">· {c.name}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-neutral-400">
                        Course · {c.level} Level · {c.semester} Semester
                      </p>
                    </div>
                    <ArrowUpRight size={16} className="text-neutral-300 transition group-hover:text-black" />
                  </Link>
                ))}
              </div>
            )}

            <div className="divide-y divide-neutral-100">
              {results.materials.map((hit) => (
                <MaterialResult key={`${hit.course.code}-${hit.topic}`} hit={hit} />
              ))}
            </div>

            {!loading && resultCount === 0 && (
              <div className="py-14 text-center">
                <Search className="mx-auto mb-3 text-neutral-300" size={24} />
                <p className="text-sm font-medium">No results for "{query}"</p>
                <p className="mt-2 text-xs text-neutral-400">
                  Check the spelling, or{" "}
                  <a href="#request" className="underline hover:text-black">request this material</a>.
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
              <div>
                <p className="text-sm font-semibold tracking-tight">Available courses</p>
                <p className="mt-1 text-xs text-neutral-400">
                  {level} Level · {semester} Semester
                </p>
              </div>
              <span className="text-xs text-neutral-400">{filteredCourses.length} courses</span>
            </div>

            <div className="divide-y divide-neutral-100">
              {filteredCourses.map((course) => (
                <Link
                  key={course.code}
                  to={`/course/${encodeURIComponent(course.code)}`}
                  className="group flex items-center justify-between py-5 transition hover:text-neutral-500"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-50 text-neutral-500 transition group-hover:bg-neutral-100">
                      <FileText size={18} strokeWidth={1.6} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-neutral-900">{course.code}</p>
                      <p className="mt-1 text-[11px] text-neutral-400">{course.department}</p>
                    </div>
                  </div>
                  <ArrowUpRight size={17} className="text-neutral-300 transition group-hover:text-black" />
                </Link>
              ))}

              {!loading && filteredCourses.length === 0 && (
                <div className="py-14 text-center">
                  <Search className="mx-auto mb-3 text-neutral-300" size={24} />
                  <p className="text-sm font-medium">No courses yet</p>
                  <p className="mt-2 text-xs text-neutral-400">
                    Try another semester or level.
                  </p>
                </div>
              )}
            </div>
          </>
        )}

      </section>

      <RequestSection />

    </main>
  );
}


// INDIVIDUAL COURSE PAGE

function CoursePage() {
  const { courses, loading } = useCourses();
  const { courseCode } = useParams();

  const decodedCode = decodeURIComponent(courseCode || "");
  const course = courses.find(
    (item) => item.code.toLowerCase() === decodedCode.toLowerCase()
  );

  if (loading) return <main className="flex-1" />;

  if (!course) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-24 text-center">
        <FileText size={32} className="mb-5 text-neutral-300" />
        <h1 className="text-xl font-semibold">Course not found</h1>
        <p className="mt-2 text-sm text-neutral-500">
          This course isn't in the library.
        </p>
        <Link
          to="/"
          className="mt-7 rounded-full bg-black px-6 py-3 text-xs font-medium text-white transition hover:bg-neutral-700"
        >
          Back to library
        </Link>
      </main>
    );
  }

  const hasLecturer = course.lecturer && course.lecturer !== "Not yet added";
  const meta = [
    `${course.level} Level`,
    `${course.semester} Semester`,
    hasLecturer ? course.lecturer : null,
  ].filter(Boolean);

  // One card per topic. Slides first, then notes, then anything else.
  const labelFor = (type) =>
    type === "Lecturer Slides" ? "Slides" : type === "Lecture Notes" ? "Notes" : type;
  const order = { "Lecturer Slides": 0, "Lecture Notes": 1 };

  const topics = [];
  const byTopic = new Map();
  course.materials.forEach((m) => {
    const topic = m.topic?.trim() || "General";
    if (!byTopic.has(topic)) {
      const entry = { topic, files: [] };
      byTopic.set(topic, entry);
      topics.push(entry);
    }
    byTopic.get(topic).files.push(m);
  });
  topics.forEach((t) =>
    t.files.sort((a, b) => (order[a.type] ?? 2) - (order[b.type] ?? 2))
  );

  const driveUrl = (id) =>
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-24 pt-10 sm:px-8 sm:pt-14">
     

      {/* HEADER */}
      <header className="mt-10">
        <h1 className="text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
          {course.code}
        </h1>
        <p className="mt-2 text-lg text-neutral-600">{course.name}</p>
       
      </header>

      {/* MATERIALS */}
      <section className="mt-14">
        <div className="flex items-baseline justify-between border-b border-neutral-100 pb-3">
          <h2 className="text-sm font-semibold">Materials</h2>
          <span className="text-xs text-neutral-400">
            {topics.length} {topics.length === 1 ? "topic" : "topics"}
          </span>
        </div>

        <div className="mt-6 space-y-3">
          {topics.map(({ topic, files }) => {
            const title = files.find((f) => f.title)?.title;
            const details = files.find((f) => f.details)?.details;
            const lecturer =
              files.find((f) => f.lecturer)?.lecturer || (hasLecturer ? course.lecturer : "");

            return (
              <article
                key={topic}
                className="flex flex-col gap-4 rounded-2xl border border-neutral-200 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold">{topic}</h3>
                  {title && title !== topic && (
                    <p className="mt-1 text-xs text-neutral-600">{title}</p>
                  )}
                  {details && (
                    <p className="mt-1.5 text-xs leading-5 text-neutral-500">{details}</p>
                  )}
                  {lecturer && (
                    <p className="mt-2 text-[11px] text-neutral-400">{lecturer}</p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {files
                    .filter((f) => f.fileId)
                    .map((f) => (
                      <a
                        key={f.id}
                        href={driveUrl(f.fileId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Download ${labelFor(f.type)} for ${topic}`}
                        className="inline-flex items-center gap-2 rounded-full bg-black px-4 py-2.5 text-xs font-medium text-white transition hover:bg-neutral-700"
                      >
                        <Download size={14} />
                        {labelFor(f.type)}
                      </a>
                    ))}
                </div>
              </article>
            );
          })}

          {topics.length === 0 && (
            <div className="rounded-2xl border border-dashed border-neutral-200 px-5 py-14 text-center">
              <FileText size={24} className="mx-auto mb-3 text-neutral-300" />
              <p className="text-sm font-medium">No materials yet</p>
              <p className="mt-1 text-xs text-neutral-400">
                Files will appear here once they're added.
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

// APPLICATION

function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#171717]">

      <Header />

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/course/:courseCode" element={<CoursePage />} />
        <Route path="/admin" element={<Admin />} />
      </Routes>

      <Footer />

    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}

export default App;