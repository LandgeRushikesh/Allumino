import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { sendMessageToGemini, type GeminiHistoryTurn } from "../service/gemeni";
import { REFUSAL_MESSAGE, isInDomain, shouldAllowByHistory } from "@/service/knowledge";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/config/firebase";
import { detectIntentSuggestions, type IntentSuggestion } from "../service/intentRouting";
import { findMatchingProfiles, findByExactName, hasPortalAccount, type ProfileMatch } from "../service/match";
import { db } from "@/config/firebase";
import { collection, getDocs, query, where, limit as fsLimit } from "firebase/firestore";
import { parseConnectName } from "../service/intents";

type ChatMessage = {
  role: "user" | "model";
  content: string;
  suggestions?: IntentSuggestion[];
};

const SAMPLE_QUESTIONS = [
  "How do I find a mentor?",
  "How do I post a job?",
  "How do I connect with alumni?",
  "How do I update my profile?",
];

const MESSAGES_KEY_BASE = "allumino_chat_messages_v1";
const LAST_ACTIONS_KEY_BASE = "allumino_chat_last_actions_v1";

function storageKey(base: string, uid?: string | null) {
  return uid ? `${base}_${uid}` : base;
}

function isCannedQuestion(text: string): boolean {
  const patterns = [
    /what (do )?(we|i) (gain|get) in allumino\??/i,
    /what (is|are) (the )?(benefits|advantages) of allumino/i,
    /what does allumino offer/i,
  ];
  return patterns.some((r) => r.test(text));
}

