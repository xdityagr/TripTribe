import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { useApp } from "../../app/context.js";
import { addDays, dayLabel, daysBetween, inrPaise, todayIso } from "../../app/format.js";
import { Sheet } from "../../kit/Sheet";
import { Button, IconButton } from "../../kit/Button";
import { Chip } from "../../kit/Chip";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { CATEGORIES } from "./money-ledger.js";
import { KEYS, displayAmount, pressKey, toPaise } from "./money-keypad.js";
import { photoDataUrl, roomFor } from "./journal-photo.js";
import { BackspaceIcon, PersonChip, useRun } from "./money-ui";

const QUICK = [
  ["Lunch", "Food"], ["Dinner", "Food"], ["Chai and snacks", "Food"],
  ["Auto", "Transport"], ["Cab", "Transport"], ["Hotel", "Stay"],
];

// The day a new bill belongs to: today if the trip is on, else the day being looked at.
export function defaultDay(trip, day = 0) {
  const n = (trip?.days || []).length || trip?.duration || 1;
  const i = trip?.date ? daysBetween(trip.date, todayIso()) : -1;
  return i >= 0 && i < n ? i : Math.min(Math.max(0, day || 0), n - 1);
}

// Add a bill: the amount on a keypad first, then what it was, who paid and how it splits.
export function AddBillSheet({ open, onClose, trip, me, day, act, onSaved }) {
  return (
    <Sheet open={open} onClose={onClose} title="Add a bill">
      {open && <AddBill trip={trip} me={me} day={day} act={act} onClose={onClose} onSaved={onSaved} />}
    </Sheet>
  );
}

