import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { firstName } from "../app/format.js";
import { cityPhoto } from "../app/photos.js";
import { shrinkImage, uploadImage } from "../app/images.js";
import { googleName } from "../app/auth.js";
import { firstRunView, setGuest } from "../app/firstrun.js";
import { PhotoMelt } from "../kit/PhotoMelt";
import { Button } from "../kit/Button";
import { STYLES } from "./home/styles.js";
import { homeCityList } from "./home/cities.js";
import { Mark } from "./welcome/icons";
import { cleanUsername, homeCode, stepsFor, usernameIdeas } from "./onboarding/logic.js";
import { Passport, Progress } from "./onboarding/Passport";
import { HomeStep, NameStep, PhotoStep, StyleStep, UsernameStep, useAvailability, useFreeIdeas } from "./onboarding/Steps";

const ease = [0.32, 0.72, 0, 1];
const slide = {
  enter: ({ d, reduce }) => ({ x: reduce ? 0 : d * 44, opacity: 0 }),
  center: { x: 0, opacity: 1, transition: { duration: 0.42, ease } },
  exit: ({ d, reduce }) => ({ x: reduce ? 0 : d * -44, opacity: 0, transition: { duration: 0.2 } }),
};

// What each question says. Light words, then the heavy ones, like the plan flow.
const ASK = {
  name: (p) => [p.guest ? "Welcome to TripTribe" : "Welcome aboard", "What should we", "call you?", "Your name goes on the trips you plan and the days you join."],
  username: () => ["Your handle", "Pick your", "@username.", "It's how friends find you and add you to trips."],
  photo: () => ["Optional", "Add a", "face.", "So your tribe knows it's you. Your initials work fine too."],
  home: (p) => [p.first ? `Nice to meet you, ${p.first}` : "Nice to meet you", "Where do you", "call home?", "We time weekend getaways and trip ideas from here."],
  style: () => ["Last one", "How do you like", "to travel?", "Pick a stamp. Every plan starts from it, and you can change it any time."],
};

