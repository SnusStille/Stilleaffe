'use client';

import { useEffect, useRef } from 'react';
import type { EChartsCoreOption, EChartsType } from 'echarts';

/**
 * Lazy-loaded Apache ECharts wrapper using the crisp SVG renderer:
 * - Zero SSR issues and small initial JS bundle
 * - Automatically resizes with ResizeObserver
 * - Works cleanly in browser & headless environments without canvas native bindings
 */
export function EChartsView({
  option,
  height = 280,
  ariaLabel,
  className = '',
}: {
  option: EChartsCoreOption;
  height?: number;
  ariaLabel: string;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<EChartsType | null>(null);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    const host = hostRef.current;
    if (!host) return;

    import('echarts')
      .then((echarts) => {
        if (cancelled || !hostRef.current) return;
        const chart = echarts.init(hostRef.current, undefined, { renderer: 'svg' });
        chartRef.current = chart;
        chart.setOption(option, true);

        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => {
            try {
              chart.resize();
            } catch {}
          });
          observer.observe(hostRef.current);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      observer?.disconnect();
      try {
        chartRef.current?.dispose();
      } catch {}
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (chartRef.current) {
      try {
        chartRef.current.setOption(option, true);
      } catch {}
    }
  }, [option]);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={ariaLabel}
      className={`ll-echarts-host ${className}`.trim()}
      style={{ width: '100%', height }}
    />
  );
}
