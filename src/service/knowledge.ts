// Central knowledge for the Allumino assistant. Keep this tightly scoped.
// The file may be extended at build-time by `scripts/train-assistant.js` which
// writes `src/service/knowledge.generated.ts` with additional routes/features.
import { DYNAMIC_ROUTES, DYNAMIC_FEATURES } from './knowledge.generated';

export const ROUTES = [
  "home",
  "profile",
  "learning",
  "user profile",
  "network",
  "connection",
  "jobs",
  "mentor",
  "event",
  "latest updates",
  "messaging",
  "notifications",
  "admin dashboard",
  "staff dashboard",
  "add staff",
  "institute details",
  "academic records",
  "admission details",
  "bank details",
  "file management",
  "login",
  "signup",
  "admin login",
  "admin signup",
  "staff login",
  "campaigns",
  "employers",
  "recruiters",
  "map",
  "career map",
];

// Merge dynamic routes discovered by training script (de-duplicated at build time)
if (Array.isArray(DYNAMIC_ROUTES) && DYNAMIC_ROUTES.length) {
  for (const r of DYNAMIC_ROUTES) {
    if (!ROUTES.includes(r)) ROUTES.push(r);
  }
}

// Route synonyms help the assistant map user phrasing to platform concepts
export const ROUTE_SYNONYMS = [
  "job board",
  "job postings",
  "job listings",
  "mentor page",
  "mentorship page",
  "events page",
  "event listings",
  "profile page",
  "network page",
  "messaging inbox",
  "notifications page",
  "admin",
  "staff",
  "connections",
  "connection page",
  "campaigns page",
  "employers dashboard",
  "recruiters page",
  "map view",
  "career mapping",
  "learning hub",
];

export const FEATURES = [
  "centralized alumni data hub",
  "career mapping",
  "student mapping",
  "career graphs",
  "mentorship",
  "learning paths",
  "smart mentorship matching",
  "alumni marketplace",
  "jobs",
  "internships",
  "startups",
  "engagement feed",
  "latest updates",
  "notifications",
  "blockchain verification",
  "digital certificates",
  "profile management",
  "events",
  "campaigns",
  "employer dashboard",
  "recruiter tools",
  "map view",
  "location-based search",
  "messaging",
  "networking",
  "staff management",
  "student verification",
  "admissions processing",
  "academic records management",
  "bank details management",
  "file management",
];

// Merge dynamic features discovered by training script
if (Array.isArray(DYNAMIC_FEATURES) && DYNAMIC_FEATURES.length) {
  for (const f of DYNAMIC_FEATURES) {
    if (!FEATURES.includes(f)) FEATURES.push(f);
  }
}

export const ROLES = [
  "student",
  "alumni",
  "admin",
  "staff",
  "recruiter",
];

export const DOMAIN_KEYWORDS = [
  "allumino",
  ...ROUTES,
  ...ROUTE_SYNONYMS,
  ...FEATURES,
  ...ROLES,
  "opportunities",
  "mentee",
  "mentor",
  "mentor request",
  "job posting",
  "apply",
  "rsvp",
  "certificate",
  "credential",
  "verify",
  "dashboard",
  "sidebar",
  "settings",
  "feed",
  "alumni",
  "student",
  "network",
  "career",
  "profile",
  "event",
  "job",
  "internship",
  "startup",
  "help",
  "learn",
  "learning",
  "roadmap",
  "java",
  "python",
  "connect",
  "login",
  "signup",
];

export const REFUSAL_MESSAGE =
  "I can help with Allumino features only (Home, Network, Jobs, Mentor, Event, Profile, Messaging, Notifications, Admin/Staff). Please ask a platform-related question.";

export function isInDomain(text: string): boolean {
  const t = text.toLowerCase();
  return DOMAIN_KEYWORDS.some((kw) => t.includes(kw));
}

// Fuzzy scoring to allow natural phrasing. Returns 0..1
export function domainScore(text: string): number {
  const t = text.toLowerCase();
  const tokens = Array.from(new Set(t.split(/[^a-z0-9]+/).filter(Boolean)));
  if (!tokens.length) return 0;
  let hits = 0;
  for (const token of tokens) {
    if (DOMAIN_KEYWORDS.some((kw) => kw === token || (kw.length > 4 && token.startsWith(kw.substring(0, 5))))) {
      hits++;
    }
  }
  return hits / tokens.length;
}

export function shouldAllowByHistory(message: string, historyTexts: string[]): boolean {
  if (isInDomain(message)) return true;
  const score = domainScore(message);
  if (score >= 0.3) return true; // relaxed threshold
  // If any previous turn was clearly in-domain, allow mild offshoot follow ups like "ok" / "thanks" / "what next"
  const recent = historyTexts.slice(-4).join(" \n").toLowerCase();
  if (isInDomain(recent) || domainScore(recent) >= 0.4) {
    // Permit short acknowledgements or general continuations
    if (/^(ok|thanks|thank you|great|cool|yes|no|what next|continue)$/i.test(message.trim())) return true;
  }
  return false;
}

export const KNOWLEDGE_SNIPPET = `
Platform: Allumino Alumni Management Platform.
Routes: ${ROUTES.join(", ")}.
Roles: ${ROLES.join(", ")}.
Features: ${FEATURES.join(", ")}.
Guidelines: Be concise, action-oriented (mention the exact tab), and never reveal private contacts. If the query is outside the platform scope, strictly reply with: "${REFUSAL_MESSAGE}".

Route Hints:
- Jobs: Browse or post opportunities; use the Jobs tab.
- Mentor: Find/request mentors; filter by skills/department/batch.
- Event: Browse/register/sponsor events; use Event tab.
- Profile: Edit profile, skills, education, certificates; verify credentials.
- Learning Paths: Explore curated roadmaps and recommended mentor-led workshops. Use Mentor to find experts and Event to join hands-on sessions.
- Network: Search and connect; use platform messaging only.
- Messaging: View/send messages; follow up with connections.
- Notifications: Track updates, RSVPs, confirmations.
- Admin Dashboard: Staff, analytics, student verification, events.
- Staff Dashboard: Academic records, admissions, bank details, files.
 - Connection / Network: Use the Connection or Network tab to search, discover, and connect with alumni and students. Use filters for department and skills.
 - Campaigns: Manage institute or fundraising campaigns via the Campaigns tab; create, edit, and view campaign analytics.
 - Employers / Recruiters: Employers and recruiters can post jobs, view applications, and manage postings via the Employers/Recruiters dashboards.
 - Map / Career Map: Use the Map or Career Map view to discover students, alumni, and career opportunities on a geospatial map. Filters include department, skills, and location. Use Map to visualize career trajectories and student locations.
`;
