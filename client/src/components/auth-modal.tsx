import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { Loader2, Mail, Chrome } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useUsernameAvailability } from "@/hooks/use-username-availability";

interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: "signin" | "signup";
}

export function AuthModal({ open, onOpenChange, initialTab = "signin" }: AuthModalProps) {
  const { login, register, resendVerificationEmail, loginWithGoogle } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<string>(initialTab);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [registrationNotice, setRegistrationNotice] = useState<{
    email: string;
    emailSent: boolean;
  } | null>(null);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const verificationHeadingRef = useRef<HTMLHeadingElement>(null);

  // Reset to the requested tab whenever the modal opens
  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (registrationNotice) {
      verificationHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [registrationNotice]);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginRememberMe, setLoginRememberMe] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);

  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regLoading, setRegLoading] = useState(false);
  const usernameAvailability = useUsernameAvailability(regUsername);

  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    const result = await login(loginEmail, loginPassword, loginRememberMe);
    setLoginLoading(false);
    if (result.error) {
      toast({ title: "Sign in failed", description: result.error, variant: "destructive" });
      setVerificationRequired(/verify your email/i.test(result.error));
    } else {
      toast({ title: "Welcome back!" });
      setVerificationRequired(false);
      setRegistrationNotice(null);
      setResendFeedback(null);
      onOpenChange(false);
      setLoginEmail("");
      setLoginPassword("");
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regPassword.length < 6) {
      toast({ title: "Password too short", description: "Password must be at least 6 characters", variant: "destructive" });
      return;
    }
    setRegLoading(true);
    if (usernameAvailability.available !== true) {
      setRegLoading(false);
      toast({ title: "Choose a username", description: usernameAvailability.message || "Pick an available username to continue.", variant: "destructive" });
      return;
    }
    const result = await register(regUsername, regEmail, regPassword);
    setRegLoading(false);
    if (result.error) {
      toast({ title: "Registration failed", description: result.error, variant: "destructive" });
    } else {
      setRegistrationNotice({
        email: result.email || regEmail,
        emailSent: result.verificationEmailSent === true,
      });
      setResendFeedback(null);
      setRegPassword("");
    }
  };

  const handleResendVerification = async () => {
    setResendLoading(true);
    setResendFeedback(null);
    const email = registrationNotice?.email || loginEmail;
    const result = await resendVerificationEmail(email);
    setResendLoading(false);
    setResendFeedback({
      message: result.error || result.message || "Check your inbox for a fresh verification link.",
      error: Boolean(result.error),
    });
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail }),
      });
      const data = await res.json();
      toast({ title: "Check your email", description: data.message });
      setShowForgotPassword(false);
      setForgotEmail("");
    } catch {
      toast({ title: "Error", description: "Something went wrong", variant: "destructive" });
    }
    setForgotLoading(false);
  };

  if (showForgotPassword) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="sm:max-w-md"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById("forgot-email")?.focus({ preventScroll: true });
          }}
        >
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="forgot-email">Email</Label>
              <Input
                id="forgot-email"
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="your@email.com"
                required
                data-testid="input-forgot-email"
              />
            </div>
            <Button type="submit" className="w-full" disabled={forgotLoading} data-testid="button-send-reset">
              {forgotLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Mail className="h-4 w-4 mr-2" />}
              Send Reset Link
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => setShowForgotPassword(false)} data-testid="button-back-to-signin">
              Back to Sign In
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (registrationNotice) {
            verificationHeadingRef.current?.focus({ preventScroll: true });
          } else {
            document.getElementById(initialTab === "signup" ? "reg-username" : "login-email")?.focus({ preventScroll: true });
          }
        }}
      >
        <DialogHeader>
          <DialogTitle
            ref={verificationHeadingRef}
            tabIndex={registrationNotice ? -1 : undefined}
          >
            {registrationNotice ? "Check your email" : "Welcome to xtraWordinary"}
          </DialogTitle>
        </DialogHeader>
        {registrationNotice ? (
          <div className="space-y-4" data-testid="signup-verification-notice">
            <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
              {registrationNotice.emailSent
                ? <>We sent a verification link to <strong className="text-foreground">{registrationNotice.email}</strong>. Open it to verify your address and sign in. The link expires in 24 hours.</>
                : <>Your account was created, but we couldn't send the verification email to <strong className="text-foreground">{registrationNotice.email}</strong>. It remains unverified. Check your inbox address and try resending.</>}
            </p>
            <p className="text-xs text-muted-foreground">If it doesn’t arrive, check your spam or junk folder.</p>
            {resendFeedback && (
              <p
                className={`text-sm ${resendFeedback.error ? "text-destructive" : "text-muted-foreground"}`}
                role={resendFeedback.error ? "alert" : "status"}
                aria-live="polite"
                data-testid="text-resend-verification-feedback"
              >
                {resendFeedback.message}
              </p>
            )}
            <Button
              type="button"
              className="w-full"
              variant={registrationNotice.emailSent ? "outline" : "default"}
              disabled={resendLoading}
              onClick={handleResendVerification}
              data-testid="button-resend-verification"
            >
              {resendLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Resend verification email
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        ) : (
          <>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin" data-testid="tab-signin">Sign In</TabsTrigger>
                <TabsTrigger value="signup" data-testid="tab-signup">Sign Up</TabsTrigger>
              </TabsList>

              <TabsContent value="signin">
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      value={loginEmail}
                      onChange={(e) => {
                        setLoginEmail(e.target.value);
                        setVerificationRequired(false);
                        setResendFeedback(null);
                      }}
                      placeholder="your@email.com"
                      required
                      data-testid="input-login-email"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Password</Label>
                    <Input
                      id="login-password"
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Your password"
                      required
                      data-testid="input-login-password"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="remember-me"
                      type="checkbox"
                      checked={loginRememberMe}
                      onChange={(e) => setLoginRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-input accent-primary cursor-pointer"
                      data-testid="checkbox-remember-me"
                    />
                    <Label htmlFor="remember-me" className="text-sm font-normal cursor-pointer">Remember me for 30 days</Label>
                  </div>
                  <Button type="submit" className="w-full" disabled={loginLoading} data-testid="button-signin">
                    {loginLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    Sign In
                  </Button>
                  {verificationRequired && (
                    <div className="space-y-2 rounded-md border p-3" data-testid="signin-verification-required">
                      <p className="text-sm text-muted-foreground" role="status">
                        Verify your email before signing in. You can request a fresh link below.
                      </p>
                      {resendFeedback && (
                        <p
                          className={`text-sm ${resendFeedback.error ? "text-destructive" : "text-muted-foreground"}`}
                          role={resendFeedback.error ? "alert" : "status"}
                          aria-live="polite"
                          data-testid="text-resend-verification-feedback"
                        >
                          {resendFeedback.message}
                        </p>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        disabled={resendLoading || !loginEmail}
                        onClick={handleResendVerification}
                        data-testid="button-resend-verification"
                      >
                        {resendLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                        Resend verification email
                      </Button>
                    </div>
                  )}
                  <Button type="button" variant="ghost" className="w-full text-sm" onClick={() => setShowForgotPassword(true)} data-testid="button-forgot-password">
                    Forgot your password?
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup">
                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="reg-username">Username</Label>
                    <Input
                      id="reg-username"
                      type="text"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="word_player"
                      required
                      minLength={3}
                      maxLength={20}
                      autoCapitalize="none"
                      autoComplete="username"
                      data-testid="input-reg-username"
                    />
                    <p className={`text-xs ${usernameAvailability.available === false ? "text-destructive" : "text-muted-foreground"}`}>
                      {usernameAvailability.checking ? "Checking availability…" : usernameAvailability.message || "3–20 lowercase letters, numbers, or underscores."}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reg-email">Email</Label>
                    <Input
                      id="reg-email"
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="your@email.com"
                      required
                      data-testid="input-reg-email"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reg-password">Password</Label>
                    <Input
                      id="reg-password"
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      required
                      minLength={6}
                      data-testid="input-reg-password"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={regLoading || usernameAvailability.checking || usernameAvailability.available === false} data-testid="button-signup">
                    {regLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    Create Account
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="relative my-2">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">or</span>
              </div>
            </div>

            <Button variant="outline" className="w-full" onClick={loginWithGoogle} data-testid="button-google-signin">
              <Chrome className="h-4 w-4 mr-2" />
              Continue with Google
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
