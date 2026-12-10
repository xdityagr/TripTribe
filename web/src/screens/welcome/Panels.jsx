import React, { useEffect, useRef } from "react";
import { m } from "motion/react";
import { Button } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { cityPhoto } from "../../app/photos.js";
import { Stamp, Postmark } from "../home/Stamp";
import { MailIcon, PhoneIcon, Spinner } from "./icons";
import { mmss } from "./logic.js";

// The question at the top of each sheet: "What's your **email?**"
function Ask({ kicker, light, bold, sub, id }) {
  const ref = useRef(null);
  useEffect(() => {
    // Move focus to the new step for screen readers, unless a field takes it.
    if (!ref.current?.closest("section")?.querySelector("input")) ref.current?.focus();
  }, []);
  return (
    <header className="tt-welcome-ask">
      {kicker && <p className="tt-welcome-kicker">{kicker}</p>}
      <h2 id={id} ref={ref} tabIndex={-1} className="tt-welcome-q">
        {light} <b>{bold}</b>
      </h2>
      {sub && <p className="tt-welcome-qs">{sub}</p>}
    </header>
  );
}

// An error is a sentence, or { text, fix: { label, href } } when there is somewhere better to go.
function Problem({ text: error }) {
  if (!error) return null;
  const { text, fix } = typeof error === "string" ? { text: error } : error;
  return (
    <m.p className="tt-welcome-err" role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
      <TTIcon name="info" size={17} />
      <span>
        {text}
        {fix && (
          <a className="tt-welcome-fix" href={fix.href}>
            {fix.label}
            <TTIcon name="arrow" size={16} />
          </a>
        )}
      </span>
    </m.p>
  );
}

export function EmailPanel({ email, setEmail, error, busy, valid, onSubmit, confirm }) {
  return (
    <form className="tt-welcome-panel" onSubmit={(e) => { e.preventDefault(); onSubmit(); }} noValidate aria-labelledby="tt-welcome-q-email">
      <Ask
        id="tt-welcome-q-email"
        kicker={confirm ? "One last step" : "Continue with email"}
        light={confirm ? "Confirm your" : "What's your"}
        bold={confirm ? "email." : "email?"}
        sub={confirm
          ? "This link was opened in a different browser. Type the email you used and we'll finish signing you in."
          : "We'll send you a link that signs you in. No password to remember."}
      />
      <label className={"tt-welcome-field" + (error ? " is-bad" : "")}>
        <MailIcon size={21} />
        <input
          className="tt-welcome-input"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint={confirm ? "done" : "send"}
          placeholder="you@example.com"
          aria-label="Email address"
          aria-invalid={!!error || undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoFocus
        />
      </label>
      <Problem text={error} />
      <Button variant="cta" type="submit" disabled={!valid || !!busy} className="tt-welcome-cta">
        {busy ? (confirm ? "Signing you in…" : "Sending…") : confirm ? "Sign me in" : "Send my sign-in link"}
      </Button>
    </form>
  );
}

// An airmail envelope, addressed to you, with the photo on screen as its stamp.
function Envelope({ email, city }) {
  const now = new Date();
  const month = now.toLocaleDateString("en-GB", { month: "short" }).toUpperCase();
  return (
    <m.div className="tt-welcome-env" initial={{ y: 26, rotate: -5, opacity: 0 }} animate={{ y: 0, rotate: -1.5, opacity: 1 }}
      transition={{ type: "spring", stiffness: 240, damping: 22 }} aria-hidden="true">
      <div className="tt-welcome-env-paper">
        <span className="tt-welcome-env-air">By air mail</span>
        <Stamp src={cityPhoto(city).small} label={city.toUpperCase()} value={5} className="tt-welcome-env-stamp" />
        <m.span className="tt-welcome-env-pm" initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.38, type: "spring", stiffness: 560, damping: 20 }}>
          <Postmark month={month} year={now.getFullYear()} />
        </m.span>
        <div className="tt-welcome-env-to">
          <span>To</span>
          <b>{email}</b>
          <i />
          <i />
        </div>
      </div>
    </m.div>
  );
}

