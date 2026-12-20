import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ChatAssistant } from './components/ChatAssistant';
import { CommandPalette } from './components/CommandPalette';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { OnboardingTour } from './components/OnboardingTour';
import { ResultSkeleton } from './components/Skeletons';
import { Toaster, TooltipProvider } from './components/ui';
import { AssistantProvider } from './context/AssistantContext';
import { useAccessibility } from './hooks/useAccessibility';
import { useProfile } from './hooks/useProfile';
import { useScanHistory } from './hooks/useScanHistory';
import { useTheme } from './hooks/useTheme';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const ScanPage = lazy(() =>
  import('./pages/ScanPage').then((m) => ({ default: m.ScanPage }))
);
const AskAiPage = lazy(() =>
  import('./pages/AskAiPage').then((m) => ({ default: m.AskAiPage }))
);
const ResultPage = lazy(() =>
  import('./pages/ResultPage').then((m) => ({ default: m.ResultPage }))
);
const ComparePage = lazy(() =>
  import('./pages/ComparePage').then((m) => ({ default: m.ComparePage }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const FaqPage = lazy(() =>
  import('./pages/FaqPage').then((m) => ({ default: m.FaqPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

const ROUTE_TITLES: Record<string, string> = {
  '/': 'LabelSense — Packaged Food & FSSAI Ingredient Analysis',
  '/scan': 'Scan Food Label | LabelSense',
  '/ask': 'Ask LabelSense AI | Food & Nutrition Chatbot',
  '/compare': 'Compare Products | LabelSense',
  '/history': 'Scan History | LabelSense',
  '/dashboard': 'Nutrition & FSSAI Dashboard | LabelSense',
  '/profile': 'Allergy & Diet Profile | LabelSense',
  '/settings': 'App Settings & Demo Mode | LabelSense',
  '/about': 'About LabelSense',
  '/contact': 'Contact Us | LabelSense',
  '/faq': 'FAQ | LabelSense',
  '/privacy': 'Privacy Policy & Disclaimer | LabelSense',
};

function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname.startsWith('/result')) {
      document.title = 'Ingredient Analysis Report | LabelSense';
    } else {
      document.title = ROUTE_TITLES[pathname] || 'LabelSense — Packaged Food Analysis';
    }
  }, [pathname]);
  return null;
}

function AppRoutes() {
  const location = useLocation();
  const {
    profile,
    familyMembers,
    activeMember,
    selectFamilyMember,
    addFamilyMember,
    toggleAllergy,
    toggleDiet,
    setHealthGoal,
    resetProfile,
  } = useProfile();
  const {
    history,
    addScan,
    toggleFavorite,
    deleteScan,
    clearHistory,
    loadDemoSuite,
    updateScanImage,
    updateScanDates,
  } = useScanHistory();
  const { theme, toggleTheme } = useTheme();
  const { largeText, highContrast, toggleLargeText, toggleHighContrast } = useAccessibility();

  const [tourOpen, setTourOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCloseTour = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('labelsense_tour_seen', '1');
    }
    setTourOpen(false);
  };

  const hideFloatingChat = location.pathname === '/ask';

  return (
    <TooltipProvider delayDuration={200}>
      <Layout
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenCommandPalette={() => setCommandOpen(true)}
      >
        <RouteEffects />
        <Suspense fallback={<ResultSkeleton />}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0.9, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0.85, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <Routes location={location}>
                <Route path="/" element={<LandingPage />} />
                <Route
                  path="/scan"
                  element={
                    <ScanPage
                      onScanComplete={addScan}
                      defaultHealthGoal={profile.healthGoal || 'balanced'}
                      onLoadDemoSuite={loadDemoSuite}
                    />
                  }
                />
                <Route path="/ask" element={<AskAiPage history={history} profile={profile} />} />
                <Route
                  path="/result"
                  element={
                    <ResultPage
                      profile={profile}
                      familyMembers={familyMembers}
                      activeMemberId={activeMember.id}
                      onSelectFamilyMember={selectFamilyMember}
                      history={history}
                      onSetHealthGoal={setHealthGoal}
                      onUpdateScanImage={updateScanImage}
                      onUpdateScanDates={updateScanDates}
                    />
                  }
                />
                <Route
                  path="/result/:id"
                  element={
                    <ResultPage
                      profile={profile}
                      familyMembers={familyMembers}
                      activeMemberId={activeMember.id}
                      onSelectFamilyMember={selectFamilyMember}
                      history={history}
                      onSetHealthGoal={setHealthGoal}
                      onUpdateScanImage={updateScanImage}
                      onUpdateScanDates={updateScanDates}
                    />
                  }
                />
                <Route
                  path="/compare"
                  element={<ComparePage history={history} profile={profile} />}
                />
                <Route
                  path="/history"
                  element={
                    <HistoryPage
                      history={history}
                      onDelete={deleteScan}
                      onToggleFavorite={toggleFavorite}
                      onClearAll={clearHistory}
                      onLoadDemoSuite={loadDemoSuite}
                    />
                  }
                />
                <Route
                  path="/dashboard"
                  element={<DashboardPage history={history} profile={profile} />}
                />
                <Route
                  path="/profile"
                  element={
                    <ProfilePage
                      profile={profile}
                      familyMembers={familyMembers}
                      activeMember={activeMember}
                      onSelectFamilyMember={selectFamilyMember}
                      onAddFamilyMember={addFamilyMember}
                      onToggleAllergy={toggleAllergy}
                      onToggleDiet={toggleDiet}
                      onSetHealthGoal={setHealthGoal}
                      onReset={resetProfile}
                    />
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <SettingsPage
                      theme={theme}
                      onToggleTheme={toggleTheme}
                      largeText={largeText}
                      highContrast={highContrast}
                      onToggleLargeText={toggleLargeText}
                      onToggleHighContrast={toggleHighContrast}
                      onResetProfile={resetProfile}
                      onClearHistory={clearHistory}
                      onLoadDemoSuite={loadDemoSuite}
                      onReplayTour={() => setTourOpen(true)}
                    />
                  }
                />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </Suspense>

        {!hideFloatingChat && <ChatAssistant history={history} profile={profile} />}

        <CommandPalette
          open={commandOpen}
          onOpenChange={setCommandOpen}
          theme={theme}
          onToggleTheme={toggleTheme}
          largeText={largeText}
          onToggleLargeText={toggleLargeText}
          highContrast={highContrast}
          onToggleHighContrast={toggleHighContrast}
        />

        <OnboardingTour
          open={tourOpen}
          onClose={handleCloseTour}
          onLoadDemoMode={loadDemoSuite}
        />
        <Toaster theme={theme} />
      </Layout>
    </TooltipProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <AssistantProvider>
            <AppRoutes />
          </AssistantProvider>
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
}
