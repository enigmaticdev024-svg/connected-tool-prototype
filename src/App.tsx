import { Navigate, Route, Routes } from 'react-router-dom';
import Landing from './pages/Landing';
import Join from './pages/Join';
import Session from './pages/Session';
import Summary from './pages/Summary';
import DemoSplit from './pages/DemoSplit';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/join" element={<Join />} />
      <Route path="/join/:code" element={<Join />} />
      <Route path="/s/:code" element={<Session />} />
      <Route path="/s/:code/summary" element={<Summary />} />
      <Route path="/demo" element={<DemoSplit />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
