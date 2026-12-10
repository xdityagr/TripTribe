// The parts of the Firebase SDK that sign-in uses. app/auth.js imports this module with
// import(), so Firebase lives in its own chunk and never enters the first load; the named
// imports let the bundler drop the rest of the SDK.
export { initializeApp, getApps, getApp } from "firebase/app";
export {
  initializeAuth,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from "firebase/auth";
