import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { addDays, dayLabel, firstName, inrPaise, todayIso } from "../../app/format.js";
import { cityPhoto } from "../../app/photos.js";
import { Monogram } from "../../app/common";
import { Button } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import {
  billsOf, budgetLine, categoryTotals, daysLeft, position, receiptCode, receiptLines, receiptMeta, receiptTitle,
  settledOf, shortInr, spentPaise, trackSegments, whoAmI,
} from "./money-ledger.js";
import { isUpiId, reminderText } from "./money-upi.js";
import { shareOrCopy } from "./money-share.js";
import { Barcode, Rupees, useCountUp } from "./money-ui";
import { AddBillSheet } from "./money-add-sheet";
import { SettleSheet } from "./money-settle-sheet";

// Tab props (all trip tabs): { trip, act, refresh, setTrip, day, setDay }
// Trip Money tab: spent so far on the trip photo, who owes whom, the trip receipt, Add a bill.
export default function MoneyTab({ trip, act, day = 0 }) {
  const { data, notify } = useApp();
  const t = trip || { members: [], expenses: [] };
  const me = whoAmI(t);
  const bills = billsOf(t);
  const spent = spentPaise(bills);
  const budget = (t.budget || 0) * 100;
  const totals = categoryTotals(bills);
  const pos = position(t, me);
  const [adding, setAdding] = useState(false);
  const [settle, setSettle] = useState(null); // { pairs, start }
  const [fresh, setFresh] = useState(null);
  const root = useRef(null);
  const onPhoto = useOnPhoto(root);
  const photo = cityPhoto(t.city);

  const openSettle = (pairs, start = 0) => pairs.length && setSettle({ pairs, start });
  const myPairs =
    pos.mode === "owed"
      ? pos.owedBy.map((x) => ({ from: x.name, to: me, paise: x.paise }))
      : pos.owes.map((x) => ({ from: me, to: x.name, paise: x.paise }));

  const remind = async () => {
    const text = reminderText({ city: t.city, me, owedBy: pos.owedBy, myUpi: t.upi?.[me] });
    const r = await shareOrCopy({ title: "Settle up", text });
    if (r === "copied") notify("Reminder copied. Paste it in your group chat.");
    else if (r === "failed") notify("Sharing isn't available in this browser.");
  };

  if (!trip) return null;
  return (
    <div className={"tt-money" + (onPhoto ? " is-on-photo" : " is-card")} ref={root}>
      <Hero spent={spent} budget={budget} totals={totals} left={daysLeft(t, todayIso())}
        photo={onPhoto ? null : photo} />

      {bills.length ? (
        <>
          <Owed pos={pos} trip={t} me={me} pairs={myPairs} onSettle={openSettle} onRemind={remind} />
          <Receipt trip={t} me={me} spent={spent} fresh={fresh} airport={data?.home_cities?.[t.city]?.airport} />
          <Settled trip={t} me={me} square={pos.mode === "square" && !pos.others.length} />
        </>
      ) : (
        <EmptyReceipt trip={t} onAdd={() => setAdding(true)} />
      )}

      {bills.length > 0 && (
        <Pressable className="tt-money-fab" onClick={() => setAdding(true)}>
          <TTIcon name="scan" size={22} />
          <span>Add a bill</span>
        </Pressable>
      )}

      <AddBillSheet open={adding} onClose={() => setAdding(false)} trip={t} me={me} day={day} act={act}
        onSaved={(id) => setFresh(id)} />
      <SettleSheet open={!!settle} onClose={() => setSettle(null)} trip={t} me={me} pairs={settle?.pairs}
        start={settle?.start} act={act} />
    </div>
  );
}

