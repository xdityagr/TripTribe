import React, { useState } from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { clock, inr } from "../../app/format.js";
import { bookLine, expenseName } from "./plan-budget.js";
import { photoStyle } from "./plan-timeline.jsx";
import { Rs } from "./shell-parts.jsx";

const thumb = (place) => photoStyle(place);

// The admission-style ticket: photos of the paid places, who's coming, the total and Book.
export function ToBookTicket({ book, onBook }) {
  if (!book.items.length) return null;
  const shown = book.items.slice(0, 3);
  return (
    <div className="tt-trip-tk">
      <div className="tt-trip-tk-in">
        <div className="tt-trip-tk-l">
          <span className="tt-trip-tk-stack" aria-hidden="true">
            {shown.map((it) => <i key={it.id} style={thumb(it.place)} />)}
          </span>
          <span className="tt-trip-tk-tx">
            <small>{book.allBooked ? "All booked" : "To book"}</small>
            <b>{bookLine(book.allBooked ? book.items.length : book.open, book.people)}</b>
          </span>
        </div>
        <Pressable className="tt-trip-tk-r" onClick={onBook}
          aria-label={book.allBooked ? "See bookings" : `Book ${book.open} places, ${inr(book.total)}`}>
          <b className="tt-num"><Rs value={book.total} /></b>
          <span className={"tt-trip-tk-btn" + (book.allBooked ? " is-done" : "")}>
            {book.allBooked ? <><TTIcon name="check" size={14} />Booked</> : "Book"}
          </span>
        </Pressable>
      </div>
    </div>
  );
}

// Book: each paid entry for the day. Mark it booked, and add it as an expense in one tap.
export function BookSheet({ open, onClose, trip, day, book, run }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const payer = trip.me && trip.members.includes(trip.me) ? trip.me : trip.members[0];
  const go = async (key, fn) => {
    setBusy(key);
    setError("");
    await fn();
    setBusy("");
  };
  const markBooked = (it) => go(it.id + "b", () =>
    run("booking", { place: it.id, text: `${it.place.name} · ${book.people} ${book.people === 1 ? "ticket" : "tickets"}` }, { name: it.place.name, onError: setError }));
  const addExpense = (it) => go(it.id + "e", () =>
    run("expense", {
      name: expenseName(it.place), paise: it.total * 100, payer, participants: trip.members, category: "Tickets",
    }, { name: it.place.name, message: `${inr(it.total)} for ${it.place.name} added, split ${trip.members.length} ways`, onError: setError }));

  return (
    <Sheet open={open} onClose={onClose} title={`Book for Day ${day + 1}`}>
      <p className="tt-trip-sheet-lead">
        Entry fees are per person, so this is for {book.people} {book.people === 1 ? "person" : "people"}. Mark each one
        booked once you have the tickets.
      </p>
      <div className="tt-trip-bk">
        {book.items.map((it, i) => (
          <m.div key={it.id} className={"tt-trip-bk-row" + (it.booked ? " is-booked" : "")}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(i), duration: 0.24 }}>
            <span className="tt-trip-bk-ph" style={thumb(it.place)} aria-hidden="true" />
            <span className="tt-trip-bk-tx">
              <b>{it.place.name}</b>
              <small className="tt-num">{clock(it.arrival)} · {inr(it.fee)} × {book.people}</small>
            </span>
            <b className="tt-trip-bk-sum tt-num"><Rs value={it.total} /></b>
            <span className="tt-trip-bk-acts">
              {it.booked ? (
                <span className="tt-trip-bk-done"><TTIcon name="check" size={16} />Booked</span>
              ) : (
                <Pressable className="tt-trip-bk-btn is-ink" disabled={!!busy} onClick={() => markBooked(it)}>
                  <TTIcon name="ticket2" size={17} />{busy === it.id + "b" ? "Saving…" : "Mark booked"}
                </Pressable>
              )}
              {it.expensed ? (
                <span className="tt-trip-bk-done"><TTIcon name="check" size={16} />In expenses</span>
              ) : (
                <Pressable className="tt-trip-bk-btn" disabled={!!busy} onClick={() => addExpense(it)}>
                  <TTIcon name="wallet" size={17} />{busy === it.id + "e" ? "Adding…" : "Add as expense"}
                </Pressable>
              )}
            </span>
          </m.div>
        ))}
      </div>
      {error && <p className="tt-trip-sheet-err" role="alert">{error}</p>}
      <div className="tt-trip-bk-foot">
        <span>
          <small>{book.allBooked ? "All booked" : "Still to book"}</small>
          <b className="tt-num"><Rs value={book.total} /></b>
        </span>
        <span className="tt-trip-bk-note">Paid by {payer}, split {trip.members.length} ways when added</span>
      </div>
    </Sheet>
  );
}