function AddBill({ trip, me, day, act, onClose, onSaved }) {
  const { data, notify } = useApp();
  const [run, busy] = useRun();
  const members = trip.members || [];
  const [step, setStep] = useState(0);
  const [value, setValue] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Food");
  const [payer, setPayer] = useState(me || members[0]);
  const [people, setPeople] = useState(members);
  const [dayIdx, setDayIdx] = useState(() => defaultDay(trip, day));
  const [photo, setPhoto] = useState(null);
  const [reading, setReading] = useState(false);
  const file = useRef(null);
  const nameRef = useRef(null);
  const paise = toPaise(value);
  const room = roomFor(trip);
  const each = people.length ? paise / people.length : 0;

  // Physical keyboards type into the keypad on the first step.
  useEffect(() => {
    if (step !== 0) return;
    const onKey = (e) => {
      if (e.target.closest?.("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key === "Backspace" ? "back" : e.key === "," ? "." : e.key;
      if (KEYS.includes(key)) {
        e.preventDefault();
        setValue((v) => pressKey(v, key));
      } else if (e.key === "Enter" && paise > 0) {
        e.preventDefault();
        setStep(1);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [step, paise]);

  useEffect(() => {
    if (step === 1) setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 260);
  }, [step]);

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setReading(true);
    try {
      setPhoto(await photoDataUrl(f));
    } catch (err) {
      notify(err.message);
    } finally {
      setReading(false);
    }
  };

  const stops = (trip.days?.[dayIdx] || [])
    .map((s) => data?.places?.[s.id])
    .filter((p) => p && p.fee > 0)
    .slice(0, 3)
    .map((p) => [`${p.name} tickets`, "Tickets"]);
  const suggestions = [...stops, ...QUICK];

  const togglePerson = (n) =>
    setPeople((list) => (list.includes(n) ? list.filter((x) => x !== n) : members.filter((x) => x === n || list.includes(x))));

  const save = () =>
    run(async () => {
      const clean = name.trim();
      const t = await act("expense", { name: clean, paise, payer, participants: people, category, day: dayIdx });
      let note = `Added ${clean} · ${inrPaise(paise)}`;
      if (photo && t?.version) {
        if (roomFor(t) > 0) {
          try {
            await act("photo", { src: photo, day: dayIdx, version: t.version });
            note += " · photo in the journal";
          } catch (e) {
            note += ". The bill photo could not be saved.";
          }
        } else note += ". The journal already holds 20 photos, so the bill photo was not kept.";
      }
      const added = t?.expenses?.[t.expenses.length - 1];
      onSaved?.(added?.id);
      onClose();
      return note;
    }, (note) => note);

  const canSave = paise > 0 && name.trim() && payer && people.length && !busy && !reading;

  return (
    <div className="tt-money-add">
      <AnimatePresence mode="wait" initial={false}>
        {step === 0 ? (
          <m.div key="amount" className="tt-money-step" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }}>
            <p className="tt-money-sec-k">How much was it?</p>
            <p className={"tt-money-amt" + (value ? "" : " is-empty")} aria-live="polite" aria-label={`Amount ${inrPaise(paise)}`}>
              <span className="tt-money-rs">₹</span>
              <span className="tt-num">{displayAmount(value)}</span>
            </p>
            <p className="tt-money-amt-hint tt-num">
              {paise > 0 && people.length > 1 ? `About ${inrPaise(each)} each, split ${people.length} ways` : "Type it in from the bill"}
            </p>
            {room > 0 && (
              <div className="tt-money-billpic">
                {photo ? (
                  <span className="tt-money-thumb">
                    <img src={photo} alt="Bill photo" />
                    <IconButton icon="x" label="Remove bill photo" size={16} className="tt-money-thumb-x" onClick={() => setPhoto(null)} />
                  </span>
                ) : (
                  <Pressable className="tt-money-picbtn" onClick={() => file.current?.click()} disabled={reading}>
                    <TTIcon name="camera" size={19} />
                    <span>{reading ? "Reading the photo…" : "Snap or pick the bill"}</span>
                  </Pressable>
                )}
                <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
              </div>
            )}
            <div className="tt-money-keys" role="group" aria-label="Amount keypad">
              {KEYS.map((k) => (
                <Pressable key={k} className="tt-money-key" aria-label={k === "back" ? "Delete" : k === "." ? "Point" : k}
                  onClick={() => setValue((v) => pressKey(v, k))}>
                  {k === "back" ? <BackspaceIcon /> : k}
                </Pressable>
              ))}
            </div>
            <Button variant="cta" disabled={!paise} onClick={() => setStep(1)} icon="arrow">
              {paise ? `Next · ${inrPaise(paise)}` : "Enter the amount"}
            </Button>
          </m.div>
        ) : (
          <m.div key="details" className="tt-money-step" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.2 }}>
            <Pressable className="tt-money-sum" onClick={() => setStep(0)} aria-label={`Amount ${inrPaise(paise)}. Change it`}>
              <span className="tt-money-sum-fig"><span className="tt-money-rs">₹</span>{displayAmount(value)}</span>
              {photo && <img src={photo} alt="" className="tt-money-sum-pic" />}
              <span className="tt-money-sum-edit">Change</span>
            </Pressable>

            <label className="tt-money-field">
              <span className="tt-money-sec-k">What was it?</span>
              <input ref={nameRef} className="tt-money-input" value={name} maxLength={160} placeholder="Dinner at the lake"
                onChange={(e) => setName(e.target.value)} enterKeyHint="done" />
            </label>
            <div className="tt-money-sugg" role="group" aria-label="Suggestions">
              {suggestions.map(([label, cat]) => (
                <Pressable key={label} className="tt-money-sugg-b" onClick={() => { setName(label); setCategory(cat); }}>
                  {label}
                </Pressable>
              ))}
            </div>

            <fieldset className="tt-money-group">
              <legend className="tt-money-sec-k">Category</legend>
              <div className="tt-money-chips">
                {CATEGORIES.map((c) => (
                  <Chip key={c.name} icon={c.icon} selected={category === c.name} onToggle={() => setCategory(c.name)}>{c.name}</Chip>
                ))}
              </div>
            </fieldset>

            {members.length > 1 && (
              <fieldset className="tt-money-group">
                <legend className="tt-money-sec-k">Who paid?</legend>
                <div className="tt-money-chips">
                  {members.map((n) => (
                    <PersonChip key={n} name={n} you={n === me} selected={payer === n} onPress={() => setPayer(n)} />
                  ))}
                </div>
              </fieldset>
            )}

            {members.length > 1 && (
              <fieldset className="tt-money-group">
                <legend className="tt-money-sec-k">
                  Split between
                  <span className="tt-money-each tt-num">
                    {people.length ? ` · ${inrPaise(each)} each` : " · pick at least one"}
                  </span>
                </legend>
                <div className="tt-money-chips">
                  <Pressable className={"tt-money-pchip is-multi is-all" + (people.length === members.length ? " is-on" : "")}
                    aria-pressed={people.length === members.length}
                    onClick={() => setPeople(people.length === members.length ? [] : members)}>
                    <span className="tt-money-pchip-ic"><TTIcon name="tribe" size={18} /></span>
                    <span>Everyone</span>
                  </Pressable>
                  {members.map((n) => (
                    <PersonChip key={n} name={n} you={n === me} multi selected={people.includes(n)} onPress={() => togglePerson(n)} />
                  ))}
                </div>
              </fieldset>
            )}

            {(trip.days || []).length > 1 && (
              <fieldset className="tt-money-group">
                <legend className="tt-money-sec-k">Day</legend>
                <div className="tt-money-chips tt-money-days">
                  {trip.days.map((_, i) => (
                    <Chip key={i} selected={dayIdx === i} onToggle={() => setDayIdx(i)}>
                      {trip.date ? `Day ${i + 1} · ${dayLabel(addDays(trip.date, i)).replace(/ \w+$/, "")}` : `Day ${i + 1}`}
                    </Chip>
                  ))}
                </div>
              </fieldset>
            )}

            <Button variant="cta" disabled={!canSave} onClick={save} icon={busy ? undefined : "check"}>
              {busy ? "Adding…" : !name.trim() ? "Say what it was" : `Add ${inrPaise(paise)} to the receipt`}
            </Button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
