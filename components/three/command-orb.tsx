'use client';

import { TelemetryCore3D } from './telemetry-core-3d';

export function CommandOrb3D({
  quiet = false,
  score = 75,
  size = 156,
}: {
  quiet?: boolean;
  score?: number;
  size?: number;
}) {
  return <TelemetryCore3D quiet={quiet} score={score} size={size} interactive />;
}
