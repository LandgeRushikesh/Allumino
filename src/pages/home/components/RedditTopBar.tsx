import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { db } from '@/config/firebase';
import { useNavigate } from 'react-router-dom';

interface RedditTopBarProps {
  isSidebarOpen?: boolean;
}

const RedditTopBar = ({ isSidebarOpen = true }: RedditTopBarProps) => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{
    prnOrStudentId: string;
    fullName: string;
    email: string;
    department?: string;
    status: 'current' | 'alumni';
    profileImage?: string;
  }>>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Handle click outside search results
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSearchResults(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Search functionality
  useEffect(() => {
    const searchStudents = async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        setShowSearchResults(false);
        return;
      }

      setSearching(true);
      try {
        const queryLower = searchQuery.toLowerCase().trim();
        const results: Array<{
          prnOrStudentId: string;
          fullName: string;
          email: string;
          department?: string;
          status: 'current' | 'alumni';
          profileImage?: string;
        }> = [];

        const currentStudentsRef = collection(db, 'currentStudents');
        const currentStudentsSnapshot = await getDocs(currentStudentsRef);
        
        currentStudentsSnapshot.forEach((doc) => {
          const data = doc.data();
          const fullName = (data.fullName || '').toLowerCase();
          const prn = (data.prnOrStudentId || '').toLowerCase();
          const email = (data.email || '').toLowerCase();
          
          if (fullName.includes(queryLower) || prn.includes(queryLower) || email.includes(queryLower)) {
            results.push({
              prnOrStudentId: data.prnOrStudentId,
              fullName: data.fullName,
              email: data.email || '',
              department: data.department,
              status: 'current',
            });
          }
        });

        const alumniRef = collection(db, 'alumni');
        const alumniSnapshot = await getDocs(alumniRef);
        
        alumniSnapshot.forEach((doc) => {
          const data = doc.data();
          const fullName = (data.fullName || '').toLowerCase();
          const prn = (data.prnOrStudentId || '').toLowerCase();
          const email = (data.email || '').toLowerCase();
          
          if (fullName.includes(queryLower) || prn.includes(queryLower) || email.includes(queryLower)) {
            results.push({
              prnOrStudentId: data.prnOrStudentId,
              fullName: data.fullName,
              email: data.email || '',
              department: data.department,
              status: 'alumni',
            });
          }
        });

        for (let i = 0; i < results.length; i++) {
          try {
            const usersRef = collection(db, 'users');
            const usersQuery = query(
              usersRef,
              where('prnOrStudentId', '==', results[i].prnOrStudentId),
              limit(1)
            );
            const usersSnapshot = await getDocs(usersQuery);
            if (!usersSnapshot.empty) {
              const userData = usersSnapshot.docs[0].data();
              results[i].profileImage = userData.profileImage;
            }
          } catch (err) {
            // Ignore errors
          }
        }

        results.sort((a, b) => {
          const aNameLower = a.fullName.toLowerCase();
          const bNameLower = b.fullName.toLowerCase();
          const queryLower = searchQuery.toLowerCase();
          
          const aExact = aNameLower === queryLower || a.prnOrStudentId.toLowerCase() === queryLower;
          const bExact = bNameLower === queryLower || b.prnOrStudentId.toLowerCase() === queryLower;
          
          if (aExact && !bExact) return -1;
          if (!aExact && bExact) return 1;
          
          return a.fullName.localeCompare(b.fullName);
        });

        setSearchResults(results.slice(0, 10));
        setShowSearchResults(results.length > 0);
      } catch (error) {
        console.error('Error searching:', error);
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    };

    const debounceTimer = setTimeout(() => {
      searchStudents();
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [searchQuery]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
      setShowSearchResults(false);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchQuery.trim()) {
      e.preventDefault();
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
      setShowSearchResults(false);
    }
  };

  const handleSearchResultClick = (prnOrStudentId: string) => {
    navigate(`/user/${prnOrStudentId}`);
    setSearchQuery('');
    setShowSearchResults(false);
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setShowSearchResults(false);
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <header className={`bg-white border-b border-gray-200 fixed top-0 right-0 z-30 h-14 flex items-center px-4 shadow-sm transition-all duration-300 ease-in-out ${
      isSidebarOpen ? 'left-64' : 'left-16'
    }`}>
      <div className="flex items-center justify-between w-full max-w-7xl mx-auto">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/')}
            className="text-lg font-bold text-gray-900 hover:text-orange-600 transition-colors"
          >
            Home
          </button>
        </div>
        
        <div className="flex-1 max-w-2xl mx-8 relative" ref={searchRef}>
          <form onSubmit={handleSearchSubmit} className="w-full">
          <div className={`flex items-center bg-gray-100 rounded-full px-4 py-2 hover:bg-gray-200 transition-colors border ${
            showSearchResults ? 'border-orange-400 bg-white' : 'border-transparent hover:border-gray-300'
          }`}>
            <Search className="w-4 h-4 text-gray-500 mr-2 flex-shrink-0" />
            <input
              type="text"
                placeholder="Search users, skills, companies..."
              value={searchQuery}
              onChange={handleSearchChange}
                onKeyDown={handleSearchKeyDown}
              onFocus={() => searchQuery && setShowSearchResults(true)}
              className="bg-transparent outline-none text-sm text-gray-900 placeholder-gray-500 w-full"
            />
            {searchQuery && (
              <button
                  type="button"
                onClick={clearSearch}
                className="ml-2 p-0.5 hover:bg-gray-300 rounded-full transition-colors"
              >
                <X className="w-3 h-3 text-gray-600" />
              </button>
            )}
              {searchQuery.trim() && (
                <button
                  type="submit"
                  className="ml-2 px-3 py-1 bg-orange-600 text-white rounded-full text-xs font-medium hover:bg-orange-700 transition-colors"
                >
                  Search
                </button>
              )}
            {searching && (
              <div className="ml-2 w-4 h-4 border-2 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
            )}
          </div>
          </form>

          {/* Search Results Dropdown */}
          {showSearchResults && searchResults.length > 0 && (
            <div className="absolute top-full left-0 mt-2 w-full bg-white rounded-lg shadow-xl border border-gray-200 max-h-[400px] overflow-y-auto z-50">
              <div className="p-2">
                <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Search Results
                </div>
                {searchResults.map((result) => (
                  <button
                    key={`${result.status}-${result.prnOrStudentId}`}
                    onClick={() => handleSearchResultClick(result.prnOrStudentId)}
                    className="w-full flex items-center gap-3 px-3 py-2 hover:bg-orange-50 rounded-lg transition-colors text-left group"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {result.profileImage ? (
                        <img 
                          src={result.profileImage} 
                          alt={result.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-white font-semibold text-xs">
                          {getInitials(result.fullName)}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-gray-900 truncate group-hover:text-orange-600">
                          {result.fullName}
                        </p>
                        {result.status === 'current' && (
                          <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-medium flex-shrink-0">
                            Student
                          </span>
                        )}
                        {result.status === 'alumni' && (
                          <span className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full text-xs font-medium flex-shrink-0">
                            Alumni
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 truncate">{result.email}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {showSearchResults && searchQuery && !searching && searchResults.length === 0 && (
            <div className="absolute top-full left-0 mt-2 w-full bg-white rounded-lg shadow-xl border border-gray-200 p-4 z-50">
              <p className="text-sm text-gray-500 text-center">No users found</p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Empty div to maintain layout balance */}
        </div>
      </div>
    </header>
  );
};

export default RedditTopBar;
