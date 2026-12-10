import React, { useRef, useState } from "react";
import { m } from "motion/react";
import { useApp } from "../../app/context.js";
import { addDays, dayLabel, daysBetween, todayIso } from "../../app/format.js";
import { cityPhoto } from "../../app/photos.js";
import { Button } from "../../kit/Button";
import { Chip } from "../../kit/Chip";
import { Pressable } from "../../kit/Pressable";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { storyLink } from "./people-seats.js";
import { copyText, shareOrCopy } from "./money-share.js";
import { exportName, tripJson, tripText } from "./journal-export.js";
import { MAX_PHOTOS, photoDataUrl, roomFor } from "./journal-photo.js";
import { SectionHead, friendly, useRun } from "./money-ui";

// Tab props (all trip tabs): { trip, act, refresh, setTrip, day, setDay }
// Trip Journal tab: notes per day, photos, the shareable story, export, and how the pace felt.
export default function JournalTab({ trip, act, day = 0, setDay }) {
  const [viewing, setViewing] = useState(null);
  if (!trip) return null;
  const days = trip.days || [];
  const d = Math.min(Math.max(0, day || 0), Math.max(0, days.length - 1));
  return (
    <div className="tt-journal">
      <Composer trip={trip} act={act} day={d} setDay={setDay} />
      <Photos trip={trip} act={act} day={d} onOpen={setViewing} />
      <Notes trip={trip} />
      <Story trip={trip} act={act} />
      <Export trip={trip} />
      <Pace trip={trip} act={act} />
      <Viewer trip={trip} index={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}

const dateOf = (trip, i) => (trip.date ? dayLabel(addDays(trip.date, i)) : `Day ${i + 1}`);

// Upload picked files one by one, resized, each with the version the last one returned.
function usePhotoUpload(trip, act) {
  const { notify } = useApp();
  const [progress, setProgress] = useState(null); // { done, total }
  const upload = async (files, day) => {
    const room = roomFor(trip);
    const list = [...files].filter((f) => /^image\//.test(f.type || "image/"));
    if (!list.length) return;
    if (!room) return notify(`The journal holds ${MAX_PHOTOS} photos and it's full.`);
    const take = list.slice(0, room);
    setProgress({ done: 0, total: take.length });
    let version, added = 0;
    try {
      for (const f of take) {
        const src = await photoDataUrl(f);
        const t = await act("photo", { src, day, ...(version ? { version } : {}) });
        version = t?.version;
        added += 1;
        setProgress({ done: added, total: take.length });
      }
      const skipped = list.length - take.length;
      notify(`${added} ${added === 1 ? "photo" : "photos"} added to Day ${day + 1}` +
        (skipped ? `. ${skipped} didn't fit: the journal holds ${MAX_PHOTOS}.` : ""));
    } catch (e) {
      notify(added ? `${added} added, then: ${friendly(e)}` : friendly(e));
    } finally {
      setProgress(null);
    }
  };
  return [upload, progress];
}

// A postcard to write the day on, with a stamp for the day.
function Composer({ trip, act, day, setDay }) {
  const [text, setText] = useState("");
  const [run, busy] = useRun();
  const [upload, progress] = usePhotoUpload(trip, act);
  const file = useRef(null);
  const days = trip.days || [];
  const photo = cityPhoto(trip.city);
  const today = trip.date ? daysBetween(trip.date, todayIso()) : -1;
  const prompt = day === today ? "What happened today?" : `What do you want to remember from Day ${day + 1}?`;
  const save = () =>
    run(async () => {
      await act("note", { text: text.trim(), day });
      setText("");
      return `Note saved to Day ${day + 1}`;
    }, (msg) => msg);
  return (
    <section className="tt-journal-compose-w" aria-label="Write in the journal">
      {days.length > 1 && (
        <div className="tt-journal-days" role="group" aria-label="Day">
          {days.map((_, i) => (
            <Chip key={i} selected={i === day} onToggle={() => setDay?.(i)}>
              {trip.date ? `Day ${i + 1} · ${dateOf(trip, i).replace(/ \w+$/, "")}` : `Day ${i + 1}`}
            </Chip>
          ))}
        </div>
      )}
      <div className="tt-journal-card">
        <div className="tt-journal-card-top">
          <div>
            <p className="tt-money-sec-k">Day {day + 1} · {dateOf(trip, day)}</p>
            <p className="tt-journal-card-q">{prompt}</p>
          </div>
          <span className="tt-journal-pstamp" aria-hidden="true">
            <span>
              <i style={{ backgroundImage: `url(${photo.src})`, backgroundPosition: `${(day * 31) % 100}% 40%` }}>
                <b>{day + 1}</b>
                <em>Day</em>
              </i>
            </span>
          </span>
        </div>
        <label className="tt-journal-write">
          <span className="tt-journal-sr">Note for Day {day + 1}</span>
          <textarea className="tt-journal-text" value={text} maxLength={1500} rows={3}
            placeholder="The chai stall by the ghat, the boat at sunset…" onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="tt-journal-card-acts">
          <Pressable className="tt-journal-addpic" onClick={() => file.current?.click()} disabled={!!progress || !roomFor(trip)}>
            <TTIcon name="camera" size={19} />
            <span>{progress ? `Adding ${progress.done + 1} of ${progress.total}…` : roomFor(trip) ? "Add photos" : "Photos full"}</span>
          </Pressable>
          <Button variant="primary" icon="check" disabled={!text.trim() || busy} onClick={save}>
            {busy ? "Saving…" : "Save note"}
          </Button>
        </div>
        <input ref={file} type="file" accept="image/*" multiple hidden
          onChange={(e) => { const f = e.target.files; upload(f, day); e.target.value = ""; }} />
      </div>
    </section>
  );
}

function Photos({ trip, act, day, onOpen }) {
  const photos = trip.photos || [];
  const [upload, progress] = usePhotoUpload(trip, act);
  const file = useRef(null);
  const room = roomFor(trip);
  return (
    <section aria-labelledby="tt-journal-ph-t">
      <SectionHead id="tt-journal-ph-t" kicker="Photos" title="The roll" aside={`${photos.length} of ${MAX_PHOTOS}`} />
      <div className="tt-journal-grid">
        {room > 0 && (
          <Pressable className="tt-journal-pick" onClick={() => file.current?.click()} disabled={!!progress}>
            <TTIcon name="camera" size={24} />
            <span>{progress ? `${progress.done + 1} of ${progress.total}…` : `Add to Day ${day + 1}`}</span>
          </Pressable>
        )}
        {photos.map((p, i) => (
          <m.button key={i} type="button" className="tt-journal-ph" onClick={() => onOpen(i)}
            aria-label={`Photo ${i + 1}, Day ${(p.day ?? 0) + 1}. Open`}
            initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: stagger(i), duration: 0.25 }}>
            <img src={p.src} alt="" loading="lazy" />
            <span>Day {(p.day ?? 0) + 1}</span>
          </m.button>
        ))}
        {!photos.length &&
          [0, 1].map((i) => (
            <span key={i} className="tt-journal-ghost" aria-hidden="true">
              {i === 0 ? "Your first photo lands here" : ""}
            </span>
          ))}
      </div>
      <input ref={file} type="file" accept="image/*" multiple hidden
        onChange={(e) => { const f = e.target.files; upload(f, day); e.target.value = ""; }} />
    </section>
  );
}

// Notes, day by day, as little postcards.
function Notes({ trip }) {
  const notes = trip.notes || [];
  const days = trip.days || [];
  const visitedOn = (i) => (days[i] || []).filter((s) => s.status === "Visited").length;
  const groups = days.map((_, i) => [i, notes.filter((n) => (n.day ?? 0) === i)]).filter(([, list]) => list.length);
  return (
    <section aria-labelledby="tt-journal-notes-t">
      <SectionHead id="tt-journal-notes-t" kicker="Notes" title="Day by day"
        aside={notes.length ? `${notes.length} ${notes.length === 1 ? "note" : "notes"}` : null} />
      {!groups.length && (
        <p className="tt-journal-empty">
          <span className="tt-journal-empty-q" aria-hidden="true">“</span>
          Nothing written yet. A line a day is plenty, and future you will thank you.
        </p>
      )}
      {groups.map(([i, list]) => {
        const photos = (trip.photos || []).filter((p) => (p.day ?? 0) === i).length;
        const visited = visitedOn(i);
        return (
          <div key={i} className="tt-journal-day">
            <header className="tt-journal-day-hd">
              <span className="tt-journal-day-n">Day {i + 1}</span>
              <b>{dateOf(trip, i)}</b>
              <small>
                {[visited && `${visited} visited`, photos && `${photos} ${photos === 1 ? "photo" : "photos"}`].filter(Boolean).join(" · ")}
              </small>
            </header>
            {list.map((n, k) => (
              <m.blockquote key={k} className="tt-journal-note" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: stagger(k), duration: 0.25 }}>
                <span className="tt-journal-note-q" aria-hidden="true">“</span>
                {n.text}
              </m.blockquote>
            ))}
          </div>
        );
      })}
    </section>
  );
}

