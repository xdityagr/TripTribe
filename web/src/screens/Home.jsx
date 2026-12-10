import React, { useMemo, useState } from "react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { failure } from "../app/signin.js";
import { todayIso } from "../app/format.js";
import { useSaved } from "../app/saved.js";
import { HomeHeader } from "./home/Header";
import { CitySheet } from "./home/CitySheet";
import { FirstTripCard, MoodTiles, NextTripCard, SeasonDeck, SectionHead, WeekendRail } from "./home/Cards";
import { GemRows, JoinDays, StyleCard } from "./home/Lists";
import { useCommunity, useHere, useWeather } from "./home/hooks.js";
import { PREFILL_KEY, chipPrefill, mergePrefill, parseAsk } from "./home/ask.js";
import { gemList, headerFocus, insteadOfHere, joinDays, moodTiles, nextTrip, seasonPicks, spreadByCity, styleStamps, tripInCity } from "./home/pick.js";
import { coordsOf, weekendRail } from "./home/travel.js";
import { describeStyle } from "./home/styles.js";
import { cityPhoto } from "../app/photos.js";

// Home: melt header, ask bar, next trip, popular, moods, weekend rail, join a day, hidden gems, travel style.
export default function Home() {
  const { data, go, notify } = useApp();
  const saved = useSaved();
  const today = todayIso();
  const month = +today.slice(5, 7);
  const catalogue = data.cities || {};
  const cityNames = useMemo(() => Object.keys(catalogue), [catalogue]);
  const places = data.places || {};
  const trips = data.trips || [];

  // "You're in" snaps to any city we know: the home-city list as well as the trip catalogue.
  const known = useMemo(() => ({ ...(data.home_cities || {}), ...catalogue }), [data.home_cities, catalogue]);
  const here = useHere(known);
  const hereCity = here.status === "here" ? here.city : null;
  // The home city from the profile, when we have its photo to show.
  const homeCity = data.home && !cityPhoto(data.home).fallback ? data.home : null;
  const next = nextTrip(trips, today);
  const picks = seasonPicks(data.city_info, catalogue, month, [next?.city, hereCity, homeCity].filter(Boolean));
  const focus = headerFocus({ here: hereCity, home: homeCity, trips, seasonCity: picks[0], today });
  const weather = useWeather(focus.city);
  // The deck skips the city already in the header.
  const deck = (picks.length > 1 && picks[0] === focus.city ? picks.slice(1) : picks).slice(0, 3);

  const homeEntry = data.home ? data.home_cities?.[data.home] || catalogue[data.home] : null;
  const rail = weekendRail(coordsOf(homeEntry), catalogue);
  const moods = useMemo(() => moodTiles(places, cityNames), [places, cityNames]);
  const gems = spreadByCity(gemList(places, [next?.city, hereCity].filter(Boolean), cityNames), 3);
  const style = describeStyle(data.style);
  const stamps = styleStamps(trips, today);
  const placeCount = trips.reduce((n, t) => n + (typeof t.stops === "number" ? t.stops : 0), 0);

  const community = useCommunity(cityNames);
  const joins = community.posts ? joinDays(community.posts, today, 3) : null;
  const [joining, setJoining] = useState(null);
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(null);
  const [added, setAdded] = useState([]);

  const startPlan = (prefill) => {
    try {
      sessionStorage.setItem(PREFILL_KEY, JSON.stringify(prefill || {}));
    } catch {}
    go("plan");
  };
  const askOpts = { cities: cityNames, today, holidays: data.holidays, longWeekends: data.long_weekends };
  const onAsk = (text) => startPlan(parseAsk(text, askOpts));
  const onChip = (key) => startPlan(mergePrefill(chipPrefill(key, askOpts)));
  const chips = { weekend: true, friends: true, budget: true, long: !!chipPrefill("long", askOpts) };

  const onLocate = async () => {
    const r = await here.locate();
    const instead = insteadOfHere(headerFocus({ here: null, home: homeCity, trips, seasonCity: picks[0], today }));
    if (r.status === "away") notify(`You're not near one of our cities yet, so Home shows ${instead}.`);
    else if (r.status === "unsupported") notify("This browser can't share your location.");
    else if (r.status === "denied") notify("Location is blocked for this site. You can allow it in your browser settings.");
    else if (r.status === "error") notify("Couldn't find your location just now. Try again in a moment.");
  };

  const onJoin = async (post) => {
    setJoining(post.id);
    try {
      await api("community/" + encodeURIComponent(post.id), { op: "request" });
      community.setPosts((list) => list.map((p) => (p.id === post.id ? { ...p, status: "Requested" } : p)));
      notify(`Asked ${post.host || "the host"} if you can join. You'll hear back in Tribe.`, { label: "Tribe", onPress: () => go("community") });
    } catch (e) {
      notify(...failure(e, go)); // a guest gets a Sign in button
    } finally {
      setJoining(null);
    }
  };

  // + on a hidden gem: add it to your next trip in that city, else save it.
  const onAddGem = async (place) => {
    const trip = tripInCity(trips, place.city, today);
    if (!trip) {
      const now = saved.togglePlace(place.id);
      setAdded((a) => (now ? [...a, place.id] : a.filter((x) => x !== place.id)));
      notify(now ? `Saved ${place.name}. It'll be waiting when you plan ${place.city}.` : `Removed ${place.name} from saved.`);
      return;
    }
    setAdding(place.id);
    const view = { label: "View", onPress: () => go("trip/" + trip.id) };
    try {
      let t = await api("trips/" + trip.id);
      if ((t.days || []).some((d) => d.some((s) => s.id === place.id))) {
        setAdded((a) => [...a, place.id]);
        return notify(`${place.name} is already in ${trip.title}.`, view);
      }
      let retried = false;
      // The first day it fits on, in order. A failed add leaves the version as it was.
      for (let day = 0; day < (t.days || []).length; day++) {
        try {
          t = await api(`trips/${trip.id}/action`, { op: "add", place: place.id, version: t.version, day });
          setAdded((a) => [...a, place.id]);
          return notify(`Added ${place.name} to day ${day + 1} of ${trip.title}.`, view);
        } catch (e) {
          if (e.status === 409 && !retried) {
            // someone else just edited the trip: fetch it again and retry this day once
            retried = true;
            t = await api("trips/" + trip.id);
            day--;
          } else if (e.status !== 400) throw e;
        }
      }
      notify(`${place.name} doesn't fit any day as planned. Open the trip to make room.`, { label: "Open", onPress: view.onPress });
    } catch (e) {
      notify(e.message);
    } finally {
      setAdding(null);
    }
  };

  const openGuide = (city) => go("guide/" + encodeURIComponent(city));
  const isSaved = (id) => saved.places.includes(id) || added.includes(id);

  return (
    <div className="tt-home">
      <HomeHeader
        name={data.name}
        avatar={data.account?.avatar}
        focus={focus}
        today={today}
        weather={weather}
        here={here}
        onLocate={onLocate}
        onPickCity={() => setPicking(true)}
        onProfile={() => go("profile")}
        onAsk={onAsk}
        onChip={onChip}
        chips={chips}
        askCity={deck[0] || picks[0]}
        firstTrip={trips.length === 0}
      />

      <CitySheet open={picking} onClose={() => setPicking(false)} current={focus.city} manual={here.manual} located={here.located}
        homeCities={data.home_cities} catalogue={catalogue} home={data.home} onChoose={here.choose} onLocate={onLocate} />

      <div className="tt-home-body">
        <section className="tt-home-lead" aria-label={next ? "Your next trip" : "Plan a trip"}>
          {next ? (
            <NextTripCard trip={next} today={today} onOpen={() => go("trip/" + next.id)} />
          ) : (
            <FirstTripCard city={deck[1] || deck[0] || picks[0]} first={trips.length === 0} onPlan={() => startPlan({})} />
          )}
        </section>

        <section aria-labelledby="tt-home-season">
          <SectionHead id="tt-home-season" title="Popular this season" />
          <SeasonDeck picks={deck} places={places} cities={catalogue} cityInfo={data.city_info}
            saved={saved.cities} onToggleSave={(c) => {
              const on = saved.toggleCity(c);
              notify(on ? `Saved ${c}.` : `Removed ${c} from saved.`);
            }} onOpen={openGuide} />
        </section>

        <section aria-labelledby="tt-home-moods">
          <SectionHead id="tt-home-moods" title="Travel by mood" />
          <MoodTiles tiles={moods} onOpen={(t) => openGuide(t.city)} />
        </section>

        {rail.length > 0 && (
          <section aria-labelledby="tt-home-weekend">
            <SectionHead id="tt-home-weekend" title={`Weekend from ${data.home}`} sub="Two days, door to door" />
            <WeekendRail rows={rail} onOpen={openGuide} />
          </section>
        )}

        <section aria-labelledby="tt-home-joins">
          <SectionHead id="tt-home-joins" title="Join a day" sub="Travellers with a spare seat in their plans"
            action={joins?.length ? "See all" : null} onAction={() => go("community")} />
          <JoinDays posts={joins} busy={joining} onJoin={onJoin} onHost={() => go("community")} />
        </section>

        {gems.length > 0 && (
          <section aria-labelledby="tt-home-gems">
            <SectionHead id="tt-home-gems" title="Hidden gems" sub="Quiet places locals love" />
            <GemRows gems={gems} done={gems.filter((g) => isSaved(g.id)).map((g) => g.id)} busy={adding}
              onAdd={onAddGem} onOpen={(p) => go("place/" + p.id)} />
          </section>
        )}

        <section className="tt-home-stylewrap" aria-label="Your travel style">
          <StyleCard style={style} stamps={stamps} today={today} tripCount={trips.length} placeCount={placeCount}
            onOpen={() => go("profile")} />
        </section>
      </div>
    </div>
  );
}
