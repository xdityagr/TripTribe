// MapLibre's Web Worker, bundled as a chunk of its own; the map starts its workers from this
// module's URL. On the main thread, importing it only defines classes: the worker code starts
// itself only when it runs inside a worker.
import "maplibre-gl/dist/maplibre-gl-worker.mjs";

export const workerUrl = import.meta.url;
