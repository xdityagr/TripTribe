import React, { useRef, useState } from "react";
import { useApp } from "../../app/context.js";
import { firstName, inrPaise } from "../../app/format.js";
import { Monogram } from "../../app/common";
import { Sheet } from "../../kit/Sheet";
import { Button } from "../../kit/Button";
import { TTIcon } from "../../kit/icons";
import { isUpiId, normalizeUpi, upiLink } from "./money-upi.js";
import { shareOrCopy } from "./money-share.js";
import { PersonChip, Rupees, useNotch, useRun } from "./money-ui";

// Settle up one payment: open the UPI app when the payee has a UPI id, then record it.
export function SettleSheet({ open, onClose, trip, me, pairs, start, act }) {
  return (
    <Sheet open={open} onClose={onClose} title="Settle up">
      {open && pairs?.length > 0 && <Settle trip={trip} me={me} pairs={pairs} start={start} act={act} onClose={onClose} />}
    </Sheet>
  );
}

const who = (name, me) => (name === me ? "You" : firstName(name));
const openLink = (href) => {
  const a = document.createElement("a");
  a.href = href;
  a.rel = "noopener";
  a.click();
};

function Settle({ trip, me, pairs, start = 0, act, onClose }) {
  const { notify } = useApp();
  const [run, busy] = useRun();
  const [i, setI] = useState(Math.min(start, pairs.length - 1));
  const [paying, setPaying] = useState(false);
  const ticket = useRef(null), perf = useRef(null);
  useNotch(ticket, perf, [i]);
  const p = pairs[i];
  const upi = trip.upi || {};
  const payeeUpi = isUpiId(upi[p.to]) ? normalizeUpi(upi[p.to]) : null;
  const iPay = p.from === me, iGet = p.to === me;
  const counterpart = (x) => (x.from === me ? x.to : x.from);
  const note = `${trip.city || "Trip"} with TripTribe`;
  const link = payeeUpi ? upiLink({ pa: payeeUpi, pn: p.to, paise: p.paise, tn: note }) : null;

  const record = () =>
    run(async () => {
      await act("settle", { from: p.from, to: p.to, paise: p.paise });
      onClose();
      return `Settled · ${who(p.from, me)} paid ${who(p.to, me).replace(/^You$/, "you")} ${inrPaise(p.paise)}`;
    }, (msg) => msg);

  const request = async () => {
    const text = `Pay ${inrPaise(p.paise)} to ${firstName(p.to)} for ${trip.city || "our trip"}.\nUPI: ${payeeUpi}\n${link}`;
    const r = await shareOrCopy({ title: "Settle up", text });
    if (r === "copied") notify("UPI request copied. Paste it in your chat.");
    else if (r === "failed") notify("Sharing isn't available in this browser.");
  };

  const headline = iPay ? `Pay ${firstName(p.to)}` : iGet ? `${firstName(p.from)} pays you` : `${firstName(p.from)} pays ${firstName(p.to)}`;
  const line = payeeUpi
    ? `UPI · ${payeeUpi}`
    : iGet
      ? "Add your UPI id in People so friends can pay you in one tap."
      : `${firstName(p.to)} hasn't added a UPI id. Pay in cash or any app, then mark it here.`;

  return (
    <div className="tt-money-settle">
      {pairs.length > 1 && (
        <div className="tt-money-chips" role="group" aria-label="Who">
          {pairs.map((x, k) => (
            <PersonChip key={k} name={counterpart(x)} selected={k === i} note={inrPaise(x.paise)}
              onPress={() => { setI(k); setPaying(false); }} />
          ))}
        </div>
      )}

      <div className="tt-money-xfer-w">
        <div className="tt-money-xfer" ref={ticket}>
          <p className="tt-money-sec-k">{headline}</p>
          <div className="tt-money-xfer-row">
            <span className="tt-money-xfer-p">
              <Monogram name={p.from} size={54} you={iPay} />
              <b>{who(p.from, me)}</b>
            </span>
            <span className="tt-money-xfer-mid">
              <Rupees paise={p.paise} className="tt-money-xfer-fig tt-num" />
              <span className="tt-money-xfer-arrow" aria-hidden="true"><i /><TTIcon name="arrow" size={16} /></span>
            </span>
            <span className="tt-money-xfer-p">
              <Monogram name={p.to} size={54} you={iGet} />
              <b>{who(p.to, me)}</b>
            </span>
          </div>
          <div className="tt-money-xfer-perf" ref={perf} />
          <p className="tt-money-xfer-note">
            <TTIcon name={payeeUpi ? "wallet" : "info"} size={16} />
            <span>{line}</span>
          </p>
        </div>
      </div>

      {iPay && payeeUpi && !paying && (
        <div className="tt-money-acts">
          <Button variant="cta" icon="upi" onClick={() => { openLink(link); setPaying(true); }}>
            Pay {inrPaise(p.paise)} via UPI
          </Button>
          <Button variant="secondary" onClick={record} disabled={busy}>Paid another way · mark as settled</Button>
        </div>
      )}
      {iPay && payeeUpi && paying && (
        <div className="tt-money-acts">
          <p className="tt-money-ask">Finished paying in your UPI app?</p>
          <Button variant="cta" icon="check" onClick={record} disabled={busy}>{busy ? "Saving…" : "Yes, mark as settled"}</Button>
          <Button variant="secondary" onClick={() => setPaying(false)}>Not yet</Button>
        </div>
      )}
      {iGet && (
        <div className="tt-money-acts">
          <Button variant="cta" icon="check" onClick={record} disabled={busy}>{busy ? "Saving…" : "Mark as received"}</Button>
          {payeeUpi && <Button variant="secondary" icon="share" onClick={request}>Send a UPI request</Button>}
        </div>
      )}
      {!iGet && !(iPay && payeeUpi) && (
        <div className="tt-money-acts">
          <Button variant="cta" icon="check" onClick={record} disabled={busy}>{busy ? "Saving…" : "Mark as settled"}</Button>
        </div>
      )}
    </div>
  );
}
