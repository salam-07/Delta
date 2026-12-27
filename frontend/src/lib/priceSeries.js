// Keep both extremes of each bucket, in time order. A short-lived peak or
// trough stays visible even when 7,200 seconds share a small phone screen.
export function sampleSeries(points, limit = 600) {
    if (points.length <= limit) return points;
    const sampled = [points[0]];
    const width = Math.ceil((points.length - 2) / (limit / 2 - 1));
    for (let i = 1; i < points.length - 1; i += width) {
        let low = points[i], high = low;
        const end = Math.min(i + width, points.length - 1);
        for (let j = i + 1; j < end; j++) {
            if (points[j].price < low.price) low = points[j];
            if (points[j].price > high.price) high = points[j];
        }
        if (low === high) sampled.push(low);
        else if (low.time < high.time) sampled.push(low, high);
        else sampled.push(high, low);
    }
    sampled.push(points.at(-1));
    return sampled;
}

export function chartWindow(points, start, now) {
    if (!points.length) return [];
    // Retain one preceding quote to carry the price through quiet intervals.
    let first = 0;
    while (first + 1 < points.length && points[first + 1].time <= start) first++;
    if (first) points.splice(0, first);

    const visible = [];
    let last;
    for (const point of points) {
        const time = Math.max(start, point.time);
        if (last && time - last.time > 2000) {
            visible.push({ time: time - 1000, price: last.price });
        }
        last = { time, price: point.price };
        visible.push(last);
    }
    if (last.time < now) visible.push({ time: now, price: last.price });
    return sampleSeries(visible);
}
