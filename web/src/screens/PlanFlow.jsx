import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "../app/context.js";
import { inr, todayIso } from "../app/format.js";
import { Button } from "../kit/Button";
import { TTIcon } from "../kit/icons";
import {
  STEPS, stepOf, routeOf, nextOf, freshDraft, mergePrefill, loadDraft, saveDraft, clearDraft, takePrefill,
  firstUnanswered, answer, perDayOf,
} from "./plan/draft.js";
import { tripDays, nightsLabel } from "./plan/dates.js";
import { dayCost } from "./plan/budget.js";
import { planDepth, stepsBack } from "./plan/building.js";
import { Progress, Ticket } from "./plan/Ticket";
import { Where } from "./plan/Where";
import { When } from "./plan/When";
import { Who } from "./plan/Who";
import { Vibe } from "./plan/Vibe";
import { Budget } from "./plan/Budget";
import { Building } from "./plan/Building";

const ORDER = [...STEPS, "building"];
const BODY = { where: Where, when: When, who: Who, vibe: Vibe, budget: Budget };
const QUESTION = {
  where: ["Where are we", "going?"],
  when: ["When are you", "going?"],
  who: ["Who's", "coming?"],
  vibe: ["What's the", "vibe?"],
  budget: ["What's the", "budget?"],
};
const store = () => window.sessionStorage;
const navStack = () => {
  try {
    return JSON.parse(store().getItem("tt.navstack")) || [];
  } catch {
    return [];
  }
};

// Plan a trip: one question per screen (plan, plan/when, plan/who, plan/vibe, plan/budget),
// then plan/building. Each step is its own route, so this remounts on every step and the
// draft lives in sessionStorage, written as soon as it changes.
export default function PlanFlow({ route }) {
  const { data, go, back } = useApp();
  const today = todayIso();
  const step = stepOf(route);
  const jump = useRef(false);
  const [draft, setDraft] = useState(() => {
    const prefill = takePrefill(store());
    if (!prefill) return loadDraft(store(), data, today);
    jump.current = true;
    const d = mergePrefill(freshDraft(data), prefill, data, today);
    saveDraft(store(), d);
    return d;
  });
  const current = useRef(draft);
  const head = useRef(null);

  const update = (patch) => {
    const next = { ...current.current, ...(typeof patch === "function" ? patch(current.current) : patch) };
    current.current = next;
    saveDraft(store(), next);
    setDraft(next);
  };

  // A prefill jumps to the first unanswered step; a step whose earlier answers are
  // missing (a reload, or back after the trip was made) goes back to the first gap.
  useLayoutEffect(() => {
    const first = firstUnanswered(current.current, today);
    if (jump.current) {
      jump.current = false;
      const target = first || "budget";
      if (target !== step) go(routeOf(target));
      return;
    }
    if (first && ORDER.indexOf(first) < ORDER.indexOf(step)) {
      history.replaceState(null, "", "#" + routeOf(first));
      go(routeOf(first));
    }
  }, []);

  useEffect(() => {
    head.current?.focus({ preventScroll: true });
  }, []);

  const proceed = (patch) => {
    update((d) => answer({ ...d, ...patch }, step));
    go(routeOf(nextOf(step)));
  };

  // Close: leave the whole flow, not just this step.
  const leave = () => {
    clearDraft(store());
    const stack = navStack();
    const k = planDepth(stack);
    if (k <= 1) back("home");
    else if (stack.length > k) history.go(-k);
    else go("home");
  };

  // The trip exists: rewind the plan steps out of history and open the trip in their place,
  // so back from the trip returns to where planning started.
  const finish = (id, tab = "") => {
    const to = `trip/${id}${tab ? "/" + tab : ""}`;
    const k = planDepth(navStack());
    if (location.hash !== "#plan/building" || k < 2) return go(to);
    let landed = false;
    const land = () => {
      if (landed) return;
      landed = true;
      window.removeEventListener("popstate", land);
      history.replaceState(null, "", "#" + to);
      go(to);
    };
    window.addEventListener("popstate", land);
    setTimeout(land, 700);
    history.go(-(k - 1));
  };

  const fix = (s) => {
    const n = stepsBack(navStack(), routeOf(s));
    if (n > 0) history.go(-n);
    else go(routeOf(s));
  };

  if (step === "building") {
    if (firstUnanswered(draft, today)) return <div className="tt-plan" />;
    return <Building draft={draft} onDone={finish} onFix={fix} />;
  }

  const days = tripDays(draft);
  const anchor = dayCost(data, draft.city);
  const cta = {
    where: { ok: !!draft.city, hint: "Pick a city to continue" },
    when: { ok: !!draft.date, hint: "Pick your dates", sub: nightsLabel(days), patch: { end: draft.end || draft.date } },
    who: { ok: !!draft.group, hint: "Pick who's coming" },
    vibe: { ok: true },
    budget: { ok: true, label: "Build my trip", icon: "spark", patch: { perDay: perDayOf(draft, data) } },
  }[step];
  const sub = {
    vibe: `Pick as many as you like.${data?.style || data?.dna?.interests ? " We start from your travel style." : ""}`,
    budget: anchor ? (
      <>
        Per person, per day. {draft.city} usually runs from <b>{inr(anchor)} a day</b>.
      </>
    ) : (
      "Per person, per day: food, rides, tickets and treats."
    ),
  }[step];
  const Body = BODY[step];
  const [light, bold] = QUESTION[step];

  return (
    <div className={"tt-plan tt-plan-" + step}>
      <div className="tt-plan-g">
        <Progress step={step} onClose={leave} />
        <Ticket draft={draft} data={data} step={step} />
        <h1 className="tt-plan-q" ref={head} tabIndex={-1}>
          {light} <b>{bold}</b>
        </h1>
        {sub && <p className="tt-plan-qs">{sub}</p>}
        <Body draft={draft} update={update} data={data} today={today} />
      </div>
      <div className="tt-plan-foot">
        <Button variant="cta" className="tt-plan-cta" disabled={!cta.ok} onClick={() => proceed(cta.patch)}>
          {cta.ok ? (
            <>
              {cta.label || "Continue"}
              {cta.sub && <em>· {cta.sub}</em>}
              <TTIcon name={cta.icon || "arrow"} size={21} />
            </>
          ) : (
            cta.hint
          )}
        </Button>
      </div>
    </div>
  );
}
