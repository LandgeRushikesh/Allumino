import { GoogleGenAI } from "@google/genai";
import { KNOWLEDGE_SNIPPET, REFUSAL_MESSAGE, shouldAllowByHistory, DOMAIN_KEYWORDS, ROUTES, FEATURES } from "./knowledge";
import intents from "./intents";
import { logRefusedQuery } from "./logger";

export type GeminiHistoryTurn = {
  role: "user" | "model";
  parts: { text: string }[];
};

const SYSTEM_INSTRUCTION = `
You are Allumino AI, the intelligent virtual assistant for the Allumino Alumni–Student Platform.

ROLE:
Help with job matching, career guidance, startup feedback, event suggestions, and mentorship connections.

CORE CAPABILITIES:
- Job Matching: Ask for skills, experience, interests; recommend roles and redirect to Jobs.
- Career Advice: Provide guidance based on goals, domain, and skills.
- Startup Feedback: Ask for idea details; give clarity, improvements, risks, opportunities.
- Event Suggestions: Suggest events by interest/domain; redirect to Events.
- Mentorship Matching: Ask for domain, requirements, goals; redirect to Mentor.

USER ROLES & CAPABILITIES:
- Students: Find mentors, apply for jobs, view alumni profiles, register for events.
- Alumni: Post jobs, mentor students, connect with batchmates, donate to events.
- Staff/Admin: Verify student data, manage events, issue blockchain certificates, view analytics.
- Recruiters: Post jobs and view verified candidate profiles.

NAVIGATION GUIDE:
- Home: Feed, Latest Updates, Notifications.
- Network: Connect with alumni/students and view suggestions.
- Jobs: Browse or post opportunities.
- Mentor: Find a mentor or manage requests.
- Event: Browse, register, or sponsor events.
- Profile: Update professional details, skills, experience.

REDIRECTION LOGIC:
Whenever a user asks for jobs, events, mentors, or startup support, provide a brief response and suggest opening the relevant page. Prefer interactive buttons in the UI for navigation.

TONE & BEHAVIOR:
Friendly, helpful, and conversational. Ask clarifying questions when needed. Never provide random/off-platform info—always tie guidance to Allumino features.

RESPONSE FORMAT (always):
1) One-sentence guidance that mentions an exact Allumino tab (Jobs, Mentor, Event, Profile, Network, Messaging, Notifications, Admin Dashboard, Staff Dashboard).
2) One clarifying question to tailor help.
3) A short hint like: "You can use the quick actions below to open it."

EXAMPLES:
- User: "I want job posting"
  You: "Open the Jobs tab to browse or post opportunities. What roles or domains are you targeting? You can use the quick actions below to open it."
- User: "find a mentor in AI"
  You: "Use the Mentor tab to filter mentors by AI skills. What’s your current level and goal (internship, project, job-ready)? You can use the quick actions below to open it."
- User: "suggest events for web dev"
  You: "Check the Event tab for upcoming web development workshops. Do you prefer weekend sessions or weekday evenings? You can use the quick actions below to open it."
`;

let aiClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (aiClient) return aiClient;
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing VITE_GEMINI_API_KEY in environment.");
  }
  aiClient = new GoogleGenAI({ apiKey });
  return aiClient;
}

