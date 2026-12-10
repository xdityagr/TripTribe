import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { api } from "../../app/api.js";
import { Avatar } from "../../app/common.jsx";
import { cityPhoto, photoCredits } from "../../app/photos.js";
import { shrinkImage, uploadImage } from "../../app/images.js";
import { BackButton } from "../../app/common.jsx";
import { PhotoMelt } from "../../kit/PhotoMelt";
import { Pressable } from "../../kit/Pressable";
import { Button } from "../../kit/Button";
import { Chip } from "../../kit/Chip";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { cityCode } from "../trips/ticket.js";
import { Glyph } from "../people/Glyph";
import { useDebounced } from "../people/hooks.js";
import { normalizeUsername, usernameIdeas, usernameProblem } from "../people/username.js";
import {
  BIO_MAX, LANGUAGES, LANGUAGES_MAX, bioLeft, coverCity, profileChanges, profileDraft, toggleLanguage,
} from "./account.js";
import { HomeSheet, NameSheet, PrivacyFields } from "./Settings";
import { CreateAccountCard } from "./Join";

const ease = [0.32, 0.72, 0, 1];

// Live username check: "same" | "bad" | "checking" | "available" | "taken" | "error", with a message.
function useUsernameCheck(username, current) {
  const [st, setSt] = useState({ state: "same" });
  const settled = useDebounced(username, 380);
  useEffect(() => {
    if (username === current) return setSt({ state: "same" });
    const problem = usernameProblem(username);
    setSt(problem ? { state: "bad", message: problem } : { state: "checking" });
  }, [username, current]);
  useEffect(() => {
    if (settled !== username || settled === current || usernameProblem(settled)) return;
    let live = true;
    api(`username?u=${encodeURIComponent(settled)}`)
      .then((r) => live && setSt(r?.available ? { state: "available" }
        : { state: "taken", message: r?.reason || "Someone already has that one.", ideas: Array.isArray(r?.suggestions) ? r.suggestions : null }))
      .catch(() => live && setSt({ state: "error", message: "Couldn't check just now. We'll check when you save." }));
    return () => {
      live = false;
    };
  }, [settled, username, current]);
  return st;
}

// Edit profile (profile/edit): photo, cover, name, @username, bio, home, languages and privacy.
// Changes collect in a draft; a glass bar offers Save once something changed.
export function EditProfile() {
  const { data } = useApp();
  return data.account ? <AccountEdit /> : <GuestEdit />;
}

