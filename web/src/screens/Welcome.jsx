import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { firstName } from "../app/format.js";
import { IconButton } from "../kit/Button";
import { Pressable } from "../kit/Pressable";
import { TTIcon } from "../kit/icons";
import { springs } from "../kit/motion.js";
import { afterSignIn, isGuest, setGuest, takePendingSignIn } from "../app/firstrun.js";
import {
  authConfig, authFix, authMessage, cleanEmail, finishEmailLink, finishRedirect, googleSignIn, phoneE164, phoneLabel,
  sendEmailLink, sendPhoneCode, storedEmail, validEmail, warmUp,
} from "../app/auth.js";
import { SLIDES, returnRoute, signedInNote, waitLeft } from "./welcome/logic.js";
import { Caption, Credit, Dots, Photos, useSlides } from "./welcome/Slides";
import { GoogleG, MailIcon, Mark, PhoneIcon, Spinner } from "./welcome/icons";
import { CodePanel, EmailPanel, FinishingPanel, PhonePanel, SentPanel } from "./welcome/Panels";

const ease = [0.32, 0.72, 0, 1];
const navStack = () => {
  try {
    return JSON.parse(sessionStorage.getItem("tt.navstack")) || [];
  } catch {
    return [];
  }
};

// First open: real city photos drifting full screen, a serif line, and the ways in.
// Also the sign-in screen when opened on purpose (Profile's "Create your account", a post).
export default function Welcome() {
  const { data, reload, go, back, notify } = useApp();
  const cfg = useMemo(() => authConfig(data), [data]);
  const reduce = useReducedMotion();
  const [job] = useState(takePendingSignIn);
  const [onPurpose] = useState(() => !!(data.home || data.account || isGuest()));
  const [stage, setStage] = useState(() => (!job ? "intro" : job.kind === "email" && !storedEmail() ? "confirm" : "finishing"));
  const [email, setEmail] = useState(() => storedEmail() || "");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [sentAt, setSentAt] = useState(null);
  const [now, setNow] = useState(Date.now);
  const from = useRef("home");
  const confirmation = useRef(null);
  const captcha = useRef(null);
  const show = useSlides(stage === "finishing");
  const city = SLIDES[show.k].city;

  // Start fetching Firebase while the person reads; remember where they came from.
  useEffect(() => {
    warmUp().catch(() => {});
    from.current = returnRoute(navStack().slice(0, -1));
    if (data.account && !job) go(afterSignIn(data));
  }, []);

  // Count down to "Resend" once a second while a link or code is out.
  useEffect(() => {
    if (!sentAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sentAt]);
  const wait = waitLeft(sentAt, now);

  // Signed in: on to onboarding, or straight back in for a returning traveller.
  const landed = async (res) => {
    if (!res) return;
    setStage("finishing");
    const d = await reload();
    const next = afterSignIn(d);
    const first = d.name && d.name !== "Traveller" ? firstName(d.name) : "";
    go(next === "onboarding" ? "onboarding" : onPurpose ? from.current : "home");
    const note = signedInNote({ first, merged: res.merged && !!data.trips?.length, returning: next === "home" });
    if (note) notify(note);
  };

  // Run one sign-in step; errors land inline on the sheet, or as a toast on the photo.
  const attempt = async (kind, run, { onFail = stage, inline = stage !== "intro" } = {}) => {
    setBusy(kind);
    setError("");
    try {
      const res = await run();
      if (res === undefined) return setBusy(""); // a step that doesn't sign in by itself
      if (!res) {
        setBusy("");
        return setStage(onFail === "finishing" ? "intro" : onFail);
      }
      await landed(res);
    } catch (e) {
      const msg = authMessage(e);
      const fix = authFix(e); // e.g. sign-in only works at localhost, not 127.0.0.1
      setBusy("");
      setStage(onFail);
      if (!msg) return;
      if (inline) setError(fix ? { text: msg, fix } : msg);
      else notify(msg, fix && { label: fix.label, onPress: () => location.assign(fix.href) });
    }
  };

  // A sign-in that came with the page: an email link, or the way back from Google.
  useEffect(() => {
    if (!job || stage !== "finishing") return;
    if (job.kind === "redirect") attempt("finish", () => finishRedirect(cfg), { onFail: "intro", inline: false });
    else attempt("finish", () => finishEmailLink(cfg, job.href, email), { onFail: "email", inline: true });
  }, []);

  // Opened the link in another tab of this browser? Coming back here picks that up.
  useEffect(() => {
    if (stage !== "sent") return;
    const onBack = async () => {
      if (document.hidden) return;
      const d = await reload().catch(() => null);
      if (d?.account) landed({ account: d.account, merged: false });
    };
    document.addEventListener("visibilitychange", onBack);
    return () => document.removeEventListener("visibilitychange", onBack);
  }, [stage]);

  const google = () => attempt("google", () => googleSignIn(cfg), { onFail: "intro", inline: false });
  const sendLink = () =>
    attempt("send", async () => {
      await sendEmailLink(cfg, email);
      setEmail(cleanEmail(email));
      setSentAt(Date.now());
      setNow(Date.now());
      setStage("sent");
    });
  const confirmLink = () => attempt("finish", () => finishEmailLink(cfg, job.href, email), { onFail: "confirm", inline: true });
  const sendCode = () =>
    attempt("send", async () => {
      confirmation.current = await sendPhoneCode(cfg, phoneE164(phone), captcha.current);
      setCode("");
      setSentAt(Date.now());
      setNow(Date.now());
      setStage("code");
    });
  const verify = () => attempt("verify", () => confirmation.current.confirm(code), { onFail: "code" });

  const lookAround = () => {
    setGuest(true);
    go("onboarding");
  };
  const toIntro = () => {
    setError("");
    setBusy("");
    setStage("intro");
  };

  const sheet = stage !== "intro";
  // Editing the answer clears the last complaint about it.
  const edit = (set) => (v) => { set(v); setError(""); };
  const panel = {
    email: <EmailPanel email={email} setEmail={edit(setEmail)} error={error} busy={busy} valid={validEmail(email)} onSubmit={sendLink} />,
    confirm: <EmailPanel confirm email={email} setEmail={edit(setEmail)} error={error} busy={busy} valid={validEmail(email)} onSubmit={confirmLink} />,
    sent: <SentPanel email={email} city={city} wait={wait} busy={busy} error={error} onResend={sendLink}
      onChange={() => { setError(""); setStage("email"); }} />,
    finishing: <FinishingPanel />,
    phone: <PhonePanel phone={phone} setPhone={edit(setPhone)} valid={!!phoneE164(phone)} busy={busy} error={error} onSubmit={sendCode} anchorRef={captcha} />,
    code: <CodePanel to={phoneLabel(phoneE164(phone))} code={code} setCode={edit(setCode)} busy={busy} error={error} wait={wait}
      onSubmit={verify} onResend={sendCode} onChange={() => { setError(""); setStage("phone"); }} />,
  }[stage];
  const fade = reduce ? { opacity: 0 } : { opacity: 0, y: 18 };

  return (
    <div className={"tt-welcome" + (sheet ? " is-sheet" : "")} aria-busy={show.ready ? undefined : "true"}>
      <Photos show={show} />

      <div className="tt-welcome-top">
        {sheet && stage !== "finishing" ? (
          <IconButton icon="chevl" label="Back" variant="glass-photo" onClick={toIntro} />
        ) : (
          <span className="tt-welcome-brand">
            <Mark size={32} />
            <span>TripTribe</span>
          </span>
        )}
        <Dots k={show.k} />
      </div>

      <div className="tt-welcome-foot">
        <AnimatePresence mode="popLayout" initial={false}>
          {!sheet ? (
            <m.div key="intro" className="tt-welcome-intro" initial={fade} animate={{ opacity: 1, y: 0 }} exit={fade}
              transition={{ duration: 0.4, ease }}>
              <Caption k={show.k} />
              <h1 className="tt-welcome-title">
                {onPurpose ? (
                  <>Bring your <em>tribe.</em></>
                ) : (
                  <>India is better <em>with your tribe.</em></>
                )}
              </h1>
              <p className="tt-welcome-sub">
                {onPurpose
                  ? "Sign in to keep your trips on every device, add friends by @username and share to the Tribe."
                  : "Plan a trip in minutes, run each day on the road, split money fairly and keep the stories."}
              </p>
              <div className="tt-welcome-ways">
                {cfg.providers.includes("google") && (
                  <Pressable className="tt-welcome-btn is-google" onClick={google} disabled={!!busy}>
                    {busy === "google" ? <Spinner size={20} /> : <GoogleG size={20} />}
                    <span>{busy === "google" ? "Opening Google…" : "Continue with Google"}</span>
                  </Pressable>
                )}
                {cfg.providers.includes("email") && (
                  <Pressable className="tt-welcome-btn is-glass" onClick={() => setStage("email")} disabled={!!busy}>
                    <MailIcon size={21} />
                    <span>Continue with email</span>
                  </Pressable>
                )}
                {cfg.phone && (
                  <Pressable className="tt-welcome-btn is-glass" onClick={() => setStage("phone")} disabled={!!busy}>
                    <PhoneIcon size={21} />
                    <span>Continue with phone</span>
                  </Pressable>
                )}
              </div>
              {onPurpose ? (
                <Pressable className="tt-welcome-quiet" onClick={() => back("home")}>
                  Not now
                </Pressable>
              ) : (
                <Pressable className="tt-welcome-quiet" onClick={lookAround}>
                  <span>Look around first</span>
                  <TTIcon name="arrow" size={17} />
                </Pressable>
              )}
              <Credit k={show.k} />
            </m.div>
          ) : (
            <m.section key="sheet" className="tt-welcome-sheet" initial={reduce ? { opacity: 0 } : { y: "105%" }}
              animate={reduce ? { opacity: 1 } : { y: 0 }} exit={reduce ? { opacity: 0 } : { y: "105%" }} transition={springs.sheet}>
              <AnimatePresence mode="popLayout" initial={false}>
                <m.div key={stage} className="tt-welcome-slot" initial={{ opacity: 0, x: reduce ? 0 : 28 }}
                  animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduce ? 0 : -28 }} transition={{ duration: 0.32, ease }}>
                  {panel}
                </m.div>
              </AnimatePresence>
            </m.section>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
