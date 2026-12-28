import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator } from "@/components/ui/input-otp";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { Eye, EyeOff, ArrowLeft, GraduationCap, MailCheck, RefreshCw, Presentation, KeyRound, Mail, Phone, MessageCircle, LifeBuoy, ChevronRight } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useAppSettings } from "@/contexts/AppSettingsContext";
import { DEFAULT_APP_SETTINGS, pickText, type I18nText, type Lang } from "@/lib/appSettings";
import { onBrandChange, readBrand, setBrand } from "@/lib/establishment";
import { BrandMark, useBrand } from "@/components/AppBrand";

const USER_TYPE_KEY = "auth-last-user-type";

function readLastUserType(): "student" | "professor" | null {
  try {
    const v = localStorage.getItem(USER_TYPE_KEY);
    return v === "student" || v === "professor" ? v : null;
  } catch {
    return null;
  }
}

/**
 * Exécute un appel de connexion d'AuthContext en capturant le message d'erreur qu'il
 * affiche par toast (AuthContext ne lève pas d'exception) pour l'afficher aussi sous le formulaire.
 */
async function captureToastError<T>(fn: () => Promise<T>): Promise<{ result: T | undefined; message: string | null }> {
  let message: string | null = null;
  const t = toast as any;
  const original = t.error;
  t.error = (msg: any, ...rest: any[]) => {
    if (message === null) message = typeof msg === "string" ? msg : null;
    return original(msg, ...rest);
  };
  try {
    const result = await fn();
    return { result, message };
  } catch (err: any) {
    return { result: undefined, message: (err && err.message) || "Login failed" };
  } finally {
    t.error = original;
  }
}

/** Nom (et logo) de l'application en tête du formulaire, selon la personnalisation. */
const BrandHeader = ({ language }: { language: string }) => {
  const brand = useBrand(language);
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark logoUrl={brand.logoUrl} alt={brand.appName} size="md" />
      <div className="min-w-0 leading-tight">
        <p className="break-words text-sm font-semibold text-foreground">{brand.appName}</p>
        {brand.customTagline && <p className="text-xs text-muted-foreground">{brand.customTagline}</p>}
      </div>
    </div>
  );
};

/** Appareil habillé aux couleurs d'un établissement : retour à l'application d'origine */
const OtherSchoolLink = ({ language }: { language: string }) => {
  const [brand, show] = useState(readBrand);
  useEffect(() => onBrandChange(show), []);
  if (!brand) return null;
  return (
    <button type="button" onClick={() => setBrand(null)} className="mt-6 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
      {language === "ar" ? `لست من ${brand.name}؟` : language === "en" ? `Not from ${brand.name}?` : `Vous n'êtes pas de ${brand.name} ?`}
    </button>
  );
};

