import { memo, useEffect, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartLine } from 'lucide-react';
import { useMarketStore } from '../store/useMarketStore';
import { useSocketStore } from '../store/useSocketStore';
import { axiosInstance } from '../lib/axios';
import { chartWindow } from '../lib/priceSeries';
import { EmptyState, ErrorPanel, LoadingPanel } from './ui/Feedback';
import { Button } from './ui/Button';
import { clockTime, money, signedPercent } from '../lib/format';

/**
 * A stock's price record over the session.
 *
 * Recharts draws with SVG attributes, not classes, so the palette has to be
 * handed to it as literals. These are the same values `tailwind.config.js`
 * defines — signal.up / signal.down for direction, phosphor for structure —
 * and they are declared once here rather than sprinkled through the chart.
 */
const PLOT = {
    up: '#5BFF8F',      // signal.up
    down: '#FF4136',    // signal.down
    flat: '#31D96A',    // phosphor
    rule: '#1C5C38',    // phosphor.dim — grid only, never text
    axis: '#4FAE79',    // phosphor.mid — 7.25:1 on ink
    ink: '#050A07',
};

/** A ruled readout, not a rounded bubble: the same panel language as the app. */
const PlotTooltip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const point = payload[0].payload;
    return (
        <div className="border border-phosphor/40 bg-ink-panel px-3 py-2">
            <div className="font-term text-sm text-phosphor-bright">{money(point.price)}</div>
            <div className="mt-0.5 font-term text-[10px] uppercase tracking-label text-signal-cyanDim">
                {clockTime(point.time)}
            </div>
        </div>
    );
};

const ranges = [[10, "10m"], [20, "20m"], [40, "40m"], [60, "1H"], [120, "2H"]];
const axisTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

function timeTicks(start, end, minutes) {
    // Only label whole minutes. Recharts can otherwise place two HH:mm
    // labels in the same minute on a wide ten-minute chart.
    const step = Math.ceil(minutes / 10) * 60000;
    const ticks = [];
    for (let time = Math.ceil(start / step) * step; time <= end; time += step) ticks.push(time);
    return ticks;
}

function useSeries(stockId, minutes) {
    const socket = useSocketStore(state => state.socket);
    const [result, setResult] = useState(null);
    const [version, setVersion] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        const points = [];
        let ready = false;
        let offset = 0;
        let timer;
        const draw = () => {
            clearTimeout(timer);
            const now = Math.max(Date.now() + offset, points.at(-1)?.time ?? 0);
            const start = now - minutes * 60000;
            setResult({ stockId, minutes, start, now, data: chartWindow(points, start, now) });
            // During a move each quote drives its own render. Quiet windows
            // still scroll, without a network request or a second tick loop.
            timer = setTimeout(draw, 5000);
        };
        const append = quotes => {
            const tick = quotes.find(q => q.stockId === stockId);
            if (!tick || tick.priceAt <= (points.at(-1)?.time ?? 0)) return;
            points.push({ time: tick.priceAt, price: tick.price });
            if (ready) draw();
        };
        // Include a just-broadcast price even if its history insert is still in flight.
        const latestQuote = useMarketStore.getState().latestQuotes.get(stockId);
        if (latestQuote) append([latestQuote]);
        const reload = () => setVersion(value => value + 1);
        socket?.on("stockPricesUpdated", append);
        socket?.on("connect", reload);
        axiosInstance.get(`/market/history/${stockId}`, {
            params: { minutes }, signal: controller.signal,
        }).then(({ data, headers }) => {
            if (controller.signal.aborted) return;
            offset = (Number(headers["x-market-time"]) || Date.now()) - Date.now();
            const history = data.map(item => ({ time: Date.parse(item.createdAt), price: item.price }));
            const latest = history.at(-1)?.time ?? 0;
            // Merge any socket ticks delivered during the initial request.
            const pending = points.filter(point => point.time > latest);
            points.length = 0;
            points.push(...history, ...pending);
            ready = true;
            draw();
        }).catch(() => {
            if (!controller.signal.aborted) setResult({ stockId, minutes, error: true });
        });
        return () => {
            clearTimeout(timer);
            controller.abort();
            socket?.off("stockPricesUpdated", append);
            socket?.off("connect", reload);
        };
    }, [stockId, minutes, socket, version]);
    return {
        series: result?.stockId === stockId && result.minutes === minutes ? result : null,
        retry: () => setVersion(value => value + 1),
    };
}

const PriceChart = memo(function PriceChart({ stockId, height = 400, showGrid = true, className = '' }) {
    const [minutes, setMinutes] = useState(10);
    const { series, retry } = useSeries(stockId, minutes);
    const data = series?.data ?? [];
    const first = data[0]?.price;
    const delta = data.at(-1)?.price - first;
    const stroke = delta > 0 ? PLOT.up : delta < 0 ? PLOT.down : PLOT.flat;

    return (
        <div className={`w-full min-w-0 ${className}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 font-term text-xs">
                <div role="group" aria-label="Chart range" className="flex border border-phosphor/25">
                    {ranges.map(([duration, label]) => (
                        <button key={duration} type="button" aria-pressed={duration === minutes}
                            onClick={() => setMinutes(duration)}
                            className={`h-9 min-w-10 px-2 transition-colors sm:min-w-12 ${duration === minutes
                                ? "bg-phosphor text-ink"
                                : "text-phosphor-bright hover:bg-phosphor/10"}`}>
                            {label}
                        </button>
                    ))}
                </div>
                {first > 0 && <span aria-label="Change over selected range" style={{ color: stroke }}>
                    {ranges.find(([duration]) => duration === minutes)[1]} {signedPercent(delta / first * 100)}
                </span>}
            </div>
            <div className="flex items-center justify-center" style={{ height }}>
                {!series ? <LoadingPanel label="Loading price history" /> : series.error ? (
                    <ErrorPanel label="Price history unavailable" description="Could not load this range."
                        action={<Button size="sm" onClick={retry}>Try again</Button>} />
                ) : !data.length ? (
                    <EmptyState icon={ChartLine} label="No price history" description="Waiting for a recorded price." />
                ) : (
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                            {showGrid && <CartesianGrid stroke={PLOT.rule} strokeDasharray="2 4" vertical={false} />}
                            <XAxis dataKey="time" type="number" domain={[series.start, series.now]}
                                ticks={timeTicks(series.start, series.now, minutes)}
                                tickFormatter={value => axisTime.format(value)}
                                tick={{ fill: PLOT.axis, fontSize: 10, fontFamily: 'Commit Mono, monospace' }}
                                axisLine={false} tickLine={false} minTickGap={22} />
                            <YAxis axisLine={false} tickLine={false} tickFormatter={money} width={72}
                                tick={{ fill: PLOT.axis, fontSize: 10, fontFamily: 'Commit Mono, monospace' }}
                                domain={([low, high]) => {
                                    const pad = Math.max(0.02, (high - low) * 0.1);
                                    return [Math.max(0, low - pad), high + pad];
                                }} />
                            <Tooltip content={<PlotTooltip />} isAnimationActive={false}
                                cursor={{ stroke: PLOT.axis, strokeDasharray: '2 3' }} />
                            <Line type="linear" dataKey="price" name="Price" stroke={stroke} strokeWidth={2}
                                dot={false} activeDot={{ fill: stroke, stroke: PLOT.ink, r: 4 }} isAnimationActive={false} />
                        </LineChart>
                    </ResponsiveContainer>
                )}
            </div>
        </div>
    );
});

export default PriceChart;
