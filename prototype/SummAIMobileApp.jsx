import { useState, useCallback, useEffect, useRef } from "react";
import {
  Mic,
  Upload,
  Calendar,
  Shield,
  Check,
  Trash2,
  Plus,
  Sparkles,
  Link2,
  ChevronLeft,
  Loader2,
  AlertCircle,
  Users,
  Globe,
  FileText,
  AlignLeft,
} from "lucide-react";
import {
  fetchMeetings,
  fetchMeeting,
  uploadMeetingAudio,
  saveMeeting,
  getGoogleStatus,
  connectGoogle,
  disconnectGoogle,
  syncToGoogleCalendar,
  pollMeetingUntilDone,
  checkHealth,
} from "./api.js";

function PhoneFrame({ children }) {
  return (
    <div className="min-h-screen bg-slate-200 flex items-center justify-center p-0 sm:p-4 font-sans">
      <div
        className="relative w-full max-w-[390px] sm:h-[844px] min-h-screen sm:min-h-0 sm:rounded-[3rem] bg-slate-900 sm:p-3 shadow-2xl"
        style={{ boxShadow: "0 25px 80px rgba(15, 32, 66, 0.35)" }}
      >
        <div className="hidden sm:block absolute top-0 left-1/2 -translate-x-1/2 w-32 h-7 bg-slate-900 rounded-b-2xl z-20" />
        <div className="relative w-full h-full sm:rounded-[2.4rem] overflow-hidden bg-white flex flex-col min-h-screen sm:min-h-0 sm:h-full">
          {children}
        </div>
        <div className="hidden sm:block absolute bottom-2 left-1/2 -translate-x-1/2 w-28 h-1 bg-slate-600 rounded-full" />
      </div>
    </div>
  );
}

