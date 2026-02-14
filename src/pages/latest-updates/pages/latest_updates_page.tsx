import { Bell, Calendar, Clock, Share2, X } from 'lucide-react';
import { Timestamp, collection, getDocs, orderBy, query } from 'firebase/firestore';
import { auth, db } from '@/config/firebase';
import { useEffect, useState } from 'react';

import RedditLayout from '@/components/RedditLayout';
import { onAuthStateChanged } from 'firebase/auth';

interface Update {
  id: string;
  title: string;
  content: string;
  category: string;
  author: string;
  authorId?: string;
  createdAt: Timestamp | Date;
  updatedAt?: Timestamp | Date;
  imageUrl?: string;
  priority?: 'high' | 'medium' | 'low';
  tags?: string[];
}

const LatestUpdatesPage = () => {
  const [updates, setUpdates] = useState<Update[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUpdate, setSelectedUpdate] = useState<Update | null>(null);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    const fetchUpdates = async () => {
      try {
        const updatesRef = collection(db, 'updates');
        let updatesQuery;
        
        try {
          updatesQuery = query(updatesRef, orderBy('createdAt', 'desc'));
        } catch (error) {
          // Fallback if index doesn't exist
          updatesQuery = updatesRef;
        }

        const updatesSnapshot = await getDocs(updatesQuery);
        const updatesList: Update[] = [];

        updatesSnapshot.forEach((doc) => {
          const data = doc.data();
          const updateData: Update = {
            id: doc.id,
            title: data.title || 'Untitled Update',
            content: data.content || '',
            category: data.category || 'General',
            author: data.author || 'Admin',
            authorId: data.authorId,
            createdAt: data.createdAt || new Date(),
            updatedAt: data.updatedAt,
            imageUrl: data.imageUrl,
            priority: data.priority || 'medium',
            tags: data.tags || [],
          };
          updatesList.push(updateData);
        });

        setUpdates(updatesList);
      } catch (error) {
        console.error('Error fetching updates:', error);
      } finally {
        setLoading(false);
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        fetchUpdates();
      } else {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const formatDate = (date: Timestamp | Date) => {
    const dateObj = date instanceof Timestamp ? date.toDate() : new Date(date);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - dateObj.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;

    return dateObj.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatFullDate = (date: Timestamp | Date) => {
    const dateObj = date instanceof Timestamp ? date.toDate() : new Date(date);
    return dateObj.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleReadMore = (update: Update) => {
    setSelectedUpdate(update);
    setShowModal(true);
  };

  const handleShare = async (update: Update) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: update.title,
          text: update.content.substring(0, 200),
          url: window.location.href,
        });
      } catch (error) {
        console.error('Error sharing:', error);
      }
    } else {
      // Fallback: Copy to clipboard
      navigator.clipboard.writeText(window.location.href);
      alert('Link copied to clipboard!');
    }
  };

  const getPriorityColor = (priority?: string) => {
    switch (priority) {
      case 'high':
        return 'bg-red-100 text-red-700 border-red-200';
      case 'medium':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'low':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };


  if (loading) {
    return (
      <RedditLayout showRightSidebar={false}>
        <div className="flex items-center justify-center min-h-[calc(100vh-200px)]">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
            <p className="mt-4 text-gray-600">Loading updates...</p>
          </div>
        </div>
      </RedditLayout>
    );
  }

  return (
    <RedditLayout showRightSidebar={false}>
      <div>
          {/* Header */}
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-gray-900 mb-2 flex items-center gap-3">
              <Bell className="w-8 h-8 text-orange-600" />
              Latest Updates
            </h1>
            <p className="text-gray-600">Stay informed with the latest news and announcements</p>
          </div>

          {/* Updates List - Notification Style */}
          {updates.length > 0 ? (
            <div className="space-y-3">
              {updates.map((update) => (
                <div
                  key={update.id}
                  className="bg-white rounded-lg shadow-sm border-l-4 border-orange-500 hover:shadow-md transition-all duration-200 cursor-pointer group"
                  onClick={() => handleReadMore(update)}
                >
                  <div className="p-4 flex items-start gap-4">
                    {/* Notification Icon */}
                    <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center ${
                      update.priority === 'high' ? 'bg-red-100' :
                      update.priority === 'medium' ? 'bg-yellow-100' :
                      'bg-blue-100'
                    }`}>
                      <Bell className={`w-6 h-6 ${
                        update.priority === 'high' ? 'text-red-600' :
                        update.priority === 'medium' ? 'text-yellow-600' :
                        'text-blue-600'
                      }`} />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                            <h3 className="text-base font-bold text-gray-900 group-hover:text-orange-600 transition-colors">
                              {update.title}
                            </h3>
                            <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full text-xs font-medium whitespace-nowrap">
                              {update.category}
                            </span>
                            {update.priority && (
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                update.priority === 'high' ? 'bg-red-100 text-red-700' :
                                update.priority === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                                'bg-blue-100 text-blue-700'
                              }`}>
                                {update.priority.charAt(0).toUpperCase() + update.priority.slice(1)}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-gray-600 line-clamp-2 mb-2">
                            {update.content}
                          </p>
                          <div className="flex items-center gap-4 text-xs text-gray-500">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatDate(update.createdAt)}
                            </span>
                            <span>•</span>
                            <span>{update.author}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Arrow Indicator */}
                    <div className="flex-shrink-0 flex items-center">
                      <svg className="w-5 h-5 text-gray-400 group-hover:text-orange-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
              <Bell className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No updates available</h3>
              <p className="text-gray-600">Check back later for the latest news and announcements.</p>
            </div>
          )}
      </div>

      {/* Update Details Modal */}
      {showModal && selectedUpdate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 p-6 z-10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center">
                    <Bell className="w-6 h-6 text-orange-600" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">{selectedUpdate.title}</h2>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-xs font-medium">
                        {selectedUpdate.category}
                      </span>
                      {selectedUpdate.priority && (
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium border ${getPriorityColor(
                            selectedUpdate.priority
                          )}`}
                        >
                          {selectedUpdate.priority.charAt(0).toUpperCase() + selectedUpdate.priority.slice(1)} Priority
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowModal(false);
                    setSelectedUpdate(null);
                  }}
                  className="text-gray-400 hover:text-gray-600 transition-colors p-2 hover:bg-gray-100 rounded-full"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Meta Information */}
              <div className="flex items-center gap-6 text-sm text-gray-600 pb-4 border-b border-gray-200">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  <span>{formatFullDate(selectedUpdate.createdAt)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  <span>By {selectedUpdate.author}</span>
                </div>
              </div>

              {/* Image */}
              {selectedUpdate.imageUrl && (
                <div className="rounded-xl overflow-hidden shadow-lg">
                  <img
                    src={selectedUpdate.imageUrl}
                    alt={selectedUpdate.title}
                    className="w-full h-auto max-h-96 object-cover"
                  />
                </div>
              )}

              {/* Content */}
              <div className="prose max-w-none">
                <p className="text-gray-700 text-base leading-relaxed whitespace-pre-line">
                  {selectedUpdate.content}
                </p>
              </div>

              {/* Tags */}
              {selectedUpdate.tags && selectedUpdate.tags.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-4 border-t border-gray-200">
                  <span className="text-sm font-semibold text-gray-700 mr-2">Tags:</span>
                  {selectedUpdate.tags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 bg-orange-50 text-orange-700 rounded-full text-xs font-medium border border-orange-200"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-between pt-6 border-t border-gray-200">
                <button
                  onClick={() => handleShare(selectedUpdate)}
                  className="flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-medium"
                >
                  <Share2 className="w-4 h-4" />
                  Share Update
                </button>
                <div className="text-sm text-gray-500">
                  {selectedUpdate.updatedAt && selectedUpdate.updatedAt !== selectedUpdate.createdAt && (
                    <span>Last updated: {formatDate(selectedUpdate.updatedAt)}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      </RedditLayout>
  );
};

export default LatestUpdatesPage;