// The shareable story: title, city and visited places; photos only if asked.
function Story({ trip, act }) {
  const { notify } = useApp();
  const [run, busy] = useRun();
  const shots = (trip.photos || []).length;
  const [photos, setPhotos] = useState(shots > 0);
  const link = storyLink(location.origin, trip.story);
  const photo = cityPhoto(trip.city);
  const visited = (trip.days || []).flat().filter((s) => s.status === "Visited").length;
  const share = async () => {
    const r = await shareOrCopy({ title: trip.title, text: `Our ${trip.city} trip, on TripTribe`, url: link });
    if (r === "copied") notify("Story link copied");
    else if (r === "failed") notify("Sharing isn't available in this browser.");
  };
  return (
    <section aria-labelledby="tt-journal-story-t">
      <SectionHead id="tt-journal-story-t" kicker="Share" title="The story" />
      <div className="tt-journal-story-tk">
        <div className="tt-journal-story">
          <div className="tt-journal-story-ph" style={{ backgroundImage: `url(${photo.src})` }} aria-hidden="true">
            <span>{trip.city}</span>
          </div>
          <div className="tt-journal-story-bd">
            <p className="tt-money-sec-k">{link ? "Shared" : "Not shared yet"}</p>
            <p className="tt-journal-story-t">{link ? "Your story is live" : "Tell it like a postcard"}</p>
            <p className="tt-journal-story-p">
              The trip's title, the city and the {visited ? `${visited} ` : ""}places you visited. Notes and money stay private.
            </p>
          </div>
        </div>
      </div>
      {link && (
        <div className="tt-journal-link">
          <span title={link}>{link.replace(/^https?:\/\//, "")}</span>
          <a className="tt-journal-open" href={"#story/" + trip.story} aria-label="Open the story">
            <TTIcon name="arrowne" size={18} />
          </a>
        </div>
      )}
      {trip.owner ? (
        <>
          {shots > 0 && (
            <div className="tt-journal-story-opts">
              <Chip icon={photos ? "check" : "camera"} selected={photos} onToggle={() => setPhotos(!photos)}>
                {photos ? "Photos included" : "Include photos"}
              </Chip>
              <span className="tt-journal-help">{shots} in the journal</span>
            </div>
          )}
          <div className="tt-journal-acts">
            {link ? (
              <>
                <Button variant="primary" icon="share" onClick={share}>Share story</Button>
                <Button variant="secondary" icon="link"
                  onClick={async () => notify((await copyText(link)) ? "Story link copied" : "Couldn't copy the link.")}>
                  Copy
                </Button>
              </>
            ) : (
              <Button variant="cta" icon="spark" disabled={busy}
                onClick={() => run(async () => { await act("share", { photos }); return "Story link ready"; }, (msg) => msg)}>
                {busy ? "Making…" : "Create the story link"}
              </Button>
            )}
          </div>
          {link && (
            <div className="tt-journal-acts tt-journal-acts-2">
              <Pressable className="tt-journal-textbtn" disabled={busy}
                onClick={() => run(async () => { await act("share", { photos }); return "Story updated with the latest"; }, (msg) => msg)}>
                Update with the latest
              </Pressable>
              <Pressable className="tt-journal-textbtn is-quiet" disabled={busy}
                onClick={() => run(async () => { await act("revoke"); return "Story link turned off"; }, (msg) => msg)}>
                Stop sharing
              </Pressable>
            </div>
          )}
        </>
      ) : link ? (
        <div className="tt-journal-acts">
          <Button variant="primary" icon="share" onClick={share}>Share story</Button>
        </div>
      ) : (
        <p className="tt-journal-help tt-journal-help-block">The organiser can turn this trip into a story to share.</p>
      )}
    </section>
  );
}

function download(name, body, type) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Take the trip with you: a readable text file, or everything as JSON.
function Export({ trip }) {
  const { data, notify } = useApp();
  const rows = [
    {
      key: "txt", icon: "scroll", title: "Trip as a text file", sub: "Itinerary, expenses and notes, readable anywhere",
      go: () => download(exportName(trip, "txt"), tripText(trip, data?.places || {}), "text/plain;charset=utf-8"),
    },
    {
      key: "json", icon: "trips", title: "Everything as JSON", sub: "A full backup, photos included",
      go: () => download(exportName(trip, "json"), tripJson(trip), "application/json"),
    },
  ];
  return (
    <section aria-labelledby="tt-journal-ex-t">
      <SectionHead id="tt-journal-ex-t" kicker="Export" title="Take it with you" />
      <div className="tt-journal-ex">
        {rows.map((r) => (
          <Pressable key={r.key} className="tt-journal-ex-row" onClick={() => { r.go(); notify(`Downloading ${exportName(trip, r.key)}`); }}>
            <TTIcon name={r.icon} size={22} />
            <span className="tt-journal-ex-tx">
              <b>{r.title}</b>
              <small>{r.sub}</small>
            </span>
            <span className="tt-journal-ex-ext">.{r.key}</span>
          </Pressable>
        ))}
      </div>
    </section>
  );
}

// "How did the pace feel?" teaches the next plan.
const PACES = [
  { value: "Comfortable", icon: "check", note: "We'll keep this pace next time." },
  { value: "Too rushed", icon: "clock", note: "Next time we'll plan a relaxed pace." },
  { value: "I wanted more stops", icon: "plus", note: "Next time we'll pack the days fuller." },
];
function Pace({ trip, act }) {
  const { reload } = useApp();
  const [run, busy] = useRun();
  const key = `tt.learn.${trip.id}`;
  const [picked, setPicked] = useState(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const choose = (p) =>
    run(async () => {
      await act("learn", { feedback: p.value });
      setPicked(p.value);
      try {
        localStorage.setItem(key, p.value);
      } catch {}
      reload?.().catch(() => {});
      return `Noted. ${p.note}`;
    }, (msg) => msg);
  return (
    <section aria-labelledby="tt-journal-pace-t">
      <SectionHead id="tt-journal-pace-t" kicker="For next time" title="How did the pace feel?" />
      <div className="tt-journal-pace" role="group" aria-label="How did the pace feel?">
        {PACES.map((p) => (
          <Pressable key={p.value} className={"tt-journal-pace-b" + (picked === p.value ? " is-on" : "")}
            aria-pressed={picked === p.value} disabled={busy} onClick={() => choose(p)}>
            <TTIcon name={p.icon} size={22} />
            <span>{p.value}</span>
          </Pressable>
        ))}
      </div>
      {picked && <p className="tt-journal-help tt-journal-help-block">{PACES.find((p) => p.value === picked)?.note}</p>}
    </section>
  );
}

function Viewer({ trip, index, onClose }) {
  const photos = trip.photos || [];
  const p = index === null ? null : photos[index];
  return (
    <Sheet open={!!p} onClose={onClose} title={p ? `Day ${(p.day ?? 0) + 1} · ${dateOf(trip, p.day ?? 0)}` : ""}>
      {p && (
        <figure className="tt-journal-view">
          <img src={p.src} alt={`Journal photo from Day ${(p.day ?? 0) + 1}`} />
          <figcaption>Photo {index + 1} of {photos.length}</figcaption>
        </figure>
      )}
    </Sheet>
  );
}