/** « Besoin d'aide ? » : coordonnées de l'établissement (Personnalisation → Textes), si renseignées. */
export const LoginHelpContact = ({ language }: { language: string }) => {
  const { settings } = useAppSettings();
  const tx = settings.texts || DEFAULT_APP_SETTINGS.texts;
  const email = (tx.contactEmail || "").trim();
  const phone = (tx.contactPhone || "").trim();
  const waDigits = (tx.contactWhatsapp || "").replace(/[^0-9]/g, "");
  if (!email && !phone && !waDigits) return null;
  const tr = (fr: string, ar: string, en: string) => (language === "ar" ? ar : language === "en" ? en : fr);
  const linkCls = "inline-flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted";
  return (
    <div className="mt-8 w-full border-t pt-5" dir={language === "ar" ? "rtl" : "ltr"}>
      <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
        {tr("Besoin d'aide ?", "تحتاج مساعدة؟", "Need help?")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {email && (
          <a href={`mailto:${email}`} className={linkCls} dir="ltr">
            <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="break-all">{email}</span>
          </a>
        )}
        {phone && (
          <a href={`tel:${phone.replace(/[^0-9+]/g, "")}`} className={linkCls} dir="ltr">
            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {phone}
          </a>
        )}
        {waDigits && (
          <a href={`https://wa.me/${waDigits}`} target="_blank" rel="noopener noreferrer" className={linkCls}>
            <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            WhatsApp
          </a>
        )}
      </div>
    </div>
  );
};

const AuthForm = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [isResetMode, setIsResetMode] = useState(false);
  const [isOtpMode, setIsOtpMode] = useState(false);
  const [pasteLinkMode, setPasteLinkMode] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [userType, setUserTypeState] = useState<"student" | "professor" | null>(null);
  const [lastUserType] = useState<"student" | "professor" | null>(readLastUserType);
  const [formError, setFormError] = useState<string | null>(null);
  const setUserType = (v: "student" | "professor" | null) => {
    setUserTypeState(v);
    setFormError(null);
    if (v) {
      try { localStorage.setItem(USER_TYPE_KEY, v); } catch { /* stockage indisponible */ }
    }
  };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("professor");
  const [loading, setLoading] = useState(false);

  const { login, register, resetPassword, loginStudent, verifyOtp, resendOtp } = useAuth();
  const { t, language } = useLanguage();
  const tr = (fr: string, ar: string, en: string) => (language === "ar" ? ar : language === "en" ? en : fr);
  const isRtl = language === "ar";
  const { settings: appSettings } = useAppSettings();
  const lang = (language === "ar" || language === "en" ? language : "fr") as Lang;
  /** Texte de la personnalisation, ou texte d'origine quand il est vide / inchangé. */
  const customText = (value: I18nText | undefined, def: I18nText, fallback: string) => {
    const v = pickText(value, lang);
    return v && v !== pickText(def, lang) ? v : fallback;
  };
  const loginTitle = customText(appSettings.texts?.loginTitle, DEFAULT_APP_SETTINGS.texts.loginTitle, t("Welcome"));
  const loginSubtitle = customText(appSettings.texts?.loginSubtitle, DEFAULT_APP_SETTINGS.texts.loginSubtitle, t("Choose your account type to continue"));
  const studentHelp = customText(
    appSettings.texts?.loginHelpStudent,
    DEFAULT_APP_SETTINGS.texts.loginHelpStudent,
    tr(
      "Mot de passe oublié ? Demande à ton professeur de le réinitialiser.",
      "نسيت كلمة المرور؟ اطلب من أستاذك إعادة تعيينها.",
      "Forgot your password? Ask your teacher to reset it."
    )
  );

  // Messages d'erreur d'AuthContext (anglais / français) → texte clair dans la langue courante
  const friendlyLoginError = (msg: string | null): string => {
    const m = msg || "";
    if (/invalid (email|username) or password/i.test(m) || /invalid login credentials/i.test(m)) {
      return userType === "student"
        ? tr("Code Massar ou mot de passe incorrect.", "رمز مسار أو كلمة المرور غير صحيحة.", "Incorrect Massar code or password.")
        : tr("E-mail ou mot de passe incorrect.", "البريد الإلكتروني أو كلمة المرور غير صحيحة.", "Incorrect email or password.");
    }
    if (/suspendu|banned/i.test(m)) return tr("Compte suspendu : contactez l'administration.", "الحساب موقوف: يرجى الاتصال بالإدارة.", "Account suspended: please contact the administration.");
    if (/not confirmed/i.test(m)) return tr("E-mail non confirmé. Saisissez le code de vérification.", "البريد الإلكتروني غير مؤكد. أدخل رمز التحقق.", "Email not confirmed. Please enter the verification code.");
    if (!m || /login failed/i.test(m)) return tr("Connexion impossible. Vérifiez votre connexion Internet et réessayez.", "تعذر تسجيل الدخول. تحقق من اتصالك بالإنترنت وأعد المحاولة.", "Unable to sign in. Check your internet connection and try again.");
    return m;
  };

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!otpCode || otpCode.trim().length < 6) {
      toast.error(tr("Saisissez le code ou le lien de confirmation", "أدخل رمز أو رابط التأكيد", "Please enter the confirmation code or link"));
      return;
    }

    setLoading(true);
    try {
      await verifyOtp(email, otpCode.trim());
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resending || !email) return;
    setResending(true);
    try {
      const success = await resendOtp(email);
      if (success) {
        setResendCooldown(30);
      }
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFormError(null);

    try {
      if (isResetMode) {
        await resetPassword(email);
        setIsResetMode(false);
        setEmail("");
      } else if (isLogin) {
        const { result, message } = await captureToastError(() =>
          userType === "student" ? loginStudent(username, password) : login(email, password, "professor")
        );
        if (!result) setFormError(friendlyLoginError(message));
      } else {
        const assignedRole: UserRole = userType === "professor" ? "professor" : role;
        const success = await register(email, password, name, assignedRole);
        if (success) {
          // Switch to OTP verification mode
          setIsOtpMode(true);
          setResendCooldown(30);
          setPassword("");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const switchToResetMode = () => {
    setIsResetMode(true);
    setPassword("");
  };

  const switchBackToLogin = () => {
    setIsResetMode(false);
    setIsOtpMode(false);
    setOtpCode("");
  };

  const getTitle = () => {
    if (isOtpMode) return t("Verify Your Email");
    if (isResetMode) return t("Reset Password");
    return isLogin ? t("Welcome Back") : t("Create Account");
  };

  const getDescription = () => {
    if (isOtpMode) return t("Enter the 6-digit confirmation code sent to your email");
    if (isResetMode) return t("Enter your email to receive a password reset link");
    return isLogin 
      ? t("Sign in to your account to continue") 
      : t("Create a new account to get started");
  };

  const getButtonText = () => {
    if (loading) return isResetMode ? t("Sending...") : isLogin ? t("Signing In...") : t("Creating Account...");
    if (isResetMode) return t("Send Reset Link");
    return isLogin ? t("Sign In") : t("Create Account");
  };

  // If no user type selected, show selection
  if (!userType && !isResetMode && !isOtpMode) {
    // L'élève est le cas le plus fréquent : bouton principal, sauf si le dernier choix était « Professeur »
    const professorFirst = lastUserType === "professor";
    const roleOption = (
      key: "student" | "professor",
      Icon: typeof GraduationCap,
      label: string,
      hint: string
    ) => (
      <button
        key={key}
        type="button"
        onClick={() => {
          setUserType(key);
          setRole(key);
        }}
        className="group flex w-full items-center gap-3.5 rounded-lg border bg-card px-4 py-3.5 text-start shadow-sm transition-colors hover:border-foreground/20 hover:bg-muted/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground group-hover:text-foreground">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-foreground">{label}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
        <ChevronRight className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5", isRtl && "rotate-180 group-hover:-translate-x-0.5")} />
      </button>
    );
    const studentBtn = roleOption(
      "student",
      GraduationCap,
      t("Student"),
      tr("Identifiant fourni par ton professeur", "المعرّف الذي قدّمه لك أستاذك", "Username given by your teacher")
    );
    const professorBtn = roleOption(
      "professor",
      Presentation,
      t("Professor"),
      tr("Direction aussi : e-mail et mot de passe", "والإدارة أيضا: البريد الإلكتروني وكلمة المرور", "School management too: email and password")
    );
    return (
      <div className="w-full">
        <BrandHeader language={language} />
        <div className="mt-10 space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{loginTitle}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{loginSubtitle}</p>
        </div>
        <div className="mt-6 flex flex-col gap-2.5">
          {professorFirst ? [professorBtn, studentBtn] : [studentBtn, professorBtn]}
        </div>
        <OtherSchoolLink language={language} />
        <LoginHelpContact language={language} />
      </div>
    );
  }

  return (
    <div className="w-full">
        <div>
          <div className="flex items-center justify-between gap-3">
            <BrandHeader language={language} />
            {(isResetMode || isOtpMode || userType) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (isOtpMode) {
                    setIsOtpMode(false);
                    setOtpCode("");
                  } else if (isResetMode) {
                    switchBackToLogin();
                  } else {
                    setUserType(null);
                    setEmail("");
                    setUsername("");
                    setPassword("");
                  }
                }}
                className="h-8 gap-1.5 px-2 text-muted-foreground"
                aria-label={tr("Retour", "رجوع", "Back")}
                title={tr("Retour", "رجوع", "Back")}
              >
                <ArrowLeft className={cn("h-4 w-4", isRtl && "rotate-180")} />
                <span className="text-[13px]">{tr("Retour", "رجوع", "Back")}</span>
              </Button>
            )}
          </div>
          <div className="mb-6 mt-10 space-y-1.5">
            {!isOtpMode && userType && (
              <p className="eyebrow">{userType === "student" ? t("Student") : t("Professor")}</p>
            )}
            <h1 className="text-xl font-semibold tracking-tight text-foreground">{getTitle()}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{getDescription()}</p>
          </div>
        </div>
        <div>
          {isOtpMode ? (
            <div className="space-y-5">
              <div className="flex flex-col items-center justify-center text-center space-y-2">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-1">
                  <MailCheck className="h-6 w-6" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("Un email de confirmation a été envoyé à :")}
                </p>
                <div className="font-semibold text-sm bg-muted px-3 py-1 rounded-full text-foreground max-w-full truncate">
                  {email}
                </div>
              </div>

              <div className="p-3 bg-muted/40 rounded-lg text-xs text-muted-foreground space-y-1 border">
                <p className="font-medium text-foreground">{t("Deux façons de confirmer :")}</p>
                <p>{t("1. Cliquez sur le lien Confirm your mail dans votre email.")}</p>
                <p>{t("2. Ou entrez votre code / collez le lien ci-dessous :")}</p>
              </div>

              <form onSubmit={handleVerifyOtp} className="space-y-4">
                {!pasteLinkMode ? (
                  <div className="flex flex-col items-center space-y-2">
                    <Label htmlFor="otp-input" className="text-sm font-medium">
                      {t("Code à 6 chiffres")}
                    </Label>
                    <div className="flex justify-center py-2">
                      <InputOTP
                        id="otp-input"
                        maxLength={6}
                        value={otpCode}
                        onChange={(value) => setOtpCode(value)}
                        disabled={loading}
                      >
                        <InputOTPGroup>
                          <InputOTPSlot index={0} />
                          <InputOTPSlot index={1} />
                          <InputOTPSlot index={2} />
                        </InputOTPGroup>
                        <InputOTPSeparator />
                        <InputOTPGroup>
                          <InputOTPSlot index={3} />
                          <InputOTPSlot index={4} />
                          <InputOTPSlot index={5} />
                        </InputOTPGroup>
                      </InputOTP>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="link-input" className="text-sm font-medium">
                      {t("Lien ou token de confirmation")}
                    </Label>
                    <Input
                      id="link-input"
                      placeholder={t("Collez le lien ou token reçu par email...")}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      disabled={loading}
                    />
                  </div>
                )}

                <div className="text-center">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => {
                      setPasteLinkMode(!pasteLinkMode);
                      setOtpCode("");
                    }}
                    className="text-xs text-muted-foreground hover:text-primary p-0 h-auto"
                  >
                    {pasteLinkMode
                      ? t("← Revenir au code à 6 chiffres")
                      : t("Votre email contient un lien ? Cliquez ici pour le coller")}
                  </Button>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={loading || otpCode.trim().length < 6}
                >
                  {loading ? t("Vérification en cours...") : t("Confirmer")}
                </Button>

                <div className="flex flex-col items-center gap-2 pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || resending}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", resending && "animate-spin")} />
                    {resendCooldown > 0
                      ? tr(`Renvoyer le mail dans ${resendCooldown} s`, `إعادة الإرسال بعد ${resendCooldown} ث`, `Resend email in ${resendCooldown}s`)
                      : t("Vous n'avez rien reçu ? Renvoyer")}
                  </Button>

                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={switchBackToLogin}
                    className="text-xs"
                  >
                    {t("Retour à la connexion")}
                  </Button>
                </div>
              </form>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {userType === "student" && isLogin ? (
                <div className="space-y-2">
                  <Label htmlFor="username">{t("Code Massar")}</Label>
                  <Input
                    id="username"
                    name="username"
                    type="text"
                    inputMode="text"
                    autoComplete="username"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    dir="ltr"
                    placeholder={t("Enter your Code Massar")}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="email">{t("Email")}</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete={isResetMode ? "email" : "username"}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={t("Enter your email")}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={loading}
                  />
                </div>
              )}

              {!isResetMode && (
                <div className="space-y-2">
                  <Label htmlFor="password">
                    {tr("Mot de passe", "كلمة المرور", "Password")}
                    {userType === "student" && isLogin && (
                      <span className="font-normal text-muted-foreground">
                        {" "}{tr("(donné par ton professeur)", "(يمنحها لك أستاذك)", "(given by your teacher)")}
                      </span>
                    )}
                  </Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete={isLogin ? "current-password" : "new-password"}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder={t("Enter your password")}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      disabled={loading}
                      className="pr-10 rtl:pr-3 rtl:pl-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full min-w-[40px] px-3 hover:bg-transparent rtl:right-auto rtl:left-0"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? t("Hide password") : t("Show password")}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              )}

              {!isLogin && !isResetMode && userType === "professor" && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="name">{t("Full Name")}</Label>
                    <Input
                      id="name"
                      type="text"
                      placeholder={t("Enter your full name")}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      disabled={loading}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="role">{t("Role")}</Label>
                    <div className="flex items-center gap-2 px-3 py-2 border rounded-md bg-muted/60 text-sm font-medium text-primary">
                      <GraduationCap className="h-4 w-4 text-muted-foreground" />
                      <span>{t("Professor")}</span>
                    </div>
                  </div>
                </>
              )}

              {formError && (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {formError}
                </p>
              )}

              <Button type="submit" className="h-10 w-full" disabled={loading}>
                {getButtonText()}
              </Button>

              {userType === "student" && isLogin && !isResetMode && (
                <p className="flex items-start gap-2 rounded-lg border border-dashed bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                  <KeyRound className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="whitespace-pre-line">{studentHelp}</span>
                </p>
              )}

              {!isResetMode && (
                <div className="space-y-4">
                  {userType === "professor" && (
                    <div className="flex items-center justify-between text-xs">
                      <Button
                        type="button"
                        variant="link"
                        onClick={switchToResetMode}
                        className="p-0 h-auto text-xs text-muted-foreground hover:text-primary"
                      >
                        {t("Forgot your password?")}
                      </Button>

                    </div>
                  )}

                  {userType === "professor" && (
                    <p className="rounded-lg border border-dashed bg-muted/40 px-3 py-2 text-center text-xs text-muted-foreground">
                      {language === "ar"
                        ? "حسابات الأساتذة تُنشأ من طرف الإدارة. للحصول على حساب، يرجى الاتصال بالإدارة."
                        : language === "en"
                        ? "Teacher accounts are created by the administration. Please contact us to get one."
                        : "Les comptes professeurs sont créés par l'administration. Contactez-nous pour obtenir un compte."}
                    </p>
                  )}
                </div>
              )}
            </form>
          )}
        </div>
      <LoginHelpContact language={language} />
    </div>
  );
};

export default AuthForm;