function Toast({ message, visible, onHide, variant = "success" }) {
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(onHide, 3200);
    return () => clearTimeout(t);
  }, [visible, onHide]);

  if (!visible) return null;
  const bg = variant === "error" ? "bg-red-600" : "bg-emerald-600";
  return (
    <div
      role="status"
      className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-[340px] px-4 py-3 rounded-xl ${bg} text-white text-sm font-medium shadow-lg text-center`}
      dir="rtl"
    >
      {message}
    </div>
  );
}

const TABS = [
  { id: "dashboard", label: "מרכז הפגישות", icon: Sparkles },
  { id: "analysis", label: "ניתוח פגישה", icon: Calendar },
  { id: "settings", label: "הגדרות ואבטחה", icon: Shield },
];

function newTaskId() {
  return `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function SummAIMobileApp() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [meetings, setMeetings] = useState([]);
  const [selectedMeetingId, setSelectedMeetingId] = useState(null);
  const [meetingDetail, setMeetingDetail] = useState(null);

  const [executiveSummary, setExecutiveSummary] = useState("");
  const [verbatimTranscript, setVerbatimTranscript] = useState("");
  const [contentView, setContentView] = useState("summary");
  const [contentSaved, setContentSaved] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [calendarEvent, setCalendarEvent] = useState({
    title: "",
    datetime: "",
    attendees: "",
  });

  const [isRecording, setIsRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [apiOk, setApiOk] = useState(true);
  const [languagePref, setLanguagePref] = useState("auto");
  const [diarizationOn, setDiarizationOn] = useState(false);
  const [platformMessage, setPlatformMessage] = useState("");
  const [transcriptSegments, setTranscriptSegments] = useState([]);
  const [speakerCount, setSpeakerCount] = useState(0);

  const [googleStatus, setGoogleStatus] = useState({
    configured: false,
    connected: false,
  });
  const [toast, setToast] = useState({ visible: false, message: "", variant: "success" });

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const recordStartRef = useRef(null);
  const fileInputRef = useRef(null);

  const showToast = useCallback((message, variant = "success") => {
    setToast({ visible: true, message, variant });
  }, []);

  const hideToast = useCallback(() => {
    setToast((t) => ({ ...t, visible: false }));
  }, []);

  const loadMeetings = useCallback(async () => {
    try {
      const list = await fetchMeetings();
      setMeetings(list);
      setApiOk(true);
    } catch {
      setApiOk(false);
    }
  }, []);

  const applyMeetingToState = (m) => {
    setMeetingDetail(m);
    setExecutiveSummary(m.executiveSummary || "");
    setVerbatimTranscript(
      m.verbatimTranscript || m.transcript || ""
    );
    setTranscriptSegments(m.transcriptSegments || []);
    setSpeakerCount(m.speakerCount || 0);
    setTasks(
      (m.tasks || []).map((t) => ({
        ...t,
        id: t.id || newTaskId(),
      }))
    );
    setCalendarEvent(
      m.calendarEvent || { title: "", datetime: "", attendees: "" }
    );
  };

  const loadMeeting = useCallback(async (id) => {
    const m = await fetchMeeting(id);
    applyMeetingToState(m);
    return m;
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const health = await checkHealth();
        setDiarizationOn(Boolean(health.diarization));
        setPlatformMessage(health.messageForUsers || "");
        await loadMeetings();
        const g = await getGoogleStatus();
        setGoogleStatus(g);
      } catch {
        setApiOk(false);
      } finally {
        setLoading(false);
      }
    })();
  }, [loadMeetings]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("google") === "connected") {
      showToast("חיבור Google Calendar הושלם!");
      getGoogleStatus().then(setGoogleStatus);
      window.history.replaceState({}, "", window.location.pathname);
    }
    if (params.get("google") === "error") {
      showToast(params.get("message") || "חיבור Google נכשל", "error");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [showToast]);

  const handleNewMeetingReady = async (meeting) => {
    setSelectedMeetingId(meeting.id);
    setActiveTab("analysis");
    setProcessing(true);
    await loadMeetings();
    try {
      const done = await pollMeetingUntilDone(meeting.id);
      applyMeetingToState(done);
      showToast("הפגישה עובדה בהצלחה!");
      await loadMeetings();
    } catch (err) {
      showToast(err.message, "error");
      await loadMeeting(meeting.id).catch(() => {});
    } finally {
      setProcessing(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const durationSeconds = recordStartRef.current
          ? Math.round((Date.now() - recordStartRef.current) / 1000)
          : null;
        const file = new File([blob], `recording-${Date.now()}.webm`, {
          type: "audio/webm",
        });
        setIsRecording(false);
        setProcessing(true);
        try {
          const meeting = await uploadMeetingAudio(file, durationSeconds, languagePref);
          await handleNewMeetingReady(meeting);
        } catch (err) {
          showToast(err.message, "error");
          setProcessing(false);
        }
      };
      mediaRecorderRef.current = mr;
      recordStartRef.current = Date.now();
      mr.start();
      setIsRecording(true);
    } catch {
      showToast("אין גישה למיקרופון. אשר הרשאה בדפדפן.", "error");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  };

  const onToggleRecording = () => {
    if (processing) return;
    if (isRecording) stopRecording();
    else startRecording();
  };

  const onFileSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setProcessing(true);
    try {
      const meeting = await uploadMeetingAudio(file, null, languagePref);
      await handleNewMeetingReady(meeting);
    } catch (err) {
      showToast(err.message, "error");
      setProcessing(false);
    }
  };

  const openMeetingAnalysis = async (meetingId) => {
    setSelectedMeetingId(meetingId);
    setActiveTab("analysis");
    try {
      const m = await loadMeeting(meetingId);
      if (m.status === "processing") {
        setProcessing(true);
        const done = await pollMeetingUntilDone(meetingId);
        applyMeetingToState(done);
        setProcessing(false);
        await loadMeetings();
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const saveContent = async () => {
    if (!selectedMeetingId) return;
    try {
      await saveMeeting(selectedMeetingId, {
        executiveSummary,
        verbatimTranscript,
      });
      setContentSaved(true);
      setTimeout(() => setContentSaved(false), 2000);
      showToast(
        contentView === "verbatim" ? "התמלול המלא נשמר" : "הסיכום נשמר"
      );
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const persistAll = async () => {
    if (!selectedMeetingId) return;
    return saveMeeting(selectedMeetingId, {
      executiveSummary,
      verbatimTranscript,
      tasks,
      calendarEvent,
      title: meetingDetail?.title,
    });
  };

  const updateTask = (id, field, value) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t))
    );
  };

  const deleteTask = (id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const addTask = () => {
    setTasks((prev) => [
      ...prev,
      { id: newTaskId(), done: false, text: "", assignee: "", deadline: "" },
    ]);
  };

  const confirmCalendar = async () => {
    if (!selectedMeetingId) return;
    try {
      await persistAll();
      const res = await syncToGoogleCalendar(selectedMeetingId, calendarEvent);
      showToast(res.message || "הפגישה נקבעה בהצלחה ב-Google Calendar!");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const onGoogleConnect = () => {
    if (googleStatus.connected) {
      disconnectGoogle()
        .then(() => getGoogleStatus())
        .then(setGoogleStatus)
        .then(() => showToast("התנתקת מ-Google"));
    } else if (googleStatus.configured) {
      connectGoogle();
    } else {
      showToast(
        "הגדר GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET בשרת (.env)",
        "error"
      );
    }
  };

  const selectedMeeting =
    meetingDetail ||
    meetings.find((m) => m.id === selectedMeetingId) ||
    meetings[0];

  return (
    <PhoneFrame>
      <div
        className="relative flex flex-col h-full bg-slate-50 text-[#0F2042] font-heebo"
        dir="rtl"
        lang="he"
      >
        {!apiOk && (
          <div className="bg-amber-50 border-b border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            השרת לא זמין. הרץ: npm run summai
          </div>
        )}

        {processing && (
          <div className="bg-[#0F2042] text-white px-3 py-2 text-xs flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            מעבד פגישה (תמלול{diarizationOn ? " + זיהוי דוברים" : ""} וסיכום דו-לשוני)...
          </div>
        )}

        <main className="flex-1 overflow-y-auto pb-20">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 gap-2 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-[#0F2042]" />
              <p className="text-sm">טוען...</p>
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && (
                <DashboardScreen
                  isRecording={isRecording}
                  processing={processing}
                  onToggleRecording={onToggleRecording}
                  onUploadClick={() => fileInputRef.current?.click()}
                  meetings={meetings}
                  onSelectMeeting={openMeetingAnalysis}
                  languagePref={languagePref}
                  onLanguageChange={setLanguagePref}
                  diarizationOn={diarizationOn}
                  platformMessage={platformMessage}
                />
              )}

              {activeTab === "analysis" && (
                selectedMeetingId ? (
                  <AnalysisScreen
                    meetingTitle={selectedMeeting?.title || "פגישה"}
                    meetingTitleEn={selectedMeeting?.titleEn}
                    meetingStatus={selectedMeeting?.status}
                    speakerCount={speakerCount}
                    transcriptSegments={transcriptSegments}
                    detectedLanguage={selectedMeeting?.detectedLanguage}
                    executiveSummary={executiveSummary}
                    verbatimTranscript={verbatimTranscript}
                    contentView={contentView}
                    onContentViewChange={setContentView}
                    onSummaryChange={setExecutiveSummary}
                    onVerbatimChange={setVerbatimTranscript}
                    onSaveContent={saveContent}
                    contentSaved={contentSaved}
                    tasks={tasks}
                    onUpdateTask={updateTask}
                    onDeleteTask={deleteTask}
                    onAddTask={addTask}
                    calendarEvent={calendarEvent}
                    onCalendarChange={setCalendarEvent}
                    onConfirmCalendar={confirmCalendar}
                    googleConnected={googleStatus.connected}
                  />
                ) : (
                  <div className="p-8 text-center text-slate-500 text-sm">
                    הקלט פגישה או העלה קובץ שמע מהמסך הראשי
                  </div>
                )
              )}

              {activeTab === "settings" && (
                <SettingsScreen
                  googleConnected={googleStatus.connected}
                  googleConfigured={googleStatus.configured}
                  encryptionEnabled={Boolean(
                    import.meta.env.VITE_ENCRYPTION_HINT
                  )}
                  onToggleGoogle={onGoogleConnect}
                />
              )}
            </>
          )}
        </main>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg"
          className="hidden"
          onChange={onFileSelected}
        />

        <nav
          className="absolute bottom-0 left-0 right-0 bg-[#0F2042] border-t border-[#1a3366]"
          aria-label="ניווט ראשי"
        >
          <div className="flex justify-around items-stretch h-16 pb-safe">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                    active ? "text-emerald-400" : "text-slate-400"
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 ${active ? "text-emerald-500" : ""}`}
                  />
                  <span className="leading-tight px-1 text-center">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <Toast
          message={toast.message}
          visible={toast.visible}
          variant={toast.variant}
          onHide={hideToast}
        />
      </div>
    </PhoneFrame>
  );
}

function statusBadge(status, label) {
  if (status === "processed")
    return (
      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">
        {label || "מעובד"}
      </span>
    );
  if (status === "processing")
    return (
      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700">
        מעבד...
      </span>
    );
  if (status === "error")
    return (
      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700">
        שגיאה
      </span>
    );
  return null;
}

const LANGUAGE_OPTIONS = [
  { id: "auto", label: "אוטומטי (עברית + אנגלית)" },
  { id: "he", label: "עברית" },
  { id: "en", label: "English" },
];

function DashboardScreen({
  isRecording,
  processing,
  onToggleRecording,
  onUploadClick,
  meetings,
  onSelectMeeting,
  languagePref,
  onLanguageChange,
  diarizationOn,
  platformMessage,
}) {
  return (
    <div className="p-4 space-y-5">
      <header className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl bg-[#0F2042] flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#0F2042]">SummAI</h1>
            <p className="text-xs text-slate-500">עוזר פגישות AI לעסקים</p>
          </div>
        </div>
      </header>

      <section className="bg-white rounded-xl p-3 border border-slate-100 space-y-2">
        <label className="text-xs font-medium text-slate-600 flex items-center gap-1">
          <Globe className="w-3.5 h-3.5" /> שפת הפגישה
        </label>
        <select
          value={languagePref}
          onChange={(e) => onLanguageChange(e.target.value)}
          className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
        >
          {LANGUAGE_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <p className="text-[10px] text-slate-500 leading-relaxed">
          {platformMessage ||
            (diarizationOn
              ? "תמלול מתקדם, זיהוי דוברים ותמלול מלא — כלול באפליקציה."
              : "שירות התמלול לא זמין כרגע — פנה למנהל המערכת.")}
        </p>
      </section>

      <section className="space-y-3">
        <button
          type="button"
          disabled={processing}
          onClick={onToggleRecording}
          className={`relative w-full flex items-center justify-center gap-3 py-4 rounded-2xl font-semibold text-white transition-all disabled:opacity-60 ${
            isRecording
              ? "bg-red-600 hover:bg-red-700"
              : "bg-[#0F2042] hover:bg-[#1a3366]"
          }`}
        >
          {isRecording && (
            <>
              <span className="absolute inset-0 rounded-2xl animate-ping bg-red-400/30" />
              <span className="absolute -inset-1 rounded-2xl border-2 border-red-400/60 animate-pulse" />
            </>
          )}
          <span
            className={`relative flex items-center justify-center w-10 h-10 rounded-full ${
              isRecording ? "bg-white/20" : "bg-emerald-500/20"
            }`}
          >
            <Mic
              className={`w-5 h-5 relative z-10 ${
                isRecording ? "text-white animate-pulse" : "text-emerald-400"
              }`}
            />
          </span>
          <span className="relative z-10">
            {processing
              ? "מעבד..."
              : isRecording
                ? "מקליט... (לחץ לעצירה)"
                : "התחל הקלטת פגישה"}
          </span>
        </button>

        <button
          type="button"
          disabled={processing}
          onClick={onUploadClick}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-[#0F2042]/20 bg-white text-[#0F2042] font-medium hover:bg-slate-50 transition-colors disabled:opacity-60"
        >
          <Upload className="w-5 h-5 text-[#0F2042]" />
          העלה קובץ שמע
        </button>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-slate-600 mb-3">
          פגישות אחרונות
        </h2>
        {meetings.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-6">
            עדיין אין פגישות. הקלט או העלה שמע להתחיל.
          </p>
        ) : (
          <ul className="space-y-2">
            {meetings.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onSelectMeeting(m.id)}
                  className="w-full text-right p-4 rounded-xl bg-white border border-slate-100 shadow-sm hover:border-emerald-200 hover:shadow-md transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    {statusBadge(m.status, m.statusLabel)}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[#0F2042] truncate">
                        {m.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {m.date} · {m.duration}
                        {m.speakerCount > 1 ? ` · ${m.speakerCount} דוברים` : ""}
                      </p>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-slate-300 shrink-0 mt-1" />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function formatMs(ms) {
  if (ms == null) return "";
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function countWords(text) {
  if (!text?.trim()) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function AnalysisScreen({
  meetingTitle,
  meetingTitleEn,
  meetingStatus,
  speakerCount,
  transcriptSegments,
  detectedLanguage,
  executiveSummary,
  verbatimTranscript,
  contentView,
  onContentViewChange,
  onSummaryChange,
  onVerbatimChange,
  onSaveContent,
  contentSaved,
  tasks,
  onUpdateTask,
  onDeleteTask,
  onAddTask,
  calendarEvent,
  onCalendarChange,
  onConfirmCalendar,
  googleConnected,
}) {
  return (
    <div className="p-4 space-y-5 pb-6">
      <header className="pt-2">
        <p className="text-xs text-emerald-600 font-medium">ניתוח פגישה</p>
        <h1 className="text-lg font-bold text-[#0F2042]">{meetingTitle}</h1>
        {meetingTitleEn && (
          <p className="text-sm text-slate-500">{meetingTitleEn}</p>
        )}
        {speakerCount > 0 && (
          <p className="text-xs text-slate-600 mt-1 flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-emerald-600" />
            {speakerCount} דוברים זוהו
            {detectedLanguage && detectedLanguage !== "auto"
              ? ` · שפה: ${detectedLanguage}`
              : ""}
          </p>
        )}
        {meetingStatus === "processing" && (
          <p className="text-xs text-blue-600 mt-1 flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" /> מעבד...
          </p>
        )}
      </header>

      {transcriptSegments?.length > 0 && (
        <section className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
          <h2 className="text-sm font-bold text-[#0F2042] mb-2 flex items-center gap-1">
            <Users className="w-4 h-4 text-emerald-600" />
            תמלול לפי דובר
          </h2>
          <ul className="max-h-48 overflow-y-auto space-y-2 text-sm">
            {transcriptSegments.map((seg, i) => (
              <li key={i} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                <div className="flex justify-between gap-2 text-[10px] text-emerald-700 font-semibold mb-0.5">
                  <span>{seg.speaker}</span>
                  {seg.startMs != null && (
                    <span className="text-slate-400 font-normal">{formatMs(seg.startMs)}</span>
                  )}
                </div>
                <p className="text-[#0F2042] leading-relaxed">{seg.text}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
        <div className="flex rounded-lg bg-slate-100 p-1 mb-3">
          <button
            type="button"
            onClick={() => onContentViewChange("summary")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors ${
              contentView === "summary"
                ? "bg-white text-[#0F2042] shadow-sm"
                : "text-slate-500"
            }`}
          >
            <AlignLeft className="w-3.5 h-3.5" />
            סיכום מנהלים
          </button>
          <button
            type="button"
            onClick={() => onContentViewChange("verbatim")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors ${
              contentView === "verbatim"
                ? "bg-white text-[#0F2042] shadow-sm"
                : "text-slate-500"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            תמלול מלא
          </button>
        </div>

        {contentView === "summary" ? (
          <>
            <p className="text-[10px] text-slate-500 mb-2">
              סיכום AI (עברית + English) — לחץ «תמלול מלא» לראות כל מילה
            </p>
            <textarea
              value={executiveSummary}
              onChange={(e) => onSummaryChange(e.target.value)}
              rows={6}
              className="w-full text-sm text-slate-700 border border-slate-200 rounded-lg p-3 resize-y focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
              placeholder="ערוך את סיכום ה-AI..."
            />
          </>
        ) : (
          <>
            <p className="text-[10px] text-slate-500 mb-2">
              תמלול מילה במילה של כל הפגישה ({countWords(verbatimTranscript)}{" "}
              מילים) — ניתן לעריכה
            </p>
            <textarea
              value={verbatimTranscript}
              onChange={(e) => onVerbatimChange(e.target.value)}
              rows={14}
              className="w-full text-sm text-slate-800 border border-slate-200 rounded-lg p-3 resize-y leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 font-[inherit]"
              placeholder="התמלול המלא יופיע כאן אחרי העיבוד..."
              dir="auto"
            />
          </>
        )}

        <button
          type="button"
          onClick={onSaveContent}
          className="mt-3 w-full py-2.5 rounded-lg bg-[#0F2042] text-white text-sm font-medium hover:bg-[#1a3366] transition-colors"
        >
          {contentSaved
            ? "נשמר ✓"
            : contentView === "verbatim"
              ? "שמור תמלול"
              : "שמור סיכום"}
        </button>
      </section>

      <section className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
        <h2 className="text-sm font-bold text-[#0F2042] mb-3">משימות לביצוע</h2>
        <ul className="space-y-4">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-2"
            >
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={task.done}
                  onChange={(e) =>
                    onUpdateTask(task.id, "done", e.target.checked)
                  }
                  className="mt-1 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <input
                  type="text"
                  value={task.text}
                  onChange={(e) =>
                    onUpdateTask(task.id, "text", e.target.value)
                  }
                  placeholder="תיאור משימה"
                  className={`flex-1 text-sm border-0 bg-transparent p-0 focus:outline-none ${
                    task.done ? "line-through text-slate-400" : "text-[#0F2042]"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => onDeleteTask(task.id)}
                  className="p-1 text-slate-400 hover:text-red-500"
                  aria-label="מחק משימה"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 pr-6">
                <label className="text-[10px] text-slate-500">מבצע</label>
                <label className="text-[10px] text-slate-500">דד-ליין</label>
                <input
                  type="text"
                  value={task.assignee}
                  onChange={(e) =>
                    onUpdateTask(task.id, "assignee", e.target.value)
                  }
                  placeholder="שם"
                  className="text-xs border border-slate-200 rounded-md px-2 py-1.5"
                />
                <input
                  type="date"
                  value={task.deadline}
                  onChange={(e) =>
                    onUpdateTask(task.id, "deadline", e.target.value)
                  }
                  className="text-xs border border-slate-200 rounded-md px-2 py-1.5"
                />
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onAddTask}
          className="mt-3 w-full flex items-center justify-center gap-1 py-2.5 rounded-lg border-2 border-dashed border-emerald-300 text-emerald-700 text-sm font-medium hover:bg-emerald-50"
        >
          <Plus className="w-4 h-4" />
          הוסף משימה חדשה
        </button>
      </section>

      <section className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
        <h2 className="text-sm font-bold text-[#0F2042] mb-3">
          פגישות מוצעות ללו״ז
        </h2>
        <div className="space-y-3">
          <div>
            <label className="text-[10px] text-slate-500 block mb-1">כותרת</label>
            <input
              type="text"
              value={calendarEvent.title}
              onChange={(e) =>
                onCalendarChange({ ...calendarEvent, title: e.target.value })
              }
              className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 block mb-1">
              תאריך ושעה
            </label>
            <input
              type="datetime-local"
              value={calendarEvent.datetime}
              onChange={(e) =>
                onCalendarChange({
                  ...calendarEvent,
                  datetime: e.target.value,
                })
              }
              className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 block mb-1">
              משתתפים (מיילים מופרדים בפסיק ליומן)
            </label>
            <input
              type="text"
              value={calendarEvent.attendees}
              onChange={(e) =>
                onCalendarChange({
                  ...calendarEvent,
                  attendees: e.target.value,
                })
              }
              className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={onConfirmCalendar}
          disabled={!googleConnected}
          className="mt-4 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-md shadow-emerald-600/25"
        >
          {googleConnected
            ? "ערוך ואשר פגישה ביומן"
            : "חבר Google Calendar בהגדרות"}
        </button>
      </section>
    </div>
  );
}

function SettingsScreen({
  googleConnected,
  googleConfigured,
  onToggleGoogle,
}) {
  return (
    <div className="p-4 space-y-5">
      <header className="pt-2">
        <h1 className="text-lg font-bold text-[#0F2042]">הגדרות ואבטחה</h1>
        <p className="text-xs text-slate-500">ניהול אינטגרציות ומדיניות ארגונית</p>
      </header>

      <section className="bg-white rounded-xl p-4 border border-slate-100 shadow-sm">
        <h2 className="text-sm font-bold text-[#0F2042] mb-3">אינטגרציות</h2>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center">
              <Link2 className="w-5 h-5 text-[#0F2042]" />
            </div>
            <div>
              <p className="text-sm font-medium text-[#0F2042]">
                Google Calendar & Gmail
              </p>
              <p className="text-xs text-slate-500">
                {googleConnected
                  ? "מחובר"
                  : googleConfigured
                    ? "לא מחובר"
                    : "נדרש הגדרה בשרת"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleGoogle}
            disabled={!googleConfigured && !googleConnected}
            className={`relative w-12 h-7 rounded-full transition-colors ${
              googleConnected ? "bg-emerald-500" : "bg-slate-300"
            }`}
            role="switch"
            aria-checked={googleConnected}
          >
            <span
              className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${
                googleConnected ? "right-1" : "left-1"
              }`}
            />
          </button>
        </div>
        {googleConfigured && !googleConnected && (
          <button
            type="button"
            onClick={onToggleGoogle}
            className="mt-3 w-full py-2.5 rounded-lg border border-[#0F2042]/20 text-[#0F2042] text-sm font-medium hover:bg-slate-50"
          >
            התחבר עם Google
          </button>
        )}
      </section>

      <section className="rounded-xl p-4 border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-white shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-600 flex items-center justify-center">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0F2042]">אבטחת Enterprise</h2>
            <p className="text-xs text-emerald-700 font-medium">מוגן לסטנדרט ארגוני</p>
          </div>
        </div>
        <ul className="space-y-3 text-sm text-[#0F2042]">
          <li className="flex gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>סטטוס אבטחה:</strong> מאובטח ברמת Enterprise
            </span>
          </li>
          <li className="flex gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>הצפנת נתונים:</strong> במנוחה ובסירקולציה (AES-256 עם
              BOT_ENCRYPTION_KEY)
            </span>
          </li>
          <li className="flex gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>מדיניות אפס שמירת נתונים</strong> — נתונים נשמרים מקומית
              בשרת שלך בלבד
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}
