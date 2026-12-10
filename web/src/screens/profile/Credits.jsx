import React from "react";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { cityPhoto, photoCredits } from "../../app/photos.js";

// Photo credits: every photo in the app with its author, licence and source, as the licences ask.
export function CreditsSheet({ open, onClose }) {
  const credits = photoCredits();
  return (
    <Sheet open={open} onClose={onClose} title="Photo credits">
      <p className="tt-profile-sheet-lead">
        The city photos come from Wikimedia Commons. Thank you to the photographers who share their work.
      </p>
      <ul className="tt-profile-credits">
        {credits.map((c) => {
          const p = cityPhoto(c.city);
          return (
            <li key={c.city} className="tt-profile-credit">
              <img src={p.small || p.src} alt="" loading="lazy" style={{ objectPosition: p.position }} />
              <span className="tt-profile-credit-tx">
                <b>{c.city}</b>
                {c.caption && <small className="tt-profile-credit-cap">{c.caption}</small>}
                <small>Photo by {c.author}</small>
                <span className="tt-profile-credit-links">
                  {c.source && (
                    <a className="tt-profile-credit-a" href={c.source} target="_blank" rel="noopener noreferrer">
                      Source
                      <TTIcon name="arrowne" size={14} />
                    </a>
                  )}
                  {c.licenceUrl ? (
                    <a className="tt-profile-credit-a" href={c.licenceUrl} target="_blank" rel="noopener noreferrer">
                      {c.licence}
                      <TTIcon name="arrowne" size={14} />
                    </a>
                  ) : (
                    c.licence && <span className="tt-profile-credit-a is-plain">{c.licence}</span>
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
