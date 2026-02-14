import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '@/config/firebase';

export type ProfileMatch = {
  fullName: string;
  prnOrStudentId: string;
  source: 'alumni' | 'currentStudents' | 'users';
};

export async function findMatchingProfiles(params: {
  department?: string;
  skills?: string[];
  excludePrn?: string;
  limit?: number;
  prefer?: 'alumni' | 'students' | 'any';
}): Promise<ProfileMatch[]> {
  const { department, skills, excludePrn, limit: lim = 5, prefer = 'any' } = params;
  const results: ProfileMatch[] = [];

  async function pushAlumniByDept() {
    if (!department) return;
    try {
      const alumniQ = query(
        collection(db, 'alumni'),
        where('department', '==', department),
        limit(lim)
      );
      const snap = await getDocs(alumniQ);
      snap.forEach((doc) => {
        const d = doc.data() as any;
        if (excludePrn && d.prnOrStudentId === excludePrn) return;
        if (!d.fullName || !d.prnOrStudentId) return;
        results.push({ fullName: d.fullName, prnOrStudentId: d.prnOrStudentId, source: 'alumni' });
      });
    } catch {}
  }

  async function pushStudentsByDept() {
    if (!department) return;
    try {
      const studentsQ = query(
        collection(db, 'currentStudents'),
        where('department', '==', department),
        limit(lim)
      );
      const snap = await getDocs(studentsQ);
      snap.forEach((doc) => {
        const d = doc.data() as any;
        if (excludePrn && d.prnOrStudentId === excludePrn) return;
        if (!d.fullName || !d.prnOrStudentId) return;
        results.push({ fullName: d.fullName, prnOrStudentId: d.prnOrStudentId, source: 'currentStudents' });
      });
    } catch {}
  }

  async function pushUsersBySkills() {
    if (!skills || skills.length === 0) return;
    try {
      const limited = skills.slice(0, 10);
      const usersQ = query(
        collection(db, 'users'),
        where('skillNames', 'array-contains-any', limited),
        limit(lim * 2)
      );
      const snap = await getDocs(usersQ);
      snap.forEach((doc) => {
        const d = doc.data() as any;
        if (!d.fullName || !d.prnOrStudentId) return;
        if (excludePrn && d.prnOrStudentId === excludePrn) return;
        results.push({ fullName: d.fullName, prnOrStudentId: d.prnOrStudentId, source: 'users' });
      });
    } catch {}
  }

  // Order sources based on preference
  if (prefer === 'alumni') {
    await pushAlumniByDept();
    if (results.length < lim) await pushUsersBySkills();
    if (results.length < lim) await pushStudentsByDept();
  } else if (prefer === 'students') {
    await pushStudentsByDept();
    if (results.length < lim) await pushUsersBySkills();
    if (results.length < lim) await pushAlumniByDept();
  } else {
    await pushAlumniByDept();
    if (results.length < lim) await pushStudentsByDept();
    if (results.length < lim) await pushUsersBySkills();
  }

  // Deduplicate by PRN
  const seen = new Set<string>();
  const unique = results.filter((r) => {
    if (seen.has(r.prnOrStudentId)) return false;
    seen.add(r.prnOrStudentId);
    return true;
  });

  return unique.slice(0, lim);
}

export async function findByExactName(name: string, params?: { limit?: number; excludePrn?: string }): Promise<ProfileMatch[]> {
  const lim = params?.limit ?? 5;
  const excludePrn = params?.excludePrn;
  const results: ProfileMatch[] = [];

  // First check users collection (has prn and fullName)
  try {
    const usersQ = query(collection(db, 'users'), where('fullName', '==', name), limit(lim));
    const snap = await getDocs(usersQ);
    snap.forEach((doc) => {
      const d = doc.data() as any;
      if (!d.fullName || !d.prnOrStudentId) return;
      if (excludePrn && d.prnOrStudentId === excludePrn) return;
      results.push({ fullName: d.fullName, prnOrStudentId: d.prnOrStudentId, source: 'users' });
    });
    if (results.length >= lim) return results.slice(0, lim);
  } catch {}

  // Fallback exact on alumni
  try {
    const alumniQ = query(collection(db, 'alumni'), where('fullName', '==', name), limit(lim));
    const snap = await getDocs(alumniQ);
    snap.forEach((doc) => {
      const d = doc.data() as any;
      if (!d.fullName || !d.prnOrStudentId) return;
      if (excludePrn && d.prnOrStudentId === excludePrn) return;
      results.push({ fullName: d.fullName, prnOrStudentId: d.prnOrStudentId, source: 'alumni' });
    });
    if (results.length >= lim) return results.slice(0, lim);
  } catch {}

  // Fallback exact on currentStudents
  try {
    const csQ = query(collection(db, 'currentStudents'), where('fullName', '==', name), limit(lim));
    const snap = await getDocs(csQ);
    snap.forEach((doc) => {
      const d = doc.data() as any;
      if (!d.fullName || !d.prnOrStudentId) return;
      if (excludePrn && d.prnOrStudentId === excludePrn) return;
      results.push({ fullName: d.fullName, prnOrStudentId: d.prnOrStudentId, source: 'currentStudents' });
    });
  } catch {}

  return results.slice(0, lim);
}

export async function hasPortalAccount(prnOrStudentId: string): Promise<boolean> {
  try {
    const usersQ = query(collection(db, 'users'), where('prnOrStudentId', '==', prnOrStudentId), limit(1));
    const snap = await getDocs(usersQ);
    return !snap.empty;
  } catch (err) {
    return false;
  }
}