function AccountEdit() {
  const { data, reload, back, notify } = useApp();
  const account = data.account;
  const base = useMemo(() => profileDraft(data), [data]);
  const [draft, setDraft] = useState(base);
  const [sheet, setSheet] = useState(null);
  const [saving, setSaving] = useState(false);
  const check = useUsernameCheck(draft.username, base.username);
  const changes = profileChanges(base, draft);
  const dirty = Object.keys(changes).length > 0;
  const nameOk = draft.name.trim().length > 0;
  const handleOk = ["same", "available", "error"].includes(check.state);
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const cover = draft.cover || coverCity(account, data);
  const photo = cityPhoto(cover);
  const reduce = useReducedMotion();

  const save = async () => {
    setSaving(true);
    try {
      await api("profile", changes);
      const fresh = await reload();
      setDraft(profileDraft(fresh));
      notify("Profile saved");
      back("profile");
    } catch (e) {
      notify(e.message);
    } finally {
      setSaving(false);
    }
  };

  // The server's suggestions when it sends them (it knows which are free), else our own.
  const ideas = check.state !== "taken" ? [] : check.ideas?.length ? check.ideas.slice(0, 4)
    : usernameIdeas(draft.name || data.name, draft.username);
  const left = bioLeft(draft.bio);
  const rise = (i) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: stagger(i), duration: 0.38, ease },
  });

  return (
    <section className="tt-profile is-edit">
      <PhotoMelt key={cover} src={photo.src} position={photo.position} height={270} className="tt-profile-cover is-edit">
        <header className="tt-profile-bar is-photo">
          <BackButton fallback="profile" onPhoto />
          <h1 className="tt-profile-title">
            Edit <b>profile</b>
          </h1>
          <span className="tt-profile-bar-gap" />
        </header>
        <AvatarEditor name={draft.name || data.name} avatar={account.avatar} />
      </PhotoMelt>

      <m.section className="tt-profile-edit-sec" aria-labelledby="tt-pe-cover" {...rise(0)}>
        <div className="tt-profile-sec">
          <h2 id="tt-pe-cover" className="tt-profile-h">Cover photo</h2>
          <p>The city that says the most about you</p>
        </div>
        <CoverRail value={cover} onPick={(c) => set({ cover: c })} />
      </m.section>

      <m.section className="tt-profile-edit-sec" aria-labelledby="tt-pe-about" {...rise(1)}>
        <h2 id="tt-pe-about" className="tt-profile-h tt-profile-edit-h">About you</h2>

        <label className="tt-profile-edit-label" htmlFor="tt-pe-name">Name</label>
        <div className={"tt-profile-field" + (nameOk ? "" : " is-bad")}>
          <input id="tt-pe-name" className="tt-profile-input" value={draft.name} maxLength={40} autoComplete="name"
            onChange={(e) => set({ name: e.target.value })} placeholder="Your name" />
        </div>
        {!nameOk && <p className="tt-profile-edit-hint is-bad">Add the name your friends know you by.</p>}

        <label className="tt-profile-edit-label" htmlFor="tt-pe-user">Username</label>
        <div className={"tt-profile-field is-handle is-" + check.state}>
          <span className="tt-profile-at" aria-hidden="true">@</span>
          <input id="tt-pe-user" className="tt-profile-input" value={draft.username} maxLength={24} autoCapitalize="none"
            autoComplete="username" spellCheck={false} aria-describedby="tt-pe-user-hint" aria-invalid={check.state === "bad" || check.state === "taken"}
            onChange={(e) => set({ username: normalizeUsername(e.target.value) })} />
          <HandleMark state={check.state} />
        </div>
        <p id="tt-pe-user-hint" className={"tt-profile-edit-hint is-" + check.state} aria-live="polite">
          {check.state === "same" && "Friends find you and add you to trips with this."}
          {check.state === "checking" && "Checking…"}
          {check.state === "available" && `@${draft.username} is free. Save to make it yours.`}
          {["bad", "taken", "error"].includes(check.state) && check.message}
        </p>
        {ideas.length > 0 && (
          <div className="tt-profile-ideas" role="group" aria-label="Free usernames">
            {ideas.map((u) => (
              <Pressable key={u} className="tt-chip tt-profile-idea" onClick={() => set({ username: u })}>
                @{u}
              </Pressable>
            ))}
          </div>
        )}

        <label className="tt-profile-edit-label" htmlFor="tt-pe-bio">Bio</label>
        <div className={"tt-profile-bio" + (left < 15 ? " is-near" : "")}>
          <textarea id="tt-pe-bio" className="tt-profile-textarea" rows={3} value={draft.bio}
            placeholder="Chai first, forts after. Always up for a food walk."
            onChange={(e) => set({ bio: bioLeft(e.target.value) < 0 ? [...e.target.value].slice(0, BIO_MAX).join("") : e.target.value })} />
          <span className="tt-profile-bio-left tt-num" aria-live="polite">{left}</span>
        </div>

        <span className="tt-profile-edit-label">Home city</span>
        <Pressable className="tt-profile-field is-row" onClick={() => setSheet("home")} aria-label={`Home city: ${data.home || "not set"}. Change`}>
          <TTIcon name="home" size={19} />
          <span className="tt-profile-field-val">{data.home || "Add your home city"}</span>
          {data.home && <code>{cityCode(data.home, data.home_cities)}</code>}
          <TTIcon name="chev" size={18} />
        </Pressable>
      </m.section>

      <m.section className="tt-profile-edit-sec" aria-labelledby="tt-pe-lang" {...rise(2)}>
        <div className="tt-profile-sec tt-profile-sec-row">
          <span>
            <h2 id="tt-pe-lang" className="tt-profile-h">Languages you speak</h2>
            <p>Handy for finding a travel buddy who speaks yours</p>
          </span>
          <span className="tt-profile-count tt-num">{draft.languages.length}/{LANGUAGES_MAX}</span>
        </div>
        <div className="tt-profile-langs" role="group" aria-label="Languages">
          {LANGUAGES.map((l) => (
            <Chip key={l} selected={draft.languages.includes(l)} icon={draft.languages.includes(l) ? "check" : undefined}
              onToggle={() => {
                if (!draft.languages.includes(l) && draft.languages.length >= LANGUAGES_MAX)
                  return notify(`Pick up to ${LANGUAGES_MAX}. Tap one to remove it first.`);
                set({ languages: toggleLanguage(draft.languages, l) });
              }}>
              {l}
            </Chip>
          ))}
        </div>
      </m.section>

      <m.section className="tt-profile-edit-sec" aria-labelledby="tt-pe-priv" {...rise(3)}>
        <div className="tt-profile-sec">
          <h2 id="tt-pe-priv" className="tt-profile-h">Privacy</h2>
          <p>Your trips stay private to the people on them</p>
        </div>
        <PrivacyFields value={draft.privacy} onChange={(privacy) => set({ privacy })} />
      </m.section>

      <AnimatePresence>
        {dirty && (
          <m.div className="tt-profile-savebar" role="region" aria-label="Unsaved changes"
            initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}>
            <span className="tt-profile-savebar-tx">
              <b>Unsaved changes</b>
              <small>{!nameOk ? "Your name can't be empty" : !handleOk ? "Fix your username first" : "Looking good"}</small>
            </span>
            <Pressable className="tt-profile-savebar-undo" onClick={() => setDraft(base)}>Discard</Pressable>
            <Button variant="primary" disabled={saving || !nameOk || !handleOk} onClick={save}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </m.div>
        )}
      </AnimatePresence>

      <HomeSheet open={sheet === "home"} onClose={() => setSheet(null)} data={data} busy={saving}
        onPick={async (home) => {
          try {
            await api("profile", { home });
            await reload();
            setSheet(null);
            notify(`Home city set to ${home}`);
          } catch (e) {
            notify(e.message);
          }
        }} />
    </section>
  );
}

