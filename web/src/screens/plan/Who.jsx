import React, { useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { TTIcon } from "../../kit/icons";
import { IconButton } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { Stepper } from "../../kit/Stepper";
import { springs } from "../../kit/motion.js";
import { Monogram } from "../../app/common.jsx";
import { GROUPS, MAX_PEOPLE, members, nameProblem, organiserName, setCount, setGroup, keepNames } from "./people.js";

function NameField({ list, index, initial, onDone }) {
  const [value, setValue] = useState(initial);
  const problem = nameProblem(list, index, value);
  const save = () => onDone(problem ? null : value.trim());
  return (
    <span className="tt-plan-name is-edit">
      <input className="tt-plan-name-in" autoFocus value={value} maxLength={41} enterKeyHint="done" placeholder={`Friend ${index + 1}`}
        aria-label={`Name of traveller ${index + 1}`} aria-invalid={!!problem} aria-describedby={problem ? "tt-plan-name-err" : undefined}
        onChange={(e) => setValue(e.target.value)} onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") onDone(null);
        }} />
      <IconButton icon="check" label="Save name" size={16} className="tt-plan-name-ok" disabled={!!problem}
        onPointerDown={(e) => e.preventDefault()} onClick={save} />
      {problem && (
        <span id="tt-plan-name-err" className="tt-plan-name-err" role="alert">
          {problem}
        </span>
      )}
    </span>
  );
}

function Names({ draft, update, organiser }) {
  const [editing, setEditing] = useState(null);
  const list = members(organiser, draft.count, draft.names);
  const done = (i) => (name) => {
    setEditing(null);
    if (name === null) return;
    const names = { ...draft.names };
    if (name) names[i] = name;
    else delete names[i];
    update({ names });
  };
  return (
    <div className="tt-plan-names">
      <p className="tt-plan-lab">
        <span>
          Names <em>optional</em>
        </span>
      </p>
      <div className="tt-plan-namelist">
        <AnimatePresence initial={false}>
          {list.map((n, i) => (
            <m.span key={i} className="tt-plan-name-slot" layout="position" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }} transition={springs.press}>
              {i === 0 ? (
                <span className="tt-plan-name is-you">
                  <Monogram name={n} size={30} you />
                  <span>{n}</span>
                  <em>you</em>
                </span>
              ) : editing === i ? (
                <NameField list={list} index={i} initial={draft.names[i] || ""} onDone={done(i)} />
              ) : (
                <Pressable className={"tt-plan-name" + (draft.names[i] ? "" : " is-default")} onClick={() => setEditing(i)}
                  aria-label={`${n}. Tap to ${draft.names[i] ? "rename" : "add a name"}`}>
                  {draft.names[i] ? (
                    <Monogram name={n} size={30} />
                  ) : (
                    <span className="tt-plan-name-add">
                      <TTIcon name="plus" size={15} />
                    </span>
                  )}
                  <span>{n}</span>
                </Pressable>
              )}
            </m.span>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function Who({ draft, update, data }) {
  const organiser = organiserName(data);
  const apply = (next) => update({ ...next, names: keepNames(draft.names, next.count) });
  return (
    <>
      <div className="tt-plan-groups">
        {GROUPS.map((g) => {
          const on = draft.group === g.value;
          return (
            <Pressable key={g.value} className={"tt-plan-group" + (on ? " is-on" : "")} aria-pressed={on} onClick={() => apply(setGroup(draft, g.value))}>
              <TTIcon name={g.icon} size={29} />
              <span>
                <b>{g.value}</b>
                <small>{g.sub}</small>
              </span>
              {on && (
                <m.span className="tt-plan-ok" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={springs.press}>
                  <TTIcon name="check" size={14} />
                </m.span>
              )}
            </Pressable>
          );
        })}
      </div>

      <div className="tt-plan-row">
        <span>
          <b>How many?</b>
          <small>Including you</small>
        </span>
        <Stepper value={draft.count} min={1} max={MAX_PEOPLE} label="How many travellers" onChange={(n) => apply(setCount(draft, n))} />
      </div>

      {draft.count > 1 && <Names draft={draft} update={update} organiser={organiser} />}

      <Pressable className={"tt-plan-row tt-plan-together" + (draft.together ? " is-on" : "")} aria-pressed={draft.together}
        onClick={() => update({ together: !draft.together })}>
        <span>
          <b>Plan together</b>
          <small>
            {draft.together
              ? "Once your plan is built, you'll get an invite link to share. Friends who open it can add ideas."
              : "Send a link so friends can add ideas"}
          </small>
        </span>
        <span className="tt-plan-inv">
          <TTIcon name={draft.together ? "check" : "link"} size={21} />
        </span>
      </Pressable>
    </>
  );
}
