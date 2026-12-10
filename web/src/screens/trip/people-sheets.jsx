import React, { useState } from "react";
import { Monogram } from "../../app/common";
import { Sheet } from "../../kit/Sheet";
import { Button } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { isUpiId, normalizeUpi } from "./money-upi.js";
import { INTERESTS, seatLine } from "./people-seats.js";
import { useRun } from "./money-ui";

// A traveller's seat: rename, set a UPI id, or take the seat as yours.
export function MemberSheet({ seat, onClose, act, canClaim }) {
  return (
    <Sheet open={!!seat} onClose={onClose} title={seat ? (seat.you ? "Your seat" : `Seat ${seat.seat}`) : ""}>
      {seat && <Member key={seat.name} seat={seat} act={act} onClose={onClose} canClaim={canClaim} />}
    </Sheet>
  );
}

function Member({ seat, act, onClose, canClaim }) {
  const [run, busy] = useRun();
  const [name, setName] = useState(seat.name);
  const [upi, setUpi] = useState(seat.upi || "");
  const nameChanged = name.trim() && name.trim() !== seat.name;
  const upiClean = normalizeUpi(upi);
  const upiChanged = upiClean !== normalizeUpi(seat.upi || "");
  const upiOk = !upiClean || isUpiId(upiClean);
  const first = seat.you ? "your" : `${seat.name.split(" ")[0]}'s`;

  const save = () =>
    run(async () => {
      let t = null;
      const said = [];
      if (nameChanged) {
        t = await act("rename", { member: seat.name, name: name.trim() });
        said.push("Name saved");
      }
      if (upiChanged) {
        const member = nameChanged ? name.trim() : seat.name;
        t = await act("upi", { member, upi: upiClean, ...(t?.version ? { version: t.version } : {}) });
        said.push(upiClean ? "UPI id saved" : "UPI id removed");
      }
      onClose();
      return said.join(" · ");
    }, (msg) => msg);

  return (
    <div className="tt-people-member">
      <div className="tt-people-member-hd">
        <Monogram name={seat.name} size={64} you={seat.you} />
        <div>
          <p className="tt-people-member-nm">{seat.name}</p>
          <p className="tt-people-member-sub">{seatLine(seat)}{seat.you ? " · you" : ""}</p>
        </div>
      </div>

      {canClaim && !seat.claimed && (
        <Button variant="secondary" icon="check" className="tt-people-member-claim" disabled={busy}
          onClick={() => run(async () => { await act("claim", { member: seat.name }); onClose(); return `You're ${seat.name} on this trip`; }, (m) => m)}>
          This is me
        </Button>
      )}

      <label className="tt-people-field">
        <span className="tt-money-sec-k">Name</span>
        <input className="tt-people-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)}
          autoComplete="off" />
      </label>

      <label className="tt-people-field">
        <span className="tt-money-sec-k">UPI id</span>
        <span className={"tt-people-upi" + (upiOk ? "" : " is-bad")}>
          <TTIcon name="wallet" size={18} />
          <input className="tt-people-input" value={upi} maxLength={80} placeholder="name@bank" inputMode="email"
            autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setUpi(e.target.value)}
            aria-invalid={!upiOk} />
        </span>
        <span className="tt-people-help">
          {upiOk
            ? `Optional. With ${first} UPI id, friends can pay ${seat.you ? "you" : "them"} in one tap from Money.`
            : "That doesn't look like a UPI id. It reads like name@bank."}
        </span>
      </label>

      <Button variant="cta" icon="check" disabled={busy || !upiOk || (!nameChanged && !upiChanged)} onClick={save}>
        {busy ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}

// What a traveller is into: one interest, shown as their stamp.
export function InterestSheet({ seat, onClose, act }) {
  return (
    <Sheet open={!!seat} onClose={onClose} title={seat ? (seat.you ? "What are you into?" : `What's ${seat.name.split(" ")[0]} into?`) : ""}>
      {seat && <Interests seat={seat} act={act} onClose={onClose} />}
    </Sheet>
  );
}

function Interests({ seat, act, onClose }) {
  const [run, busy] = useRun();
  return (
    <div className="tt-people-ints">
      <p className="tt-people-help">The planner leans the day toward what the group likes most.</p>
      <div className="tt-people-int-grid">
        {INTERESTS.map((x) => {
          const on = seat.interest === x.name;
          return (
            <Pressable key={x.name} className={"tt-people-int" + (on ? " is-on" : "")} aria-pressed={on} disabled={busy}
              onClick={() => run(async () => {
                await act("preference", { member: seat.name, interest: x.name });
                onClose();
                return `${seat.you ? "You're" : seat.name.split(" ")[0] + " is"} into ${x.name}`;
              }, (m) => m)}>
              <TTIcon name={x.icon} size={26} />
              <span>{x.name}</span>
              {on && <em aria-hidden="true"><TTIcon name="check" size={13} /></em>}
            </Pressable>
          );
        })}
      </div>
    </div>
  );
}
