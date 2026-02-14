import { collection, getDocs } from 'firebase/firestore';
import { ArrowLeft, Briefcase, GraduationCap, Mail, Search, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import RedditLayout from '@/components/RedditLayout';
import { db } from '@/config/firebase';

interface Skill {
  id: string;
  name: string;
}

interface Interest {
  id: string;
  name: string;
}

interface Experience {
  id: string;
  company: string;
  position: string;
  description?: string;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  technologies?: string[];
}

interface Certification {
  id: string;
  name: string;
  issuer: string;
}

interface UserData {
  id: string;
  prnOrStudentId?: string;
  profileImage?: string;
  skills?: Skill[];
  interests?: Interest[];
  experience?: Experience[];
  projects?: Project[];
  certifications?: Certification[];
}

interface StudentData {
  prnOrStudentId: string;
  fullName: string;
  email: string;
  department?: string;
}

interface SearchResult {
  prnOrStudentId: string;
  fullName: string;
  email: string;
  department?: string;
  status: 'current' | 'alumni';
  profileImage?: string;
  matchScore: number;
  matchedFields: string[];
  skills?: Skill[];
  experience?: Array<{
    id: string;
    company: string;
    position: string;
  }>;
  projects?: Array<{
    id: string;
    name: string;
    technologies?: string[];
  }>;
}

const SearchResultsPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const searchQuery = searchParams.get('q') || '';
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const performSearch = async () => {
      if (!searchQuery.trim()) {
        setResults([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const queryLower = searchQuery.toLowerCase().trim();
        const keywords = queryLower.split(/\s+/).filter(k => k.length > 0);
        
        const allResults: SearchResult[] = [];

        // Fetch all users
        const usersRef = collection(db, 'users');
        const usersSnapshot = await getDocs(usersRef);
        
        const usersMap = new Map<string, UserData>();
        usersSnapshot.forEach((doc) => {
          usersMap.set(doc.id, { id: doc.id, ...doc.data() } as UserData);
        });

        // Fetch all current students
        const currentStudentsRef = collection(db, 'currentStudents');
        const currentStudentsSnapshot = await getDocs(currentStudentsRef);
        
        currentStudentsSnapshot.forEach((doc) => {
          const studentData = doc.data() as StudentData;
          const prn = studentData.prnOrStudentId;
          
          // Find corresponding user data
          let userData: UserData | null = null;
          for (const [, user] of usersMap.entries()) {
            if (user.prnOrStudentId === prn) {
              userData = user;
              break;
            }
          }

          const matchResult = calculateMatchScore(studentData, userData, keywords);
          if (matchResult.score > 0) {
            allResults.push({
              prnOrStudentId: prn,
              fullName: studentData.fullName || '',
              email: studentData.email || '',
              department: studentData.department,
              status: 'current',
              profileImage: userData?.profileImage,
              matchScore: matchResult.score,
              matchedFields: matchResult.matchedFields,
              skills: userData?.skills || [],
              experience: userData?.experience || [],
              projects: userData?.projects || [],
            });
          }
        });

        // Fetch all alumni
        const alumniRef = collection(db, 'alumni');
        const alumniSnapshot = await getDocs(alumniRef);
        
        alumniSnapshot.forEach((doc) => {
          const alumniData = doc.data() as StudentData;
          const prn = alumniData.prnOrStudentId;
          
          // Find corresponding user data
          let userData: UserData | null = null;
          for (const [, user] of usersMap.entries()) {
            if (user.prnOrStudentId === prn) {
              userData = user;
              break;
            }
          }

          const matchResult = calculateMatchScore(alumniData, userData, keywords);
          if (matchResult.score > 0) {
            allResults.push({
              prnOrStudentId: prn,
              fullName: alumniData.fullName || '',
              email: alumniData.email || '',
              department: alumniData.department,
              status: 'alumni',
              profileImage: userData?.profileImage,
              matchScore: matchResult.score,
              matchedFields: matchResult.matchedFields,
              skills: userData?.skills || [],
              experience: userData?.experience || [],
              projects: userData?.projects || [],
            });
          }
        });

        // Sort by match score (highest first)
        allResults.sort((a, b) => b.matchScore - a.matchScore);

        setResults(allResults);
      } catch (err) {
        console.error('Error performing search:', err);
        setError('Failed to perform search. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    performSearch();
  }, [searchQuery]);

  const calculateMatchScore = (
    studentData: StudentData,
    userData: UserData | null,
    keywords: string[]
  ): { score: number; matchedFields: string[] } => {
    let score = 0;
    const matchedFields: string[] = [];

    // Check each keyword
    for (const keyword of keywords) {
      // Name matching (high weight)
      const fullName = (studentData.fullName || '').toLowerCase();
      if (fullName.includes(keyword)) {
        score += 10;
        if (!matchedFields.includes('Name')) matchedFields.push('Name');
      }

      // PRN matching (high weight)
      const prn = (studentData.prnOrStudentId || '').toLowerCase();
      if (prn.includes(keyword)) {
        score += 10;
        if (!matchedFields.includes('PRN')) matchedFields.push('PRN');
      }

      // Email matching (medium weight)
      const email = (studentData.email || '').toLowerCase();
      if (email.includes(keyword)) {
        score += 5;
        if (!matchedFields.includes('Email')) matchedFields.push('Email');
      }

      // Department matching (medium weight)
      const department = (studentData.department || '').toLowerCase();
      if (department.includes(keyword)) {
        score += 7;
        if (!matchedFields.includes('Department')) matchedFields.push('Department');
      }

      // Skills matching (high weight)
      if (userData?.skills && Array.isArray(userData.skills)) {
        userData.skills.forEach((skill: Skill) => {
          if (skill.name.toLowerCase().includes(keyword)) {
            score += 8;
            if (!matchedFields.includes('Skills')) matchedFields.push('Skills');
          }
        });
      }

      // Interests matching (medium weight)
      if (userData?.interests && Array.isArray(userData.interests)) {
        userData.interests.forEach((interest: Interest) => {
          if (interest.name.toLowerCase().includes(keyword)) {
            score += 6;
            if (!matchedFields.includes('Interests')) matchedFields.push('Interests');
          }
        });
      }

      // Experience matching (high weight)
      if (userData?.experience && Array.isArray(userData.experience)) {
        userData.experience.forEach((exp: Experience) => {
          const company = (exp.company || '').toLowerCase();
          const position = (exp.position || '').toLowerCase();
          const description = (exp.description || '').toLowerCase();
          
          if (company.includes(keyword)) {
            score += 9;
            if (!matchedFields.includes('Experience')) matchedFields.push('Experience');
          }
          if (position.includes(keyword)) {
            score += 8;
            if (!matchedFields.includes('Experience')) matchedFields.push('Experience');
          }
          if (description.includes(keyword)) {
            score += 5;
            if (!matchedFields.includes('Experience')) matchedFields.push('Experience');
          }
        });
      }

      // Projects matching (medium weight)
      if (userData?.projects && Array.isArray(userData.projects)) {
        userData.projects.forEach((project: Project) => {
          const name = (project.name || '').toLowerCase();
          const description = (project.description || '').toLowerCase();
          const technologies = (project.technologies || []).join(' ').toLowerCase();
          
          if (name.includes(keyword)) {
            score += 7;
            if (!matchedFields.includes('Projects')) matchedFields.push('Projects');
          }
          if (description.includes(keyword)) {
            score += 4;
            if (!matchedFields.includes('Projects')) matchedFields.push('Projects');
          }
          if (technologies.includes(keyword)) {
            score += 6;
            if (!matchedFields.includes('Projects')) matchedFields.push('Projects');
          }
        });
      }

      // Certifications matching (medium weight)
      if (userData?.certifications && Array.isArray(userData.certifications)) {
        userData.certifications.forEach((cert: Certification) => {
          const name = (cert.name || '').toLowerCase();
          const issuer = (cert.issuer || '').toLowerCase();
          
          if (name.includes(keyword)) {
            score += 6;
            if (!matchedFields.includes('Certifications')) matchedFields.push('Certifications');
          }
          if (issuer.includes(keyword)) {
            score += 5;
            if (!matchedFields.includes('Certifications')) matchedFields.push('Certifications');
          }
        });
      }
    }

    return { score, matchedFields };
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const handleProfileClick = (prnOrStudentId: string) => {
    navigate(`/user/${prnOrStudentId}`);
  };

  if (loading) {
    return (
      <RedditLayout>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Searching...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  return (
    <RedditLayout>
      <div className="max-w-6xl mx-auto">
        {/* Search Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-center gap-4 mb-4">
            <button
              onClick={() => navigate('/')}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors"
              title="Go back"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
            <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
              <Search className="w-6 h-6 text-orange-600" />
            </div>
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-gray-900">Search Results</h1>
              <p className="text-sm text-gray-600 mt-1">
                {searchQuery && (
                  <>
                    Searching for: <span className="font-semibold text-orange-600">"{searchQuery}"</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-4 bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg">
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}

          {!loading && (
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm text-gray-600">
                  Found <span className="font-semibold text-orange-600">{results.length}</span> {results.length === 1 ? 'result' : 'results'}
                </p>
                {results.length > 0 && (
                  <p className="text-xs text-gray-500">
                    Results sorted by match score
                  </p>
                )}
              </div>
              {results.length > 0 && (
                <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-xs text-blue-800">
                    <span className="font-semibold">Match Score:</span> Shows how well each profile matches your search keywords. 
                    Higher scores indicate more relevant matches based on skills, experience, projects, and other profile data.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Results */}
        {results.length > 0 ? (
          <div className="space-y-4">
            {results.map((result) => (
              <div
                key={`${result.status}-${result.prnOrStudentId}`}
                onClick={() => handleProfileClick(result.prnOrStudentId)}
                className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:border-orange-300 hover:shadow-md transition-all cursor-pointer"
              >
                <div className="flex items-start gap-4">
                  {/* Profile Image */}
                  <div className="flex-shrink-0">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center overflow-hidden ring-2 ring-orange-100">
                      {result.profileImage ? (
                        <img 
                          src={result.profileImage} 
                          alt={result.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-white font-bold text-xl">
                          {getInitials(result.fullName)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Profile Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <h2 className="text-xl font-bold text-gray-900">{result.fullName}</h2>
                          {result.status === 'current' && (
                            <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold flex items-center gap-1">
                              <User className="w-3 h-3" />
                              Current Student
                            </span>
                          )}
                          {result.status === 'alumni' && (
                            <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-semibold flex items-center gap-1">
                              <GraduationCap className="w-3 h-3" />
                              Alumni
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 mb-3">
                          {result.email && (
                            <div className="flex items-center gap-1">
                              <Mail className="w-4 h-4 text-gray-400" />
                              <span className="truncate">{result.email}</span>
                            </div>
                          )}
                          {result.department && (
                            <div className="flex items-center gap-1">
                              <Briefcase className="w-4 h-4 text-gray-400" />
                              <span>{result.department}</span>
                            </div>
                          )}
                          {result.prnOrStudentId && (
                            <div className="flex items-center gap-1">
                              <User className="w-4 h-4 text-gray-400" />
                              <span className="font-mono text-xs">{result.prnOrStudentId}</span>
                            </div>
                          )}
                        </div>

                        {/* Matched Fields */}
                        {result.matchedFields.length > 0 && (
                          <div className="mb-3">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                              Matched In:
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {result.matchedFields.map((field, index) => (
                                <span
                                  key={index}
                                  className="px-2 py-1 bg-orange-50 text-orange-700 rounded-md text-xs font-medium border border-orange-200"
                                >
                                  {field}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Skills Preview */}
                        {result.skills && result.skills.length > 0 && (
                          <div className="mb-3">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                              Skills:
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {result.skills.slice(0, 5).map((skill) => (
                                <span
                                  key={skill.id}
                                  className="px-2 py-1 bg-gray-100 text-gray-700 rounded-md text-xs font-medium"
                                >
                                  {skill.name}
                                </span>
                              ))}
                              {result.skills.length > 5 && (
                                <span className="px-2 py-1 bg-gray-100 text-gray-500 rounded-md text-xs font-medium">
                                  +{result.skills.length - 5} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Experience Preview */}
                        {result.experience && result.experience.length > 0 && (
                          <div className="mb-3">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                              Experience:
                            </p>
                            <div className="space-y-1">
                              {result.experience.slice(0, 2).map((exp) => (
                                <div key={exp.id} className="text-sm text-gray-700">
                                  <span className="font-medium">{exp.position}</span>
                                  {' at '}
                                  <span className="font-medium">{exp.company}</span>
                                </div>
                              ))}
                              {result.experience.length > 2 && (
                                <p className="text-xs text-gray-500">
                                  +{result.experience.length - 2} more positions
                                </p>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Projects Preview */}
                        {result.projects && result.projects.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                              Projects:
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {result.projects.slice(0, 3).map((project) => (
                                <span
                                  key={project.id}
                                  className="px-2 py-1 bg-blue-50 text-blue-700 rounded-md text-xs font-medium"
                                >
                                  {project.name}
                                </span>
                              ))}
                              {result.projects.length > 3 && (
                                <span className="px-2 py-1 bg-blue-50 text-blue-500 rounded-md text-xs font-medium">
                                  +{result.projects.length - 3} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : !loading && searchQuery ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
              <Search className="w-8 h-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No results found</h3>
            <p className="text-sm text-gray-600 mb-4">
              No profiles found matching <span className="font-semibold text-orange-600">"{searchQuery}"</span>
            </p>
            <p className="text-xs text-gray-500">
              Try searching with different keywords, skills, company names, or check your spelling.
            </p>
          </div>
        ) : !loading && !searchQuery ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-orange-100 flex items-center justify-center mx-auto mb-4">
              <Search className="w-8 h-8 text-orange-600" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Start Searching</h3>
            <p className="text-sm text-gray-600">
              Enter keywords to search for users, skills, companies, or projects.
            </p>
          </div>
        ) : null}
      </div>
    </RedditLayout>
  );
};

export default SearchResultsPage;

