import { createContext, useContext } from "react";

// { data, reload, route, go, back, notify }
//   data:   /api/home payload (cities, places, trips, name, home, ...)
//   reload: () => Promise<data>
//   go:     (route) => void          e.g. go("trip/" + id + "/money")
//   back:   (fallback = "home") => void   history back when there is somewhere to go
//   notify: (text, action?) => void  toast; action = { label, onPress }
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