export function SentPanel({ email, city, wait, busy, error, onResend, onChange }) {
  return (
    <div className="tt-welcome-panel" aria-labelledby="tt-welcome-q-sent">
      <Envelope email={email} city={city} />
      <Ask id="tt-welcome-q-sent" light="Check your" bold="inbox." />
      <p className="tt-welcome-qs is-tight" role="status">
        We sent a sign-in link to <b>{email}</b>. Open it on this phone and you're in.
      </p>
      <Problem text={error} />
      <div className="tt-welcome-row">
        <Button variant="secondary" onClick={onResend} disabled={wait > 0 || !!busy} className="tt-welcome-half">
          {busy ? "Sending…" : wait > 0 ? `Resend in ${mmss(wait)}` : "Resend link"}
        </Button>
        <Button variant="secondary" onClick={onChange} className="tt-welcome-half">
          Change email
        </Button>
      </div>
      <p className="tt-welcome-hint">No email after a minute? Look in Spam or Promotions.</p>
    </div>
  );
}

export function FinishingPanel({ text = "Signing you in…" }) {
  return (
    <div className="tt-welcome-panel is-finishing" role="status" aria-live="polite">
      <span className="tt-welcome-finish-mark">
        <Spinner size={64} />
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="m7 23 23-13-9 23-3-12-11 2Z" fill="currentColor" />
        </svg>
      </span>
      <b className="tt-welcome-finish-text">{text}</b>
      <span className="tt-welcome-hint">This takes a moment.</span>
    </div>
  );
}

export function PhonePanel({ phone, setPhone, valid, busy, error, onSubmit, anchorRef }) {
  return (
    <form className="tt-welcome-panel" onSubmit={(e) => { e.preventDefault(); onSubmit(); }} noValidate aria-labelledby="tt-welcome-q-phone">
      <Ask id="tt-welcome-q-phone" kicker="Continue with phone" light="Your mobile" bold="number?"
        sub="We'll text you a six-digit code. Standard SMS rates may apply." />
      <label className={"tt-welcome-field" + (error ? " is-bad" : "")}>
        <PhoneIcon size={21} />
        <span className="tt-welcome-prefix">+91</span>
        <input
          className="tt-welcome-input"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          enterKeyHint="send"
          placeholder="98765 43210"
          aria-label="Mobile number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          autoFocus
        />
      </label>
      <Problem text={error} />
      <Button variant="cta" type="submit" disabled={!valid || !!busy} className="tt-welcome-cta">
        {busy ? "Sending…" : "Text me a code"}
      </Button>
      <div ref={anchorRef} className="tt-welcome-captcha" />
    </form>
  );
}

export function CodePanel({ to, code, setCode, busy, error, wait, onSubmit, onResend, onChange }) {
  const digits = code.padEnd(6, " ").slice(0, 6).split("");
  return (
    <form className="tt-welcome-panel" onSubmit={(e) => { e.preventDefault(); onSubmit(); }} noValidate aria-labelledby="tt-welcome-q-code">
      <Ask id="tt-welcome-q-code" kicker={to} light="Enter the" bold="code." sub="We texted you six digits. They arrive in a few seconds." />
      <label className="tt-welcome-otp">
        <input
          className="tt-welcome-otp-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          aria-label="Six-digit code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          autoFocus
        />
        {digits.map((d, i) => (
          <span key={i} className={"tt-welcome-otp-box" + (i === code.length ? " is-at" : "") + (d.trim() ? " is-on" : "")} aria-hidden="true">
            {d.trim()}
          </span>
        ))}
      </label>
      <Problem text={error} />
      <Button variant="cta" type="submit" disabled={code.length !== 6 || !!busy} className="tt-welcome-cta">
        {busy ? "Checking…" : "Verify and continue"}
      </Button>
      <div className="tt-welcome-row is-quiet">
        <Pressable className="tt-welcome-link" onClick={onResend} disabled={wait > 0 || !!busy}>
          {wait > 0 ? `New code in ${mmss(wait)}` : "Send a new code"}
        </Pressable>
        <Pressable className="tt-welcome-link" onClick={onChange}>
          Change number
        </Pressable>
      </div>
    </form>
  );
}