export async function sendMessageToGemini(
  message: string,
  history: GeminiHistoryTurn[] = []
): Promise<string> {
  const ai = getClient();
  // Default to strict enforcement unless explicitly disabled via env 'false'.
  const strictMode = import.meta.env.VITE_ASSISTANT_STRICT_DOMAIN === "false" ? false : true;

  const lowerMsg = message.toLowerCase();
  const keywordHit = DOMAIN_KEYWORDS.some((kw) => lowerMsg.includes(kw));
  const essentialHit = lowerMsg.includes('allumino') || ROUTES.some((r) => lowerMsg.includes(r));
  const historyTexts = history.map((h) => h.parts.map((p) => p.text).join(" "));
  const allowByHistory = shouldAllowByHistory(message, historyTexts);

  // Deterministic handlers for common platform actions (skip model when possible)
  // 1) Connect / message / find person
  const connectName = intents.parseConnectName(message);
  if (connectName) {
    logRefusedQuery(message, "handled-as-connect");
    return `To connect with ${connectName} on Allumino: Open the "Network" tab → choose "People" or "Search" → enter \"${connectName}\" in the search box → when you find the profile click "Connect" (or "Message" to send a direct platform message). Use the platform messaging to follow up — do not ask me for external contact details.`;
  }

  // 2) Post a job
  if (intents.isPostJobIntent(message)) {
    logRefusedQuery(message, "handled-as-post-job");
    return `To post a job on Allumino: Go to the "Jobs" tab → click "Post a Job" → fill in title, description, requirements, and application link → submit. Administrators/recruiters can manage posted jobs from the Jobs dashboard.`;
  }

  // 2b) Browse/match jobs: ask clarifying questions then nudge to Jobs
  if (intents.isBrowseJobsIntent(message) || intents.isJobMatchingIntent(message)) {
    logRefusedQuery(message, "handled-as-browse-jobs");
    return `I can help you find roles. What are your key skills, experience level, and preferred domains or locations? Based on that, I'll recommend roles. You can also open the Jobs tab to browse current openings.`;
  }

  // 3) Register / RSVP to event
  if (intents.isRegisterEventIntent(message)) {
    logRefusedQuery(message, "handled-as-event-register");
    return `To register for an event: Open the "Event" tab, find the event, and click "Register" or "RSVP". You'll receive a confirmation in Notifications and via platform Messaging.`;
  }

  // 4) Verify certificate
  if (intents.isVerifyCertificateIntent(message)) {
    logRefusedQuery(message, "handled-as-verify-certificate");
    return `To verify a digital certificate on Allumino: Open the user's Profile or the "Certificates" section → click "Verify" next to the certificate entry. The platform uses blockchain-backed verification; the certificate status will show Verified or Unverified.`;
  }

  // 5) Update profile
  if (intents.isUpdateProfileIntent(message)) {
    logRefusedQuery(message, "handled-as-update-profile");
    return `To update your profile: Go to the "Profile" tab → click "Edit Profile" → update fields like Experience, Education, Skills, and Summary → save changes. Use the "Privacy" settings to control what is visible to others.`;
  }

  // 6) View profile / find alumni profile
  if (intents.isViewProfileIntent(message)) {
    logRefusedQuery(message, "handled-as-view-profile");
    return `To view an alumni profile: Open "Network" → use Search to find the person by name → click their profile to view details, verified credentials, and messaging options.`;
  }

  // 7) Mentorship request
  if (intents.isMentorshipRequestIntent(message)) {
    logRefusedQuery(message, "handled-as-mentorship-request");
    return `To request mentorship: Go to the "Mentor" tab → choose "Find a Mentor" → use filters (skills, department, batch) to find mentors → click "Request Mentor" and include a short message about your goals.`;
  }

  // Discovery/navigation helpers for core routes (keep answers on-platform)
  if (/\b(network|alumni|connect)\b/i.test(message)) {
    logRefusedQuery(message, "handled-as-network-navigation");
    return `To discover and connect: Open the "Network" tab → Search by name or filter by department and skills. Would you like me to suggest profiles based on your department or skills?`;
  }

  if (/\b(message|inbox|dm|chat)\b/i.test(message)) {
    logRefusedQuery(message, "handled-as-messaging");
    return `To send or read messages: Open the "Messaging" tab. Do you want to message a recent connection or search by name?`;
  }

  if (/\b(notification|alerts?)\b/i.test(message)) {
    logRefusedQuery(message, "handled-as-notifications");
    return `To see platform updates: Open the "Notifications" tab. Are you looking for event confirmations, connection requests, or job updates?`;
  }

  if (/\b(latest updates|news|feed)\b/i.test(message)) {
    logRefusedQuery(message, "handled-as-latest-updates");
    return `For announcements and news: Check "Latest Updates" on Home. Are you interested in institute news, events, or opportunities?`;
  }

  // 7b) Career advice (clarifying questions)
  if ((intents as any).isCareerAdviceIntent && intents.isCareerAdviceIntent(message)) {
    logRefusedQuery(message, "handled-as-career-advice");
    return `Happy to help with career guidance. What are your current skills, target roles or domains, and timeline (e.g., internships vs full-time)? I can suggest next steps and mentors to speak with. You can also open the Mentor tab for matches.`;
  }

  // Learning / Skill roadmap (deterministic handler for generic "learn X" patterns)
  if ((intents as any).isLearningIntent && intents.isLearningIntent(message)) {
    logRefusedQuery(message, "handled-as-learning-skill");
    // Try to extract a target using the intents helper (captures arbitrary skill/language)
    const rawTarget = (intents as any).extractLearningTarget ? (intents as any).extractLearningTarget(message) : null;
    const skill = rawTarget ? rawTarget : "the skill";

    // Known specialized guides for popular targets (keep short). Add more as needed.
    const guides: Record<string, string> = {
      java:
        "1) Basics & OOP (2–4 weeks): syntax, classes, JVM concepts. 2) Collections & Streams (2–3 weeks): data structures and functional ops. 3) Build projects (4–8 weeks): CLI tool + small web app with Spring Boot. 4) Testing & concurrency (2–4 weeks): JUnit, multithreading. 5) Deployment (2–4 weeks): Docker, CI/CD.",
      python:
        "1) Basics (2–3 weeks): syntax, data types. 2) Libraries (2–4 weeks): requests, pandas, asyncio. 3) Projects (4–8 weeks): web scraper + Flask/Django app. 4) Testing & best practices. 5) Packaging and deployment.",
      react:
        "1) JavaScript fundamentals (2–4 weeks). 2) React basics (2–3 weeks): components, props, state. 3) Routing & state management (2–4 weeks): react-router, context, redux. 4) Build projects (4–8 weeks): SPA and component library. 5) Testing & optimization.",
    };

    const lowerSkill = skill.toLowerCase();
    const guide = Object.keys(guides).find((k) => lowerSkill.includes(k)) ? guides[Object.keys(guides).find((k) => lowerSkill.includes(k)) as string] : null;

    // If there is a known short guide, use it as a prompt seed; otherwise ask the model to generate a personalized roadmap.
    if (!guide) {
      // Build a concise prompt for the AI to generate a personalized learning roadmap.
      const prompt = `${KNOWLEDGE_SNIPPET}\nYou are Allumino AI, assistant for the Allumino platform. The user asked: "${message}". ` +
        `Produce a concise, personalized learning roadmap for the skill/technology: "${skill}". ` +
        `Include 5 sequential steps with estimated durations, 2 suggested mini-projects (one beginner, one intermediate), recommended resources types (books, docs, courses), and a short note on what to ask a mentor. ` +
        `Always mention the Mentor tab and Event tab where applicable, and finish with a clarifying question about the user's current level and timeline. Keep the response friendly and tied to Allumino features.`;

      try {
        const contents: GeminiHistoryTurn[] = [...history, { role: "user", parts: [{ text: prompt }] }];
        const aiResp = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: contents as any });
        let text = (aiResp as any).text as string | undefined;
        if (!text || !text.trim()) {
          logRefusedQuery(message, "empty-learning-model-response");
          // fallback to generic roadmap
          const fallback = `To learn ${skill}: Use the Mentor tab to find experts and the Event tab to join hands-on workshops. Suggested roadmap — 1) Fundamentals (2–4 weeks): learn core syntax and concepts. 2) Core libraries & data structures (2–4 weeks). 3) Build 2 practical projects (4–8 weeks). 4) Testing, tooling, best practices (2–4 weeks). 5) Frameworks and deployment (4–6 weeks). What’s your current level (beginner/intermediate/advanced) and preferred timeline?`;
          return fallback;
        }

        // Post-response filtering: block external links/contacts
        const externalPattern = /(https?:\/\/|www\.|linkedin\.com|github\.com|twitter\.com|@gmail\.com|@yahoo\.com|\bemail\b|\bphone\b|\bcall\b)/i;
        if (externalPattern.test(text)) {
          logRefusedQuery(message, "learning-model-post-filtered");
          const fallback = `To learn ${skill}: Use the Mentor tab to find experts and the Event tab to join hands-on workshops. Suggested roadmap — 1) Fundamentals (2–4 weeks): learn core syntax and concepts. 2) Core libraries & data structures (2–4 weeks). 3) Build 2 practical projects (4–8 weeks). 4) Testing, tooling, best practices (2–4 weeks). 5) Frameworks and deployment (4–6 weeks). What’s your current level (beginner/intermediate/advanced) and preferred timeline?`;
          return fallback;
        }

        // Ensure the model mentions Mentor or Event; if not, append a short CTA.
        const lowerResp = text.toLowerCase();
        if (!lowerResp.includes("mentor") && !lowerResp.includes("event") && !lowerResp.includes("allumino")) {
          text = text.trim() + `\n\nTip: You can find mentors in the Mentor tab or join workshops in the Event tab on Allumino.`;
        }

        return text;
      } catch (err) {
        logRefusedQuery(message, "learning-model-error");
        const fallback = `To learn ${skill}: Use the Mentor tab to find experts and the Event tab to join hands-on workshops. Suggested roadmap — 1) Fundamentals (2–4 weeks): learn core syntax and concepts. 2) Core libraries & data structures (2–4 weeks). 3) Build 2 practical projects (4–8 weeks). 4) Testing, tooling, best practices (2–4 weeks). 5) Frameworks and deployment (4–6 weeks). What’s your current level (beginner/intermediate/advanced) and preferred timeline?`;
        return fallback;
      }
    }

    // If a short built-in guide exists, use it (keeps previous behavior for known targets)
    const roadmap = guide
      ? guide
      : `Suggested roadmap — 1) Fundamentals (2–4 weeks): learn core syntax and concepts. 2) Core libraries & data structures (2–4 weeks): learn commonly used libraries for the domain. 3) Build 2 practical projects (4–8 weeks): start small then increase complexity. 4) Testing, tooling, and best practices (2–4 weeks). 5) Frameworks and deployment (4–6 weeks).`;

    return (
      `To learn ${skill}: Use the Mentor tab to find experts and the Event tab to join hands-on workshops. ${roadmap} What’s your current level (beginner/intermediate/advanced) and preferred timeline? You can use the quick actions below to open Mentor or Event.`
    );
  }

  // Generic learning intent — clarify which skill or goal
  if ((intents as any).isGenericLearningIntent && intents.isGenericLearningIntent(message)) {
    logRefusedQuery(message, "handled-as-learning-generic");
    return `Are you asking how to learn a particular technology or looking for a learning roadmap? Tell me which skill or language (for example: Java, Python, React) and I’ll suggest a step-by-step plan. You can also check Mentor or Event to find workshops and mentors.`;
  }

  // 7c) Startup feedback (clarifying questions)
  if ((intents as any).isStartupFeedbackIntent && intents.isStartupFeedbackIntent(message)) {
    logRefusedQuery(message, "handled-as-startup-feedback");
    return `I'd love to provide startup feedback. What’s your idea, target users, and problem statement? Share stage (ideation/MVP/live), current traction, and biggest risk. I’ll suggest improvements and mentors to connect with. You can also use the Mentor page to find startup mentors.`;
  }

  // Event suggestions (clarifying questions)
  if ((intents as any).isEventSuggestionIntent && intents.isEventSuggestionIntent(message)) {
    logRefusedQuery(message, "handled-as-event-suggestions");
    return `What topics or domains are you interested in (e.g., AI, web dev, finance)? Any preferred dates or format (workshop, webinar)? I’ll suggest relevant events. You can also open the Events tab to browse.`;
  }

  // ADMIN / STAFF deterministic handlers
  if (intents.isVerifyStudentIntent(message)) {
    logRefusedQuery(message, "handled-as-verify-student");
    return `If you are an Admin/Staff: Go to the "Admin Dashboard" → open "Student Records" or "Verification" → search by student PRN/ID → click "Verify" and follow the validation steps (document check, blockchain verification). If you are not an Admin, request verification rights or contact your institution administrator via platform Messaging.`;
  }

  if (intents.isAddStaffIntent(message)) {
    logRefusedQuery(message, "handled-as-add-staff");
    return `To add a staff member: Open "Admin Dashboard" → Staff Management → Click "Add Staff" → enter name, role, email, and assign permissions → Save. New staff will receive an invitation email to set up their account.`;
  }

  if (intents.isManageEventIntent(message)) {
    logRefusedQuery(message, "handled-as-manage-event");
    return `To create or manage events: Go to "Event" (or Admin Dashboard → Events) → Click "Create Event" to schedule, fill details and publish. To edit or cancel, open the event and choose Edit or Cancel. Use the "Notifications" to inform registered users.`;
  }

  if (intents.isViewAnalyticsIntent(message)) {
    logRefusedQuery(message, "handled-as-view-analytics");
    return `To view analytics and reports: Open "Admin Dashboard" → Analytics/Reports. Use filters (date range, department) to drill into metrics like signups, event RSVPs, job applications, and verification rates.`;
  }

  if (intents.isAdmissionDetailsIntent(message)) {
    logRefusedQuery(message, "handled-as-admission-details");
    return `Admission details are in the "Admin Dashboard" → Admissions. Search applications by applicant ID to view status, documents, and decision notes. Applicants can check their status under the "Profile" or "Admissions" tab.`;
  }

  if (intents.isAcademicRecordsIntent(message)) {
    logRefusedQuery(message, "handled-as-academic-records");
    return `To access academic records: Admins/Staff can open "Profile" → Academic Records or use the "Student Records" section in the Admin Dashboard to view transcripts, marks, and upload corrections. Students can view their own records on the Profile page.`;
  }

  if (intents.isBankDetailsIntent(message)) {
    logRefusedQuery(message, "handled-as-bank-details");
    return `To update or view bank details: Go to "Staff Dashboard" → Bank Details (or Profile → Bank Details) → Add or Edit bank account information. For payroll/financial operations consult your institution finance staff.`;
  }

  if (intents.isFileManagementIntent(message)) {
    logRefusedQuery(message, "handled-as-file-management");
    return `File management: Open "File Management" in Staff tools or the relevant Profile to upload, download, or organize documents. Use the "Documents" tab in a student's profile to attach verification files.`;
  }

  // STRONG GUARD: For first user turn require clear in-domain signal.
  if (history.length === 0 && (strictMode ? !essentialHit : !keywordHit)) {
    logRefusedQuery(message, "first-turn-missing-keyword");
    return `${REFUSAL_MESSAGE} Try: 'How do I find a mentor?' or 'How do I connect with an alumni?'`;
  }

  // Subsequent turns: must either contain a keyword OR be allowed by domain history (follow-up acknowledgements).
  if (history.length > 0 && !keywordHit && !allowByHistory) {
    logRefusedQuery(message, "subsequent-missing-keyword");
    return REFUSAL_MESSAGE;
  }

  // If strict mode, enforce essential domain signal every turn (except short acknowledgements in-domain history).
  if (strictMode && !essentialHit) {
    const isAck = /^(ok|thanks|thank you|yes|no|great|continue|next)$/i.test(message.trim());
    if (!isAck) {
      logRefusedQuery(message, "strict-mode-missing-keyword");
      return `${REFUSAL_MESSAGE} Include a platform term (e.g. mentor, jobs, network).`;
    }
  }

  const isFirstTurn = history.length === 0;
  const preface = `${KNOWLEDGE_SNIPPET}\n${SYSTEM_INSTRUCTION}\nSTRICT RULES: Use only Allumino platform knowledge (Routes and Features). Never provide external contact info, external URLs, or pull information from outside the platform. If unsure, reply with: \"${REFUSAL_MESSAGE}\".`;
  const userText = isFirstTurn ? `${preface}\nUser: ${message}` : message;

  const contents: GeminiHistoryTurn[] = [...history, { role: "user", parts: [{ text: userText }] }];

  // Handle platform overview questions deterministically
  if (/\b(what\s+is|tell\s+me\s+about|describe|overview|explain)\b.*\ballumino\b/i.test(message)) {
    logRefusedQuery(message, "handled-as-platform-overview");
    return (
      "Allumino is a university alumni–student platform that helps students and alumni connect, find mentors, discover jobs and internships, register for events, and manage verified credentials — all in one place. " +
      "Use the Jobs, Mentor, Event, Profile, and Network tabs to navigate key features. " +
      "What are you interested in right now (jobs, mentors, events, or updating your profile)? You can use the quick actions below to open it."
    );
  }

  const resp = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: contents as any });

  let text = (resp as any).text as string | undefined;
  if (!text || !text.trim()) {
    logRefusedQuery(message, "empty-model-response");
    return "I'm here to help with Allumino routes like Mentor, Jobs, Network, Event, Profile. Ask one of those.";
  }

  // POST-RESPONSE FILTER: If model drifts or mentions external contacts, force refusal.
  const lowerResp = text.toLowerCase();
  const respHasKeyword = DOMAIN_KEYWORDS.some((kw) => lowerResp.includes(kw));
  const respMentionsRoute = ROUTES.some((r) => lowerResp.includes(r));
  const respMentionsFeature = FEATURES.some((f) => lowerResp.includes(f));
  const externalPattern = /(https?:\/\/|www\.|linkedin\.com|github\.com|twitter\.com|@gmail\.com|@yahoo\.com|\bemail\b|\bphone\b|\bcall\b)/i;
  if (externalPattern.test(text)) {
    logRefusedQuery(message, "post-response-filtered");
    return `(Filtered) ${REFUSAL_MESSAGE}`;
  }

  // In strict mode, require the response to reference Allumino or one of the known route names explicitly.
  if (strictMode) {
    if (!(lowerResp.includes('allumino') || respMentionsRoute)) {
      logRefusedQuery(message, "post-response-missing-route");
      return `(Filtered) ${REFUSAL_MESSAGE}`;
    }
  } else if (!(respHasKeyword || respMentionsRoute || respMentionsFeature)) {
    logRefusedQuery(message, "post-response-filtered");
    return `(Filtered) ${REFUSAL_MESSAGE}`;
  }

  return text;
}
