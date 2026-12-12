import { taskGraph, type TaskGraphProps as CoreTaskGraphProps } from "../core/charts/task-graph";
import { chartComponent, type WithClassName } from "./chart";

export type TaskGraphProps = WithClassName<CoreTaskGraphProps>;
export const TaskGraph = chartComponent(taskGraph);
