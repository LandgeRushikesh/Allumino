import { ReactNode, useState } from 'react';

import RedditLeftSidebar from '../pages/home/components/RedditLeftSidebar';
import RedditTopBar from '../pages/home/components/RedditTopBar';
import RightSidebar from '../pages/home/components/RightSidebar';

interface RedditLayoutProps {
  children: ReactNode;
  showRightSidebar?: boolean;
}

const RedditLayout = ({ children, showRightSidebar = true }: RedditLayoutProps) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Reddit-style Left Sidebar with Navigation */}
      <RedditLeftSidebar isCollapsed={!isSidebarOpen} onToggle={toggleSidebar} />
      
      {/* Top Bar */}
      <RedditTopBar isSidebarOpen={isSidebarOpen} />
      
      {/* Main Content Area */}
      <div className={`pt-14 transition-all duration-300 ease-in-out ${isSidebarOpen ? 'ml-64' : 'ml-16'}`}>
        <div className="max-w-7xl mx-auto px-4 py-6">
          {/* Reddit-style Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Center Content - Main Content (Reddit-style) */}
            <main className={showRightSidebar ? "lg:col-span-8 order-1" : "lg:col-span-12 order-1"}>
              <div className="w-full">
                {children}
              </div>
            </main>

            {/* Right Sidebar - Additional Content */}
            {showRightSidebar && (
              <aside className="lg:col-span-4 order-2">
                <div className="sticky top-[70px] h-[calc(100vh-70px)]">
                  <RightSidebar />
                </div>
              </aside>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RedditLayout;

