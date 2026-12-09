const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");
const root = __dirname;
// Resolve through Node so the build works in workspaces with restricted parent directories.
esbuild
  .build({
    stdin: { contents: 'import "./web/src/main.jsx"', resolveDir: root },
    bundle: true,
    minify: true,
    legalComments: "eof",
    define: { "process.env.NODE_ENV": '"production"' },
    write: false,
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
            } else file = resolve(args.path);
            return { path: file, namespace: "source" };
          });
          build.onLoad({ filter: /.*/, namespace: "source" }, (args) => ({
            contents: fs.readFileSync(args.path, "utf8"),
            loader: args.path.endsWith(".jsx") ? "jsx" : "js",
          }));
        },
      },
    ],
  })
  .then((result) =>
    fs.writeFileSync(
      path.join(root, "web/public/app.js"),
      result.outputFiles[0].contents,
    ),
  )
  .catch(() => {
    process.exitCode = 1;
  });
