import {
  parseConnectName,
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
  isJobMatchingIntent,
  isCareerAdviceIntent,
  isStartupFeedbackIntent,
  isEventSuggestionIntent,
} from './intents';

export type IntentCategory =
  | 'Jobs'
  | 'Events'
  | 'Mentor'
  | 'Profile'
  | 'Network'
  | 'Messaging'
  | 'Notifications'
  | 'Admin'
  | 'Staff'
  | 'Verification'
  | 'Startup'
  | 'CareerAdvice'
  | 'Unknown';

export type ClassificationResult = {
  category: IntentCategory;
  subcategory?: string;
  route?: string;
  confidence: number; // 0..1
  connectName?: string;
  matchedSignals: string[]; // list of detector names that fired
};

function keywordHit(msg: string, re: RegExp, label: string, signals: string[], conf: number) {
  if (re.test(msg)) {
    signals.push(label);
    return conf;
  }
  return 0;
}

export function classifyQuery(message: string): ClassificationResult {
  const msg = message.toLowerCase();
  const matchedSignals: string[] = [];
  let confidence = 0;

  // Direct person connect/message intent. If parseConnectName returns a phrase that
  // appears to reference mentorship or generic nouns (e.g., "mentor"), ignore it so
  // mentorship requests are classified properly.
  const parsedName = parseConnectName(message);
  const name = parsedName && !/\bmentor(ship)?\b/i.test(parsedName) ? parsedName : null;
  if (name) {
    matchedSignals.push('parseConnectName');
    // If includes 'message' terms, prefer Messaging category
    if (/\b(message|dm|chat|inbox|send)\b/i.test(message)) {
      return { category: 'Messaging', route: '/messaging', confidence: 0.9, connectName: name, matchedSignals };
    }
    return { category: 'Network', route: '/network', confidence: 0.9, connectName: name, matchedSignals };
  }

  // Jobs
  if (isPostJobIntent(message)) { matchedSignals.push('isPostJobIntent'); return { category: 'Jobs', route: '/jobs', subcategory: 'PostJob', confidence: 0.95, matchedSignals }; }
  if (isBrowseJobsIntent(message)) { matchedSignals.push('isBrowseJobsIntent'); return { category: 'Jobs', route: '/jobs', subcategory: 'BrowseJobs', confidence: 0.9, matchedSignals }; }
  if (isJobMatchingIntent(message)) { matchedSignals.push('isJobMatchingIntent'); return { category: 'Jobs', route: '/jobs', subcategory: 'Matching', confidence: 0.9, matchedSignals }; }

  // Mentor / guidance
  if (isMentorshipRequestIntent(message)) { matchedSignals.push('isMentorshipRequestIntent'); return { category: 'Mentor', route: '/mentor', confidence: 0.9, matchedSignals }; }
  if (isCareerAdviceIntent(message)) { matchedSignals.push('isCareerAdviceIntent'); return { category: 'CareerAdvice', route: '/mentor', confidence: 0.85, matchedSignals }; }
  if (isStartupFeedbackIntent(message)) { matchedSignals.push('isStartupFeedbackIntent'); return { category: 'Startup', route: '/mentor', confidence: 0.85, matchedSignals }; }

  // Events
  if (isRegisterEventIntent(message)) { matchedSignals.push('isRegisterEventIntent'); return { category: 'Events', route: '/event', subcategory: 'RegisterEvent', confidence: 0.9, matchedSignals }; }
  if (isManageEventIntent(message)) { matchedSignals.push('isManageEventIntent'); return { category: 'Events', route: '/event', subcategory: 'ManageEvent', confidence: 0.85, matchedSignals }; }
  if (isEventSuggestionIntent(message)) { matchedSignals.push('isEventSuggestionIntent'); return { category: 'Events', route: '/event', subcategory: 'SuggestEvents', confidence: 0.85, matchedSignals }; }

  // Profile / verification
  if (isUpdateProfileIntent(message)) { matchedSignals.push('isUpdateProfileIntent'); return { category: 'Profile', route: '/profile', subcategory: 'UpdateProfile', confidence: 0.85, matchedSignals }; }
  if (isViewProfileIntent(message)) { matchedSignals.push('isViewProfileIntent'); return { category: 'Profile', route: '/profile', subcategory: 'ViewProfile', confidence: 0.85, matchedSignals }; }
  if (isVerifyCertificateIntent(message)) { matchedSignals.push('isVerifyCertificateIntent'); return { category: 'Verification', route: '/profile', subcategory: 'VerifyCertificate', confidence: 0.8, matchedSignals }; }

  // Admin
  if (isAddStaffIntent(message)) { matchedSignals.push('isAddStaffIntent'); return { category: 'Admin', route: '/admin/dashboard', subcategory: 'AddStaff', confidence: 0.85, matchedSignals }; }
  if (isViewAnalyticsIntent(message)) { matchedSignals.push('isViewAnalyticsIntent'); return { category: 'Admin', route: '/admin/dashboard', subcategory: 'ViewAnalytics', confidence: 0.8, matchedSignals }; }

  // Staff
  if (isVerifyStudentIntent(message)) { matchedSignals.push('isVerifyStudentIntent'); return { category: 'Staff', route: '/staff/dashboard', subcategory: 'VerifyStudent', confidence: 0.85, matchedSignals }; }
  if (isAcademicRecordsIntent(message)) { matchedSignals.push('isAcademicRecordsIntent'); return { category: 'Staff', route: '/staff/dashboard', subcategory: 'AcademicRecords', confidence: 0.8, matchedSignals }; }
  if (isAdmissionDetailsIntent(message)) { matchedSignals.push('isAdmissionDetailsIntent'); return { category: 'Staff', route: '/staff/dashboard', subcategory: 'AdmissionDetails', confidence: 0.8, matchedSignals }; }
  if (isBankDetailsIntent(message)) { matchedSignals.push('isBankDetailsIntent'); return { category: 'Staff', route: '/staff/dashboard', subcategory: 'BankDetails', confidence: 0.8, matchedSignals }; }
  if (isFileManagementIntent(message)) { matchedSignals.push('isFileManagementIntent'); return { category: 'Staff', route: '/staff/dashboard', subcategory: 'FileManagement', confidence: 0.8, matchedSignals }; }

  // Feature keywords fallback
  confidence = Math.max(
    confidence,
    keywordHit(msg, /\bnetwork\b/, 'kw-network', matchedSignals, 0.7),
    keywordHit(msg, /\bmessaging|inbox|dm\b/, 'kw-messaging', matchedSignals, 0.7),
    keywordHit(msg, /\bnotifications?|alerts?\b/, 'kw-notifications', matchedSignals, 0.7),
    keywordHit(msg, /\blatest\s+updates|news|feed\b/, 'kw-latest-updates', matchedSignals, 0.6)
  );

  if (matchedSignals.includes('kw-network')) {
    return { category: 'Network', route: '/network', confidence, matchedSignals };
  }
  if (matchedSignals.includes('kw-messaging')) {
    return { category: 'Messaging', route: '/messaging', confidence, matchedSignals };
  }
  if (matchedSignals.includes('kw-notifications')) {
    return { category: 'Notifications', route: '/notifications', confidence, matchedSignals };
  }
  if (matchedSignals.includes('kw-latest-updates')) {
    return { category: 'Unknown', route: '/latest-updates', confidence, matchedSignals };
  }

  return { category: 'Unknown', confidence: 0.3, matchedSignals };
}
