// Intent detection utilities for Allumino assistant.

export const connectRegex = /(?:\bconnect(?: with| to)?\b|\bmessage\b|\bsend message to\b|\bfind\b)\s+([A-Za-z0-9 .'-]{3,80})/i;

export function parseConnectName(message: string): string | null {
  const m = message.match(connectRegex);
  if (!m) return null;
  const raw = m[1].trim();
  const name = raw.split(/\s{2,}|\s*,\s*/)[0].slice(0, 80);
  return name || null;
}

export function isPostJobIntent(message: string): boolean {
  return /\b(post|publish)\b.*\bjob\b/i.test(message);
}

// Browsing or asking for job postings/listings (not necessarily posting a job)
export function isBrowseJobsIntent(message: string): boolean {
  const m = message.toLowerCase();
  // Common phrases: "job posting", "job postings", "job listing(s)", "jobs", "openings", "vacancies"
  if (/(job\s*postings?|job\s*listings?|jobs\b|openings\b|vacanc(?:y|ies)\b|internships?\b)/i.test(m)) return true;
  // Verb + object patterns like "find jobs", "show job postings", "I want job posting"
  if (/(find|show|browse|see|view|search|look(ing)?\s*for|want)\b.*\b(job|jobs|openings|vacancies|internships?)\b/i.test(m)) return true;
  return false;
}

export function isRegisterEventIntent(message: string): boolean {
  return /\b(rsvp|register|sign up)\b.*\b(event|webinar|workshop)\b/i.test(message);
}

export function isVerifyCertificateIntent(message: string): boolean {
  return /\b(verify|validation|validate)\b.*\b(certificate|credential)\b/i.test(message) || /\b(certificate|credential)\b.*\b(verify|validation|validate)\b/i.test(message);
}

export function isUpdateProfileIntent(message: string): boolean {
  return /\b(update|edit|change|add)\b.*\b(profile|experience|skills|education|bio)\b/i.test(message) || /\b(profile)\b.*\b(update|edit|change|add)\b/i.test(message);
}

export function isViewProfileIntent(message: string): boolean {
  return /\b(view|open|show|see)\b.*\b(profile|user profile|alumni profile)\b/i.test(message) || /\b(profile|alumni)\b.*\b(view|open|show|see)\b/i.test(message);
}

export function isMentorshipRequestIntent(message: string): boolean {
  return /\bmentor(ship)?\b|\bmentor request\b|\brequest mentor\b|\bfind a mentor\b/i.test(message);
}

// Job matching/help intent (clarifying questions flow)
export function isJobMatchingIntent(message: string): boolean {
  return /(job|jobs|internship)s?\b.*\b(match|matching|recommend|suggest|fit|suitable)/i.test(message) ||
    /(skills|experience|interests).*(job|jobs|internship)s?/i.test(message);
}

// Career advice/guidance intent
export function isCareerAdviceIntent(message: string): boolean {
  return /(career)\b.*\b(advice|guidance|path|options|switch|transition)/i.test(message) || /what career/i.test(message);
}

// Learning intent: extract a target skill/language from phrases like
// "How to learn Java", "roadmap for React", "learn Go".
export function extractLearningTarget(message: string): string | null {
  if (!message) return null;
  // Look for common patterns and capture the following noun phrase
  const m = message.match(/\b(?:learn|learning|how to learn|roadmap(?: for)?|study|learning path(?: for)?)\b\s*(?:to\s*)?(?:in|for|about)?\s*([A-Za-z0-9+#\.\-# ]{2,120})/i);
  if (!m || !m[1]) return null;
  // Trim trailing stop words or punctuation
  return m[1].trim().replace(/[\.|\,\?\!]+$/g, '').trim();
}

export function isLearningIntent(message: string): boolean {
  return /\b(learn|learning|how to learn|roadmap|study|learning path)\b/i.test(message) && !!extractLearningTarget(message);
}

export function isGenericLearningIntent(message: string): boolean {
  return /\b(learn|learning|roadmap|how to learn|study|learning path)\b/i.test(message);
}

// Startup feedback/support intent
export function isStartupFeedbackIntent(message: string): boolean {
  return /(startup|start-up|idea|pitch)\b.*\b(feedback|review|improve|help|support|advice)/i.test(message) || /incubator|funding|mvp/i.test(message);
}

// Event suggestion discovery intent (not just register/manage)
export function isEventSuggestionIntent(message: string): boolean {
  return /(suggest|recommend|find|show)\b.*\b(event|events|workshop|webinar)/i.test(message);
}

export function isVerifyStudentIntent(message: string): boolean {
  return /\b(verify|validation|validate)\b.*\b(student|student record|student data)\b/i.test(message) || /\b(student)\b.*\b(verify|validation|validate)\b/i.test(message);
}

export function isAddStaffIntent(message: string): boolean {
  return /\b(add|create|invite)\b.*\b(staff|user account|staff member)\b/i.test(message) || /\b(staff)\b.*\b(add|invite|create)\b/i.test(message);
}

export function isManageEventIntent(message: string): boolean {
  return /\b(create|manage|edit|cancel)\b.*\b(event|events|webinar|workshop)\b/i.test(message);
}

export function isViewAnalyticsIntent(message: string): boolean {
  return /\b(analytics|reports|dashboard|metrics)\b/i.test(message) || /\b(view|open|show)\b.*\b(analytics|reports|dashboard)\b/i.test(message);
}

export function isAdmissionDetailsIntent(message: string): boolean {
  return /\b(admission|admissions|application)\b.*\b(details|status|process)\b/i.test(message) || /\b(admission details|application status)\b/i.test(message);
}

export function isAcademicRecordsIntent(message: string): boolean {
  return /\b(academic records|transcript|grade|marks|results)\b/i.test(message) || /\b(view|download)\b.*\b(transcript|academic records|marks)\b/i.test(message);
}

export function isBankDetailsIntent(message: string): boolean {
  return /\b(bank details|bank account|ifsc|account number|payroll)\b/i.test(message) || /\b(update|edit)\b.*\b(bank details|payroll)\b/i.test(message);
}

export function isFileManagementIntent(message: string): boolean {
  return /\b(file management|upload file|download file|files|documents|documents?)\b/i.test(message) || /\b(upload|download|manage)\b.*\b(file|document|documents|files|docs)\b/i.test(message);
}

// Map / career-map intent detectors
export function isMapIntent(message: string): boolean {
  return /\b(map|map view|show map|open map|location map|map view)\b/i.test(message) || /\b(show me the map|where are students|student map)\b/i.test(message);
}

export function isCareerMapIntent(message: string): boolean {
  return /\b(career map|career mapping|career map view|show career map)\b/i.test(message);
}

export default {
  parseConnectName,
  isPostJobIntent,
  isBrowseJobsIntent,
  isRegisterEventIntent,
  isEventSuggestionIntent,
  isVerifyCertificateIntent,
  isUpdateProfileIntent,
  isViewProfileIntent,
  isMentorshipRequestIntent,
  isJobMatchingIntent,
  isCareerAdviceIntent,
  isStartupFeedbackIntent,
  isLearningIntent,
  isGenericLearningIntent,
  isVerifyStudentIntent,
  isAddStaffIntent,
  isManageEventIntent,
  isViewAnalyticsIntent,
  isAdmissionDetailsIntent,
  isAcademicRecordsIntent,
  isBankDetailsIntent,
  isFileManagementIntent,
  isMapIntent,
  isCareerMapIntent,
};
