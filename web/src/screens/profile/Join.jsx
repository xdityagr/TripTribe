import React, { useRef } from "react";
import { cityPhoto } from "../../app/photos.js";
import { Button } from "../../kit/Button";
import { Glyph } from "../people/Glyph";
import { useNotch } from "../people/hooks.js";

const PERKS = [
  { icon: "trips", text: "Your trips, journals and money on every phone" },
  { icon: "at", text: "A @username, so friends can add you to trips" },
  { icon: "camera", text: "Post photos and stories to your Tribe" },
];

// For guests: a ticket that sells the account in three lines, then one button.
export function CreateAccountCard({ city, onCreate, title = "Make it yours", compact = false }) {
  const card = useRef(null), perf = useRef(null);
  useNotch(card, perf, []);
  const photo = cityPhoto(city || "Kochi");
  return (
    <section className={"tt-profile-join-w" + (compact ? " is-compact" : "")} aria-labelledby="tt-profile-join-t">
      <div className="tt-profile-join" ref={card}>
        <div className="tt-profile-join-win" style={{ backgroundImage: `url(${photo.small || photo.src})`, backgroundPosition: photo.position }}>
          <span className="tt-profile-join-chip">Free · takes a minute</span>
          <span className="tt-profile-join-k">TripTribe account</span>
          <h2 id="tt-profile-join-t" className="tt-profile-join-t">{title}</h2>
        </div>
        {!compact && (
          <ul className="tt-profile-join-perks">
            {PERKS.map((p) => (
              <li key={p.icon}>
                <Glyph name={p.icon} size={20} />
                <span>{p.text}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="tt-profile-perf" ref={perf} />
        <Button variant="cta" className="tt-profile-join-btn" onClick={onCreate}>
          Create your account
        </Button>
        <p className="tt-profile-join-note">Everything you've planned here comes with you.</p>
      </div>
    </section>
  );
}