// Is the trip photo (the shell's melt) behind the hero? If not, the hero brings its own photo card.
function useOnPhoto(root) {
  const [on, setOn] = useState(true);
  useLayoutEffect(() => {
    const check = () => {
      const el = root.current;
      const hero = el?.querySelector(".tt-money-hero");
      if (!el || !hero) return;
      const scope = el.closest(".tt-screen") || document;
      const r = hero.getBoundingClientRect();
      const found = [...scope.querySelectorAll(".tt-melt-bg, .tt-trip-melt-bg")].some((b) => {
        if (el.contains(b)) return false;
        const m = b.getBoundingClientRect();
        return m.top <= r.top + 1 && r.top < m.top + m.height * 0.7; // the hero starts on the photo
      });
      setOn(found);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);
  return on;
}

function Hero({ spent, budget, totals, left, photo }) {
  const shown = useCountUp(spent);
  const segs = trackSegments(totals, budget);
  const line = budgetLine({ spent, budget, left });
  const used = budget ? Math.round((spent / budget) * 100) : null;
  return (
    <section className={"tt-money-hero" + (photo ? " is-card" : "")} aria-label="Spent so far"
      style={photo ? { backgroundImage: `url(${photo.src})` } : undefined}>
      <p className="tt-money-kicker">Spent so far</p>
      <p className="tt-money-big tt-num" aria-label={inrPaise(spent)}>
        <Rupees paise={shown} />
      </p>
      <p className="tt-money-of tt-num">{line}</p>
      <div className="tt-money-trk" role="img"
        aria-label={used === null ? "No budget set" : `${used}% of the budget used`}>
        {segs.map((s) => <i key={s.name} style={{ width: s.pct + "%", opacity: s.opacity }} />)}
        <i className="tt-money-trk-rest" />
      </div>
      {totals.length > 0 && (
        <ul className="tt-money-cats" aria-label="By category">
          {totals.map((c, i) => (
            <m.li key={c.name} className="tt-money-cat" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: stagger(i), duration: 0.25 }}>
              <TTIcon name={c.icon} size={16} />
              {c.name}
              <span className="tt-num">{shortInr(c.paise)}</span>
            </m.li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Owed({ pos, trip, me, pairs, onSettle, onRemind }) {
  const { mode, owedBy, owes, others } = pos;
  const people = mode === "owed" ? owedBy : owes;
  const amount = mode === "owed" ? pos.owed : pos.owe;
  const shown = useCountUp(amount);
  const upi = trip.upi || {};
  const anyUpi = mode === "owed" ? isUpiId(upi[me]) : owes.some((x) => isUpiId(upi[x.name]));
  const n = people.length;
  const kicker = mode === "owed" ? "You're owed" : mode === "owe" ? "You owe" : "All square";
  const from = mode === "owed" ? `from ${n} ${n === 1 ? "friend" : "friends"}` : `to ${n} ${n === 1 ? "friend" : "friends"}`;
  const otherPairs = others.map((x) => ({ from: x.from, to: x.to, paise: x.paise }));
  return (
    <section className={`tt-money-owed is-${mode}`} aria-label={kicker}>
      <header className="tt-money-owed-hd">
        <div>
          <p className="tt-money-sec-k">{kicker}</p>
          {mode === "square" ? (
            <p className="tt-money-owed-sq">You're even with everyone.</p>
          ) : (
            <p className="tt-money-owed-big tt-num" aria-label={inrPaise(amount)}><Rupees paise={shown} /></p>
          )}
        </div>
        {mode !== "square" && <span className="tt-money-owed-from">{from}</span>}
        {mode === "square" && <span className="tt-money-owed-check" aria-hidden="true"><TTIcon name="check" size={22} /></span>}
      </header>

      {n > 0 && (
        <div className={"tt-money-ppl" + (n === 1 ? " is-one" : "")} style={{ "--cols": Math.min(n, 3) }}>
          {people.map((p, i) => (
            <Pressable key={p.name} className="tt-money-pp" onClick={() => onSettle(pairs, i)}
              aria-label={`${p.name} · ${inrPaise(p.paise)} · settle up`}>
              <span className="tt-money-pp-av">
                <Monogram name={p.name} size={60} />
                <em aria-hidden="true"><TTIcon name="arrow" size={12} /></em>
              </span>
              <span className="tt-money-pp-text">
                <span className="tt-money-pp-nm">{firstName(p.name)}</span>
                <Rupees paise={p.paise} className="tt-money-pp-fig tt-num" />
              </span>
            </Pressable>
          ))}
        </div>
      )}

      {n > 0 && (
        <div className="tt-money-btns">
          <Button variant="primary" icon={anyUpi ? "upi" : "check"} className="tt-money-btn-a" onClick={() => onSettle(pairs, 0)}>
            {anyUpi ? "Settle via UPI" : "Mark as settled"}
          </Button>
          {mode === "owed" && (
            <Button variant="secondary" icon="bellr" className="tt-money-btn-b" onClick={onRemind}>Remind</Button>
          )}
        </div>
      )}

      {others.length > 0 && (
        <div className="tt-money-others">
          <p className="tt-money-others-k">Between the others</p>
          {others.map((x, i) => (
            <Pressable key={i} className="tt-money-orow" onClick={() => onSettle(otherPairs, i)}
              aria-label={`${x.from} pays ${x.to} ${inrPaise(x.paise)}. Settle up`}>
              <Monogram name={x.from} size={30} />
              <TTIcon name="arrow" size={14} />
              <Monogram name={x.to} size={30} />
              <span className="tt-money-orow-t">{firstName(x.from)} pays {firstName(x.to)}</span>
              <b className="tt-num">{inrPaise(x.paise)}</b>
            </Pressable>
          ))}
        </div>
      )}
    </section>
  );
}

function Receipt({ trip, me, spent, fresh, airport }) {
  const lines = receiptLines(trip, me);
  const mine = lines.reduce((a, l) => a + l.mine, 0);
  const reduce = useReducedMotion();
  const known = useRef(null);
  if (known.current === null) known.current = new Set(lines.map((l) => l.id));
  const isNew = (id) => !known.current.has(id);
  useEffect(() => {
    lines.forEach((l) => known.current.add(l.id));
  });
  const freshRef = useRef(null);
  useEffect(() => {
    if (fresh && freshRef.current) freshRef.current.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }, [fresh]);

  const days = useMemo(() => [...new Set(lines.map((l) => l.day))].sort((a, b) => a - b), [lines]);
  const byDay = days.length > 1;
  const groups = byDay ? days.map((d) => [d, lines.filter((l) => l.day === d)]) : [[null, lines]];

  return (
    <section className="tt-money-rw" aria-label="Trip receipt">
      <div className="tt-money-rc">
        <header className="tt-money-rh">
          <small>Trip receipt</small>
          <b>{receiptTitle(trip)}</b>
          <span className="tt-num">{receiptMeta(trip)}</span>
        </header>
        <div className="tt-money-dash" />
        {groups.map(([d, list]) => (
          <div key={d ?? "all"} className="tt-money-rgroup">
            {d !== null && (
              <p className="tt-money-rday">
                Day {d + 1}
                {trip.date && <span> · {dayLabel(addDays(trip.date, d))}</span>}
              </p>
            )}
            <ul className="tt-money-lines">
              {list.map((l) => {
                const enter = isNew(l.id) && !reduce;
                return (
                  <m.li key={l.id} ref={l.id === fresh ? freshRef : undefined} className="tt-money-li"
                    initial={enter ? { opacity: 0, y: -16, clipPath: "inset(0 0 100% 0)" } : false}
                    animate={{ opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)" }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
                    <div className="tt-money-ln">
                      <span>{l.name}</span>
                      <i aria-hidden="true" />
                      <b className="tt-num">{inrPaise(l.paise)}</b>
                    </div>
                    <p className="tt-money-sb tt-num">{l.sub}</p>
                  </m.li>
                );
              })}
            </ul>
          </div>
        ))}
        <div className="tt-money-dash tt-money-dash-end" />
        <div className="tt-money-tot">
          <small>Total</small>
          <Rupees paise={spent} className="tt-num" />
        </div>
        <div className="tt-money-yshare">
          <span>Your share</span>
          <span className="tt-num">{inrPaise(mine)}</span>
        </div>
        <Barcode seed={`${trip.id}:${lines.length}`} label={receiptCode(trip, airport)} />
      </div>
    </section>
  );
}

function Settled({ trip, me, square }) {
  const list = settledOf(trip);
  if (!list.length) return null;
  return (
    <section className="tt-money-settled" aria-label="Settled up">
      <header className="tt-money-settled-hd">
        <p className="tt-money-sec-k">Settled up</p>
        {square && <span className="tt-money-stamp">All square</span>}
      </header>
      <ul>
        {list.map((p, i) => (
          <li key={p.id || i} className="tt-money-srow">
            <Monogram name={p.from} size={30} you={p.from === me} />
            <span className="tt-money-srow-t">
              <b>{p.from === me ? "You" : firstName(p.from)}</b> paid <b>{p.to === me ? "you" : firstName(p.to)}</b>
            </span>
            <span className="tt-money-srow-fig tt-num">{inrPaise(p.paise)}</span>
            <span className="tt-money-srow-ok" aria-label="Settled"><TTIcon name="check" size={15} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EmptyReceipt({ trip, onAdd }) {
  return (
    <section className="tt-money-rw tt-money-empty" aria-label="Trip receipt">
      <div className="tt-money-rc">
        <header className="tt-money-rh">
          <small>Trip receipt</small>
          <b>{receiptTitle(trip)}</b>
          <span className="tt-num">{receiptMeta(trip)}</span>
        </header>
        <div className="tt-money-dash" />
        <div className="tt-money-ghost" aria-hidden="true">
          {[68, 50].map((w, i) => (
            <div key={i} className="tt-money-ln">
              <span style={{ width: w + "%" }} />
              <i />
              <b />
            </div>
          ))}
        </div>
        <p className="tt-money-empty-t">No bills yet.</p>
        <p className="tt-money-empty-p">
          {(trip.members || []).length > 1
            ? `Chai, an auto, the hotel: add the first one and we'll split it ${trip.members.length} ways and keep score.`
            : "Chai, an auto, the hotel: add the first one and we'll keep a running total."}
        </p>
        <Button variant="primary" icon="scan" onClick={onAdd} className="tt-money-empty-b">Add a bill</Button>
      </div>
    </section>
  );
}