function renderMessageContent(text: string) {
  let t = text || "";
  t = t.replace(/\*\*([^*]+)\*\*/g, "$1");
  t = t.replace(/\*([^*]+)\*/g, "$1");
  t = t.replace(/\*{2,}/g, "");
  t = t.replace(/[ \t]+/g, " ");
  t = t.replace(/\n{3,}/g, "\n\n");
  const trimmed = t.trim();
  if (!trimmed) return <></>;
  // Split into paragraphs on two-or-more newlines, keep single newlines as line breaks within paragraphs
  let paragraphs = trimmed.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  // Merge adjacent paragraphs that both start with numbered or bullet markers
  // This handles input like: "1. First\n\n2. Second" where users leave a blank line between points
  const merged: string[] = [];
  for (let i = 0; i < paragraphs.length; i++) {
    const cur = paragraphs[i];
    const next = paragraphs[i + 1];
    const curIsOrdered = /^\s*\d+[\.|\)]\s+/.test(cur);
    const nextIsOrdered = !!next && /^\s*\d+[\.|\)]\s+/.test(next);
    const curIsBullet = /^\s*[-*\u2022]\s+/.test(cur);
    const nextIsBullet = !!next && /^\s*[-*\u2022]\s+/.test(next);

    if ((curIsOrdered && nextIsOrdered) || (curIsBullet && nextIsBullet)) {
      // Start merging this and subsequent similar paragraphs
      let acc = cur;
      let j = i + 1;
      while (j < paragraphs.length) {
        const pj = paragraphs[j];
        if ((curIsOrdered && /^\s*\d+[\.|\)]\s+/.test(pj)) || (curIsBullet && /^\s*[-*\u2022]\s+/.test(pj))) {
          acc = acc + "\n" + pj;
          j++;
        } else break;
      }
      merged.push(acc);
      i = j - 1;
    } else {
      merged.push(cur);
    }
  }
  paragraphs = merged;
  return (
    <div className="prose-sm text-sm">
      {paragraphs.map((p, i) => {
        const lines = p.split(/\n+/).map((l) => l.trim()).filter(Boolean);
        const isOrdered = lines.length > 1 && lines.every((l) => /^\d+[\.|\)]\s+/.test(l));
        const isUnordered = lines.length > 1 && lines.every((l) => /^[-*\u2022]\s+/.test(l));

        if (isOrdered) {
          return (
            <ol key={i} className="mb-3 list-decimal list-inside leading-6 text-sm space-y-3">
              {lines.map((ln, idx) => (
                <li key={idx} className="leading-6">
                  {ln.replace(/^\d+[\.|\)]\s+/, "")}
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={i} className="mb-4 leading-6 whitespace-pre-line text-sm">
            {p}
          </p>
        );
      })}
    </div>
  );
}

const ChatBot: React.FC = () => {
  const [authUser, setAuthUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setAuthUser(u));
    return () => unsub();
  }, []);

  const location = useLocation();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<IntentSuggestion[]>([]);
  const [profileMatches, setProfileMatches] = useState<ProfileMatch[]>([]);
  const [currentPrn, setCurrentPrn] = useState<string | null>(null);
  const [currentDepartment, setCurrentDepartment] = useState<string | null>(null);
  const [currentSkillNames, setCurrentSkillNames] = useState<string[]>([]);
  const debounceRef = useRef<number | null>(null);
  const prevUidRef = useRef<string | null>(null);
  const [lastActions, setLastActions] = useState<IntentSuggestion[]>([]);

  // Fetch current user's PRN and department for matching
  useEffect(() => {
    async function loadUserContext() {
      if (!authUser) return;
      try {
        // Get PRN from users collection
        const usersQ = query(collection(db, "users"), where("uid", "==", authUser.uid), fsLimit(1));
        const usersSnap = await getDocs(usersQ);
        if (!usersSnap.empty) {
          const d: any = usersSnap.docs[0].data();
          if (d?.prnOrStudentId) setCurrentPrn(d.prnOrStudentId);
          if (Array.isArray(d?.skillNames)) setCurrentSkillNames(d.skillNames as string[]);
          // Try to resolve department from currentStudents or alumni
          const prn = d?.prnOrStudentId;
          if (prn) {
            try {
              const csQ = query(collection(db, "currentStudents"), where("prnOrStudentId", "==", prn), fsLimit(1));
              const csSnap = await getDocs(csQ);
              if (!csSnap.empty) {
                const csd: any = csSnap.docs[0].data();
                if (csd?.department) setCurrentDepartment(csd.department);
              } else {
                const alQ = query(collection(db, "alumni"), where("prnOrStudentId", "==", prn), fsLimit(1));
                const alSnap = await getDocs(alQ);
                if (!alSnap.empty) {
                  const ald: any = alSnap.docs[0].data();
                  if (ald?.department) setCurrentDepartment(ald.department);
                }
              }
            } catch {}
          }
        }
      } catch {}
    }
    loadUserContext();
  }, [authUser]);

  // Live suggestions while typing
  useEffect(() => {
    const q = input.trim();
    // Debounce to reduce Firestore reads
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      if (q.length >= 2) {
        try {
          const sugg = detectIntentSuggestions(q);
          setSuggestions(sugg);
        } catch {
          setSuggestions([]);
        }
        try {
          const name = parseConnectName(q);
          if (name) {
            const found = await findByExactName(name, { excludePrn: currentPrn ?? undefined, limit: 3 });
            // Filter to only those who have portal accounts
            const checks = await Promise.all(found.map(async (f) => ({ ok: await hasPortalAccount(f.prnOrStudentId), item: f })));
            const filtered = checks.filter((c) => c.ok).map((c) => c.item);
            setProfileMatches(filtered);
            return;
          }
          const wantsProfiles = detectIntentSuggestions(q).some((s) => s.path === "/mentor" || s.path === "/network");
          if (wantsProfiles) {
            const matches = await findMatchingProfiles({
              department: currentDepartment ?? undefined,
              skills: currentSkillNames,
              excludePrn: currentPrn ?? undefined,
              limit: 3,
              prefer: 'alumni',
            });
            // Keep only profiles that have a portal account (present in users collection)
            const checks = await Promise.all(matches.map(async (m) => ({ ok: await hasPortalAccount(m.prnOrStudentId), item: m })));
            const filtered = checks.filter((c) => c.ok).map((c) => c.item);
            setProfileMatches(filtered);
          } else {
            setProfileMatches([]);
          }
        } catch {
          setProfileMatches([]);
        }
      } else {
        setSuggestions([]);
        setProfileMatches([]);
      }
    }, 250);

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [input, currentDepartment, currentPrn, currentSkillNames]);

  // Load per-user persisted chat state when authUser changes. Clear persisted chat on logout.
  useEffect(() => {
    const uid = authUser?.uid ?? null;
    if (uid) {
      prevUidRef.current = uid;
      // pin feature removed — do not load pinned message from storage
      try {
        const rawLast = localStorage.getItem(storageKey(LAST_ACTIONS_KEY_BASE, uid));
        if (rawLast) {
          const parsed = JSON.parse(rawLast) as IntentSuggestion[] | null;
          if (Array.isArray(parsed)) setLastActions(parsed);
        }
      } catch {}
      try {
        const rawMsgs = localStorage.getItem(storageKey(MESSAGES_KEY_BASE, uid));
        if (rawMsgs) {
          const parsed = JSON.parse(rawMsgs) as ChatMessage[] | null;
          if (Array.isArray(parsed)) setMessages(parsed);
        }
      } catch {}
    } else {
      const prev = prevUidRef.current;
      if (prev) {
        // no pinned message storage to remove
        try {
          localStorage.removeItem(storageKey(LAST_ACTIONS_KEY_BASE, prev));
        } catch {}
        try {
          localStorage.removeItem(storageKey(MESSAGES_KEY_BASE, prev));
        } catch {}
        prevUidRef.current = null;
      }
      setMessages([]);
      setLastActions([]);
    }
  }, [authUser]);

  // Persist messages per-user
  useEffect(() => {
    try {
      if (authUser?.uid) {
        localStorage.setItem(storageKey(MESSAGES_KEY_BASE, authUser.uid), JSON.stringify(messages));
      }
    } catch {}
  }, [messages, authUser]);

  useEffect(() => {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!apiKey) setError("Missing VITE_GEMINI_API_KEY in environment.");
  }, []);

  const sendMessage = async () => {
    if (!input.trim()) return;
    setLoading(true);
    setError(null);

    const userMsg: ChatMessage = { role: "user", content: input.trim() };
    // append to UI immediately
    setMessages((prev) => [...prev, userMsg]);

    // First, check for canned/FAQ-style responses we want to answer deterministically
    if (isCannedQuestion(userMsg.content)) {
      try {
        const canned = await buildCannedReply(userMsg.content);
        const modelMsg: ChatMessage = { role: "model", content: canned };
        setMessages((prev) => [...prev, modelMsg]);
        setInput("");
      } catch (err) {
        // fallback to refusal line if something goes wrong
        const modelMsg: ChatMessage = { role: "model", content: REFUSAL_MESSAGE };
        setMessages((prev) => [...prev, modelMsg]);
      } finally {
        setLoading(false);
        setTimeout(() => inputRef.current?.focus(), 50);
      }
      return;
    }

    // Guard: if the question is outside Allumino domain, refuse deterministically
    const historyTexts = messages.map((m) => m.content);
    if (!isInDomain(userMsg.content) && !shouldAllowByHistory(userMsg.content, historyTexts)) {
      const modelMsg: ChatMessage = { role: "model", content: REFUSAL_MESSAGE };
      setMessages((prev) => [...prev, modelMsg]);
      setInput("");
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
      return;
    }

    // Detect quick actions based on the latest user message
    let nextSuggestions: IntentSuggestion[] = [];
    try {
      nextSuggestions = detectIntentSuggestions(userMsg.content);
      setSuggestions(nextSuggestions);
      setLastActions(nextSuggestions);
      try {
        if (authUser?.uid) localStorage.setItem(storageKey(LAST_ACTIONS_KEY_BASE, authUser.uid), JSON.stringify(nextSuggestions));
      } catch {}
    } catch {
      setSuggestions([]);
    }

    // send raw input to model (no hidden prefixes) to enforce strict domain gating
    const toSend = input.trim();
    // build history including this user message
    const history: GeminiHistoryTurn[] = [...messages, userMsg].map((m) => ({ role: m.role, parts: [{ text: m.content }] }));

    try {
      const response = await sendMessageToGemini(toSend, history);
      const modelMsg: ChatMessage = { role: "model", content: response, suggestions: nextSuggestions };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Failed to get response";
      setError(errorMsg);
      const fallbackMsg: ChatMessage = { role: "model", content: REFUSAL_MESSAGE };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setInput("");
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };
  async function buildCannedReply(_text: string) {
    // Gather platform counts to enrich the reply
    try {
      const [studentsSnap, alumniSnap, usersSnap] = await Promise.all([
        (async () => { try { return await getDocs(collection(db, 'currentStudents')); } catch { return null; } })(),
        (async () => { try { return await getDocs(collection(db, 'alumni')); } catch { return null; } })(),
        (async () => { try { return await getDocs(collection(db, 'users')); } catch { return null; } })(),
      ]);

      const students = studentsSnap ? studentsSnap.size : 0;
      const alumni = alumniSnap ? alumniSnap.size : 0;
      const users = usersSnap ? usersSnap.size : 0;

      const jobsSnap = await (async () => { try { return await getDocs(collection(db, 'jobs')); } catch { return null; } })();
      const jobs = jobsSnap ? jobsSnap.size : 0;

      const eventsSnap = await (async () => { try { return await getDocs(collection(db, 'events')); } catch { return null; } })();
      const answer = `Allumino gives you a single platform to grow academically and professionally:\n- Network: Discover and connect with classmates, alumni, mentors and employers on the portal.\n- Career: Browse targeted job postings, apply, and track applications from your profile.\n- Mentorship: Request one‑on‑one guidance and follow structured mentoring paths.\n- Events & Campaigns: Register for campus events, drives, and funding campaigns; manage participation and approvals.\n- Profile & Records: Maintain a verified profile with academic records, certificates and documents recruiters trust.\n- Messaging & Notifications: Communicate securely on‑platform and get real‑time alerts for important activity.\n- Admin/Staff Tools: Manage users, approvals, reports and analytics to improve outcomes.\n\nIf you want, I can show specific steps for any area (for example: how to post a job or find a mentor).\n\n${REFUSAL_MESSAGE}`;
      return answer;
    } catch {
      // fallback to refusal line if something goes wrong
      return REFUSAL_MESSAGE;
    }
  }

  const handleKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };
  

  const clearChat = () => {
    setMessages([]);
    setError(null);
    setSuggestions([]);
    setProfileMatches([]);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const dismissLastActions = () => {
    setLastActions([]);
    try {
      if (authUser?.uid) localStorage.removeItem(storageKey(LAST_ACTIONS_KEY_BASE, authUser.uid));
    } catch {}
  };

  // If auth not resolved or user not logged in, don't render
  if (authUser === undefined) return null;
  if (!authUser) return null;

  // Hide on login/signup routes
  const HIDE_PATHS = ["/login", "/signup", "/admin/login", "/admin/signup", "/staff/login"];
  if (HIDE_PATHS.includes(location.pathname)) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        aria-label={isOpen ? "Close chat" : "Open Allumino assistant"}
        className="fixed sm:bottom-6 bottom-4 sm:right-6 right-4 z-50 h-12 w-12 rounded-full shadow-lg hover:shadow-xl focus:outline-none grid place-items-center bg-transparent transition-transform transform hover:-translate-y-0.5 focus:ring-2 focus:ring-white ring-offset-2 ring-offset-white"
      >
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-500 via-[#ff6a00] to-red-600 shadow-md flex items-center justify-center">
          <span className="text-white font-bold text-lg">A</span>
        </div>
      </button>

      {isOpen && (
        <div className="fixed left-0 right-0 mx-auto sm:right-6 sm:left-auto sm:mx-0 sm:bottom-24 bottom-0 sm:w-96 w-full max-w-md sm:h-[520px] h-[65vh] z-50 flex flex-col bg-white/95 backdrop-blur border border-gray-200 sm:rounded-2xl rounded-t-2xl shadow-2xl overflow-hidden font-poppins">
          <div className="px-4 py-3 bg-gradient-to-r from-orange-500 to-red-600 text-white text-sm font-semibold flex justify-between items-center">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-orange-500 via-[#ff6a00] to-red-600 shadow-sm flex items-center justify-center">
                <span className="text-white font-bold text-sm">A</span>
              </div>
              <span>Allumino Assistant</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={clearChat}
                className="text-white/80 hover:text-white text-sm px-2 py-1 rounded"
                aria-label="Clear chat"
                title="Clear chat"
              >
                Clear
              </button>

              <button onClick={() => setIsOpen(false)} className="text-white/80 hover:text-white" aria-label="Close">
                ✕
              </button>
            </div>
          </div>

          <div className="flex-1 p-3 sm:p-4 space-y-3 overflow-y-auto text-sm bg-gradient-to-b from-white to-gray-50" aria-live="polite">
            {/* pinned message feature removed */}

                {messages.length === 0 ? (
              <div className="text-gray-700">
                    <div className="text-xs text-gray-500 mb-2">Try one of these:</div>
                    <div className="flex flex-wrap gap-2">
                  {SAMPLE_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setInput(q)}
                          className="text-xs px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:border-[#FF4500] hover:text-[#FF4500] shadow-sm"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`rounded-2xl px-3.5 py-2.5 max-w-[85%] sm:max-w-[75%] shadow ${m.role === "user" ? "bg-gradient-to-r from-[#FF4500] to-[#FF8717] text-white" : "bg-white border border-gray-200 text-gray-800"}`}>
                      {renderMessageContent(m.content)}

                      {/* Inline quick actions for assistant replies */}
                      {m.role === "model" && m.suggestions && m.suggestions.length > 0 && (
                        <div className="mt-3">
                          <div className="text-xs text-gray-500 mb-2">Quick actions</div>
                          <div className="flex flex-wrap gap-2">
                            {m.suggestions.map((s) => (
                              <button
                                key={s.path + s.label}
                                type="button"
                                onClick={() => navigate(s.path)}
                                className="text-xs px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:border-[#FF4500] hover:text-[#FF4500] shadow-sm"
                              >
                                {s.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </>
            )}

            {loading && <div className="text-gray-500 animate-pulse">Thinking…</div>}
            {error && <div className="text-red-600">Error: {error}</div>}

            {suggestions.length > 0 && (
              <div className="mt-2">
                <div className="text-xs text-gray-500 mb-2">Quick actions</div>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button
                      key={s.path + s.label}
                      type="button"
                      onClick={() => navigate(s.path)}
                      className="text-xs px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:border-[#FF4500] hover:text-[#FF4500] shadow-sm"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {profileMatches.length > 0 && (
              <div className="mt-3">
                <div className="text-xs text-gray-500 mb-2">Suggested profiles</div>
                <div className="flex flex-wrap gap-2">
                  {profileMatches.map((p) => (
                    <button
                      key={p.prnOrStudentId}
                      type="button"
                      onClick={() => navigate(`/user/${p.prnOrStudentId}`)}
                      className="text-xs px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:border-[#FF4500] hover:text-[#FF4500] shadow-sm"
                      title={`Open profile (${p.source})`}
                    >
                      {p.fullName}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => navigate(`/network?dept=${encodeURIComponent(currentDepartment || '')}&skills=${encodeURIComponent(currentSkillNames.join(','))}`)}
                    className="text-xs px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:border-[#FF4500] hover:text-[#FF4500] shadow-sm"
                    title="View more matches"
                  >
                    View more matches
                  </button>
                </div>
              </div>
            )}

            {suggestions.length === 0 && lastActions.length > 0 && (
              <div className="mt-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs text-gray-500">Last quick action</div>
                  <button
                    type="button"
                    onClick={dismissLastActions}
                    className="text-[11px] text-gray-400 hover:text-gray-700"
                    title="Dismiss"
                  >
                    Dismiss
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(lastActions[0].path)}
                  className="w-full px-3.5 py-2.5 text-sm font-medium rounded-xl bg-gradient-to-r from-[#FF4500] to-[#FF8717] text-white hover:opacity-95 shadow"
                >
                  {lastActions[0].label}
                </button>
              </div>
            )}
          </div>

          <div className="p-3 sm:p-3.5 border-t border-gray-200 bg-white">
            <div className="flex gap-2 items-center min-w-0">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                ref={inputRef}
                placeholder="Type your question..."
                className="flex-1 min-w-0 rounded-xl border border-gray-300 px-3.5 py-2.5 text-sm sm:text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
                disabled={loading}
              />
              {/* pin button removed */}
              <button
                type="button"
                onClick={sendMessage}
                disabled={loading || !input.trim()}
                className="flex-shrink-0 px-3.5 py-2.5 text-sm font-medium rounded-xl bg-gradient-to-r from-[#FF4500] to-[#FF8717] text-white hover:opacity-95 disabled:opacity-50 shadow"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ChatBot;
