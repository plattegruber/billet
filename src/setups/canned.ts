// Canned changes the scripted foreman makes, shared by the setups.

/** Per repo, a small believable change for a free-text ask. */
export const EDITS: Record<string, { path: string; old: string; next: string; tests: string }> = {
  blog: {
    path: "src/styles/global.css",
    old: `:root {\n  color-scheme: light;\n}`,
    next: `:root {\n  color-scheme: light dark;\n}\nbody {\n  background: Canvas;\n  color: CanvasText;\n}`,
    tests: "18 passed (3.1s)",
  },
  "garden-pi": {
    path: "garden/config.toml",
    old: `[valve]\nmax_minutes = 20`,
    next: `[valve]\nmax_minutes = 20\nmin_gap_hours = 6`,
    tests: "41 passed (8.4s)",
  },
  ledger: {
    path: "src/cli.rs",
    old: `#[arg(long)]\nmonth: Option<String>,`,
    next: `#[arg(long)]\nmonth: Option<String>,\n#[arg(long, default_value_t = false)]\njson: bool,`,
    tests: "212 passed (11.0s)",
  },
  homelab: {
    path: "hosts/rack/services.nix",
    old: `services.grafana.enable = true;`,
    next: `services.grafana.enable = true;\nservices.grafana.settings.server.root_url = "https://graphs.home";`,
    tests: "nix flake check: ok (22s)",
  },
  dotfiles: {
    path: "zsh/aliases.zsh",
    old: `alias g=git`,
    next: `alias g=git\nalias gs="git status -sb"`,
    tests: "shellcheck: clean",
  },
  "recipe-box": {
    path: "src/search.ts",
    old: `return recipes.filter((r) => r.title.includes(q));`,
    next: `const needle = q.toLowerCase();\nreturn recipes.filter((r) => r.title.toLowerCase().includes(needle));`,
    tests: "96 passed (14.2s)",
  },
};
