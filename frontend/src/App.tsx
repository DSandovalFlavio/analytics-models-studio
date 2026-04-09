import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AppLayout from './components/layout/AppLayout';
import OnboardingWizard from './components/ui/OnboardingWizard';
import { DialogProvider } from './components/ui/Dialog';
import Dashboard from './pages/Dashboard';
import Jobs from './pages/Jobs';
import JobDetail from './pages/JobDetail';
import Executions from './pages/Executions';
import ExecutionDetail from './pages/ExecutionDetail';
import Settings from './pages/Settings';
import SystemInfo from './pages/SystemInfo';
import DbtDocs from './pages/DbtDocs';
import Lineage from './pages/Lineage';
import UserGuide from './pages/UserGuide';
import Catalog from './pages/Catalog';
import Quality from './pages/Quality';
import Freshness from './pages/Freshness';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10000,
      retry: 1,
    },
  },
});

function App() {
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    const dismissed = localStorage.getItem('ams_onboarding_done');
    if (!dismissed) {
      setShowOnboarding(true);
    }
  }, []);

  const handleOnboardingComplete = () => {
    localStorage.setItem('ams_onboarding_done', '1');
    setShowOnboarding(false);
  };

  return (
    <QueryClientProvider client={queryClient}>
      <DialogProvider>
        {showOnboarding && (
          <OnboardingWizard onComplete={handleOnboardingComplete} />
        )}
        <BrowserRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/jobs" element={<Jobs />} />
              <Route path="/jobs/new" element={<JobDetail />} />
              <Route path="/jobs/:id" element={<JobDetail />} />
              <Route path="/executions" element={<Executions />} />
              <Route path="/executions/:id" element={<ExecutionDetail />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/system" element={<SystemInfo />} />
              <Route path="/docs" element={<DbtDocs />} />
              <Route path="/lineage" element={<Lineage />} />
              <Route path="/guide" element={<UserGuide />} />
              <Route path="/catalog" element={<Catalog />} />
              <Route path="/quality" element={<Quality />} />
              <Route path="/freshness" element={<Freshness />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </DialogProvider>
    </QueryClientProvider>
  );
}

export default App;
