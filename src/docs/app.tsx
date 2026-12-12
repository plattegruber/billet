import { useEffect, useState } from "react";
import {
  AgentCard,
  Badge,
  Button,
  CycleStrip,
  FactoryFloor,
  FlowRibbon,
  IsoAgent,
  IsoBeacon,
  IsoBox,
  IsoConveyor,
  IsoFloor,
  IsoLabel,
  IsoPipe,
  IsoScene,
  IsoStack,
  IsoStation,
  Kbd,
  LoadMatrix,
  LogStream,
  Meter,
  Panel,
  Pipeline,
  RunTape,
  Sparkline,
  Stamp,
  Stat,
  StatusLamp,
  STATUSES,
  Switch,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Texture,
  Tooltip,
  TrendChart,
  WorkOrderList,
  YieldGauge,
  cn,
  formatDuration,
  formatNumber,
  type Status,
  type TextureKind,
  type Verdict,
} from "@/index";
import { useFactorySim } from "./sim";

const HOURS = Array.from({ length: 24 }, (_, i) => `${String((i + 15) % 24).padStart(2, "0")}:00`);

export function App() {
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [live, setLive] = useState(true);
  const sim = useFactorySim(live);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  const yieldRatio = sim.shipped / sim.entered;
  const sorted = [...sim.cycle].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length / 2)];
  const wip = sim.stations.reduce((n, s) => n + (s.queue ?? 0), 0);

  return (
    <div className="tx-grain min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-20 border-b border-ink bg-paper/90 backdrop-blur-sm">
        <div className="mx-auto flex h-12 max-w-[1180px] items-center gap-4 px-5">
          <a href="#top" className="flex items-center gap-2 outline-none focus-visible:focus-ring">
            <Mark />
            <span className="font-label text-lg font-bold tracking-[0.18em] uppercase">Billet</span>
          </a>
          <nav className="label ml-4 hidden gap-4 text-ink-3 md:flex">
            {[["#foundations", "Foundations"], ["#components", "Components"], ["#charts", "Charts"], ["#iso", "Isometric"], ["#agents", "For agents"]].map(([href, label]) => (
              <a key={href} href={href} className="outline-none transition-colors hover:text-ink focus-visible:focus-ring">{label}</a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <Switch isSelected={live} onChange={setLive}><span className="label"><span className="max-sm:hidden">Line </span>running</span></Switch>
            <Switch isSelected={dark} onChange={setDark}><span className="label">Night<span className="max-sm:hidden"> shift</span></span></Switch>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-1 mx-auto flex max-w-[1180px] flex-col gap-20 px-5 pt-10 pb-24">
        {/* ── Hero ── */}
        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <span className="label text-signal">UI kit for software factories · v0.1</span>
            <h1 className="max-w-3xl text-4xl leading-[1.1] font-medium tracking-tight text-balance md:text-5xl">
              Raw stock for the people building the machines that build software.
            </h1>
            <p className="max-w-2xl text-base leading-7 text-ink-2">
              Billet is a component library for agent fleets, pipelines and work queues: controls, textured charts and an
              isometric kit that draws the state of your line. Plain React, TypeScript and Tailwind v4. You copy the source and own it.
            </p>
          </div>

          <Panel
            code="A-00"
            title="Line 1 · live"
            flush
            actions={
              <>
                {sim.incident && <Badge tone={sim.incident.kind === "failed" ? "fail" : "warn"} variant="solid">{sim.incident.kind === "failed" ? "Test failing" : "Awaiting approval"}</Badge>}
                <StatusLamp status={live ? (sim.incident ? sim.incident.kind : "running") : "idle"} label={live ? undefined : "Paused"} />
              </>
            }
          >
            <div className="tx-grid flex justify-center overflow-x-auto px-2 py-4 text-ink">
              <FactoryFloor
                title="LINE 1 — MAIN"
                stations={live ? sim.stations : sim.stations.map((s) => ({ ...s, status: s.variant === "dock" ? s.status : ("idle" as Status) }))}
                rework={{ from: "test", to: "build", active: sim.incident?.station === "test" }}
                className="shrink-0"
              />
            </div>
            <div className="grid grid-cols-2 border-t border-line md:grid-cols-4">
              <Stat className="border-line p-3.5 md:border-r" label="Shipped today" value={formatNumber(sim.shipped)} unit="PRs" delta={0.124}>
                <Sparkline data={sim.throughput} label="Throughput, last 24 hours" format={(v) => `${v}/h`} />
              </Stat>
              <Stat className="border-line p-3.5 md:border-r" label="First-pass yield" value={(yieldRatio * 100).toFixed(1)} unit="%" delta={-0.011}>
                <Meter size="sm" value={yieldRatio} target={0.95} tone={yieldRatio < 0.93 ? "warn" : "ok"} aria-label="Yield vs target" />
              </Stat>
              <Stat className="border-line p-3.5 md:border-r" label="Cycle time p50" value={formatDuration(p50)} delta={-0.082} lowerIsBetter>
                <Sparkline data={sim.cycle.slice(-30)} tone="info" label="Recent cycle times" format={(v) => formatDuration(v)} />
              </Stat>
              <Stat className="p-3.5" label="Work in progress" value={String(wip)} unit="orders" delta={0}>
                <Meter size="sm" value={wip / 50} tone="info" active={live} valueLabel={`${wip} / 50`} aria-label="WIP limit" />
              </Stat>
            </div>
          </Panel>
        </section>

        {/* ── Principles ── */}
        <section className="grid gap-x-8 gap-y-6 md:grid-cols-3">
          {[
            ["Motion means compute", "Only things that are actively working move. A pulsing lamp, a flowing belt, a rolling digit: each one is a fact. Nothing animates for decoration, and all of it stops under reduced-motion."],
            ["Texture carries meaning", "Hatch is in progress. Cross-hatch is scrap. Dots are waiting. The same three textures mean the same thing on a button, a chart and a machine, so state never depends on colour alone."],
            ["One loud colour", "The page is ink on paper. Signal orange is reserved for what is moving right now, and status colours for status. If everything is orange, the line is on fire."],
            ["Drawn, not floated", "Hairlines, registration ticks and hard offsets instead of blur shadows and glass. Elevation is two pixels of travel that a button physically spends when you press it."],
            ["One vocabulary", "Six states: idle, queued, running, blocked, failed, done. Every component takes the same `status` prop and renders it the same way, in 2D and in isometric."],
            ["Readable by agents", "Flat files, literal class names, semantic tokens, one prop shape per idea, and an AGENTS.md that states the rules. A model can compose it without guessing."],
          ].map(([title, body], i) => (
            <div key={title} className="flex flex-col gap-1.5 border-t border-ink pt-3">
              <span className="num text-[11px] text-ink-3">P-{String(i + 1).padStart(2, "0")}</span>
              <h3 className="text-base font-semibold">{title}</h3>
              <p className="text-sm leading-6 text-ink-2">{body}</p>
            </div>
          ))}
        </section>

        {/* ── Foundations ── */}
        <Section id="foundations" code="01" title="Foundations" lede="Tokens are semantic and live in one CSS file. Components never contain a hex value.">
          <div className="grid gap-4 md:grid-cols-2">
            <Panel code="F-01" title="Colour roles">
              <div className="grid grid-cols-4 gap-2">
                {[
                  ["paper", "bg-paper"], ["surface", "bg-surface"], ["sunk", "bg-sunk"], ["line", "bg-line"],
                  ["ink", "bg-ink"], ["ink-2", "bg-ink-2"], ["ink-3", "bg-ink-3"], ["signal", "bg-signal"],
                  ["info", "bg-info"], ["ok", "bg-ok"], ["warn", "bg-warn"], ["fail", "bg-fail"],
                ].map(([name, cls]) => (
                  <div key={name} className="flex flex-col gap-1">
                    <div className={cn("h-9 rounded-xs border border-ink", cls)} />
                    <span className="num text-[11px] text-ink-2">{name}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-3 border-t border-line pt-3">
                <span className="label text-ink-3">Series, fixed order</span>
                {["bg-series-1", "bg-series-2", "bg-series-3", "bg-series-4"].map((c, i) => (
                  <span key={c} className="num flex items-center gap-1 text-[11px] text-ink-2"><span className={cn("size-3", c)} />{i + 1}</span>
                ))}
              </div>
            </Panel>

            <Panel code="F-02" title="Textures">
              <div className="grid grid-cols-5 gap-2">
                {([["hatch", "in progress"], ["hatch-dense", "shade"], ["cross", "scrap"], ["dots", "waiting"], ["grid", "floor"]] as [TextureKind, string][]).map(([kind, meaning]) => (
                  <div key={kind} className="flex flex-col gap-1">
                    <Texture kind={kind} className="h-14 rounded-xs border border-ink bg-surface" />
                    <span className="num text-[11px] text-ink">{kind}</span>
                    <span className="label text-ink-3">{meaning}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-5 gap-2 border-t border-line pt-3">
                {(["signal", "info", "ok", "warn", "fail"] as const).map((tone, i) => (
                  <Texture key={tone} kind={(["hatch", "dots", "hatch-dense", "hatch", "cross"] as const)[i]} tone={tone} className="h-6 rounded-xs border border-current" />
                ))}
              </div>
            </Panel>

            <Panel code="F-03" title="Status vocabulary">
              <div className="grid grid-cols-3 gap-x-4 gap-y-3">
                {STATUSES.map((s) => <StatusLamp key={s} status={s} />)}
              </div>
              <p className="mt-3 border-t border-line pt-3 text-sm leading-6 text-ink-2">
                Each state has its own shape and colour. Only <span className="num text-ink">running</span> pulses.
              </p>
            </Panel>

            <Panel code="F-04" title="Type">
              <div className="flex flex-col gap-2.5">
                <div className="flex items-baseline gap-3"><span className="label w-16 text-ink-3">Label</span><span className="label text-ink">Station 04 · Review</span></div>
                <div className="flex items-baseline gap-3"><span className="label w-16 text-ink-3">Body</span><span className="text-sm">IBM Plex Sans for anything you read.</span></div>
                <div className="flex items-baseline gap-3"><span className="label w-16 text-ink-3">Data</span><span className="num text-sm">WO-1093 · 6m 03s · 212,900 tok</span></div>
                <div className="flex items-baseline gap-3"><span className="label w-16 text-ink-3">Figure</span><span className="num text-3xl leading-9 font-medium">93.4%</span></div>
              </div>
            </Panel>
          </div>
        </Section>

        {/* ── Components ── */}
        <Section id="components" code="02" title="Components" lede="The controls and readouts of a control room. Built on React Aria, so keyboard and screen-reader behaviour comes with them.">
          <div className="grid gap-4 md:grid-cols-2">
            <Panel code="C-01" title="Button">
              <Controls />
            </Panel>

            <Panel code="C-02" title="Badge · Kbd · Tooltip · Switch">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>main</Badge>
                  <Badge tone="info">sonnet-5-5</Badge>
                  <Badge tone="signal" variant="hatch">draft</Badge>
                  <Badge tone="fail" variant="solid">3 failing</Badge>
                  <Badge tone="ok" variant="solid">merged</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex items-center gap-1 text-sm text-ink-2">Dispatch <Kbd>⌘</Kbd><Kbd>↵</Kbd></span>
                  <Tooltip content="Stops intake. Work already on the line finishes.">
                    <Button size="sm" variant="ghost">Hover for a hint</Button>
                  </Tooltip>
                  <Switch defaultSelected>Auto-merge</Switch>
                  <Switch>Require approval</Switch>
                </div>
              </div>
            </Panel>

            <Panel code="C-03" title="Pipeline" className="md:col-span-2">
              <PipelineDemo incident={sim.incident?.station} tick={sim.tick} live={live} />
            </Panel>

            <Panel code="C-04" title="Meter">
              <div className="flex flex-col gap-4">
                <Meter label="Build" value={(sim.agents[1].progress ?? 0)} active={live} />
                <Meter label="Token budget" value={0.72} target={0.8} tone="info" valueLabel="1.44M / 2M" />
                <Meter label="Error budget" value={0.94} target={0.8} tone="fail" valueLabel="94% burned" />
              </div>
            </Panel>

            <Panel code="C-05" title="Stamp">
              <StampDemo />
            </Panel>

            <Panel code="C-06" title="Agent card" className="md:col-span-2">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {sim.agents.map((a) => (
                  <AgentCard
                    key={a.name}
                    name={a.name}
                    role={a.role}
                    status={live ? a.status : "idle"}
                    task={a.task}
                    progress={a.task ? a.progress : undefined}
                    meta={[{ label: "Tokens", value: formatNumber(a.tokens) }, { label: "Station", value: a.station }]}
                  />
                ))}
              </div>
            </Panel>

            <Panel code="C-07" title="Work order list" flush actions={<Badge>{sim.orders.length} open</Badge>}>
              <QueueDemo orders={sim.orders} />
            </Panel>

            <Panel code="C-08" title="Log stream" flush actions={<StatusLamp status={live ? "running" : "idle"} label={live ? "Tailing" : "Paused"} />}>
              <LogStream lines={sim.log} live={live} className="h-[281px]" />
            </Panel>

            <Panel code="C-09" title="Tabs" className="md:col-span-2">
              <Tabs>
                <TabList aria-label="Work order detail">
                  <Tab id="plan">Plan</Tab>
                  <Tab id="diff">Diff</Tab>
                  <Tab id="checks">Checks</Tab>
                </TabList>
                <TabPanel id="plan" className="text-sm leading-6 text-ink-2">Four steps across two files. Estimated 9 minutes and 180k tokens.</TabPanel>
                <TabPanel id="diff" className="num text-xs leading-5 text-ink-2">
                  <span className="text-ok">+ export async function dispatch(event, {"{"} retries = 3 {"}"}) {"{"}</span><br />
                  <span className="text-fail">− export async function dispatch(event) {"{"}</span>
                </TabPanel>
                <TabPanel id="checks" className="flex flex-wrap gap-4"><StatusLamp status="done" label="Lint" /><StatusLamp status="done" label="Types" /><StatusLamp status="running" label="Tests · 38s" /><StatusLamp status="queued" label="Review" /></TabPanel>
              </Tabs>
            </Panel>
          </div>
        </Section>

        {/* ── Charts ── */}
        <Section id="charts" code="03" title="Charts" lede="Seven chart forms for flow, quality and capacity. One axis each, direct labels, hover readouts, and a table for screen readers.">
          <div className="grid gap-4 md:grid-cols-6">
            <Panel code="G-01" title="Trend chart · throughput per hour" className="md:col-span-4">
              <TrendChart
                label="Work orders shipped and reworked per hour over the last 24 hours"
                xLabels={HOURS}
                series={[{ id: "shipped", label: "Shipped", data: sim.throughput }, { id: "rework", label: "Rework", data: sim.rework }]}
                target={{ value: 16, label: "Target 16/h" }}
              />
            </Panel>
            <Panel code="G-02" title="Yield gauge" className="md:col-span-2">
              <div className="flex justify-center pt-2">
                <YieldGauge value={yieldRatio} target={0.95} label="First pass" caption={`${sim.shipped} of ${sim.entered} merged`} />
              </div>
            </Panel>
            <Panel code="G-03" title="Flow ribbon · where work falls out" className="md:col-span-3">
              <FlowRibbon
                label="Work orders surviving each stage"
                stages={[
                  { id: "in", label: "Intake", count: sim.entered },
                  { id: "plan", label: "Planned", count: Math.round(sim.entered * 0.97) },
                  { id: "build", label: "Built", count: Math.round(sim.entered * 0.9) },
                  { id: "test", label: "Tested", count: Math.round(sim.entered * 0.78) },
                  { id: "ship", label: "Shipped", count: Math.round(sim.entered * 0.74) },
                ]}
              />
            </Panel>
            <Panel code="G-04" title="Cycle strip · time to merge" className="md:col-span-3">
              <CycleStrip values={sim.cycle} limit={900} label="Cycle time per work order" height={200} />
            </Panel>
            <Panel code="G-05" title="Run tape · last runs" className="md:col-span-3">
              <RunTape runs={sim.runs} label="Recent runs" />
              <Legend items={[["bg-ink/80", "Passed"], ["tx-cross text-fail border border-fail", "Failed"], ["tx-hatch-dense text-warn border border-warn", "Rework"]]} />
            </Panel>
            <Panel code="G-06" title="Load matrix · utilisation by station" className="md:col-span-3">
              <LoadMatrix
                label="Station utilisation by hour"
                columns={HOURS}
                rows={["Plan", "Build", "Test", "Review"].map((name, r) => ({
                  id: name,
                  label: name,
                  values: HOURS.map((_, c) => Math.min(1, Math.max(0.04, 0.5 + Math.sin((c + r * 5) / 3.2) * 0.38 + (r === 1 ? 0.18 : 0) + Math.cos(c * (r + 2)) * 0.1))),
                }))}
              />
              <Legend items={[["bg-ink", "Load = ink area"], ["bg-signal", "Saturated ≥ 90%"]]} />
            </Panel>
          </div>
        </Section>

        {/* ── Iso ── */}
        <Section id="iso" code="04" title="Isometric kit" lede="Composable SVG parts on a shared grid. Position with `at={[x, y, z]}`; the scene depth-sorts for you. Each part reads the same `status` as the 2D components.">
          <div className="grid gap-4 md:grid-cols-4">
            <Part name="IsoBox" note="The solid everything is made of. Per-face fills."><IsoScene extent={[3, 3, 1.4]} unit={30} label="Three boxes with different fills">
              <IsoBox at={[0, 1.6, 0]} size={[1.2, 1.2, 1.2]} />
              <IsoBox at={[1.5, 1.6, 0]} size={[1.2, 1.2, 0.7]} tone="signal" top="solid" left="tint" right="dense" />
              <IsoBox at={[1.5, 0, 0]} size={[1.2, 1.2, 1]} tone="info" top="dots" left="hatch" right="cross" />
            </IsoScene></Part>
            <Part name="IsoStation" note="machine · press · dock"><IsoScene extent={[5.6, 2.4, 1.7]} unit={22} label="Station variants">
              <IsoStation at={[0, 0, 0]} size={[1.6, 2, 1.3]} status={live ? "running" : "idle"} load={0.7} code="01" />
              <IsoStation at={[2, 0, 0]} size={[1.6, 2, 1.3]} variant="press" status={live ? "running" : "idle"} />
              <IsoStation at={[4, 0, 0]} size={[1.6, 2, 1.3]} variant="dock" status="done" />
            </IsoScene></Part>
            <Part name="IsoConveyor" note="Flow between stations. `period` sets speed."><IsoScene extent={[4, 2.6, 1]} unit={30} label="Two conveyors">
              <IsoConveyor at={[0, 0.2, 0]} length={4} running={live} items={4} />
              <IsoConveyor at={[0, 1.7, 0]} length={4} running={false} tone="fail" crateFill="cross" items={2} />
            </IsoScene></Part>
            <Part name="IsoStack · IsoCrate" note="Queue depth as a pile of work."><IsoScene extent={[3.4, 2, 1.6]} unit={30} label="Stacks of 3, 9 and 14">
              <IsoStack at={[0, 0.6, 0]} count={3} />
              <IsoStack at={[1.2, 0.6, 0]} count={9} tone="signal" />
              <IsoStack at={[2.4, 0.6, 0]} count={14} tone="warn" />
            </IsoScene></Part>
            <Part name="IsoAgent" note="Workers. Hover while working."><IsoScene extent={[2.6, 1.6, 1.3]} unit={34} label="Three agents">
              <IsoAgent at={[0.2, 0.6, 0]} status={live ? "running" : "idle"} />
              <IsoAgent at={[1.1, 0.6, 0]} status="blocked" />
              <IsoAgent at={[2, 0.6, 0]} status="idle" />
            </IsoScene></Part>
            <Part name="IsoBeacon" note="One lamp per state."><IsoScene extent={[3.2, 0.6, 1]} unit={34} label="Beacons for each status">
              {STATUSES.map((s, i) => <IsoBeacon key={s} at={[0.2 + i * 0.55, 0.3, 0]} status={s} height={0.7} />)}
            </IsoScene></Part>
            <Part name="IsoLabel" note="Callouts always face the reader."><IsoScene extent={[2.4, 1.6, 2.2]} unit={30} label="A labelled box">
              <IsoBox at={[0.4, 0.2, 0]} size={[1.2, 1.2, 0.8]} left="tint" tone="ok" />
              <IsoLabel at={[1, 0.8, 0.8]} title="Review" detail="9 queued" status="queued" />
            </IsoScene></Part>
            <Part name="IsoPipe · IsoFloor" note="Routes on the ground: rework, data."><IsoScene extent={[3, 3, 0.6]} unit={28} label="A floor with a flowing route">
              <IsoFloor size={[3, 3]} grid="dots" />
              <IsoPipe points={[[0.5, 0.5, 0], [2.5, 0.5, 0], [2.5, 2.5, 0], [0.8, 2.5, 0]]} tone="warn" flow={live} />
            </IsoScene></Part>
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Panel code="I-09" title="Compose your own cell" flush className="lg:col-span-3">
              <div className="tx-grid flex h-full items-center justify-center overflow-x-auto p-3 text-ink">
                <IsoScene extent={[11, 7.4, 2.6]} unit={30} label="A two-line build cell that merges into one test station" className="shrink-0">
                  <IsoFloor size={[11, 7.4]} title="CELL B — MERGE" />
                  <IsoStation at={[1, 0.8, 0]} variant="press" status={live ? "running" : "idle"} code="B1" />
                  <IsoStation at={[1, 4.4, 0]} variant="press" status={sim.incident ? "blocked" : live ? "running" : "idle"} code="B2" />
                  <IsoConveyor at={[3, 1.45, 0]} length={4.65} running={live} items={3} period={5} />
                  <IsoConveyor at={[3, 5.05, 0]} length={3.6} running={live && !sim.incident} items={2} tone={sim.incident ? "warn" : "signal"} />
                  <IsoConveyor at={[6.6, 2.15, 0]} axis="y" length={2.9} reverse running={live && !sim.incident} items={2} tone={sim.incident ? "warn" : "signal"} />
                  <IsoStation at={[7.65, 0.8, 0]} size={[2, 2, 1.3]} status={live ? "running" : "idle"} load={sim.stations[3].load} code="T1" />
                  <IsoStack at={[7.7, 3.3, 0]} count={sim.stations[3].queue ?? 4} />
                  <IsoAgent at={[3.4, 3, 0]} status={live ? "running" : "idle"} />
                  <IsoAgent at={[4.3, 3.4, 0]} status={sim.incident ? "blocked" : "idle"} />
                  <IsoPipe points={[[9.65, 1.8, 0], [10.4, 1.8, 0], [10.4, 6.6, 0], [2, 6.6, 0], [2, 6.45, 0]]} tone="warn" dashed flow={!!sim.incident} />
                  <IsoLabel at={[1.2, 1, 1.46]} title="Build A" status={live ? "running" : "idle"} />
                  <IsoLabel at={[1.2, 4.6, 1.46]} side="left" title="Build B" status={sim.incident ? "blocked" : live ? "running" : "idle"} />
                  <IsoLabel at={[7.9, 1, 1.3]} title="Test" detail={`${sim.stations[3].queue ?? 0} queued`} status={live ? "running" : "idle"} />
                </IsoScene>
              </div>
            </Panel>
            <Panel code="I-10" title="Source" flush className="lg:col-span-2">
              <Code>{`<IsoScene extent={[11, 7.4, 2.6]} label="Build cell">
  <IsoFloor size={[11, 7.4]} title="CELL B" />

  <IsoStation at={[1, 0.8, 0]} variant="press"
    status="running" code="B1" />
  <IsoConveyor at={[3, 1.45, 0]} length={4.65}
    items={3} period={5} />

  <IsoConveyor at={[6.6, 2.15, 0]} axis="y"
    length={2.9} reverse />

  <IsoStation at={[7.65, 0.8, 0]}
    status="running" load={0.71} code="T1" />
  <IsoStack at={[7.7, 3.3, 0]} count={queue} />
  <IsoAgent at={[3.4, 3, 0]} status="running" />

  <IsoPipe tone="warn" dashed flow={reworking}
    points={[[9.65, 1.8, 0], [10.4, 1.8, 0],
             [10.4, 6.6, 0], [2, 6.6, 0]]} />
  <IsoLabel at={[7.9, 1, 1.3]} title="Test"
    detail="3 queued" status="running" />
</IsoScene>

// Or let data draw the whole line:
<FactoryFloor stations={stations}
  rework={{ from: "test", to: "build" }} />`}</Code>
            </Panel>
          </div>
        </Section>

        {/* ── Agents ── */}
        <Section id="agents" code="05" title="For agents" lede="The library is written to be read and composed by a coding model as much as by a person.">
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ["AGENTS.md", "The rules, stated once: which tokens exist, what each texture and status means, when motion is allowed, and how to add a component."],
              ["llms.txt", "A flat index of every component with its one-line purpose and props, so a model can pick the right part without reading the source."],
              ["registry.json", "A shadcn-compatible registry generated from the source. Components are copied into your repo, so the model edits real files, not a black-box package."],
            ].map(([name, body]) => (
              <Panel key={name} title={name}>
                <p className="text-sm leading-6 text-ink-2">{body}</p>
              </Panel>
            ))}
          </div>
        </Section>
      </main>

      <footer className="relative z-1 border-t border-ink">
        <div className="mx-auto flex max-w-[1180px] items-center gap-3 px-5 py-4">
          <Mark />
          <span className="label text-ink-3">Billet · MIT · cut to length, finish to taste</span>
        </div>
      </footer>
    </div>
  );
}

/* ── docs-only helpers ─────────────────────────────────────────────────── */

function Mark() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <path d="M12 2 21 7v10l-9 5-9-5V7Z" fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M12 12 21 7v10l-9 5Z" fill="var(--color-signal)" stroke="var(--color-ink)" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M3 7l9 5" stroke="var(--color-ink)" strokeWidth="1.5" />
    </svg>
  );
}

function Section({ id, code, title, lede, children }: { id: string; code: string; title: string; lede: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-16 flex-col gap-5">
      <div className="flex flex-col gap-2 border-t-2 border-ink pt-3 md:flex-row md:items-baseline md:gap-6">
        <h2 className="flex items-baseline gap-3 text-2xl font-medium tracking-tight">
          <span className="num text-sm text-signal">{code}</span>
          {title}
        </h2>
        <p className="max-w-2xl text-sm leading-6 text-ink-2">{lede}</p>
      </div>
      {children}
    </section>
  );
}

function Part({ name, note, children }: { name: string; note: string; children: React.ReactNode }) {
  return (
    <Panel flush>
      <div className="tx-grid flex h-44 items-center justify-center p-2 text-ink">{children}</div>
      <div className="border-t border-line px-3 py-2">
        <div className="num text-xs font-medium text-ink">{name}</div>
        <div className="text-xs leading-5 text-ink-3">{note}</div>
      </div>
    </Panel>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="num h-full overflow-x-auto bg-sunk p-3.5 text-[11.5px] leading-[18px] text-ink-2">{children}</pre>;
}

function Legend({ items }: { items: [swatch: string, label: string][] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-4 border-t border-line pt-2.5">
      {items.map(([swatch, label]) => (
        <span key={label} className="label flex items-center gap-1.5 text-ink-2"><span className={cn("size-3", swatch)} />{label}</span>
      ))}
    </div>
  );
}

function Controls() {
  const [pending, setPending] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          isPending={pending}
          onPress={() => {
            setPending(true);
            setTimeout(() => setPending(false), 1800);
          }}
        >
          {pending ? "Dispatching…" : "Dispatch run"}
        </Button>
        <Button>Pause line</Button>
        <Button variant="danger">Scrap order</Button>
        <Button variant="ghost">View logs</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="primary">Retry</Button>
        <Button size="sm">Requeue</Button>
        <Button size="sm" isDisabled>Disabled</Button>
      </div>
      <p className="text-sm leading-6 text-ink-2">Press one. The shadow is the button's travel; a pending action shows a moving hatch.</p>
    </div>
  );
}

function PipelineDemo({ incident, tick, live }: { incident?: string; tick: number; live: boolean }) {
  const at = live ? Math.floor(tick / 3) % 5 : -1;
  const ids = ["plan", "build", "test", "review", "ship"];
  const labels = ["Plan", "Build", "Test", "Review", "Ship"];
  const details = ["0m 41s", "4m 12s", "1m 08s", "Awaiting", "—"];
  return (
    <div className="flex flex-col gap-5">
      <Pipeline
        stages={ids.map((id, i) => ({
          id,
          label: labels[i],
          detail: i < at ? details[i] : undefined,
          status: i < at ? "done" : i === at ? (incident === id ? (id === "test" ? "failed" : "blocked") : "running") : i === at + 1 && live ? "queued" : "idle",
        }))}
      />
      <Pipeline
        size="sm"
        stages={[
          { id: "a", label: "Lint", status: "done" },
          { id: "b", label: "Types", status: "done" },
          { id: "c", label: "Unit", status: "failed" },
          { id: "d", label: "E2E", status: "idle" },
          { id: "e", label: "Deploy", status: "idle" },
        ]}
      />
    </div>
  );
}

function StampDemo() {
  const verdicts: Verdict[] = ["pass", "rework", "fail", "hold"];
  const [n, setN] = useState(0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-16 items-center gap-6 overflow-hidden pl-2">
        <Stamp key={n} verdict={verdicts[n % 4]} by="QA-2 · 14:02" />
        <div className="flex gap-4 opacity-80">
          {verdicts.filter((v) => v !== verdicts[n % 4]).map((v) => <Stamp key={v} verdict={v} className="scale-75 animate-none" style={{ rotate: "-4deg" }} />)}
        </div>
      </div>
      <div><Button size="sm" onPress={() => setN(n + 1)}>Stamp next verdict</Button></div>
    </div>
  );
}

function QueueDemo({ orders }: { orders: Parameters<typeof WorkOrderList>[0]["items"] }) {
  const [selected, setSelected] = useState("WO-1093");
  return <WorkOrderList items={orders} selectedId={selected} onSelect={setSelected} />;
}
