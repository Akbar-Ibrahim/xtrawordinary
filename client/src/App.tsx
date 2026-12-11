import { useEffect } from "react";
import { Switch, Route, Redirect, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/lib/theme-provider";
import { SoundProvider } from "@/lib/sound-provider";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { DuelNotificationsProvider } from "@/lib/duel-notifications-context";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/footer";
import { ErrorBoundary } from "@/components/error-boundary";
import { RouteAccessibility } from "@/components/accessibility/RouteAccessibility";
import ExploreDirectory from "@/pages/explore";
import { WhatsNewModal } from "@/components/whats-new-modal";
import { GoogleWelcomeModal } from "@/components/google-welcome-modal";
import { AuthModal } from "@/components/auth-modal";
import { MotionConfig } from "framer-motion";
import Home from "@/pages/home";
import GameDetail from "@/pages/game-detail";
import WordMakerExplore from "@/pages/word-maker-explore";
import { AnagramSolverExplore } from "@/pages/anagram-explore";
import UnscrambleLettersExplore from "@/pages/unscramble-explore";
import LetterHuntExplore from "@/pages/letter-hunt-explore";
import LetterDodgeExplore from "@/pages/letter-dodge-explore";
import LetterPositionExplore from "@/pages/letter-position-explore";
import LetterFrequencyExplore from "@/pages/letter-frequency-explore";
import NoRepeatsExplore from "@/pages/no-repeats-explore";
import LetterBalanceExplore from "@/pages/letter-balance-explore";
import WordLengthExplore from "@/pages/word-length-explore";
import ShellWordsExplore from "@/pages/shell-words-explore";
import WordSplitExplore from "@/pages/word-split-explore";
import WordFusionExplore from "@/pages/word-fusion-explore";
import WordRootsExplore from "@/pages/word-roots-explore";
import WordExtensionExplore from "@/pages/word-extension-explore";
import PrefixSearchExplore from "@/pages/letter-sequence-explore/prefix";
import SuffixSearchExplore from "@/pages/letter-sequence-explore/suffix";
import ContainsSearchExplore from "@/pages/letter-sequence-explore/contains";
import Stats from "@/pages/stats";
import Achievements from "@/pages/achievements";
import DailyChallenge from "@/pages/daily-challenge";
import Leaderboard from "@/pages/leaderboard";
import VerifyEmail from "@/pages/verify-email";
import ResetPassword from "@/pages/reset-password";
import About from "@/pages/about";
import Admin from "@/pages/admin";
import Profile from "@/pages/profile";
import Friends from "@/pages/friends";
import Groups from "@/pages/groups";
import GroupsBrowse from "@/pages/groups-browse";
import GroupDetail from "@/pages/group-detail";
import GroupRoundPlay from "@/pages/group-round-play";
import GroupSeasonSummary from "@/pages/group-season-summary";
import QuizPlay from "@/pages/quiz-play";
import QuizResults from "@/pages/quiz-results";
import CreateQuiz from "@/pages/create-quiz";
import MyQuizzes from "@/pages/my-quizzes";
import DuelRoom from "@/pages/duel-room";
import TeamRaceRoom from "@/pages/team-race-room";
import DuelLobby from "@/pages/duel-lobby";
import DuelLeaderboard from "@/pages/duel-leaderboard";
import WordWarsLobby from "@/pages/word-wars";
import WordWarsBracket from "@/pages/word-wars-bracket";
import GuildWarsLobby from "@/pages/guild-wars";
import GuildWarsBracket from "@/pages/guild-wars-bracket";
import NotificationSettings from "@/pages/notification-settings";
import Pricing from "@/pages/pricing";
import Privacy from "@/pages/privacy";
import Terms from "@/pages/terms";
import Contact from "@/pages/contact";
import NotFound from "@/pages/not-found";
import { trackAnalyticsEvent } from "@/lib/analytics";

function GlobalAuthModal() {
  const { authModalOpen, setAuthModalOpen } = useAuth();
  return <AuthModal open={authModalOpen} onOpenChange={setAuthModalOpen} />;
}

function AnalyticsTracker() {
  const [location] = useLocation();
  useEffect(() => {
    trackAnalyticsEvent("page_view", { route: location });
  }, [location]);
  return null;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/explore" component={ExploreDirectory} />
      <Route path="/explore/word-maker" component={WordMakerExplore} />
      <Route path="/explore/anagram-solver" component={AnagramSolverExplore} />
      <Route path="/explore/word-scramble" component={UnscrambleLettersExplore} />
      <Route path="/explore/letter-hunt" component={LetterHuntExplore} />
      <Route path="/explore/letter-dodge" component={LetterDodgeExplore} />
      <Route path="/explore/letter-position" component={LetterPositionExplore} />
      <Route path="/explore/letter-frequency" component={LetterFrequencyExplore} />
      <Route path="/explore/no-repeats" component={NoRepeatsExplore} />
      <Route path="/explore/letter-balance" component={LetterBalanceExplore} />
      <Route path="/explore/word-length" component={WordLengthExplore} />
      <Route path="/explore/shell-words" component={ShellWordsExplore} />
      <Route path="/explore/deep-shell-words">
        <Redirect to="/explore/shell-words" />
      </Route>
      <Route path="/explore/word-split" component={WordSplitExplore} />
      <Route path="/explore/word-fusion" component={WordFusionExplore} />
      <Route path="/explore/word-roots" component={WordRootsExplore} />
      <Route path="/explore/word-extension" component={WordExtensionExplore} />
      <Route path="/explore/prefix-search" component={PrefixSearchExplore} />
      <Route path="/explore/suffix-search" component={SuffixSearchExplore} />
      <Route path="/explore/contains-search" component={ContainsSearchExplore} />
      <Route path="/game/:slug" component={GameDetail} />
      <Route path="/stats" component={Stats} />
      <Route path="/achievements" component={Achievements} />
      <Route path="/daily" component={DailyChallenge} />
      <Route path="/leaderboard" component={Leaderboard} />
      <Route path="/verify-email" component={VerifyEmail} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/about" component={About} />
      <Route path="/admin" component={Admin} />
      <Route path="/u/:username" component={Profile} />
      <Route path="/profile/:id" component={Profile} />
      <Route path="/friends" component={Friends} />
      <Route path="/groups" component={Groups} />
      <Route path="/groups/browse" component={GroupsBrowse} />
      <Route path="/groups/:id" component={GroupDetail} />
      <Route path="/groups/:id/rounds/:roundId/play" component={GroupRoundPlay} />
      <Route path="/groups/:id/seasons/:seasonId" component={GroupSeasonSummary} />
      <Route path="/quiz/:code/results" component={QuizResults} />
      <Route path="/quiz/:code" component={QuizPlay} />
      <Route path="/create-quiz" component={CreateQuiz} />
      <Route path="/my-quizzes" component={MyQuizzes} />
      <Route path="/duels" component={DuelLobby} />
      <Route path="/duels/leaderboard" component={DuelLeaderboard} />
      <Route path="/word-wars" component={WordWarsLobby} />
      <Route path="/word-wars/:id/match/:matchId" component={WordWarsBracket} />
      <Route path="/word-wars/:id" component={WordWarsBracket} />
      <Route path="/guild-wars" component={GuildWarsLobby} />
      <Route path="/guild-wars/:id/match/:matchId" component={GuildWarsBracket} />
      <Route path="/guild-wars/:id" component={GuildWarsBracket} />
      <Route path="/duel/:roomCode" component={DuelRoom} />
      <Route path="/team-race/:roomCode" component={TeamRaceRoom} />
      <Route path="/settings/notifications" component={NotificationSettings} />
      <Route path="/pricing" component={Pricing} />
      <Route path="/contact" component={Contact} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider>
          <SoundProvider>
            <DuelNotificationsProvider>
            <TooltipProvider>
            <MotionConfig reducedMotion="user">
            <div className="min-h-screen min-w-0 overflow-x-hidden bg-background flex flex-col">
              <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
              >
                Skip to main content
              </a>
              <Navigation />
              <RouteAccessibility />
              <AnalyticsTracker />
              <main id="main-content" tabIndex={-1} aria-label="Main content" className="flex-1 focus:outline-none">
                <ErrorBoundary>
                  <Router />
                </ErrorBoundary>
              </main>
              <Footer />
            </div>
            <Toaster />
            <WhatsNewModal />
            <GoogleWelcomeModal />
            <GlobalAuthModal />
            </MotionConfig>
            </TooltipProvider>
            </DuelNotificationsProvider>
          </SoundProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
    </HelmetProvider>
  );
}

export default App;
