import { MessageSquare, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useNavigate } from 'react-router-dom';

interface MessageNotificationProps {
  senderName: string;
  senderImage?: string;
  message: string;
  conversationId: string;
  onClose: () => void;
  onOpenConversation?: () => void;
}

const MessageNotification = ({
  senderName,
  senderImage,
  message,
  conversationId,
  onClose,
  onOpenConversation,
}: MessageNotificationProps) => {
  const navigate = useNavigate();
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    // Show notification for 5 seconds
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => {
        onClose();
      }, 300); // Wait for fade out animation
    }, 5000);

    return () => clearTimeout(timer);
  }, [onClose]);

  const handleClick = () => {
    if (onOpenConversation) {
      onOpenConversation();
    } else {
      navigate('/messaging', { state: { conversationId } });
    }
    onClose();
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  if (!isVisible) return null;

  return (
    <div
      className={`fixed top-4 right-4 z-50 max-w-sm w-full bg-white rounded-lg shadow-xl border border-gray-200 overflow-hidden transform transition-all duration-300 ${
        isVisible ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'
      }`}
      onClick={handleClick}
    >
      <div className="p-4 cursor-pointer hover:bg-gray-50 transition-colors">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 flex items-center justify-center flex-shrink-0 overflow-hidden ring-2 ring-orange-100">
            {senderImage ? (
              <img
                src={senderImage}
                alt={senderName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-white font-semibold text-sm">
                {getInitials(senderName)}
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <MessageSquare className="w-4 h-4 text-orange-600 flex-shrink-0" />
                <h4 className="text-sm font-semibold text-gray-900 truncate">
                  {senderName}
                </h4>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-gray-700 line-clamp-2 break-words">
              {message}
            </p>
            <p className="text-xs text-orange-600 mt-1 font-medium">
              Click to open conversation
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MessageNotification;

