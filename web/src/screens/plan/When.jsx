import React, { useMemo, useState } from "react";
import { Calendar } from "../../kit/Calendar";
import { Chip } from "../../kit/Chip";
import { holidayMarks, weekendChips, fitRange, compactRange, tripDays, leaveLabel } from "./dates.js";

export function When({ draft, update, data, today }) {
  const marks = useMemo(() => holidayMarks(data?.holidays), [data?.holidays]);
  const chips = weekendChips(data?.long_weekends, today);
  // Remounting the calendar shows the month a quick pick lands in.
  const [shown, setShown] = useState(0);

  const onChange = ({ start, end }) => {
    if (start && !end && draft.daysHint) update({ ...fitRange(start, draft.daysHint), daysHint: null });
    else update({ date: start, end });
  };
  const quick = (c) => {
    update({ date: c.date, end: c.end, daysHint: null });
    setShown((n) => n + 1);
  };

  return (
    <>
      <div className="tt-plan-cal">
        <Calendar key={shown} value={{ start: draft.date, end: draft.end }} onChange={onChange} today={today} marks={marks} maxDays={7} />
      </div>
      {Object.keys(marks).length > 0 && (
        <p className="tt-plan-note">
          <i />
          Holidays are marked, so long weekends stand out
        </p>
      )}
      <div className="tt-plan-qchips" role="group" aria-label="Quick dates">
        {chips.map((c) => (
          <Chip key={c.key} className="tt-plan-qchip" selected={draft.date === c.date && draft.end === c.end} onToggle={() => quick(c)}>
            {c.label}
            <em>{compactRange(c.date, tripDays(c)) + (c.leave ? " · " + leaveLabel(c.leave) : "")}</em>
          </Chip>
        ))}
      </div>
    </>
  );
}