function HandleMark({ state }) {
  if (state === "available") return <TTIcon name="check" size={20} className="tt-profile-handle-ok" label="Available" />;
  if (state === "taken" || state === "bad") return <TTIcon name="x" size={19} className="tt-profile-handle-bad" label="Not available" />;
  if (state === "checking") return <span className="tt-profile-spin" aria-hidden="true" />;
  return null;
}

// Every city with a photo, as a rail of tiles. The chosen one has a ring and a check.
function CoverRail({ value, onPick }) {
  const cities = photoCredits().map((c) => c.city);
  const rail = useRef(null);
  useEffect(() => {
    const el = rail.current?.querySelector(".is-on");
    el?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, []);
  return (
    <ul className="tt-profile-covers" role="list" ref={rail}>
      {cities.map((c, i) => {
        const p = cityPhoto(c);
        const on = c === value;
        return (
          <m.li key={c} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}
            transition={{ delay: stagger(i), duration: 0.3, ease }}>
            <Pressable className={"tt-profile-cover-opt" + (on ? " is-on" : "")} aria-pressed={on} onClick={() => onPick(c)}
              aria-label={`${c}${p.caption ? `, ${p.caption}` : ""} as your cover`}>
              <img src={p.small || p.src} alt="" loading="lazy" style={{ objectPosition: p.position }} />
              <b>{c}</b>
              {on && (
                <span className="tt-profile-cover-check" aria-hidden="true">
                  <TTIcon name="check" size={15} />
                </span>
              )}
            </Pressable>
          </m.li>
        );
      })}
    </ul>
  );
}

