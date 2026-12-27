export const SPEEDS = Object.freeze({ slow: 150, normal: 90, fast: 30, immediate: 10 });

// Build a sequence of unequal advances and retracements. Successive swing
// highs and lows trend toward the target. The same path works in reverse.
export function pricePath(start, target, speed, random = Math.random) {
    const seconds = SPEEDS[speed];
    const from = Math.round(start * 100);
    const to = Math.round(target * 100);
    const distance = Math.abs(to - from);
    if (!distance) return [];

    const waves = Math.max(2, Math.round(seconds / (7 + random() * 5)));
    const weights = Array.from({ length: waves }, () => 0.65 + random() * 0.7);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const knots = [[0, 0]];
    let progress = 0;
    for (let i = 0; i < waves - 1; i++) {
        const step = weights[i] / total;
        progress += step;
        const end = Math.round((i + 1) * seconds / waves);
        const pullback = step * (0.22 + random() * 0.36);
        knots.push([end - 1 - Math.floor(random() * 2), progress + pullback / 2]);
        knots.push([end, progress - pullback / 2]);
    }
    knots.push([seconds, 1]);

    const prices = [];
    for (let i = 1; i < knots.length; i++) {
        const [a, low] = knots[i - 1];
        const [b, high] = knots[i];
        for (let t = a + 1; t <= b; t++) {
            const f = (t - a) / (b - a);
            const jitter = (random() - 0.5) * Math.sin(Math.PI * f) * 0.32;
            const fraction = low + (high - low) * (f + jitter);
            // Reserve the exact target for the last tick, even for tiny moves.
            // A small spread would otherwise round to a long run of equal
            // quotes. Allow cent-sized fluctuations near its trend line.
            const noise = distance < seconds * 2 ? (random() - 0.5) * Math.min(4, distance) : 0;
            const moved = t === seconds ? distance : Math.max(0, Math.min(distance - 1, Math.round(fraction * distance + noise)));
            prices.push((from + Math.sign(to - from) * moved) / 100);
        }
    }
    return prices;
}
