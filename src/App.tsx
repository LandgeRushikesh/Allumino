import AppRoutes from "./routes";
import { BrowserRouter } from "react-router-dom";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import ChatBot from "./components/ChatBot";

const App = () => {
  // Track online status for all authenticated users
  useOnlineStatus();

  return (
    <BrowserRouter>
      <AppRoutes />
      <ChatBot />
    </BrowserRouter>
  );
};

export default App;