// The round photo over the cover: tap to pick a new one (shrunk on the phone, then uploaded),
// with a progress ring while it goes up, and Remove when there is one.
function AvatarEditor({ name, avatar }) {
  const { reload, notify } = useApp();
  const file = useRef(null);
  const [up, setUp] = useState(null);
  const [removing, setRemoving] = useState(false);
  const R = 63, C = 2 * Math.PI * R;

  const onFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    let preview = null;
    try {
      const blob = await shrinkImage(f, { max: 1024, quality: 0.86 });
      preview = URL.createObjectURL(blob);
      setUp({ preview, progress: 0.04 });
      await uploadImage("avatar", blob, (p) => setUp((u) => u && { ...u, progress: Math.max(0.04, p) }));
      setUp((u) => u && { ...u, progress: 1 });
      await reload();
      notify("Photo updated");
    } catch (err) {
      notify(err.status === 404 && (!err.message || err.message === "Not Found")
        ? "Photo upload needs the updated TripTribe server." : err.message || "That photo didn't upload. Try another one.");
    } finally {
      setUp(null);
      if (preview) setTimeout(() => URL.revokeObjectURL(preview), 2000);
    }
  };
  const remove = async () => {
    setRemoving(true);
    try {
      await api("avatar", { remove: true });
      await reload();
      notify("Photo removed");
    } catch (e) {
      notify(e.message);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="tt-profile-ava-edit">
      <Pressable className="tt-profile-ava-btn" onClick={() => file.current?.click()} disabled={!!up}
        aria-label={avatar ? "Change your photo" : "Add a photo"}>
        {up ? <img className="tt-mono tt-avatar" src={up.preview} alt="" /> : <Avatar name={name} src={avatar} size={120} />}
        {up && (
          <svg className="tt-profile-ava-ring" viewBox="0 0 132 132" aria-hidden="true">
            <circle cx="66" cy="66" r={R} />
            <circle cx="66" cy="66" r={R} className="is-on" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - up.progress) }} />
          </svg>
        )}
        <span className="tt-profile-ava-cam" aria-hidden="true">
          <TTIcon name="camera" size={18} />
        </span>
      </Pressable>
      <input ref={file} type="file" accept="image/*" hidden onChange={onFile} />
      <div className="tt-profile-ava-acts">
        <Pressable className="tt-profile-textbtn" onClick={() => file.current?.click()} disabled={!!up}>
          {up ? `Uploading ${Math.round(up.progress * 100)}%` : avatar ? "Change photo" : "Add a photo"}
        </Pressable>
        {avatar && !up && (
          <Pressable className="tt-profile-textbtn is-quiet" onClick={remove} disabled={removing}>
            <Glyph name="trash" size={16} />
            {removing ? "Removing…" : "Remove"}
          </Pressable>
        )}
      </div>
    </div>
  );
}

// Guests have no public profile yet: the name and home they can set, and the way to an account.
function GuestEdit() {
  const { data, reload, go, notify } = useApp();
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (body, msg) => {
    setBusy(true);
    try {
      await api("profile", body);
      await reload();
      setSheet(null);
      notify(msg);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="tt-profile">
      <header className="tt-profile-bar">
        <BackButton fallback="profile" />
        <h1 className="tt-profile-title">
          Edit <b>profile</b>
        </h1>
        <span className="tt-profile-bar-gap" />
      </header>
      <div className="tt-profile-edit-sec">
        <span className="tt-profile-edit-label">Name</span>
        <Pressable className="tt-profile-field is-row" onClick={() => setSheet("name")}>
          <TTIcon name="solo" size={19} />
          <span className="tt-profile-field-val">{data.name || "Traveller"}</span>
          <TTIcon name="chev" size={18} />
        </Pressable>
        <span className="tt-profile-edit-label">Home city</span>
        <Pressable className="tt-profile-field is-row" onClick={() => setSheet("home")}>
          <TTIcon name="home" size={19} />
          <span className="tt-profile-field-val">{data.home || "Add your home city"}</span>
          <TTIcon name="chev" size={18} />
        </Pressable>
      </div>
      <div className="tt-profile-block">
        <CreateAccountCard city={data.home} title="Photo, cover and a @username" onCreate={() => go("welcome")} />
      </div>
      <NameSheet open={sheet === "name"} onClose={() => setSheet(null)} name={data.name} busy={busy}
        onSave={(name) => save({ name }, "Name saved")} />
      <HomeSheet open={sheet === "home"} onClose={() => setSheet(null)} data={data} busy={busy}
        onPick={(home) => save({ home }, `Home city set to ${home}`)} />
    </section>
  );
}
