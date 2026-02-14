import { Settings } from 'lucide-react';

const SettingsContent = () => {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">Settings</h3>
      <div className="text-center py-8">
        <Settings className="w-12 h-12 text-gray-400 mx-auto mb-2" />
        <p className="text-sm text-gray-500">Settings panel coming soon</p>
      </div>
    </div>
  );
};

export default SettingsContent;