// First launch, one question per screen, with a traveller card at the top that fills in as
// you answer. Accounts: name, @username, photo, home, style. Guests: name, home, style.
export default function Onboarding() {
  const { data, reload, go, notify } = useApp();
  const reduce = useReducedMotion();
  const [steps] = useState(() => stepsFor(data));
  const guest = !data.account;
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [name, setName] = useState(() => (data.name && data.name !== "Traveller" ? data.name : googleName() || ""));
  const mine = data.account?.username || "";
  const [username, setUsername] = useState(mine);
  const [avatar, setAvatar] = useState(() => data.account?.avatar || null);
  const [upload, setUpload] = useState({ progress: null, preview: null, error: "" });
  const [home, setHome] = useState(data.home || null);
  const [style, setStyle] = useState(() => data.style?.name || null);
  const [saving, setSaving] = useState(false);
  const [stamped, setStamped] = useState(false);
  const cities = useMemo(() => homeCityList(data.home_cities, data.cities), [data.home_cities, data.cities]);
  const code = homeCode(cities.find((c) => c.name === home));
  const ideas = useMemo(() => usernameIdeas(name, code), [name, code]);
  const [avail, setAvail] = useAvailability(username, mine);
  const free = useFreeIdeas(avail.state === "taken", ideas, username);

  const key = steps[step];
  const last = step === steps.length - 1;
  const first = firstName(name.trim());

  // Offer a username straight away, made from the name.
  useEffect(() => {
    if (key === "username" && !username && ideas.length) setUsername(ideas[0]);
  }, [key]);

  const move = (to) => {
    setDir(to > step ? 1 : -1);
    setStep(to);
    window.scrollTo(0, 0);
  };

  const canGo = {
    name: name.trim().length > 0,
    username: avail.state === "ok" || avail.state === "unknown",
    photo: upload.progress == null,
    home: !!home,
    style: !!style,
  }[key];

  // Claim the username now, so nobody takes it while you finish.
  const claim = async () => {
    setSaving(true);
    try {
      await api("profile", { name: name.trim(), username });
      setSaving(false);
      return true;
    } catch (e) {
      setSaving(false);
      setAvail({ state: e.status === 409 ? "taken" : "bad", text: e.message });
      return false;
    }
  };

  const finish = async () => {
    setSaving(true);
    try {
      const body = { name: name.trim() };
      if (!guest && username) body.username = username;
      if (steps.includes("style")) {
        const pick = STYLES.find((s) => s.name === style);
        body.home = home;
        body.style = { name: pick.name, pace: pick.pace, interests: pick.interests };
      }
      await api("profile", body);
      // The card gets its postmark before the app moves on.
      setStamped(true);
      await new Promise((ok) => setTimeout(ok, reduce ? 150 : 900));
      const d = await reload();
      if (firstRunView(d, "home") !== null) throw Error("Couldn't save everything. Please try again.");
      setGuest(false);
      go("home");
      notify(guest ? `Welcome to TripTribe, ${first}. Where to first?` : `You're all set, ${first}. Your passport is in Profile.`);
    } catch (e) {
      notify(e.message);
      setStamped(false);
      setSaving(false);
    }
  };

  const next = async () => {
    if (!canGo || saving) return;
    if (key === "username" && username !== mine && !(await claim())) return;
    if (last) finish();
    else move(step + 1);
  };

  const backTo = step > 0 ? () => move(step - 1) : guest ? () => { setGuest(false); go("welcome"); } : null;

  const pickPhoto = async (file) => {
    setUpload({ progress: 0, preview: null, error: "" });
    try {
      const blob = await shrinkImage(file, { max: 512, quality: 0.86 });
      const preview = URL.createObjectURL(blob);
      setUpload({ progress: 0, preview, error: "" });
      const res = await uploadImage("avatar", blob, (p) => setUpload((u) => ({ ...u, progress: p })));
      setAvatar(res.avatar || preview);
      setUpload({ progress: null, preview: null, error: "" });
      reload().catch(() => {});
    } catch (e) {
      setUpload({ progress: null, preview: null, error: e.message || "That photo didn't upload. Try another." });
    }
  };
  const removePhoto = async () => {
    const before = avatar;
    setAvatar(null);
    try {
      await api("avatar", { remove: true });
      reload().catch(() => {});
    } catch (e) {
      setAvatar(before);
      notify(e.message);
    }
  };

  // The photo follows your answers: your home city's, then the style you pick.
  const real = (c) => c && !cityPhoto(c).fallback;
  const styleCity = STYLES.find((s) => s.name === style)?.city;
  const photoCity = key === "style" && styleCity ? styleCity : (key === "home" || key === "style") && real(home) ? home : "Jaipur";
  const shot = cityPhoto(photoCity);

  const cta = {
    name: name.trim() ? "Continue" : "Add your name",
    username: saving ? "Saving…" : avail.state === "ok" || avail.state === "unknown" ? (username === mine ? "Continue" : `Claim @${username}`) : avail.state === "checking" ? "Checking…" : "Choose a username",
    photo: upload.progress != null ? "Uploading…" : avatar ? (last ? "Finish" : "Continue") : last ? "Skip and finish" : "Skip for now",
    home: home ? `Continue · ${home}` : "Choose your city",
    style: saving ? "Saving…" : style ? "Start exploring" : "Pick a stamp",
  }[key];
  const [kicker, light, bold, sub] = ASK[key]({ guest, first });

  return (
    <div className="tt-onboarding">
      <div className="tt-onboarding-bg" aria-hidden="true">
        <AnimatePresence initial={false}>
          <m.div key={photoCity} className="tt-onboarding-bg-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.7 }}>
            <PhotoMelt src={shot.src} position={shot.position} height={430} />
          </m.div>
        </AnimatePresence>
      </div>

      <div className="tt-onboarding-head">
        <Progress i={step} n={steps.length} onBack={backTo} mark={<Mark size={44} />} />
        <Passport name={name} username={username && !["bad", "idle"].includes(avail.state) ? username : ""} avatar={upload.preview || avatar}
          home={home} code={code} style={style} live={key} guest={guest} stamped={stamped} />
      </div>

      <AnimatePresence mode="popLayout" initial={false} custom={{ d: dir, reduce }}>
        <m.section key={key} className="tt-onboarding-body" custom={{ d: dir, reduce }} variants={slide} initial="enter" animate="center" exit="exit"
          aria-labelledby="tt-onboarding-q">
          <p className="tt-onboarding-kicker">{kicker}</p>
          <h1 id="tt-onboarding-q" className="tt-onboarding-q">
            {light} <b>{bold}</b>
          </h1>
          <p className="tt-onboarding-qs">{sub}</p>
          <div className="tt-onboarding-ctl">
            {key === "name" && <NameStep name={name} setName={setName} onDone={next} />}
            {key === "username" && (
              <UsernameStep value={username} setValue={(v) => setUsername(cleanUsername(v))} status={avail} free={free} onPick={setUsername} onDone={next} />
            )}
            {key === "photo" && (
              <PhotoStep name={name.trim()} src={upload.preview || avatar} progress={upload.progress} error={upload.error} onPick={pickPhoto} onRemove={removePhoto} />
            )}
            {key === "home" && <HomeStep cities={cities} home={home} setHome={setHome} notify={notify} />}
            {key === "style" && <StyleStep style={style} setStyle={setStyle} />}
          </div>
        </m.section>
      </AnimatePresence>

      <div className="tt-onboarding-foot">
        <Button variant="cta" onClick={next} disabled={!canGo || saving}>
          {cta}
        </Button>
      </div>
    </div>
  );
}
