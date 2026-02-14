import { describe, it, expect } from 'vitest';
import {
  parseConnectName,
  isPostJobIntent,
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
} from '../intents';

describe('intents', () => {
  it('parses connect names', () => {
    expect(parseConnectName('I want to connect with Ganesh Rodge')).toBe('Ganesh Rodge');
    expect(parseConnectName('connect to John Doe')).toBe('John Doe');
    expect(parseConnectName('find Alice')).toBe('Alice');
    expect(parseConnectName('message Dr. A. Kumar')).toBe('Dr. A. Kumar');
  });

  it('detects job post intent', () => {
    expect(isPostJobIntent('How do I post a job?')).toBe(true);
    expect(isPostJobIntent('I want to publish job posting')).toBe(true);
    expect(isPostJobIntent('Tell me about jobs')).toBe(false);
  });

  it('detects event register intent', () => {
    expect(isRegisterEventIntent('How do I RSVP for the event?')).toBe(true);
    expect(isRegisterEventIntent('register for the workshop')).toBe(true);
  });

  it('detects certificate verify intent', () => {
    expect(isVerifyCertificateIntent('How do I verify my certificate?')).toBe(true);
    expect(isVerifyCertificateIntent('validate credential')).toBe(true);
  });

  it('detects update profile intent', () => {
    expect(isUpdateProfileIntent('I want to update profile')).toBe(true);
    expect(isUpdateProfileIntent('add experience to profile')).toBe(true);
  });

  it('detects view profile intent', () => {
    expect(isViewProfileIntent('How do I view an alumni profile?')).toBe(true);
    expect(isViewProfileIntent('show profile of John')).toBe(true);
  });

  it('detects mentorship intent', () => {
    expect(isMentorshipRequestIntent('I want a mentor')).toBe(true);
    expect(isMentorshipRequestIntent('mentor request')).toBe(true);
  });

  it('detects admin/staff intents', () => {
    expect(isVerifyStudentIntent('How do I verify a student record?')).toBe(true);
    expect(isAddStaffIntent('How to add staff member?')).toBe(true);
    expect(isManageEventIntent('I need to create an event')).toBe(true);
    expect(isViewAnalyticsIntent('Show analytics dashboard')).toBe(true);
    expect(isAdmissionDetailsIntent('Check admission status for application 123')).toBe(true);
    expect(isAcademicRecordsIntent('View transcript for student')).toBe(true);
    expect(isBankDetailsIntent('Update bank details for staff payment')).toBe(true);
    expect(isFileManagementIntent('How to upload documents?')).toBe(true);
  });
});
