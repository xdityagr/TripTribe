import React, { useRef } from "react";
import { useApp } from "../../app/context.js";
import { Avatar } from "../../app/common.jsx";
import { cityPhoto } from "../../app/photos.js";
import { Sheet } from "../../kit/Sheet";
import { Button } from "../../kit/Button";
import { shareOrCopy, copyText } from "../trip/money-share.js";
import { QrCode } from "./QrCode";
import { useNotch } from "./hooks.js";
import { handle, profileLink } from "./username.js";

// Share a profile: the native share sheet, or copy the link.
export async function shareProfile({ username, name, mine, notify }) {
  const url = profileLink(location.origin, username);
  const first = (name || "").split(" ")[0] || "them";
  const r = await shareOrCopy({
    title: mine ? "Find me on TripTribe" : `${name} on TripTribe`,
    text: mine ? `I'm ${handle(username)} on TripTribe. Add me to your tribe:` : `Add ${first} (${handle(username)}) on TripTribe:`,
    url,
  });
  if (r === "copied") notify("Profile link copied");
  else if (r === "failed") notify("Sharing isn't available here. Copy the link instead.");
}

// "Your code": a ticket with your cover, your face, and a QR code of your profile link.
// A phone's camera app reads it, so friends need nothing installed to find you.
export function CodeSheet({ open, onClose, person }) {
  return (
    <Sheet open={open} onClose={onClose} title="Your code">
      {open && person?.username && <CodeTicket person={person} onDone={onClose} />}
    </Sheet>
  );
}

function CodeTicket({ person }) {
  const { notify } = useApp();
  const card = useRef(null), perf = useRef(null);
  useNotch(card, perf, []);
  const link = profileLink(location.origin, person.username);
  const cover = cityPhoto(person.cover || person.home);
  const copy = async () => notify((await copyText(link)) ? "Profile link copied" : "Couldn't copy. Try Share instead.");
  return (
    <div className="tt-account-code-body">
      <div className="tt-account-code-w">
        <div className="tt-account-code" ref={card}>
          <div className="tt-account-code-win" style={{ backgroundImage: `url(${cover.small || cover.src})`, backgroundPosition: cover.position }}
            aria-hidden="true">
            <span>Scan to add me</span>
          </div>
          <div className="tt-account-code-who">
            <Avatar name={person.name} src={person.avatar} size={68} />
            <b>{person.name}</b>
            <small>{handle(person.username)}</small>
          </div>
          <div className="tt-account-code-qr">
            <QrCode value={link} size={212} label={`QR code for ${handle(person.username)}'s profile`} />
          </div>
          <div className="tt-account-perf" ref={perf} />
          <div className="tt-account-code-stub">
            <span>
              <small>Profile link</small>
              <b>{link.replace(/^https?:\/\//, "")}</b>
            </span>
            <i className="tt-account-code-word">TripTribe</i>
          </div>
        </div>
      </div>
      <p className="tt-account-code-help">Point a phone camera at the code. It opens your profile, where they can add you to their tribe.</p>
      <div className="tt-account-code-acts">
        <Button variant="primary" icon="share" onClick={() => shareProfile({ ...person, mine: true, notify })}>Share profile</Button>
        <Button variant="secondary" icon="link" onClick={copy}>Copy link</Button>
      </div>
    </div>
  );
}
