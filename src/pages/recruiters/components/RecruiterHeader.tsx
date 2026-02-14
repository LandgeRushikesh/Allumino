import { Menu } from 'lucide-react';

interface RecruiterHeaderProps {
  onMenuClick: () => void;
  title: string;
}

const RecruiterHeader = ({ onMenuClick, title }: RecruiterHeaderProps) => {
  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-30 shadow-sm">
      <div className="flex items-center justify-between px-4 py-3 lg:px-6 lg:py-4 h-[60px]">
        <button
          onClick={onMenuClick}
          className="lg:hidden text-gray-500 hover:text-gray-700 transition-colors"
        >
          <Menu className="w-6 h-6" />
        </button>
        <h2 className="text-xl font-bold text-gray-900 capitalize">
          {title}
        </h2>
        <div className="w-6"></div>
      </div>
    </header>
  );
};

export default RecruiterHeader;

