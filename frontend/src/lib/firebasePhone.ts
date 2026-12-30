/**
 * Firebase Phone Auth (Web) yardımcısı.
 *
 * `firebase/app` ve `firebase/auth` modülleri dinamik `import()` ile YALNIZCA
 * kullanıcı Firebase SMS akışını başlattığında yüklenir — ana paket boyutunu
 * artırmaz.
 */
import type { FirebaseWebConfig } from "@/api/users";
import type { ConfirmationResult, RecaptchaVerifier } from "firebase/auth";

let activeRecaptcha: RecaptchaVerifier | null = null;

/**
 * Kullanıcı numarayı yazarken yalnızca Firebase JS modüllerini önceden indirir
 * (RecaptchaVerifier'ı mount sırasında OLUŞTURMAZ — React StrictMode çift
 * mount'unda token geçersizleşip `auth/invalid-app-credential` verebiliyor).
 */
export async function prewarmFirebasePhone(
  config: FirebaseWebConfig
): Promise<void> {
  try {
    await getFirebaseAuthInstance(config);
  } catch {
    // Ön-yükleme hatası kritik değil; gönderim anında yeniden denenir.
  }
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";

  switch (code) {
    case "auth/invalid-phone-number":
      return "Geçerli bir cep numarası gir (ör. 0532 123 45 67).";
    case "auth/too-many-requests":
      return "Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar dene.";
    case "auth/quota-exceeded":
      return "Günlük SMS kotası aşıldı. Lütfen daha sonra tekrar dene.";
    case "auth/captcha-check-failed":
      return "reCAPTCHA doğrulaması başarısız oldu (yetkili domain listesini kontrol et).";
    case "auth/unauthorized-domain":
      return "Bu domain Firebase Authorized domains listesinde tanımlı değil.";
    case "auth/billing-not-enabled":
      return "Firebase Blaze faturalandırması bu proje için henüz aktif değil.";
    case "auth/invalid-app-credential":
      return "Firebase reCAPTCHA / uygulama doğrulaması reddedildi. Sayfayı yenileyip tekrar dene.";
    case "auth/invalid-verification-code":
      return "Doğrulama kodu hatalı. Lütfen kontrol edip tekrar gir.";
    case "auth/code-expired":
      return "Kodun süresi doldu. Yeni kod iste.";
    case "auth/operation-not-allowed":
      return "SMS doğrulaması Firebase konsolunda henüz etkinleştirilmemiş.";
    case "auth/network-request-failed":
      return "Firebase sunucusuna bağlanılamadı. İnternet bağlantını kontrol et.";
    default:
      if (code) {
        return `SMS doğrulama hatası (${code}).`;
      }
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return "SMS doğrulaması sırasında bir hata oluştu.";
  }
}

async function getFirebaseAuthInstance(config: FirebaseWebConfig) {
  const [{ getApps, initializeApp }, { getAuth }] = await Promise.all([
    import("firebase/app"),
    import("firebase/auth"),
  ]);

  const appName = `etudya-phone-${config.project_id}`;
  const existing = getApps().find((a) => a.name === appName);
  const app =
    existing ??
    initializeApp(
      {
        apiKey: config.api_key,
        authDomain: config.auth_domain,
        projectId: config.project_id,
        ...(config.app_id ? { appId: config.app_id } : {}),
      },
      appName
    );
  const auth = getAuth(app);
  auth.languageCode = "tr";
  return auth;
}

export function clearFirebaseRecaptcha() {
  if (activeRecaptcha) {
    try {
      activeRecaptcha.clear();
    } catch {
      // ignore cleanup error
    }
    activeRecaptcha = null;
  }
}

export async function sendFirebaseSmsOtp(
  config: FirebaseWebConfig,
  phoneE164: string,
  containerEl: HTMLElement
): Promise<ConfirmationResult> {
  try {
    const [auth, { RecaptchaVerifier, signInWithPhoneNumber }] =
      await Promise.all([
        getFirebaseAuthInstance(config),
        import("firebase/auth"),
      ]);

    clearFirebaseRecaptcha();
    containerEl.innerHTML = "";
    const mountNode = document.createElement("div");
    containerEl.appendChild(mountNode);

    const verifier = new RecaptchaVerifier(auth, mountNode, {
      size: "invisible",
    });
    activeRecaptcha = verifier;
    await verifier.render();

    const result = await signInWithPhoneNumber(auth, phoneE164, verifier);
    clearFirebaseRecaptcha();
    return result;
  } catch (err) {
    console.error("[Firebase Phone Auth] SMS send failed:", err);
    clearFirebaseRecaptcha();
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function confirmFirebaseSmsOtp(
  config: FirebaseWebConfig,
  confirmationResult: ConfirmationResult,
  code: string
): Promise<string> {
  try {
    const cred = await confirmationResult.confirm(code.trim());
    const idToken = await cred.user.getIdToken(true);
    // Geçici Firebase istemci oturumunu temizle (asıl oturum Etudya JWT'sidir).
    try {
      const [auth, { signOut }] = await Promise.all([
        getFirebaseAuthInstance(config),
        import("firebase/auth"),
      ]);
      await signOut(auth);
    } catch {
      // ignore signOut failure
    }
    return idToken;
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}
