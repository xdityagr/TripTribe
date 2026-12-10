const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
const root = __dirname;
// Resolve through Node so the build works in workspaces with restricted parent directories.
// Bare imports prefer the package's ES module entry ("import" in its exports map) so
// esbuild can tree-shake it; packages without one fall back to Node's require resolution.
const CONDITIONS = ["browser", "import", "module", "default"];
const pick = (target) => {
  if (typeof target === "string") return target;
  if (Array.isArray(target)) return target.map(pick).find(Boolean);
  if (target && typeof target === "object")
    for (const c of CONDITIONS) if (c in target) {
      const hit = pick(target[c]);
      if (hit) return hit;
    }
  return null;
};
const packageDir = (name, base) => {
  for (let dir = base; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name);
    if (fs.existsSync(path.join(candidate, "package.json"))) return candidate;
    if (path.dirname(dir) === dir) return null;
  }
};
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const esmEntry = (id, base) => {
  const m = id.match(/^((?:@[^/]+\/)?[^/]+)(\/.*)?$/);
  const dir = m && packageDir(m[1], base);
  if (!dir) return null;
  const pkg = readJson(path.join(dir, "package.json"));
  const sub = m[2] ? "." + m[2] : ".";
  let rel = null;
  if (pkg.exports) {
    const map = typeof pkg.exports === "string" || !Object.keys(pkg.exports)[0]?.startsWith(".")
      ? { ".": pkg.exports } : pkg.exports;
    rel = map[sub] !== undefined ? pick(map[sub]) : null;
  } else if (sub === "." && pkg.module) rel = pkg.module;
  if (!rel || !/\.m?js$/.test(rel)) return null;
  return path.join(dir, rel);
};
// The nearest package.json that names a package says whether its files have side effects.
const sideEffectsOf = (() => {
  const cache = new Map();
  return (file) => {
    if (!file.includes(`${path.sep}node_modules${path.sep}`)) return undefined;
    for (let dir = path.dirname(file); path.dirname(dir) !== dir; dir = path.dirname(dir)) {
      if (cache.has(dir)) return cache.get(dir);
      const pj = path.join(dir, "package.json");
      if (fs.existsSync(pj)) {
        const pkg = readJson(pj);
        if (!pkg.name) continue;
        const value = pkg.sideEffects === false ? false : undefined;
        cache.set(dir, value);
        return value;
      }
    }
    return undefined;
  };
})();
// Screens load as separate chunks: the first visit downloads the shell and Home, and
// main.jsx fetches the rest when the browser is idle. Old chunks are cleared first.
const out = path.join(root, "web/public");
fs.rmSync(path.join(out, "chunks"), { recursive: true, force: true });
esbuild
  .build({
    absWorkingDir: root,
    entryPoints: ["./web/src/main.jsx"],
    bundle: true,
    splitting: true,
    format: "esm",
    outdir: out,
    entryNames: "app",
    chunkNames: "chunks/[name]-[hash]",
    minify: true,
    legalComments: "eof",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "workspace-files",
        setup(build) {
          build.onResolve({ filter: /.*/ }, (args) => {
            const base = args.importer ? path.dirname(args.importer) : root;
            const resolve = (id) => require.resolve(id, { paths: [base] });
            let file;
            if (args.path.startsWith(".")) {
              const candidate = path.resolve(base, args.path);
              file = fs.existsSync(candidate + ".jsx")
                ? candidate + ".jsx"
                : resolve(candidate);
            } else file = esmEntry(args.path, base) || resolve(args.path);
            file = fs.realpathSync(file); // one copy per module, even through symlinks or junctions
            return { path: file, namespace: "source", sideEffects: sideEffectsOf(file) };
          });
          build.onLoad({ filter: /.*/, namespace: "source" }, (args) => ({
            contents: fs.readFileSync(args.path, "utf8"),
            loader: args.path.endsWith(".jsx") ? "jsx" : "js",
          }));
        },
      },
    ],
  })
  .catch(() => {
    process.exitCode = 1;
  });
