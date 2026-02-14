import {
  isPostJobIntent,
  isBrowseJobsIntent,
  isRegisterEventIntent,
  isVerifyCertificateIntent,
  isUpdateProfileIntent,
  isViewProfileIntent,
  isMentorshipRequestIntent,
  isVerifyStudentIntent,
  isAddStaffIntent,
  isManageEventIntent,
  isViewAnalyticsIntent,
  isAdmissionDetailsIntent,
  isAcademicRecordsIntent,
  isBankDetailsIntent,
  isFileManagementIntent,
  parseConnectName,
  isJobMatchingIntent,
  isCareerAdviceIntent,
  isStartupFeedbackIntent,
  isLearningIntent,
  isGenericLearningIntent,
  isEventSuggestionIntent,
  isMapIntent,
  isCareerMapIntent,
} from "./intents";

export type IntentSuggestion = {
  label: string;
  path: string;
};

export function detectIntentSuggestions(message: string): IntentSuggestion[] {
  const msg = message.toLowerCase();
  const res: IntentSuggestion[] = [];

  // Core user intents mapped to existing routes
  if (isPostJobIntent(msg) || isBrowseJobsIntent(msg)) res.push({ label: "Go to Jobs", path: "/jobs" });
  if (isMentorshipRequestIntent(msg)) res.push({ label: "Find a Mentor", path: "/mentor" });
  // Learning suggestions
  if (isLearningIntent(msg) || isGenericLearningIntent(msg)) {
    res.push({ label: "Find a Mentor", path: "/mentor" });
    res.push({ label: "Browse Events", path: "/event" });
  }
  if (isRegisterEventIntent(msg) || isManageEventIntent(msg) || isEventSuggestionIntent(msg)) res.push({ label: "Browse Events", path: "/event" });
  if (isViewProfileIntent(msg) || isUpdateProfileIntent(msg)) res.push({ label: "Open Profile", path: "/profile" });
  if (isJobMatchingIntent(msg) || isCareerAdviceIntent(msg)) res.push({ label: "Find a Mentor", path: "/mentor" });
  if (isStartupFeedbackIntent(msg)) res.push({ label: "Startup Support", path: "/mentor" });
  
  // Discovery features
  if (/\b(network|connect|alumni|community)\b/.test(msg)) res.push({ label: "Explore Network", path: "/network" });
  if (/\b(message|chat|dm|inbox)\b/.test(msg)) res.push({ label: "Open Messaging", path: "/messaging" });
  if (/\b(notifications?|alerts?)\b/.test(msg)) res.push({ label: "View Notifications", path: "/notifications" });
  if (/\b(latest|updates|news)\b/.test(msg)) res.push({ label: "Latest Updates", path: "/latest-updates" });

  // Map / Career Map
  if (isMapIntent(msg) || isCareerMapIntent(msg) || /\b(map|career map|student map|show map)\b/.test(msg)) res.push({ label: "Open Map", path: "/map" });

  // Admin-related granular actions
  if (isAddStaffIntent(msg)) res.push({ label: "Add Staff (Admin)", path: "/admin/dashboard" });
  if (isViewAnalyticsIntent(msg)) res.push({ label: "View Analytics (Admin)", path: "/admin/dashboard" });

  // Staff-related granular actions
  if (isVerifyStudentIntent(msg)) res.push({ label: "Verify Student (Staff)", path: "/staff/dashboard" });
  if (isAcademicRecordsIntent(msg)) res.push({ label: "Academic Records (Staff)", path: "/staff/dashboard" });
  if (isAdmissionDetailsIntent(msg)) res.push({ label: "Admission Details (Staff)", path: "/staff/dashboard" });
  if (isBankDetailsIntent(msg)) res.push({ label: "Bank Details (Staff)", path: "/staff/dashboard" });
  if (isFileManagementIntent(msg)) res.push({ label: "File Management (Staff)", path: "/staff/dashboard" });

  // Certificate / verification — send to profile for now
  if (isVerifyCertificateIntent(msg)) res.push({ label: "Verify via Profile", path: "/profile" });

  // Connect to a person → network or messaging quick actions
  const connectName = parseConnectName(msg);
  if (connectName) {
    res.push({ label: `Find ${connectName} in Network`, path: "/network" });
    res.push({ label: `Message ${connectName}`, path: "/messaging" });
  }

  // Default helpful shortcuts if nothing matched
  if (res.length === 0) {
    res.push({ label: "Browse Jobs", path: "/jobs" });
    res.push({ label: "Explore Network", path: "/network" });
  }

  // Remove duplicates by path while keeping first labels
  const seen = new Set<string>();
  return res.filter((s) => {
    if (seen.has(s.path)) return false;
    seen.add(s.path);
    return true;
  }).slice(0, 4); // cap to 4 quick actions
}
