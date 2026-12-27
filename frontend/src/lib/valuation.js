// Each socket batch replaces the stock array. Share the lookup across the
// roster and standings rather than scanning all listings for every holding.
const pricesByList = new WeakMap();
export function holdingsValue(portfolio, stocks) {
    if (!pricesByList.has(stocks)) {
        pricesByList.set(stocks, new Map(stocks.map(stock => [stock.ticker, Number(stock.price)])));
    }
    const prices = pricesByList.get(stocks);
    return (portfolio ?? []).reduce((sum, holding) =>
        sum + (prices.get(holding.ticker) || 0) * holding.amount, 0);
}

export const netWorth = (account, portfolioValue) =>
    Math.round((Number(account.balance) + portfolioValue - (account.debt ?? 0)) * 100) / 100;

export const standings = (users, stocks) => users
    .map(user => ({
        id: user._id,
        name: user.fullName || "Unnamed",
        netWorth: netWorth(user, holdingsValue(user.portfolio, stocks)),
    }))
    .sort((a, b) => b.netWorth - a.netWorth);
