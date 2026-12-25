import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ChatAssistant } from './components/ChatAssistant';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { OnboardingTour } from './components/OnboardingTour';
import { ResultSkeleton } from './components/Skeletons';
import { Toaster, TooltipProvider } from './components/ui';
import { AssistantProvider } from './context/AssistantContext';
import { AuthProvider, useAuth } from './context/AuthContext';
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
const AiNutritionPage = lazy(() =>
  import('./pages/AiNutritionPage').then((m) => ({ default: m.AiNutritionPage }))
);
const RecommendationsPage = lazy(() =>
  import('./pages/RecommendationsPage').then((m) => ({ default: m.RecommendationsPage }))
);
const IngredientLibraryPage = lazy(() =>
  import('./pages/IngredientLibraryPage').then((m) => ({ default: m.IngredientLibraryPage }))
);
const MyShelfPage = lazy(() =>
  import('./pages/MyShelfPage').then((m) => ({ default: m.MyShelfPage }))
);
const ClaimCheckerPage = lazy(() =>
  import('./pages/ClaimCheckerPage').then((m) => ({ default: m.ClaimCheckerPage }))
);
const FamilyProfilesPage = lazy(() =>
  import('./pages/FamilyProfilesPage').then((m) => ({ default: m.FamilyProfilesPage }))
);
const ShareReportsPage = lazy(() =>
  import('./pages/ShareReportsPage').then((m) => ({ default: m.ShareReportsPage }))
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

const ROUTE_TITLES: Record<string, string> = {
  '/': 'LabelSense AI — Food, Cosmetics & Supplements Ingredient Analysis',
  '/login': 'Log In | LabelSense AI',
  '/signup': 'Create Account | LabelSense AI',
  '/admin': 'Admin Dashboard | LabelSense AI',
  '/scan': 'Scan Label | LabelSense AI',
  '/ask': 'Ask LabelSense AI | Ingredient Assistant',
  '/compare': 'Compare Products | LabelSense AI',
  '/history': 'Scan History | LabelSense AI',
  '/dashboard': 'Analytics Dashboard | LabelSense AI',
  '/profile': 'Allergy & Diet Profile | LabelSense AI',
  '/settings': 'App Settings & Demo Mode | LabelSense AI',
  '/ai-nutrition': 'AI Nutrition | LabelSense AI',
  '/recommendations': 'Recommendations | LabelSense AI',
  '/ingredients': 'Ingredient Library | LabelSense AI',
  '/shelf': 'My Shelf | LabelSense AI',
  '/claim-checker': 'Claim Checker | LabelSense AI',
  '/family': 'Family Profiles | LabelSense AI',
  '/share': 'Share Reports | LabelSense AI',
  '/about': 'About LabelSense AI',
  '/contact': 'Contact Us | LabelSense AI',
  '/faq': 'FAQ | LabelSense AI',
  '/privacy': 'Privacy Policy & Disclaimer | LabelSense AI',
};

function RouteEffects() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname.startsWith('/result')) {
      document.title = 'Ingredient Analysis Report | LabelSense AI';
    } else {
      document.title = ROUTE_TITLES[pathname] || 'LabelSense AI — Ingredient Analysis';
    }
  }, [pathname]);
  return null;
}

function AppRoutes() {
  const location = useLocation();
  const { user } = useAuth();
  const authUserId = user?.id ?? null;
  const {
    profile,
    familyMembers,
    activeMember,
    selectFamilyMember,
    addFamilyMember,
    updateFamilyMember,
    deleteFamilyMember,
    toggleAllergy,
    toggleDiet,
    setHealthGoal,
    setSkinType,
    toggleCosmeticAllergy,
    resetProfile,
  } = useProfile(authUserId);
  const {
    history,
    addScan,
    toggleFavorite,
    deleteScan,
    clearHistory,
    loadDemoSuite,
    updateScanImage,
    updateScanDates,
  } = useScanHistory(authUserId);
  const { theme, toggleTheme } = useTheme();
  const { largeText, highContrast, toggleLargeText, toggleHighContrast } = useAccessibility();

  const [tourOpen, setTourOpen] = useState(false);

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
                <Route path="/login" element={<AuthPage initialMode="login" />} />
                <Route path="/signup" element={<AuthPage initialMode="signup" />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route
                  path="/scan"
                  element={
                    <ScanPage
                      onScanComplete={addScan}
                      defaultHealthGoal={profile.healthGoal || 'balanced'}
                      skinType={profile.skinType}
                      cosmeticAllergies={profile.cosmeticAllergies}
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
                      onToggleFavorite={toggleFavorite}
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
                      onToggleFavorite={toggleFavorite}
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
                      onSetSkinType={setSkinType}
                      onToggleCosmeticAllergy={toggleCosmeticAllergy}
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
                <Route
                  path="/ai-nutrition"
                  element={<AiNutritionPage history={history} />}
                />
                <Route
                  path="/recommendations"
                  element={<RecommendationsPage history={history} profile={profile} />}
                />
                <Route path="/ingredients" element={<IngredientLibraryPage />} />
                <Route
                  path="/shelf"
                  element={
                    <MyShelfPage history={history} onToggleFavorite={toggleFavorite} />
                  }
                />
                <Route path="/claim-checker" element={<ClaimCheckerPage />} />
                <Route
                  path="/family"
                  element={
                    <FamilyProfilesPage
                      familyMembers={familyMembers}
                      activeMemberId={activeMember.id}
                      history={history}
                      onSelectFamilyMember={selectFamilyMember}
                      onAddFamilyMember={addFamilyMember}
                      onUpdateFamilyMember={updateFamilyMember}
                      onDeleteFamilyMember={deleteFamilyMember}
                    />
                  }
                />
                <Route
                  path="/share"
                  element={
                    <ShareReportsPage
                      history={history}
                      profile={profile}
                      familyMembers={familyMembers}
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
          <AuthProvider>
            <AssistantProvider>
              <AppRoutes />
            </AssistantProvider>
          </AuthProvider>
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
}
