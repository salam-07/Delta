export const priceSpeeds = {
    slow: "Slow · 2m 30s",
    normal: "Normal · 1m 30s",
    fast: "Fast · 30s",
    immediate: "Immediate · 10s",
};

export const speedLabel = speed => priceSpeeds[speed] ?? priceSpeeds.normal;
